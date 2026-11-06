import ReadyResource from "ready-resource";
import Hyperblobs from "hyperblobs";
import Protomux from "protomux";
import c from "compact-encoding";
import crypto from "hypercore-crypto";
import b4a from "b4a";
import { isVotes, isForm, isExtraction } from "./tally.js";
import { parseUnit } from "./geo.js";
import { isCapture, sameAsCaptured } from "./capture.js";

// Open uploads: anyone, anywhere, can submit a polling unit's result sheet.
//
// The Autobase only takes writes from members the convener or a party desk
// added, which is right for party agents but shuts out the public. So each
// citizen writes to a Hypercore of their own instead: no one has to add them,
// and nothing they write can touch the election's shared view. Their photos go
// in a Hyperblobs core next to it.
//
// Peers find each other's cores by gossip: a Protomux channel on the same
// encrypted connection Corestore already replicates over carries lists of
// core keys. A peer that learns a new key opens that core, reads its sheets
// and passes the key on. Every peer then collates what it holds (lib/collate.js),
// so confidence comes from many independent sources agreeing, not from anyone
// being trusted.
//
// Spam cannot change a unit's figures cheaply: a key counts once per unit,
// and the same photo from many keys counts once.

const PROTOCOL = "countersign/citizens";
const MAX_KEYS_PER_MESSAGE = 1024;
const MAX_SOURCES = 500_000;

export default class Citizens extends ReadyResource {
  // seedPhotos: also download every photo, so this peer can pass them on to
  // peers that never meet the citizen who took them. Off by default: a whole
  // country's photos run to tens of gigabytes; most peers fetch on demand.
  constructor(store, electionKey, { seedPhotos = false } = {}) {
    super();
    this.seedPhotos = seedPhotos;
    this.store = store;
    this.electionKey = electionKey;
    // The channel id ties gossip to this election without revealing its key
    this.channelId = crypto.hash([b4a.from(PROTOCOL), electionKey]);
    const tag = b4a.toString(electionKey, "hex");
    this.core = store.get({
      name: `citizen-sheets/${tag}`,
      valueEncoding: "json",
    });
    this.photos = new Hyperblobs(store.get({ name: `citizen-photos/${tag}` }));
    // Every source key this peer has heard of, one per block, so a restart
    // still knows them and can collate sheets whose authors are offline
    this.known = store.get({ name: `citizen-known/${tag}` });

    // Sources as flat arrays, sorted by key, so a key is found by binary search
    this.keys = []; // hex core keys, sorted
    this.cores = []; // the open Hypercore for each key, same order
    this.sheets = []; // each source's newest sheet per unit: [{ unit, seq, sheet }]
    this.photoCores = []; // seeding only: each source's open photo core, same order
    this.channels = [];
    this._version = 0;
  }

  async _open() {
    await this.core.ready();
    await this.photos.ready();
    await this.known.ready();
    await this._add(this.core.key);
    for (let i = 0; i < this.known.length; i++) {
      await this._add(await this.known.get(i), { remember: false });
    }
  }

  async _close() {
    for (const ch of this.channels) ch.close();
    for (const core of this.photoCores) if (core) await core.close();
    for (const core of this.cores) if (core !== this.core) await core.close();
    await this.photos.close();
    await this.known.close();
    await this.core.close();
  }

  get key() {
    return this.core.key;
  }

  // Bumps whenever any source's sheets change, so a screen knows to recollate
  get version() {
    return this._version;
  }

  // --- writing ---------------------------------------------------------------

  async submit({
    unit,
    votes,
    form = null,
    photo,
    extraction = { method: "typed" },
    capture = null,
    // "irev": figures read off INEC's own upload, compared but never counted
    origin = null,
    at = new Date().toISOString(),
  }) {
    if (origin !== null && origin !== "irev") throw new Error("Bad origin");
    if (capture !== null && !sameAsCaptured(photo, capture))
      throw new Error("The photo changed after it was taken");
    if (parseUnit(unit) === -1)
      throw new Error("Not a polling unit code: " + unit);
    if (!isVotes(votes)) throw new Error("Bad vote figures");
    if (form !== null && !isForm(form)) throw new Error("Bad form figures");
    if (!isExtraction(extraction)) throw new Error("Bad extraction record");
    const id = await this.photos.put(photo);
    const sheet = {
      unit,
      votes,
      form,
      // How the numbers got off the paper: typed now; QR or a model later,
      // with its own confidence, so a reader can weigh machine-read figures
      extraction,
      capture,
      origin,
      photo: {
        core: hex(this.photos.core.key),
        id,
        hash: hex(crypto.hash(photo)),
      },
      at,
    };
    await this.core.append(sheet);
    return sheet;
  }

  // --- gossip ----------------------------------------------------------------

  // Call with every connection, after Corestore replication is attached
  attach(stream) {
    // The mux Corestore replication already set up on this connection
    const mux = Protomux.from(stream.noiseStream || stream);
    const channel = mux.createChannel({
      protocol: PROTOCOL,
      id: this.channelId,
      messages: [
        {
          encoding: c.array(c.fixed32),
          onmessage: (keys) => this._onkeys(keys, channel),
        },
      ],
      // Everything this peer knows, in batches
      onopen: () => {
        for (let i = 0; i < this.keys.length; i += MAX_KEYS_PER_MESSAGE) {
          channel.messages[0].send(
            this.keys.slice(i, i + MAX_KEYS_PER_MESSAGE).map(unhex),
          );
        }
      },
      onclose: () => {
        const i = this.channels.indexOf(channel);
        if (i !== -1) this.channels.splice(i, 1);
      },
    });
    if (!channel) return; // already attached to this connection
    this.channels.push(channel);
    channel.open();
  }

  async _onkeys(keys, from) {
    const fresh = [];
    for (const key of keys.slice(0, MAX_KEYS_PER_MESSAGE)) {
      if (this.keys.length >= MAX_SOURCES) break;
      if (await this._add(key)) fresh.push(key);
    }
    // Pass new keys on to everyone else
    if (fresh.length)
      for (const ch of this.channels)
        if (ch !== from) ch.messages[0].send(fresh);
  }

  // --- indexing --------------------------------------------------------------

  async _add(key, { remember = true } = {}) {
    const h = hex(key);
    const i = lowerBoundStr(this.keys, h);
    if (this.keys[i] === h) return false;
    if (remember && !b4a.equals(key, this.core.key))
      await this.known.append(key);
    const core = b4a.equals(key, this.core.key)
      ? this.core
      : this.store.get({ key, valueEncoding: "json" });
    this.keys.splice(i, 0, h);
    this.cores.splice(i, 0, core);
    this.sheets.splice(i, 0, []);
    this.photoCores.splice(i, 0, null);
    await core.ready();
    // Sheets are small JSON blocks: fetch all of them, live. Photos stay sparse.
    if (core !== this.core) core.download({ start: 0, end: -1 });
    core.on("append", () => this._index(core).catch(noop));
    await this._index(core);
    return true;
  }

  async _index(core) {
    const i = lowerBoundStr(this.keys, hex(core.key));
    const mine = this.sheets[i];
    const from = mine.length ? Math.max(...mine.map((s) => s.seq)) + 1 : 0;
    let changed = false;
    for (let seq = from; seq < core.length; seq++) {
      const sheet = await core.get(seq, { timeout: 15000 }).catch(() => null);
      if (!valid(sheet)) continue;
      // A source's newest sheet for a unit replaces its older one
      const at = mine.findIndex((s) => s.unit === sheet.unit);
      if (at === -1) mine.push({ unit: sheet.unit, seq, sheet });
      else mine[at] = { unit: sheet.unit, seq, sheet };
      if (this.seedPhotos && core !== this.core) this._seed(i, sheet.photo);
      changed = true;
    }
    if (changed) {
      this._version++;
      this.emit("update");
    }
  }

  // Download just the blocks of one photo and keep them, to serve to others
  _seed(i, { core: key, id }) {
    if (!this.photoCores[i])
      this.photoCores[i] = this.store.get({ key: unhex(key) });
    const core = this.photoCores[i];
    core
      .ready()
      .then(() =>
        core.download({ start: id.blockOffset, length: id.blockLength }).done(),
      )
      .catch(noop);
  }

  // Everything collated as submissions for lib/collate.js
  submissions() {
    const out = [];
    for (let i = 0; i < this.keys.length; i++) {
      for (const { sheet } of this.sheets[i]) {
        out.push({
          unit: sheet.unit,
          source: "citizen",
          who: this.keys[i],
          photo: sheet.photo.hash,
          votes: sheet.votes,
          form: sheet.form,
          extraction: sheet.extraction,
          capture: sheet.capture ?? null,
          origin: sheet.origin === "irev" ? "irev" : null,
        });
      }
    }
    return out;
  }

  // A citizen's photo, checked against the hash in their sheet
  async photo(sourceKey, unit, { timeout = 15000 } = {}) {
    const i = lowerBoundStr(this.keys, hex(sourceKey));
    const entry =
      this.keys[i] === hex(sourceKey)
        ? this.sheets[i].find((s) => s.unit === unit)
        : null;
    if (!entry) return null;
    const { core, id, hash } = entry.sheet.photo;
    const own = core === hex(this.photos.core.key);
    const blobs = own
      ? this.photos
      : new Hyperblobs(this.store.get({ key: unhex(core) }));
    try {
      const buf = await blobs.get(id, { timeout });
      if (!buf || hex(crypto.hash(buf)) !== hash)
        throw new Error("Photo does not match the hash in the sheet");
      return buf;
    } finally {
      if (!own) await blobs.close();
    }
  }
}

function valid(sheet) {
  return (
    sheet !== null &&
    typeof sheet === "object" &&
    parseUnit(sheet.unit) !== -1 &&
    isVotes(sheet.votes) &&
    (sheet.form === null || sheet.form === undefined || isForm(sheet.form)) &&
    sheet.photo &&
    typeof sheet.photo.hash === "string" &&
    /^[0-9a-f]{64}$/.test(sheet.photo.hash) &&
    (sheet.capture == null ||
      (isCapture(sheet.capture) &&
        sheet.capture.photo.hash === sheet.photo.hash))
  );
}

function lowerBoundStr(arr, target) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function hex(buf) {
  return typeof buf === "string" ? buf : b4a.toString(buf, "hex");
}

function unhex(s) {
  return typeof s === "string" ? b4a.from(s, "hex") : s;
}

function noop() {}

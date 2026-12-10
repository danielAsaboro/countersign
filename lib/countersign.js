import Autobase from "autobase";
import Hyperbee from "hyperbee";
import Hyperblobs from "hyperblobs";
import ReadyResource from "ready-resource";
import crypto from "hypercore-crypto";
import b4a from "b4a";
import { isCapture, sameAsCaptured } from "./capture.js";
import {
  judge,
  isUnit,
  isParty,
  isKey,
  isVotes,
  isForm,
  isExtraction,
} from "./tally.js";

// Everything in the shared view lives under one of these prefixes:
//   election                   its name and who convened it
//   members/<writerKey>        who may write, their party, role and polling unit
//   sheets/<unit>/<writerKey>  each agent's latest sheet for a unit
//   units/<unit>               the judged result for a unit
//   totals/<party>             running totals over corroborated units
//   summary                    unit counts by status
//   rejected/<writerKey>/<n>   writes the rules refused, and why
const END = "￿";

export default class Countersign extends ReadyResource {
  constructor(store, { bootstrap = null, ackInterval = 1000 } = {}) {
    super();
    this.store = store;
    this.base = new Autobase(store, bootstrap, {
      valueEncoding: "json",
      ackInterval,
      open: (viewStore) => this._openView(viewStore),
      apply: (nodes, view, host) => this._apply(nodes, view, host),
    });
    this.photos = null; // this agent's own photo store
  }

  async _open() {
    await this.base.ready();
    // Photos stay in the agent's own Hypercore; the log only carries a pointer and a hash.
    // Same "external pointer" pattern as autobase/examples/external-pointer-pattern.
    this.photos = new Hyperblobs(this.store.get({ name: "sheet-photos" }));
    await this.photos.ready();
  }

  async _close() {
    await this.photos.close();
    await this.base.close();
  }

  get key() {
    return this.base.key;
  }

  get discoveryKey() {
    return this.base.discoveryKey;
  }

  // The key a convener or desk adds to let this device write.
  get writerKey() {
    return this.base.local.key;
  }

  get view() {
    return this.base.view;
  }

  replicate(stream) {
    return this.base.replicate(stream);
  }

  update() {
    return this.base.update();
  }

  // --- writes --------------------------------------------------------------

  addDesk(key, { name, party }) {
    return this._append({
      type: "add-member",
      role: "desk",
      key: hex(key),
      name,
      party,
    });
  }

  // A desk can only add agents for its own party; the convener names the party.
  addAgent(key, { name, party = null, unit = null }) {
    return this._append({
      type: "add-member",
      role: "agent",
      key: hex(key),
      name,
      party,
      unit,
    });
  }

  // The convener names the election once; every peer shows that name.
  describeElection({ name, convener }) {
    return this._append({ type: "election", name, convener });
  }

  // The convener marks the end of voting. Its position in the convener's core
  // is what capture stamps are compared against (lib/capture.js).
  closePolls() {
    return this._append({ type: "close-polls" });
  }

  async submitSheet({
    unit,
    votes,
    photo,
    form = null,
    extraction = null,
    capture = null,
    at = new Date().toISOString(),
  }) {
    if (capture !== null && !sameAsCaptured(photo, capture))
      throw new Error("The photo changed after it was taken");
    const id = await this.photos.put(photo);
    const sheet = {
      type: "sheet",
      unit,
      votes,
      form,
      extraction,
      capture,
      photo: {
        core: hex(this.photos.core.key),
        id,
        hash: hex(crypto.hash(photo)),
      },
      at,
    };
    await this._append(sheet);
    return sheet;
  }

  async _append(op) {
    if (!this.base.writable)
      throw new Error("This device has not been added as a writer yet");
    await this.base.append(op);
  }

  // --- reads ---------------------------------------------------------------

  async getMember(key) {
    return value(await this.view.get("members/" + hex(key)));
  }

  async listMembers() {
    return list(this.view, "members/");
  }

  async getRole(key = this.writerKey) {
    if (b4a.equals(toBuffer(key), this.key))
      return { role: "convener", party: null };
    return this.getMember(key);
  }

  async getUnit(unit) {
    return value(await this.view.get("units/" + unit));
  }

  async listUnits() {
    return list(this.view, "units/");
  }

  async getSheets(unit) {
    return list(this.view, `sheets/${unit}/`);
  }

  async listAllSheets() {
    return list(this.view, "sheets/");
  }

  async getTotals() {
    const totals = {};
    for await (const { key, value } of range(this.view, "totals/")) {
      totals[key.slice("totals/".length)] = value;
    }
    return totals;
  }

  // { closed: true, length } once the convener closed the polls
  async getPolls() {
    return value(await this.view.get("polls"));
  }

  async getElection() {
    return value(await this.view.get("election"));
  }

  async getSummary() {
    return value(await this.view.get("summary")) || emptySummary();
  }

  async listRejected() {
    return list(this.view, "rejected/");
  }

  // Fetches the photo from the agent's own core (over the network if needed)
  // and checks it is byte-for-byte the photo the sheet was signed with.
  async getPhoto(unit, agentKey, { timeout = 15000 } = {}) {
    const sheet = value(await this.view.get(`sheets/${unit}/${hex(agentKey)}`));
    if (!sheet) return null;

    // A short-lived session on the agent's core. Corestore already shares one
    // core per key between sessions, so nothing needs keeping open here.
    const own = sheet.photo.core === hex(this.photos.core.key);
    const blobs = own
      ? this.photos
      : new Hyperblobs(
          this.store.get({ key: b4a.from(sheet.photo.core, "hex") }),
        );
    try {
      const photo = await blobs.get(sheet.photo.id, { timeout });
      if (!photo || hex(crypto.hash(photo)) !== sheet.photo.hash) {
        throw new Error("Photo does not match the hash in the signed sheet");
      }
      return photo;
    } finally {
      if (!own) await blobs.close();
    }
  }

  // --- the shared view -----------------------------------------------------

  // The Hyperbee extension stays on (the default): a fresh phone's cold read
  // asks a peer that already has the view which blocks it will touch, and
  // fetches them in one wave, two or three round trips instead of nine to fifteen.
  _openView(viewStore) {
    return new Hyperbee(viewStore.get("view"), {
      keyEncoding: "utf-8",
      valueEncoding: "json",
    });
  }

  // Runs on every peer, in the same order, to build the same view.
  // It must only read and write `view`, and only through `host` touch the base.
  async _apply(nodes, view, host) {
    for (const node of nodes) {
      const op = node.value;
      if (op === null) continue;

      const from = hex(node.from.key);
      const author = await this._author(view, from);
      const reason =
        op.type === "add-member"
          ? await this._applyAddMember(op, author, view, host, from)
          : op.type === "sheet"
            ? await this._applySheet(op, author, view, from, node.length)
            : op.type === "election"
              ? await this._applyElection(op, author, view)
              : op.type === "close-polls"
                ? await this._applyClosePolls(author, view, node.length)
                : "unknown operation";

      if (reason) {
        await view.put(`rejected/${from}/${node.length}`, {
          type: op.type,
          reason,
        });
      }
    }
  }

  async _author(view, from) {
    if (from === hex(this.key)) return { role: "convener", party: null };
    return value(await view.get("members/" + from));
  }

  // Returns a reason string when the write is refused.
  async _applyAddMember(op, author, view, host, from) {
    if (!author || author.role === "agent")
      return "only the convener or a party desk can add members";
    if (!isKey(op.key)) return "bad writer key";
    if (typeof op.name !== "string" || !op.name || op.name.length > 80)
      return "bad name";

    let party = op.party;
    if (author.role === "desk") {
      if (op.role !== "agent") return "a desk can only add agents";
      if (party !== null && party !== author.party)
        return "a desk can only add agents for its own party";
      party = author.party;
    }
    if (op.role !== "desk" && op.role !== "agent") return "bad role";
    if (!isParty(party)) return "bad party";
    if (op.key === hex(this.key) || (await view.get("members/" + op.key)))
      return "already a member";

    // Desks index: their acks decide the final order, so no single party controls it.
    // Agents' phones only write; they may be offline for hours.
    await host.addWriter(b4a.from(op.key, "hex"), {
      indexer: op.role === "desk",
    });
    await view.put("members/" + op.key, {
      key: op.key,
      name: op.name,
      party,
      role: op.role,
      unit: op.role === "agent" && isUnit(op.unit) ? op.unit : null,
      addedBy: from,
    });
  }

  async _applyElection(op, author, view) {
    if (!author || author.role !== "convener")
      return "only the convener can name the election";
    if (typeof op.name !== "string" || !op.name || op.name.length > 80)
      return "bad election name";
    const convener =
      typeof op.convener === "string" ? op.convener.slice(0, 80) : "";
    await view.put("election", { name: op.name, convener });
  }

  async _applyClosePolls(author, view, length) {
    if (!author || author.role !== "convener")
      return "only the convener can close the polls";
    if (await view.get("polls")) return "polls already closed";
    // length: the convener's core length at this block, the election key's core
    await view.put("polls", { closed: true, length });
  }

  async _applySheet(op, author, view, from, length) {
    if (!author || author.role !== "agent")
      return "only party agents can submit sheets";
    if (!isUnit(op.unit)) return "bad polling unit code";
    if (!isVotes(op.votes)) return "bad vote figures";
    if (!isPhotoPointer(op.photo)) return "bad photo pointer";
    if (op.form != null && !isForm(op.form)) return "bad form figures";
    if (op.extraction != null && !isExtraction(op.extraction))
      return "bad extraction record";
    if (op.capture != null && !isCapture(op.capture))
      return "bad capture record";
    if (op.capture && op.capture.photo.hash !== op.photo.hash)
      return "capture record is for a different photo";

    await view.put(`sheets/${op.unit}/${from}`, {
      unit: op.unit,
      agent: from,
      name: author.name,
      party: author.party, // from the membership record, never from the sheet itself
      votes: op.votes,
      form: op.form ?? null,
      extraction: op.extraction ?? null,
      capture: op.capture ?? null,
      photo: op.photo,
      at: typeof op.at === "string" ? op.at.slice(0, 40) : null,
      length, // the agent's log length at this sheet; the signed block it came from
    });

    await this._judgeUnit(view, op.unit);
  }

  async _judgeUnit(view, unit) {
    const sheets = await list(view, `sheets/${unit}/`);
    const before = value(await view.get("units/" + unit));
    const after = judge(sheets);

    // Move the running totals by the difference between the old and new accepted figures.
    const delta = {};
    if (before && before.votes)
      for (const [p, n] of Object.entries(before.votes))
        delta[p] = (delta[p] || 0) - n;
    if (after.votes)
      for (const [p, n] of Object.entries(after.votes))
        delta[p] = (delta[p] || 0) + n;

    for (const party of Object.keys(delta).sort()) {
      if (delta[party] === 0) continue;
      const current = value(await view.get("totals/" + party)) || 0;
      await view.put("totals/" + party, current + delta[party]);
    }

    const summary = value(await view.get("summary")) || emptySummary();
    if (before) summary[before.status]--;
    else summary.units++;
    summary[after.status]++;
    await view.put("summary", summary);

    await view.put("units/" + unit, { unit, ...after, sheets: sheets.length });
  }
}

function emptySummary() {
  return { units: 0, corroborated: 0, disputed: 0, pending: 0 };
}

function isPhotoPointer(photo) {
  return (
    photo !== null &&
    typeof photo === "object" &&
    isKey(photo.core) &&
    isKey(photo.hash) &&
    photo.id !== null &&
    typeof photo.id === "object"
  );
}

function range(bee, prefix) {
  return bee.createReadStream({ gt: prefix, lt: prefix + END });
}

async function list(bee, prefix) {
  const out = [];
  for await (const { value } of range(bee, prefix)) out.push(value);
  return out;
}

function value(node) {
  return node ? node.value : null;
}

function hex(key) {
  return typeof key === "string" ? key : b4a.toString(key, "hex");
}

function toBuffer(key) {
  return typeof key === "string" ? b4a.from(key, "hex") : key;
}

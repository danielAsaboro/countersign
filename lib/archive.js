import Hyperdrive from "hyperdrive";
import crypto from "hypercore-crypto";
import b4a from "b4a";

// The public evidence archive: a Hyperdrive the convener's peer keeps in step
// with the signed log, for press and courts who will not run a full peer.
//
//   /results.json                    totals and the unit summary
//   /units/<UNIT>.json               status, claims and every signed sheet
//   /units/<UNIT>/<agentKey>.jpg     the photo each sheet was signed with
//
// Nothing in it is trusted on its own: every sheet names its agent and photo
// hash, so a reader can check any file against the Autobase. Readers open it
// sparse, so looking at one unit downloads that unit's blocks and nothing else.
export default class Archive {
  constructor(store, key = null) {
    // A namespace keeps the drive's named cores ("db", blobs) apart from the
    // election's own cores in the same Corestore.
    this.drive = new Hyperdrive(store.namespace("archive"), key);
    this._publishing = null;
    this._again = false;
  }

  ready() {
    return this.drive.ready();
  }

  close() {
    return this.drive.close();
  }

  get key() {
    return this.drive.key;
  }

  get discoveryKey() {
    return this.drive.discoveryKey;
  }

  // Bring the drive in line with the view. Calls made while one is running
  // fold into a single follow-up run.
  publish(app) {
    if (this._publishing) {
      this._again = true;
      return this._publishing;
    }
    this._publishing = this._publish(app).finally(() => {
      this._publishing = null;
      if (this._again) {
        this._again = false;
        return this.publish(app);
      }
    });
    return this._publishing;
  }

  async _publish(app) {
    await app.update();
    let written = 0;
    const units = await app.listUnits();

    for (const unit of units) {
      const sheets = await app.getSheets(unit.unit);
      written += await this._putIfChanged(
        `/units/${unit.unit}.json`,
        json({ ...unit, sheets }),
      );

      for (const sheet of sheets) {
        // Photos never change for a given hash, so the hash in the entry's
        // metadata says whether this one is already in the drive
        const path = `/units/${unit.unit}/${sheet.agent}.jpg`;
        const entry = await this.drive.entry(path);
        if (entry?.value.metadata?.hash === sheet.photo.hash) continue;
        const photo = await app
          .getPhoto(unit.unit, sheet.agent)
          .catch(() => null);
        if (!photo) continue; // not reachable yet; the next publish picks it up
        await this.drive.put(path, photo, {
          metadata: { hash: sheet.photo.hash },
        });
        written++;
      }
    }

    written += await this._putIfChanged(
      "/results.json",
      json({
        election: await app.getElection(),
        totals: await app.getTotals(),
        summary: await app.getSummary(),
        units: units.map((u) => ({ unit: u.unit, status: u.status })),
      }),
    );
    return written;
  }

  // Skips the write (and the new blob blocks) when the content is the same
  async _putIfChanged(path, buf) {
    const hash = b4a.toString(crypto.hash(buf), "hex");
    const entry = await this.drive.entry(path);
    if (entry?.value.metadata?.hash === hash) return 0;
    await this.drive.put(path, buf, { metadata: { hash } });
    return 1;
  }

  // --- reading, for anyone with the archive key ------------------------------

  // Pulls the newest index length from peers; blocks are still fetched lazily
  update() {
    return this.drive.update({ wait: true });
  }

  async results(opts) {
    return parse(await this.drive.get("/results.json", opts));
  }

  async unit(code, opts) {
    return parse(await this.drive.get(`/units/${code}.json`, opts));
  }

  // Checks the photo against the hash the agent signed, so the archive's
  // publisher cannot swap it
  async photo(code, agent, opts) {
    const sheet = (await this.unit(code, opts))?.sheets.find(
      (s) => s.agent === agent,
    );
    if (!sheet) return null;
    const photo = await this.drive.get(`/units/${code}/${agent}.jpg`, opts);
    if (
      !photo ||
      b4a.toString(crypto.hash(photo), "hex") !== sheet.photo.hash
    ) {
      throw new Error("Archived photo does not match the signed sheet");
    }
    return photo;
  }

  // How much of the drive this peer actually holds, to show reads are sparse
  async held() {
    const blobs = await this.drive.getBlobs();
    const count = (core) =>
      core.contiguousLength === core.length ? core.length : countHave(core);
    return {
      index: {
        have: await count(this.drive.core),
        length: this.drive.core.length,
      },
      blobs: blobs
        ? { have: await count(blobs.core), length: blobs.core.length }
        : { have: 0, length: 0 },
    };
  }
}

async function countHave(core) {
  let have = 0;
  for (let i = 0; i < core.length; i++) if (await core.has(i)) have++;
  return have;
}

function json(value) {
  return b4a.from(JSON.stringify(value, null, 2));
}

function parse(buf) {
  return buf ? JSON.parse(b4a.toString(buf)) : null;
}

import crypto from "hypercore-crypto";
import b4a from "b4a";

// What a photo carries besides its pixels, fixed at the shutter.
//
//   { photo: { hash, size },     what was taken (hash = hypercore-crypto's)
//     takenAt: ISO time,         the device clock: recorded, never trusted
//     anchor: { length, hash },  the election log at the shutter (below)
//     location: { lat, lon, accuracy } | null,  soft: GPS can be faked
//     attestation: null }        reserved for App Attest / Play Integrity
//
// The anchor is the trustworthy clock. The election key is the convener's own
// writer core: linear, append-only, every block signed. Its tree hash at
// length L commits to everything in it up to L. A photo whose capture record
// holds (L, treeHash(L)) was taken after the log reached L: nobody can write
// that hash down earlier, because it did not exist yet. Any peer holding the
// core recomputes treeHash(L) and compares (verifyAnchor). The convener
// appends "polls closed" to that core, so "after polls closed" is a plain
// length comparison.
//
// It proves "not before", never "not after": a device can always sit on a
// photo. The Hypercore entry that carries the sheet gives the other side,
// since its position in the sender's core and when peers first saw it are
// public.

export async function anchorOf(store, electionKey) {
  const core = store.get({ key: electionKey });
  try {
    await core.ready();
    const length = core.length;
    if (length === 0) return null;
    return { length, hash: b4a.toString(await core.treeHash(length), "hex") };
  } finally {
    await core.close();
  }
}

// "ok": the election log at that length has that hash. "bad": it does not, so
// the stamp was made up. "unknown": this peer cannot see that far yet.
export async function verifyAnchor(
  store,
  electionKey,
  anchor,
  { timeout = 5000 } = {},
) {
  if (!anchor) return "missing";
  const core = store.get({ key: electionKey });
  try {
    await core.ready();
    if (anchor.length > core.length) {
      await core.update({ wait: true }).catch(() => {});
      if (anchor.length > core.length) return "unknown";
    }
    // treeHash needs the block at length - 1; fetch it if it is not here yet
    if (!(await core.has(anchor.length - 1))) {
      const got = await core
        .get(anchor.length - 1, { timeout })
        .catch(() => null);
      if (got === null) return "unknown";
    }
    const hash = b4a.toString(await core.treeHash(anchor.length), "hex");
    return hash === anchor.hash ? "ok" : "bad";
  } finally {
    await core.close();
  }
}

export function makeCapture(
  photo,
  { anchor = null, location = null, takenAt = new Date().toISOString() } = {},
) {
  return {
    photo: {
      hash: b4a.toString(crypto.hash(photo), "hex"),
      size: photo.byteLength,
    },
    takenAt,
    anchor,
    location,
    attestation: null,
  };
}

// The bytes about to be signed are the bytes the shutter produced
export function sameAsCaptured(photo, capture) {
  return (
    capture !== null &&
    typeof capture === "object" &&
    capture.photo?.size === photo.byteLength &&
    capture.photo?.hash === b4a.toString(crypto.hash(photo), "hex")
  );
}

const HEX64 = /^[0-9a-f]{64}$/;

export function isCapture(c) {
  if (c === null || typeof c !== "object" || Array.isArray(c)) return false;
  if (
    !c.photo ||
    !HEX64.test(c.photo.hash) ||
    !Number.isSafeInteger(c.photo.size)
  )
    return false;
  if (typeof c.takenAt !== "string" || c.takenAt.length > 40) return false;
  if (
    c.anchor !== null &&
    !(
      c.anchor &&
      Number.isSafeInteger(c.anchor.length) &&
      c.anchor.length > 0 &&
      HEX64.test(c.anchor.hash)
    )
  )
    return false;
  if (c.location != null) {
    const { lat, lon, accuracy } = c.location;
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && accuracy >= 0))
      return false;
  }
  return c.attestation === null || c.attestation === undefined;
}

// Metres between two points, for "sheets of one unit taken far apart"
export function distance(a, b) {
  const R = 6371e3;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

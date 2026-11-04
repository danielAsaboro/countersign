// Pure rules for deciding what a polling unit's result is.
// No I/O here, so the same input always gives the same answer on every peer.
// Autobase needs that: apply() may be undone and replayed when new writes arrive.

// Sheets from at least this many different parties must agree before a unit counts.
export const QUORUM = 2;

const UNIT = /^[A-Z0-9-]{1,40}$/;
const PARTY = /^[A-Z0-9]{1,10}$/;
const HEX_KEY = /^[0-9a-f]{64}$/;
const MAX_VOTES = 10_000_000;

export function isUnit(unit) {
  return typeof unit === "string" && UNIT.test(unit);
}

export function isParty(party) {
  return typeof party === "string" && PARTY.test(party);
}

export function isKey(key) {
  return typeof key === "string" && HEX_KEY.test(key);
}

export function isVotes(votes) {
  if (votes === null || typeof votes !== "object" || Array.isArray(votes))
    return false;
  const entries = Object.entries(votes);
  if (entries.length === 0 || entries.length > 30) return false;
  return entries.every(
    ([party, n]) =>
      isParty(party) && Number.isSafeInteger(n) && n >= 0 && n <= MAX_VOTES,
  );
}

// The rest of Form EC8A: voters on the register, accredited voters, ballot
// papers issued, unused, spoiled, rejected and used, and total valid votes
export const FORM_FIELDS = [
  "registered",
  "accredited",
  "issued",
  "unused",
  "spoiled",
  "rejected",
  "valid",
  "used",
];

export function isForm(form) {
  if (form === null || typeof form !== "object" || Array.isArray(form))
    return false;
  const keys = Object.keys(form);
  return (
    keys.length > 0 &&
    keys.every(
      (k) =>
        FORM_FIELDS.includes(k) &&
        Number.isSafeInteger(form[k]) &&
        form[k] >= 0 &&
        form[k] <= MAX_VOTES,
    )
  );
}

// How the figures were read off the paper. "typed" by a person today; later
// "qr" (INEC's code on the sheet) or "model" (an image model), each with how
// sure it was, so collation can tell machine-read figures apart
export const EXTRACTION_METHODS = ["typed", "qr", "model"];

export function isExtraction(x) {
  if (x === null || typeof x !== "object") return false;
  if (!EXTRACTION_METHODS.includes(x.method)) return false;
  if (
    "confidence" in x &&
    !(
      typeof x.confidence === "number" &&
      x.confidence >= 0 &&
      x.confidence <= 1
    )
  )
    return false;
  if ("model" in x && !(typeof x.model === "string" && x.model.length <= 80))
    return false;
  return Object.keys(x).every((k) =>
    ["method", "confidence", "model"].includes(k),
  );
}

// Two sheets agree when they carry the same numbers, whatever order the parties were typed in.
export function canonical(votes) {
  return JSON.stringify(
    Object.keys(votes)
      .sort()
      .map((p) => [p, votes[p]]),
  );
}

// sheets: [{ party, votes }], one per agent (an agent's latest sheet replaces its earlier one).
// Agents of the same party agreeing count once; the point is that rivals agree.
//
// Laid out as flat arrays rather than maps of strings: every party name is
// interned to a column once, each sheet's figures become one row of a single
// Int32Array (missing party = -1), and which parties signed a claim is a bitset.
// Two sheets agree when their rows are equal, so no figures are stringified.
export function judge(sheets, quorum = QUORUM) {
  // Columns: every party that appears in any figures, sorted so claims come
  // out the same on every peer whatever order the parties were typed in
  const columns = [];
  for (const { votes } of sheets) {
    for (const p in votes) if (!columns.includes(p)) columns.push(p);
  }
  columns.sort();
  const width = columns.length;

  // Signers: one bit per distinct signing party
  const signers = [];
  for (const { party } of sheets)
    if (!signers.includes(party)) signers.push(party);
  signers.sort();
  const words = (signers.length + 31) >>> 5;

  const rows = new Int32Array(sheets.length * width).fill(-1);
  for (let i = 0; i < sheets.length; i++) {
    const votes = sheets[i].votes;
    for (const p in votes) rows[i * width + columns.indexOf(p)] = votes[p];
  }

  // Claims: the first row of each distinct set of figures, and its signer bits
  const claimRow = [];
  const bits = [];
  for (let i = 0; i < sheets.length; i++) {
    let c = 0;
    while (
      c < claimRow.length &&
      !sameRow(rows, claimRow[c] * width, i * width, width)
    )
      c++;
    if (c === claimRow.length) {
      claimRow.push(i);
      bits.push(new Uint32Array(words));
    }
    const b = signers.indexOf(sheets[i].party);
    bits[c][b >>> 5] |= 1 << (b & 31);
  }

  const counts = bits.map(popcount);
  const order = claimRow.map((_, c) => c);
  // Ties keep the original string order exactly, so every peer (and every
  // version of this code) builds the same view; ties are rare, so the strings
  // are only built then
  order.sort(
    (a, b) =>
      counts[b] - counts[a] ||
      (canonical(sheets[claimRow[a]].votes) <
      canonical(sheets[claimRow[b]].votes)
        ? -1
        : 1),
  );

  const claims = order.map((c) => ({
    votes: sheets[claimRow[c]].votes,
    parties: signers.filter((_, b) => bits[c][b >>> 5] & (1 << (b & 31))),
  }));
  const [top, next] = claims;

  if (
    top.parties.length >= quorum &&
    (!next || next.parties.length < top.parties.length)
  ) {
    return { status: "corroborated", votes: top.votes, claims };
  }

  return {
    status: claims.length > 1 ? "disputed" : "pending",
    votes: null,
    claims,
  };
}

function sameRow(rows, a, b, width) {
  for (let i = 0; i < width; i++) if (rows[a + i] !== rows[b + i]) return false;
  return true;
}

function popcount(words) {
  let n = 0;
  for (let w of words) {
    w -= (w >>> 1) & 0x55555555;
    w = (w & 0x33333333) + ((w >>> 2) & 0x33333333);
    n += (((w + (w >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }
  return n;
}

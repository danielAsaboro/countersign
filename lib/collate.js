// Collation and checks, from every sheet anyone has submitted.
//
// Pure functions over plain data: the same submissions give the same answer on
// every peer, so any phone can collate the whole country by itself.
//
// Input: submissions, one per source per unit (a source's newest sheet wins):
//   { unit: "24-01-05-012", source: "agent" | "citizen", who: <key>,
//     party: "LP" (agents only), photo: <sha hash>, votes: { APC: 120, ... },
//     form: { registered, accredited, issued, unused, spoiled, rejected,
//             valid, used } (all optional), extraction: { method, ... } }
//
// Layout: one row per polling unit, as a structure of arrays sorted by packed
// unit code (lib/geo.js). Party figures are one Int32Array matrix (unit x
// party). Flags are bits. Because codes sort in hierarchy order, any ward, LGA
// or state is a contiguous range of rows, so rolling up is a sum over a slice.
import { distance } from "./capture.js";
import {
  parseUnit,
  formatUnit,
  parent,
  span,
  lowerBound,
  LEVELS,
} from "./geo.js";

// How much one independent source counts toward a set of figures. A party
// agent's sheet is the strong signal: rival parties have every reason to
// disagree. A citizen counts once per distinct photo, so the same picture
// reposted from many keys is one source.
export const WEIGHT = { party: 3, photo: 1 };

export const FORM = [
  "registered",
  "accredited",
  "issued",
  "unused",
  "spoiled",
  "rejected",
  "valid",
  "used",
];
const F = Object.fromEntries(FORM.map((k, i) => [k, i]));
const NONE = -1;

// Per-unit flags, one bit each
export const FLAGS = {
  overAccredited: 1 << 0, // more accredited voters than registered
  overVoted: 1 << 1, // valid + rejected ballots exceed accredited voters
  sumMismatch: 1 << 2, // party votes do not add up to total valid votes
  unreconciled: 1 << 3, // used != valid + rejected + spoiled
  turnoutOutlier: 1 << 4, // turnout far from its LGA's (robust z > 3.5)
  turnoutExtreme: 1 << 5, // turnout above 95%
  landslide: 1 << 6, // one party with 95%+ of 50+ valid votes
  contested: 1 << 7, // sources disagree on the figures
  formMismatch: 1 << 8, // sheets agree on the votes but not on the other EC8A numbers
  badStamp: 1 << 9, // a capture stamp names an election-log state that never existed
  beforeClose: 1 << 10, // a photo was taken before the convener closed the polls
  photoReused: 1 << 11, // the same photo was sent for another polling unit too
  locationSpread: 1 << 12, // sheets for this unit were taken more than 2 km apart
  irevMismatch: 1 << 13, // the counted figures differ from INEC's IReV upload
};

export const STATUS = ["single", "corroborated", "countersigned", "contested"];

export function collate(submissions) {
  // Columns: every party named anywhere, sorted
  const parties = [];
  for (const s of submissions)
    for (const p in s.votes) if (!parties.includes(p)) parties.push(p);
  parties.sort();
  const P = parties.length;
  const W = P + FORM.length; // one row of numbers per sheet: parties, then the form

  // Submissions with a valid code, ordered by unit
  // Figures read off INEC's own IReV upload are a reference, not a source:
  // they are compared with what the sheets say, never counted toward it
  const subs = [];
  const irev = [];
  for (const s of submissions) {
    const code = parseUnit(s.unit);
    if (code === -1) continue;
    if (s.origin === "irev") irev.push({ code, s });
    else subs.push({ code, s });
  }
  subs.sort((a, b) => a.code - b.code);

  // Every sheet's numbers as one row of a flat matrix
  const rows = new Int32Array(subs.length * W).fill(NONE);
  for (let i = 0; i < subs.length; i++) {
    const { votes, form } = subs[i].s;
    for (const p in votes) rows[i * W + parties.indexOf(p)] = votes[p];
    if (form)
      for (const k in form)
        if (k in F && Number.isSafeInteger(form[k]))
          rows[i * W + P + F[k]] = form[k];
  }

  // Units: one per run of equal codes
  const starts = [];
  for (let i = 0; i < subs.length; i++)
    if (i === 0 || subs[i].code !== subs[i - 1].code) starts.push(i);
  const N = starts.length;
  const out = {
    parties,
    codes: new Uint32Array(N),
    figures: new Int32Array(N * W).fill(NONE), // the chosen sheet's numbers
    counted: new Uint8Array(N), // 1 if the unit has figures that count
    confidence: new Float32Array(N),
    status: new Uint8Array(N), // index into STATUS
    sources: new Uint16Array(N), // sheets received
    flags: new Uint16Array(N),
    claims: new Array(N), // per unit: [{ row, support, parties, photos, sources }]
    width: W,
  };

  for (let u = 0; u < N; u++) {
    const lo = starts[u];
    const hi = u + 1 < N ? starts[u + 1] : subs.length;
    out.codes[u] = subs[lo].code;
    out.sources[u] = hi - lo;

    // Group sheets by their party votes; each group tracks its distinct
    // parties and photos. The other EC8A numbers are optional, so leaving
    // them blank must not split a claim: they are settled within it below.
    const claims = [];
    for (let i = lo; i < hi; i++) {
      let c = 0;
      while (c < claims.length && !same(rows, claims[c].row * W, i * W, P)) c++;
      if (c === claims.length)
        claims.push({
          row: i,
          parties: [],
          photos: [],
          sources: 0,
          members: [],
        });
      const { s } = subs[i];
      const claim = claims[c];
      claim.sources++;
      claim.members.push(i);
      if (s.evidence?.afterClose === false) out.flags[u] |= FLAGS.beforeClose;
      // A made-up stamp means a tampered app: listed, but given no weight
      if (s.evidence?.anchor === "bad") {
        out.flags[u] |= FLAGS.badStamp;
        continue;
      }
      if (s.source === "agent" && s.party && !claim.parties.includes(s.party))
        claim.parties.push(s.party);
      if (s.source === "citizen" && s.photo && !claim.photos.includes(s.photo))
        claim.photos.push(s.photo);
    }
    for (const c of claims) {
      c.parties.sort();
      c.support =
        WEIGHT.party * c.parties.length + WEIGHT.photo * c.photos.length;
    }
    claims.sort((a, b) => b.support - a.support || a.row - b.row);
    out.claims[u] = claims;

    const top = claims[0];
    const rival = claims[1] ? claims[1].support : 0;
    const s = top.support;
    // Share of the weight behind the top figures, times how much weight there is
    out.confidence[u] = s === 0 ? 0 : (s / (s + rival)) * (1 - Math.pow(2, -s));

    if (rival > 0) out.status[u] = 3;
    else if (top.parties.length >= 2) out.status[u] = 2;
    else if (top.parties.length + top.photos.length >= 2) out.status[u] = 1;
    else out.status[u] = 0;

    if (s > rival) {
      out.counted[u] = 1;
      out.figures.set(rows.subarray(top.row * W, top.row * W + P), u * W);
      // Each EC8A field: the value most of the agreeing sheets give
      for (let k = 0; k < FORM.length; k++) {
        const { value, split } = consensus(rows, top.members, W, P + k);
        out.figures[u * W + P + k] = value;
        if (split) out.flags[u] |= FLAGS.formMismatch;
      }
    }
    if (rival > 0) out.flags[u] |= FLAGS.contested;
    out.flags[u] |= sheetFlags(out.figures, u * W, P);
    if (spread(subs, lo, hi) > 2000) out.flags[u] |= FLAGS.locationSpread;
  }

  markReusedPhotos(out, subs, starts);
  compareIrev(out, irev, parties);
  markTurnoutOutliers(out);
  return out;
}

// The widest distance between any two sheets of one unit that recorded where
// they were taken, in metres
function spread(subs, lo, hi) {
  let far = 0;
  for (let i = lo; i < hi; i++) {
    const a = subs[i].s.capture?.location;
    if (!a) continue;
    for (let j = i + 1; j < hi; j++) {
      const b = subs[j].s.capture?.location;
      if (b) far = Math.max(far, distance(a, b));
    }
  }
  return far;
}

// The same photo hash under two different units: one picture of one sheet
// passed off as another unit's. Sorted pairs, no lookup table.
function markReusedPhotos(out, subs, starts) {
  const pairs = [];
  for (let u = 0; u < starts.length; u++) {
    const hi = u + 1 < starts.length ? starts[u + 1] : subs.length;
    for (let i = starts[u]; i < hi; i++)
      if (subs[i].s.photo) pairs.push([subs[i].s.photo, u]);
  }
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]));
  for (let i = 0; i < pairs.length;) {
    let j = i;
    while (j < pairs.length && pairs[j][0] === pairs[i][0]) j++;
    if (pairs[j - 1][1] !== pairs[i][1])
      for (let k = i; k < j; k++) out.flags[pairs[k][1]] |= FLAGS.photoReused;
    i = j;
  }
}

// Flags units whose counted party votes differ from IReV's
function compareIrev(out, irev, parties) {
  const W = out.width;
  for (const { code, s } of irev) {
    const u = lowerBound(out.codes, code);
    if (out.codes[u] !== code || !out.counted[u]) continue;
    const differs = parties.some((p, i) => {
      const ours = out.figures[u * W + i];
      const theirs = s.votes[p] ?? NONE;
      return (
        ours !== theirs &&
        !(ours === NONE && theirs === 0) &&
        !(theirs === NONE && ours === 0)
      );
    });
    if (differs) out.flags[u] |= FLAGS.irevMismatch;
  }
}

// The value most rows give in one column, ignoring blanks; ties go to the
// smaller value so every peer picks the same. split: rows gave different values
function consensus(rows, members, W, col) {
  const values = [];
  for (const i of members) {
    const v = rows[i * W + col];
    if (v !== NONE) values.push(v);
  }
  if (values.length === 0) return { value: NONE, split: false };
  values.sort((a, b) => a - b);
  let best = values[0];
  let bestRun = 0;
  for (let i = 0; i < values.length;) {
    let j = i;
    while (j < values.length && values[j] === values[i]) j++;
    if (j - i > bestRun) {
      best = values[i];
      bestRun = j - i;
    }
    i = j;
  }
  return { value: best, split: values[0] !== values[values.length - 1] };
}

function same(rows, a, b, w) {
  for (let i = 0; i < w; i++) if (rows[a + i] !== rows[b + i]) return false;
  return true;
}

// Checks one sheet's own arithmetic
function sheetFlags(m, at, P) {
  const f = (k) => m[at + P + F[k]];
  let flags = 0;
  let sum = 0;
  let top = 0;
  let any = false;
  for (let p = 0; p < P; p++) {
    const v = m[at + p];
    if (v === NONE) continue;
    any = true;
    sum += v;
    if (v > top) top = v;
  }
  const registered = f("registered");
  const accredited = f("accredited");
  const valid = f("valid");
  const rejected = f("rejected");
  const spoiled = f("spoiled");
  const used = f("used");

  if (registered !== NONE && accredited !== NONE && accredited > registered)
    flags |= FLAGS.overAccredited;
  if (
    accredited !== NONE &&
    valid !== NONE &&
    valid + Math.max(rejected, 0) > accredited
  )
    flags |= FLAGS.overVoted;
  if (any && valid !== NONE && sum !== valid) flags |= FLAGS.sumMismatch;
  if (
    used !== NONE &&
    valid !== NONE &&
    rejected !== NONE &&
    spoiled !== NONE &&
    used !== valid + rejected + spoiled
  )
    flags |= FLAGS.unreconciled;
  if (registered > 0 && accredited !== NONE && accredited / registered > 0.95)
    flags |= FLAGS.turnoutExtreme;
  if (any && sum >= 50 && top / sum >= 0.95) flags |= FLAGS.landslide;
  return flags;
}

// Turnout far from the rest of its LGA, by median and median absolute
// deviation (a robust z-score: one stuffed unit cannot hide by moving the mean)
function markTurnoutOutliers(out) {
  const P = out.parties.length;
  const W = out.width;
  const N = out.codes.length;
  const turnout = new Float64Array(N).fill(NaN);
  for (let u = 0; u < N; u++) {
    if (!out.counted[u]) continue;
    const reg = out.figures[u * W + P + F.registered];
    const acc = out.figures[u * W + P + F.accredited];
    if (reg > 0 && acc >= 0) turnout[u] = acc / reg;
  }
  for (let lo = 0; lo < N;) {
    const [, end] = span(out.codes[lo], "lga");
    const hi = lowerBound(out.codes, end, lo);
    const t = [];
    for (let u = lo; u < hi; u++)
      if (!Number.isNaN(turnout[u])) t.push(turnout[u]);
    if (t.length >= 5) {
      const med = median(t);
      const mad = median(t.map((x) => Math.abs(x - med))) || 1e-9;
      for (let u = lo; u < hi; u++) {
        if (
          !Number.isNaN(turnout[u]) &&
          Math.abs((0.6745 * (turnout[u] - med)) / mad) > 3.5
        ) {
          out.flags[u] |= FLAGS.turnoutOutlier;
        }
      }
    }
    lo = hi;
  }
}

function median(xs) {
  const s = Float64Array.from(xs).sort();
  const m = s.length >>> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// --- rolling up -------------------------------------------------------------

// One area's numbers: national, a state, an LGA or a ward, by any code inside it
export function rollup(c, code, level, gazetteer = null) {
  const P = c.parties.length;
  const W = c.width;
  let lo = 0;
  let hi = c.codes.length;
  if (level !== "national") {
    const [a, b] = span(code, level);
    lo = lowerBound(c.codes, a);
    hi = lowerBound(c.codes, b, lo);
  }

  const votes = new Float64Array(P);
  const form = new Float64Array(FORM.length);
  const formUnits = new Uint32Array(FORM.length); // units that reported each field
  const status = new Uint32Array(STATUS.length);
  const flags = {};
  for (const k in FLAGS) flags[k] = 0;
  let counted = 0;
  let weighted = 0;
  let weight = 0;
  const lastDigits = new Uint32Array(10);

  for (let u = lo; u < hi; u++) {
    status[c.status[u]]++;
    for (const k in FLAGS) if (c.flags[u] & FLAGS[k]) flags[k]++;
    if (!c.counted[u]) continue;
    counted++;
    let valid = 0;
    for (let p = 0; p < P; p++) {
      const v = c.figures[u * W + p];
      if (v === NONE) continue;
      votes[p] += v;
      valid += v;
      if (v >= 10) lastDigits[v % 10]++;
    }
    for (let k = 0; k < FORM.length; k++) {
      const v = c.figures[u * W + P + k];
      if (v !== NONE) {
        form[k] += v;
        formUnits[k]++;
      }
    }
    // Confidence weighted by the votes riding on it
    weighted += c.confidence[u] * Math.max(valid, 1);
    weight += Math.max(valid, 1);
  }

  const reported = hi - lo;
  const expected = gazetteer ? gazetteer.count(code, level) : null;
  const totalValid = votes.reduce((a, b) => a + b, 0);
  const registered = form[F.registered];
  const accredited = form[F.accredited];

  return {
    level,
    code: level === "national" ? 0 : parent(code, level),
    name: gazetteer ? gazetteer.name(code, level) : null,
    units: { reported, counted, expected },
    coverage: expected ? reported / expected : null,
    status: Object.fromEntries(STATUS.map((s, i) => [s, status[i]])),
    confidence: weight ? weighted / weight : 0,
    votes: Object.fromEntries(
      c.parties
        .map((p, i) => [p, votes[i]])
        .filter(([, v]) => v > 0)
        .sort((a, b) => b[1] - a[1]),
    ),
    validVotes: totalValid,
    registered: formUnits[F.registered] ? registered : null,
    accredited: formUnits[F.accredited] ? accredited : null,
    // Turnout only over units that reported both numbers
    turnout:
      formUnits[F.registered] && formUnits[F.accredited] && registered > 0
        ? accredited / registered
        : null,
    flags,
    lastDigit: lastDigitTest(lastDigits),
  };
}

// The areas one level down, from both the gazetteer and the data: a unit INEC
// created after the gazetteer still shows up under its ward
export function children(c, code, level, gazetteer = null) {
  const next = LEVELS[LEVELS.indexOf(level) + 1];
  const fromData = [];
  let lo = 0;
  let hi = c.codes.length;
  if (level !== "national") {
    const [a, b] = span(code, level);
    lo = lowerBound(c.codes, a);
    hi = lowerBound(c.codes, b, lo);
  }
  for (let u = lo; u < hi; u++) {
    const p = parent(c.codes[u], next);
    if (fromData[fromData.length - 1] !== p) fromData.push(p);
  }
  const fromGaz = gazetteer ? gazetteer.children(code, level) : [];
  // Merge two sorted lists without duplicates
  const all = [];
  for (let i = 0, j = 0; i < fromData.length || j < fromGaz.length;) {
    const a = i < fromData.length ? fromData[i] : Infinity;
    const b = j < fromGaz.length ? fromGaz[j] : Infinity;
    const v = Math.min(a, b);
    if (a === v) i++;
    if (b === v) j++;
    all.push(v);
  }
  return all.map((child) => rollup(c, child, next, gazetteer));
}

// One unit in full: its chosen figures and every competing claim
export function unitDetail(c, unitText) {
  const code = parseUnit(unitText);
  const u = lowerBound(c.codes, code);
  if (c.codes[u] !== code) return null;
  const P = c.parties.length;
  const W = c.width;
  const read = (m, at) => ({
    votes: Object.fromEntries(
      c.parties.map((p, i) => [p, m[at + i]]).filter(([, v]) => v !== NONE),
    ),
    form: Object.fromEntries(
      FORM.map((k, i) => [k, m[at + P + i]]).filter(([, v]) => v !== NONE),
    ),
  });
  return {
    unit: formatUnit(code),
    status: STATUS[c.status[u]],
    confidence: c.confidence[u],
    sources: c.sources[u],
    counted: !!c.counted[u],
    flags: Object.keys(FLAGS).filter((k) => c.flags[u] & FLAGS[k]),
    ...(c.counted[u] ? read(c.figures, u * W) : { votes: null, form: null }),
    claims: c.claims[u].map((cl) => ({
      support: cl.support,
      parties: cl.parties,
      photos: cl.photos.length,
      sources: cl.sources,
    })),
  };
}

// Last digits of vote counts of 10 or more should be close to uniform; people
// inventing numbers favour some digits (Beber & Scacco). Chi-square with 9
// degrees of freedom; 21.67 is the 1% critical value. With hundreds of
// thousands of counts, any slight natural lean (bounded counts favour low
// digits a little) is "significant", so an area is only suspicious when the
// lean is also large: Cramer's V above 0.05. Needs 50 counts to say anything.
function lastDigitTest(counts) {
  let n = 0;
  for (const x of counts) n += x;
  if (n < 50) return { n, chi2: null, effect: null, suspicious: false };
  const e = n / 10;
  let chi2 = 0;
  for (const x of counts) chi2 += ((x - e) * (x - e)) / e;
  const effect = Math.sqrt(chi2 / (n * 9));
  return { n, chi2, effect, suspicious: chi2 > 21.67 && effect > 0.05 };
}

// Nigeria's electoral geography as INEC codes it.
//
// A polling unit code is State / LGA / Ward / Unit, e.g. 24/01/05/012 on a
// voter's card. Results are collated up the same chain: polling unit (Form
// EC8A) -> ward (EC8B) -> LGA (EC8C) -> state (EC8D) -> national (EC8E).
//
// Here a code is one integer, SS LL WW PPP in decimal, so 24/01/05/012 is
// 240105012. A parent is the code rounded down (the ward of 240105012 is
// 240105000), and codes sort in hierarchy order, so in any sorted array of
// codes every ward, LGA and state is one contiguous range. Collation needs no
// lookups by name and no maps: only integer division and binary search.
//
// In the shared log a unit is written as text, "24-01-05-012".

export const LEVELS = ["national", "state", "lga", "ward", "unit"];
const DIV = { national: 1e9, state: 1e7, lga: 1e5, ward: 1e3, unit: 1 };

export function pack(ss, ll = 0, ww = 0, ppp = 0) {
  return ((ss * 100 + ll) * 100 + ww) * 1000 + ppp;
}

export function unpack(code) {
  return [
    Math.floor(code / 1e7),
    Math.floor(code / 1e5) % 100,
    Math.floor(code / 1e3) % 100,
    code % 1000,
  ];
}

// "24-01-05-012", "24/01/05/012", "24/1/5/12" -> 240105012; anything else -> -1
const TEXT = /^(\d{1,2})[-/](\d{1,2})[-/](\d{1,2})[-/](\d{1,3})$/;
export function parseUnit(text) {
  const m = typeof text === "string" ? TEXT.exec(text.trim()) : null;
  if (!m) return -1;
  const [ss, ll, ww, ppp] = m.slice(1).map(Number);
  if (ss < 1 || ss > 37 || ll < 1 || ww < 1 || ppp < 1) return -1;
  return pack(ss, ll, ww, ppp);
}

export function formatUnit(code) {
  const [ss, ll, ww, ppp] = unpack(code);
  return `${pad(ss, 2)}-${pad(ll, 2)}-${pad(ww, 2)}-${pad(ppp, 3)}`;
}

export function formatCode(code, level) {
  const parts = unpack(code).map((n, i) => pad(n, i === 3 ? 3 : 2));
  const depth = LEVELS.indexOf(level);
  return depth <= 0 ? "NG" : parts.slice(0, depth).join("/");
}

export function parent(code, level) {
  return Math.floor(code / DIV[level]) * DIV[level];
}

// The range of codes [lo, hi) inside one area
export function span(code, level) {
  const lo = parent(code, level);
  return [lo, lo + DIV[level]];
}

// First index in a sorted array whose code is >= target
export function lowerBound(codes, target, lo = 0, hi = codes.length) {
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (codes[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// Names for codes, from a gazetteer shaped { state, lga, ward, unit } of
// { codes: sorted[], names: [] }. Unknown codes return null: a unit INEC added
// after the gazetteer was built still collates by its code.
export class Gazetteer {
  constructor(data) {
    this.levels = {};
    for (const level of ["state", "lga", "ward", "unit"]) {
      const { codes, names } = data[level];
      this.levels[level] = { codes: Uint32Array.from(codes), names };
    }
    this.source = data.source || null;
  }

  name(code, level) {
    if (level === "national") return "Nigeria";
    const { codes, names } = this.levels[level];
    const key = parent(code, level);
    const i = lowerBound(codes, key);
    return codes[i] === key ? names[i] : null;
  }

  // How many units INEC delimited in an area: the denominator for coverage
  count(code, level, of = "unit") {
    const { codes } = this.levels[of];
    if (level === "national") return codes.length;
    const [lo, hi] = span(code, level);
    return lowerBound(codes, hi) - lowerBound(codes, lo);
  }

  // The areas one level down, as codes
  children(code, level) {
    const next = LEVELS[LEVELS.indexOf(level) + 1];
    const { codes } = this.levels[next];
    if (level === "national") return Array.from(codes);
    const [lo, hi] = span(code, level);
    return Array.from(
      codes.subarray(lowerBound(codes, lo), lowerBound(codes, hi)),
    );
  }

  // Text search for the unit picker: units whose name or code contains q
  search(q, limit = 20) {
    const needle = q.trim().toLowerCase();
    const { codes, names } = this.levels.unit;
    const out = [];
    for (let i = 0; i < names.length && out.length < limit; i++) {
      if (
        names[i].toLowerCase().includes(needle) ||
        formatUnit(codes[i]).includes(needle)
      ) {
        out.push({
          code: codes[i],
          unit: formatUnit(codes[i]),
          name: names[i],
        });
      }
    }
    return out;
  }
}

function pad(n, width) {
  return String(n).padStart(width, "0");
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

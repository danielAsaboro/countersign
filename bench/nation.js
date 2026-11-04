// Collating a whole national election on one device: every polling unit in
// the gazetteer, 2-3 sheets each, some conflicting. node bench/nation.js
import fs from "node:fs";
import { collate, rollup, children } from "../lib/collate.js";
import { Gazetteer, formatUnit } from "../lib/geo.js";

const gaz = new Gazetteer(
  JSON.parse(
    fs.readFileSync(new URL("../gazetteer/nigeria.json", import.meta.url)),
  ),
);
const rand = prng(1);

const subs = [];
for (const code of gaz.levels.unit.codes) {
  const unit = formatUnit(code);
  const registered = 300 + rand(900);
  const accredited = Math.floor(registered * (0.2 + rand(40) / 100));
  const votes = { APC: rand((accredited / 2) | 0), LP: 0, PDP: 0, NNPP: 0 };
  votes.LP = rand((Math.max(1, accredited - votes.APC) / 1.5) | 0);
  votes.PDP = rand(Math.max(1, accredited - votes.APC - votes.LP) | 0);
  const valid = votes.APC + votes.LP + votes.PDP;
  const form = { registered, accredited, valid, rejected: rand(10) };
  const sheets = 2 + rand(2);
  for (let k = 0; k < sheets; k++) {
    const forged = rand(50) === 0; // 2% of sheets push other numbers
    subs.push({
      unit,
      source: rand(4) ? "citizen" : "agent",
      party: ["APC", "LP", "PDP"][k % 3],
      who: `${code}-${k}`,
      photo: `${code}-${k}`,
      votes: forged ? { ...votes, APC: votes.APC + 200 } : votes,
      form: forged ? { ...form, valid: valid + 200 } : form,
    });
  }
}

const t0 = performance.now();
const c = collate(subs);
const t1 = performance.now();
const nation = rollup(c, 0, "national", gaz);
const t2 = performance.now();
const states = children(c, 0, "national", gaz);
const t3 = performance.now();

console.log(
  `${subs.length.toLocaleString()} sheets for ${c.codes.length.toLocaleString()} units`,
);
console.log(`collate                ${(t1 - t0).toFixed(0)} ms`);
console.log(`national rollup        ${(t2 - t1).toFixed(1)} ms`);
console.log(`37 state rollups       ${(t3 - t2).toFixed(1)} ms`);
console.log(
  "national:",
  JSON.stringify({
    coverage: nation.coverage,
    confidence: +nation.confidence.toFixed(3),
    status: nation.status,
    turnout: +nation.turnout.toFixed(3),
    flags: nation.flags,
    lastDigit: nation.lastDigit,
  }),
);
console.log(
  "heap used",
  (process.memoryUsage().heapUsed / 1e6).toFixed(0),
  "MB",
);

// mulberry32: a small PRNG whose low digits are uniform (a 32-bit LCG's are not)
function prng(seed) {
  return (n) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

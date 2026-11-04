// Builds gazetteer/nigeria.json from allnigeria.json
// (github.com/aligorithm/allnigeria-api, MIT): every state, LGA, ward and
// polling unit with its INEC code.
//
//   node scripts/build-gazetteer.mjs <path to allnigeria.json>
//
// The output is a structure of arrays per level, sorted by code, so lookups are
// binary searches over one flat array and a level's children are a contiguous
// range. Codes are packed integers (see lib/geo.js): SS LL WW PPP.
import fs from "node:fs";
import { pack } from "../lib/geo.js";

const src = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const levels = {
  state: new Map(),
  lga: new Map(),
  ward: new Map(),
  unit: new Map(),
};
const CODE = /\(PU:\s*(\d{1,2})\/(\d{1,2})\/(\d{1,2})\/(\d{1,3})\)/;
let skipped = 0;

const tidy = (s) => s.replace(/\s+/g, " ").trim();

for (const state of src) {
  for (const lga of state.lgas) {
    for (const ward of lga.wards) {
      for (const unit of ward.units) {
        const m = CODE.exec(unit.name);
        if (!m) {
          skipped++;
          continue;
        }
        const [ss, ll, ww, ppp] = m.slice(1).map(Number);
        levels.state.set(pack(ss), tidy(state.name));
        levels.lga.set(pack(ss, ll), tidy(lga.name));
        levels.ward.set(pack(ss, ll, ww), tidy(ward.name));
        levels.unit.set(
          pack(ss, ll, ww, ppp),
          tidy(unit.name.replace(CODE, "").replace(/^\([^)]*\)\s*/, "")),
        );
      }
    }
  }
}

const out = {
  source:
    "github.com/aligorithm/allnigeria-api (MIT), INEC pre-2021 delimitation",
};
for (const [level, map] of Object.entries(levels)) {
  const codes = [...map.keys()].sort((a, b) => a - b);
  out[level] = { codes, names: codes.map((c) => map.get(c)) };
  console.log(level.padEnd(6), codes.length);
}
console.log("units without a code:", skipped);
fs.writeFileSync(
  new URL("../gazetteer/nigeria.json", import.meta.url),
  JSON.stringify(out),
);

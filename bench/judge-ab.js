// judge() before vs after, interleaved in one process so load hits both equally
import { judge as before } from "./tally-before.js";
import { judge as after } from "../lib/tally.js";

const P = ["APC", "LP", "PDP", "NNPP", "ADC", "APGA", "SDP", "YPP"];
const A = Object.fromEntries(P.map((p, i) => [p, 100 + i]));
const B = { ...A, APC: 999 };
const cases = {
  "2 sheets, agree": [
    { party: "LP", votes: A },
    { party: "PDP", votes: { ...A } },
  ],
  "6 sheets, 2 claims": [
    { party: "LP", votes: A },
    { party: "PDP", votes: { ...A } },
    { party: "ADC", votes: { ...A } },
    { party: "APC", votes: B },
    { party: "APC", votes: { ...B } },
    { party: "NNPP", votes: { ...A } },
  ],
};
let sink = 0;
const run = (fn, s, n) => {
  const t = process.hrtime.bigint();
  for (let i = 0; i < n; i++) sink += fn(s).claims.length;
  return Number(process.hrtime.bigint() - t) / n; // ns/op
};
for (const [name, s] of Object.entries(cases)) {
  run(before, s, 50000);
  run(after, s, 50000);
  const b = [],
    a = [];
  for (let r = 0; r < 7; r++) {
    b.push(run(before, s, 100000));
    a.push(run(after, s, 100000));
  }
  const med = (x) => x.sort((p, q) => p - q)[3] / 1000;
  console.log(
    `${name.padEnd(20)} before ${med(b).toFixed(2)} µs   after ${med(a).toFixed(2)} µs   ${(med(b) / med(a)).toFixed(2)}x`,
  );
}
if (sink < 0) console.log(sink);

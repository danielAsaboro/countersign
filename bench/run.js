// Measures the hot paths: judge() per sheet, apply throughput, and reading the
// whole view the way the iPad screens do. Run: node bench/run.js
import Corestore from "corestore";
import b4a from "b4a";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import { replicate, sync } from "autobase-test-helpers";
import Countersign from "../lib/countersign.js";
import { judge } from "../lib/tally.js";
import { readState } from "../lib/state.js";

const PARTIES = ["APC", "LP", "PDP", "NNPP", "ADC", "APGA", "SDP", "YPP"];

function time(label, n, fn) {
  return (async () => {
    for (let i = 0; i < Math.min(n, 200); i++) await fn(i); // warm up
    const t = process.hrtime.bigint();
    for (let i = 0; i < n; i++) await fn(i);
    const ms = Number(process.hrtime.bigint() - t) / 1e6;
    console.log(
      `${label.padEnd(34)} ${((ms * 1000) / n).toFixed(2).padStart(9)} µs/op  (${n} ops, ${ms.toFixed(0)} ms)`,
    );
    return ms;
  })();
}

// judge(): six agents from four parties, two rival claims
const votesA = Object.fromEntries(PARTIES.map((p, i) => [p, 100 + i]));
const votesB = { ...votesA, APC: 999 };
const sheets = [
  { party: "LP", votes: votesA },
  { party: "PDP", votes: { ...votesA } },
  { party: "ADC", votes: { ...votesA } },
  { party: "APC", votes: votesB },
  { party: "APC", votes: { ...votesB } },
  { party: "NNPP", votes: { ...votesA } },
];
let sink = 0;
await time("judge (6 sheets, 8 parties)", 200_000, () => {
  sink += judge(sheets).claims.length;
});

// A whole election in one process: convener, 2 agents, many units
const UNITS = Number(process.env.UNITS || 1500);
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "cs-bench-"));
const peers = [];
const make = async (bootstrap) => {
  const store = new Corestore(path.join(tmp, String(peers.length)));
  const p = new Countersign(store, { bootstrap, ackInterval: 10 });
  await p.ready();
  peers.push({ p, store });
  return p;
};
const convener = await make(null);
const ada = await make(convener.key);
const bola = await make(convener.key);
await convener.addAgent(ada.writerKey, { name: "Ada", party: "LP" });
await convener.addAgent(bola.writerKey, { name: "Bola", party: "PDP" });
const stop = replicate(peers.map((x) => x.p.base));
await sync(peers.map((x) => x.p.base));

const pic = b4a.alloc(64, 1);
const unit = (i) => `LA-${String(i).padStart(6, "0")}`;
let t = process.hrtime.bigint();
for (let i = 0; i < UNITS; i++) {
  await ada.submitSheet({
    unit: unit(i),
    votes: votesA,
    photo: pic,
    at: "2027-03-11T15:00:00Z",
  });
  await bola.submitSheet({
    unit: unit(i),
    votes: i % 7 ? votesA : votesB,
    photo: pic,
    at: "2027-03-11T15:01:00Z",
  });
}
await sync(peers.map((x) => x.p.base));
const applyMs = Number(process.hrtime.bigint() - t) / 1e6;
console.log(
  `${"append + apply, 2 sheets/unit".padEnd(34)} ${((applyMs * 1000) / (UNITS * 2)).toFixed(2).padStart(9)} µs/sheet (${UNITS * 2} sheets, ${applyMs.toFixed(0)} ms)`,
);

// Reading the whole view for the screens
await time(`read state (${UNITS} units)`, 10, async () => {
  const s = await readState(convener);
  sink += s.units.length;
});

stop();
for (const { p, store } of peers) {
  await p.close();
  await store.close();
}
await fs.rm(tmp, { recursive: true, force: true });
if (sink < 0) console.log(sink);

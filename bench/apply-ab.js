// Apply throughput and the screens' state read, old vs new lib, interleaved
import Corestore from "corestore";
import b4a from "b4a";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import { replicate, sync } from "autobase-test-helpers";
import Before from "./countersign-before.js";
import After from "../lib/countersign.js";
import { readState as readBefore } from "./state-before.js";
import { readState as readAfter } from "../lib/state.js";

const UNITS = Number(process.env.UNITS || 1000);
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "cs-ab-"));
let dirs = 0;

async function election(Lib) {
  const peers = [];
  const make = async (bootstrap) => {
    const store = new Corestore(path.join(tmp, String(dirs++)));
    const p = new Lib(store, { bootstrap, ackInterval: 10 });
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
  return { convener, ada, bola, peers, stop, ms: 0 };
}

const P = ["APC", "LP", "PDP", "NNPP", "ADC", "APGA", "SDP", "YPP"];
const A = Object.fromEntries(P.map((p, i) => [p, 100 + i]));
const B = { ...A, APC: 999 };
const pic = b4a.alloc(64, 1);
const unit = (i) => `LA-${String(i).padStart(6, "0")}`;

const before = await election(Before);
const after = await election(After);

// Alternate batches of 50 units so both see the same machine load
for (let i = 0; i < UNITS; i += 50) {
  for (const e of i % 100 ? [after, before] : [before, after]) {
    const t = process.hrtime.bigint();
    for (let j = i; j < i + 50; j++) {
      await e.ada.submitSheet({ unit: unit(j), votes: A, photo: pic, at: "x" });
      await e.bola.submitSheet({
        unit: unit(j),
        votes: j % 7 ? A : B,
        photo: pic,
        at: "x",
      });
    }
    await sync(e.peers.map((x) => x.p.base));
    e.ms += Number(process.hrtime.bigint() - t) / 1e6;
  }
}
const per = (e) => ((e.ms * 1000) / (UNITS * 2)).toFixed(0);
console.log(
  `append + apply   before ${per(before)} µs/sheet   after ${per(after)} µs/sheet   ${(before.ms / after.ms).toFixed(2)}x`,
);

// Same view contents either way
const sb = await readBefore(before.convener);
const sa = await readAfter(after.convener);
console.log(
  "same totals and summary:",
  JSON.stringify([sb.totals, sb.summary]) ===
    JSON.stringify([sa.totals, sa.summary]),
);

const rb = [],
  ra = [];
for (let r = 0; r < 7; r++) {
  let t = process.hrtime.bigint();
  await readBefore(before.convener);
  rb.push(Number(process.hrtime.bigint() - t) / 1e6);
  t = process.hrtime.bigint();
  await readAfter(after.convener);
  ra.push(Number(process.hrtime.bigint() - t) / 1e6);
}
const med = (x) => x.sort((p, q) => p - q)[3];
console.log(
  `read state (${UNITS} units)   before ${med(rb).toFixed(1)} ms   after ${med(ra).toFixed(1)} ms   ${(med(rb) / med(ra)).toFixed(2)}x`,
);

for (const e of [before, after]) {
  e.stop();
  for (const { p, store } of e.peers) {
    await p.close();
    await store.close();
  }
}
await fs.rm(tmp, { recursive: true, force: true });

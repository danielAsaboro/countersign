// One election, simulated on one machine: a convener, three party desks and five agents,
// all replicating with each other in memory. Run with `npm run demo`.
import Corestore from "corestore";
import b4a from "b4a";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { replicate, sync } from "autobase-test-helpers";
import Countersign from "../lib/countersign.js";

const DIR = fileURLToPath(new URL("../.demo/", import.meta.url));
await fs.rm(DIR, { recursive: true, force: true });

const peers = [];
async function peer(name, bootstrap = null) {
  const store = new Corestore(DIR + name);
  const p = new Countersign(store, { bootstrap, ackInterval: 10 });
  await p.ready();
  p.label = name;
  p.corestore = store;
  peers.push(p);
  return p;
}

let stopReplicating = async () => {};
async function settle() {
  await stopReplicating();
  stopReplicating = replicate(peers.map((p) => p.base));
  await sync(peers.map((p) => p.base));
}

const sheet = (text) => b4a.from("EC8A photo: " + text);
const step = (text) => console.log("\n- " + text);

step("Yiaga convenes the election and adds one desk per party");
const yiaga = await peer("yiaga");
const desks = {};
for (const party of ["APC", "LP", "PDP"]) {
  desks[party] = await peer(party.toLowerCase() + "-desk", yiaga.key);
  await yiaga.addDesk(desks[party].writerKey, {
    name: party + " situation room",
    party,
  });
}
await settle();

step("Each desk registers its own polling-unit agents");
const agents = {};
for (const [name, party] of [
  ["ada", "LP"],
  ["bola", "PDP"],
  ["chidi", "APC"],
  ["dayo", "LP"],
  ["emeka", "APC"],
]) {
  agents[name] = await peer(name, yiaga.key);
  await desks[party].addAgent(agents[name].writerKey, { name });
}
await settle();

step("Agents photograph their result sheets and append them");
const honest = { APC: 120, LP: 301, PDP: 98 };
await agents.ada.submitSheet({
  unit: "LA-01-05-012",
  votes: honest,
  photo: sheet("ada"),
});
await agents.bola.submitSheet({
  unit: "LA-01-05-012",
  votes: honest,
  photo: sheet("bola"),
});
// Chidi inflates APC's numbers at the same unit
await agents.chidi.submitSheet({
  unit: "LA-01-05-012",
  votes: { APC: 420, LP: 1, PDP: 98 },
  photo: sheet("chidi, altered"),
});
// Two agents of rival parties disagree at another unit
await agents.dayo.submitSheet({
  unit: "KN-02-11-004",
  votes: { APC: 80, LP: 210 },
  photo: sheet("dayo"),
});
await agents.emeka.submitSheet({
  unit: "KN-02-11-004",
  votes: { APC: 280, LP: 10 },
  photo: sheet("emeka"),
});
// Only one agent reached this unit
await agents.ada.submitSheet({
  unit: "LA-01-05-019",
  votes: { APC: 40, LP: 66, PDP: 12 },
  photo: sheet("ada 2"),
});

step("The APC desk tries to sneak in an agent for LP");
const impostor = await peer("impostor", yiaga.key);
await desks.APC.addAgent(impostor.writerKey, {
  name: "not really LP",
  party: "LP",
});
await settle();

step("Every peer now holds the same view. A journalist reads it:");
const journalist = await peer("journalist", yiaga.key);
await settle();

for (const u of await journalist.listUnits()) {
  console.log(`  ${u.unit}  ${u.status}`);
  for (const c of u.claims)
    console.log(
      `    ${JSON.stringify(c.votes)} signed by ${c.parties.join(", ")}`,
    );
}
console.log("  totals over corroborated units:", await journalist.getTotals());
console.log("  summary:", await journalist.getSummary());
for (const r of await journalist.listRejected())
  console.log("  refused:", r.reason);

step(
  "The journalist pulls the photo behind Ada’s sheet straight from her core",
);
const photo = await journalist.getPhoto("LA-01-05-012", agents.ada.writerKey);
console.log("  " + b4a.toString(photo) + " (hash matches the signed sheet)");

await stopReplicating();
for (const p of peers) {
  await p.close();
  await p.corestore.close();
}

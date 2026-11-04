#!/usr/bin/env node
import { parseArgs } from "node:util";
import { createInterface } from "node:readline";
import fs from "node:fs/promises";
import Corestore from "corestore";
import Hyperswarm from "hyperswarm";
import b4a from "b4a";
import Countersign from "../lib/countersign.js";

const HELP = `
  add-desk <writerKey> <PARTY> <name...>    convener only
  add-agent <writerKey> <PARTY> [UNIT] <name...>  convener, or a desk for its own party
  name <election> / <convener>              convener only, e.g. name Lagos governorship / Yiaga Africa
  submit <UNIT> <photo> <PARTY=votes...>    agents only, e.g. submit LA-01-05-012 sheet.jpg APC=120 LP=301
  units                                     every polling unit and its status
  unit <UNIT>                               the sheets and claims for one unit
  photo <UNIT> <agentKey> <outFile>         fetch a sheet photo and check its hash
  tally                                     the live totals
  rejected                                  writes the rules refused
  whoami                                    your keys and role
  peers                                     how many peers are connected now
  quit
`;

const { values } = parseArgs({
  options: {
    storage: { type: "string", default: "./data/default" },
    join: { type: "string" },
    watch: { type: "boolean", default: false },
  },
});

const store = new Corestore(values.storage);
const app = new Countersign(store, {
  bootstrap: values.join ? b4a.from(values.join, "hex") : null,
});
await app.ready();

const swarm = new Hyperswarm();
swarm.on("connection", (conn) => app.replicate(conn));
// Wait until we are announced on the DHT, so a peer that starts after us can find us.
console.log("announcing on the DHT...");
await swarm.join(app.discoveryKey).flushed();

const shutdown = async () => {
  await swarm.destroy();
  await app.close();
  await store.close();
  process.exit(0);
};
process.once("SIGINT", shutdown);

console.log("election key  ", b4a.toString(app.key, "hex"));
console.log("your writer key", b4a.toString(app.writerKey, "hex"));

if (values.watch) {
  app.base.on("update", render);
  await render();
} else {
  await repl();
}

async function render() {
  const [totals, summary] = await Promise.all([
    app.getTotals(),
    app.getSummary(),
  ]);
  console.clear();
  console.log(
    "election",
    b4a.toString(app.key, "hex").slice(0, 16),
    new Date().toLocaleTimeString(),
  );
  console.log(
    `${summary.units} units: ${summary.corroborated} corroborated, ${summary.disputed} disputed, ${summary.pending} pending\n`,
  );
  printTotals(totals);
}

function printTotals(totals) {
  const rows = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return console.log("no corroborated units yet");
  for (const [party, n] of rows)
    console.log(party.padEnd(8), String(n).padStart(10));
}

async function repl() {
  const role = await app.getRole();
  console.log(
    "role          ",
    role ? `${role.role} ${role.party || ""}` : "not a writer yet",
  );
  console.log(HELP);

  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: "> ",
  });
  rl.prompt();

  for await (const line of rl) {
    try {
      if (line.trim() && (await run(line.trim().split(/\s+/))) === false) break;
    } catch (err) {
      console.log("error:", err.message);
    }
    rl.prompt();
  }
  rl.close();
  await shutdown();
}

async function run([cmd, ...args]) {
  switch (cmd) {
    case "add-desk": {
      const [key, party, ...name] = args;
      await app.addDesk(key, { party, name: name.join(" ") });
      return console.log("sent; run `rejected` if it does not appear");
    }
    case "add-agent": {
      const [key, party, ...rest] = args;
      // An optional polling-unit code may come before the name
      const unit = /^[A-Z0-9]+(-[A-Z0-9]+)+$/.test(rest[0] || "")
        ? rest.shift()
        : null;
      await app.addAgent(key, { party, unit, name: rest.join(" ") });
      return console.log("sent; run `rejected` if it does not appear");
    }
    case "name": {
      const [title, convener] = args.join(" ").split(" / ");
      await app.describeElection({ name: title, convener: convener || "" });
      return console.log("sent");
    }
    case "submit": {
      const [unit, file, ...pairs] = args;
      const votes = Object.fromEntries(
        pairs.map((p) => p.split("=")).map(([k, v]) => [k, Number(v)]),
      );
      await app.submitSheet({ unit, votes, photo: await fs.readFile(file) });
      await app.update();
      return printUnit(unit);
    }
    case "units":
      await app.update();
      for (const u of await app.listUnits())
        console.log(
          u.unit.padEnd(16),
          u.status.padEnd(13),
          `${u.sheets} sheets`,
        );
      return;
    case "unit":
      await app.update();
      return printUnit(args[0]);
    case "photo": {
      const [unit, agent, out] = args;
      const photo = await app.getPhoto(unit, agent);
      if (!photo) return console.log("no sheet from that agent for that unit");
      await fs.writeFile(out, photo);
      return console.log(
        `saved ${photo.byteLength} bytes to ${out}; hash matches the signed sheet`,
      );
    }
    case "tally":
      await app.update();
      return printTotals(await app.getTotals());
    case "rejected":
      await app.update();
      for (const r of await app.listRejected())
        console.log(r.type, "-", r.reason);
      return;
    case "whoami": {
      const role = await app.getRole();
      console.log("writer key", b4a.toString(app.writerKey, "hex"));
      return console.log(
        "role",
        role ? `${role.role} ${role.party || ""}` : "not a writer yet",
      );
    }
    case "peers":
      return console.log(swarm.connections.size, "connected");
    case "quit":
      return false;
    default:
      console.log(HELP);
  }
}

async function printUnit(unit) {
  const u = await app.getUnit(unit);
  if (!u) return console.log("no sheets for", unit);
  console.log(`${unit}: ${u.status}`);
  for (const c of u.claims)
    console.log(
      "  ",
      JSON.stringify(c.votes),
      "signed by",
      c.parties.join(", "),
    );
  for (const s of await app.getSheets(unit)) {
    console.log("   sheet", s.agent.slice(0, 12), s.party, s.name, s.at);
  }
}

#!/usr/bin/env node
import { parseArgs } from "node:util";
import { createInterface } from "node:readline";
import fs from "node:fs/promises";
import Corestore from "corestore";
import Hyperswarm from "hyperswarm";
import HyperDHT from "hyperdht";
import b4a from "b4a";
import Countersign from "../lib/countersign.js";
import Archive from "../lib/archive.js";
import Citizens from "../lib/citizens.js";
import { anchorOf, makeCapture } from "../lib/capture.js";
import { annotate } from "../lib/evidence.js";
import { collate, rollup, children, unitDetail } from "../lib/collate.js";
import { Gazetteer, parseUnit, formatCode, LEVELS } from "../lib/geo.js";
import { FORM_FIELDS } from "../lib/tally.js";
import { swarmKeyPair, relayKeys } from "../lib/network.js";

const HELP = `
  add-desk <writerKey> <PARTY> <name...>    convener only
  add-agent <writerKey> <PARTY> [UNIT] <name...>  convener, or a desk for its own party
  name <election> / <convener>              convener only, e.g. name Lagos governorship / Yiaga Africa
  submit <UNIT> <photo> <PARTY=votes...>    agents only, e.g. submit 24-01-05-012 sheet.jpg APC=120 LP=301
  cite <UNIT> <photo> <PARTY=votes...> [registered=600 accredited=300 valid=290 ...]
                                            anyone: upload a result sheet from your own core
  irev <UNIT> <screenshot> <PARTY=votes...>  anyone: record INEC's IReV figures for a unit,
                                            compared with the sheets, never counted
  close-polls                               convener only: photos stamped before this are flagged
  collate [state|lga|ward|unit <code>]      the country, or one area: totals, coverage,
                                            confidence, checks, and the areas inside it
  units                                     every polling unit and its status
  unit <UNIT>                               the sheets and claims for one unit
  photo <UNIT> <agentKey> <outFile>         fetch a sheet photo and check its hash
  tally                                     the live totals
  rejected                                  writes the rules refused
  whoami                                    your keys and role
  peers                                     connections, this peer's DHT key and NAT
  archive                                   publish the evidence archive now and print its key
  (--read-archive <key> opens someone's archive read-only: results, unit, photo)
  (--relay <key[,key]> blind-relay keys, used when this NAT is random or a punch fails)
  quit
`;

const { values } = parseArgs({
  options: {
    storage: { type: "string", default: "./data/default" },
    join: { type: "string" },
    watch: { type: "boolean", default: false },
    archive: { type: "boolean", default: false },
    "read-archive": { type: "string" },
    relay: { type: "string" },
  },
});

const store = new Corestore(values.storage);

// One DHT node, and a swarm identity derived from this Corestore's primary key
// on a namespace of its own, so the peer keeps the same network key across
// restarts and no log can ever share it
const keyPair = await swarmKeyPair(store);
const dht = new HyperDHT();
const relayThrough = relayKeys(values.relay);
const swarm = new Hyperswarm({ dht, keyPair, relayThrough });

if (values["read-archive"]) await readArchive(values["read-archive"]);

const app = new Countersign(store, {
  bootstrap: values.join ? b4a.from(values.join, "hex") : null,
});
await app.ready();

// Citizens' sheets: this peer's own core, plus every core it hears of by gossip
const citizens = new Citizens(store, app.key, { seedPhotos: values.archive });
await citizens.ready();
const gazetteer = new Gazetteer(
  JSON.parse(
    await fs.readFile(
      new URL("../gazetteer/nigeria.json", import.meta.url),
      "utf8",
    ),
  ),
);

swarm.on("connection", (conn) => {
  app.replicate(conn);
  citizens.attach(conn);
});

// Any peer can host the public archive; it rides the same connections, since
// Autobase replicates the whole Corestore
const archive = values.archive ? new Archive(store) : null;
if (archive) {
  await archive.ready();
  swarm.join(archive.discoveryKey, { client: false, server: true });
  app.base.on("update", () => archive.publish(app).catch(() => {}));
  archive.publish(app).catch(() => {});
}
// Wait until we are announced on the DHT, so a peer that starts after us can find us.
console.log("announcing on the DHT...");
await swarm.join(app.discoveryKey).flushed();

const shutdown = async () => {
  await swarm.destroy();
  if (archive) await archive.close();
  await citizens.close();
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
      const photo = await fs.readFile(file);
      await app.submitSheet({
        unit,
        votes,
        photo,
        capture: await stamp(photo),
      });
      await app.update();
      return printUnit(unit);
    }
    case "cite": {
      const [unit, file, ...pairs] = args;
      const votes = {};
      const form = {};
      for (const [k, v] of pairs.map((p) => p.split("="))) {
        if (FORM_FIELDS.includes(k)) form[k] = Number(v);
        else votes[k] = Number(v);
      }
      const photo = await fs.readFile(file);
      await citizens.submit({
        unit,
        votes,
        form: Object.keys(form).length ? form : null,
        photo,
        capture: await stamp(photo),
      });
      return printArea("unit", unit);
    }
    case "irev": {
      const [unit, file, ...pairs] = args;
      const votes = Object.fromEntries(
        pairs.map((p) => p.split("=")).map(([k, v]) => [k, Number(v)]),
      );
      await citizens.submit({
        unit,
        votes,
        photo: await fs.readFile(file),
        origin: "irev",
      });
      return printArea("unit", unit);
    }
    case "close-polls": {
      await app.closePolls();
      await app.update();
      const polls = await app.getPolls();
      return console.log(
        polls
          ? `polls closed at length ${polls.length}`
          : "sent; run `rejected` if it does not show",
      );
    }
    case "collate": {
      const [level = "national", code = "0"] = args;
      if (!LEVELS.includes(level))
        return console.log("level is one of", LEVELS.join(", "));
      return printArea(level, code);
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
      return printPeers();
    case "archive": {
      if (!archive) return console.log("start with --archive to host one");
      const n = await archive.publish(app);
      return console.log(
        "archive key",
        b4a.toString(archive.key, "hex"),
        `(${n} files written)`,
      );
    }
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

function printPeers() {
  const nat = dht.firewalled
    ? dht.randomized
      ? "firewalled, random NAT ports (holepunching needs the other side open, or a relay)"
      : "firewalled, consistent NAT (holepunchable)"
    : "reachable directly";
  if (relayThrough) console.log("relays   ", relayThrough.length, "configured");
  console.log("dht key  ", b4a.toString(swarm.keyPair.publicKey, "hex"));
  console.log(
    "address  ",
    dht.host ? `${dht.host}:${dht.port}` : "unknown yet",
    "-",
    nat,
  );
  console.log(swarm.connections.size, "connected");
  for (const conn of swarm.connections) {
    const raw = conn.rawStream;
    console.log(
      " ",
      b4a.toString(conn.remotePublicKey, "hex").slice(0, 12),
      raw ? `${raw.remoteHost}:${raw.remotePort}` : "",
      conn.isInitiator ? "dialled" : "accepted",
    );
  }
}

// Read-only: no Autobase, no membership, just the archive's cores, fetched
// block by block as each command needs them
async function readArchive(key) {
  const reader = new Archive(store, b4a.from(key, "hex"));
  await reader.ready();
  swarm.on("connection", (conn) => store.replicate(conn));
  swarm.join(reader.discoveryKey, { client: true, server: false });
  console.log("looking for the archive...");
  await swarm.flush();
  await reader.update();

  const rl = createInterface({ input: process.stdin, prompt: "archive> " });
  const report = async () => {
    const h = await reader.held();
    console.log(
      `  holding ${h.index.have}/${h.index.length} index blocks, ${h.blobs.have}/${h.blobs.length} blob blocks`,
    );
  };
  rl.prompt();
  for await (const line of rl) {
    const [cmd, ...args] = line.trim().split(/\s+/);
    try {
      if (cmd === "results")
        console.log(JSON.stringify(await reader.results(), null, 2));
      else if (cmd === "unit")
        console.log(JSON.stringify(await reader.unit(args[0]), null, 2));
      else if (cmd === "photo") {
        const buf = await reader.photo(args[0], args[1]);
        if (!buf) console.log("no such sheet");
        else {
          await fs.writeFile(args[2], buf);
          console.log(
            `saved ${buf.length} bytes; hash matches the signed sheet`,
          );
        }
      } else if (cmd === "quit") break;
      else
        console.log(
          "results | unit <UNIT> | photo <UNIT> <agentKey> <outFile> | quit",
        );
      if (cmd) await report();
    } catch (err) {
      console.log("error:", err.message);
    }
    rl.prompt();
  }
  await swarm.destroy();
  await reader.close();
  await store.close();
  process.exit(0);
}

// Every sheet this peer holds, from party agents (the Autobase) and citizens
async function allSubmissions() {
  await app.update();
  const agents = (await app.listAllSheets()).map((sh) => ({
    unit: sh.unit,
    source: "agent",
    who: sh.agent,
    party: sh.party,
    photo: sh.photo.hash,
    votes: sh.votes,
    form: sh.form,
    capture: sh.capture,
  }));
  // Check every stamp against this peer's copy of the election log
  return annotate(
    store,
    app.key,
    agents.concat(citizens.submissions()),
    await app.getPolls(),
  );
}

// A capture record for a photo from disk. The terminal has no camera, so this
// only stamps it with the election log as it stands now.
async function stamp(photo) {
  return makeCapture(photo, { anchor: await anchorOf(store, app.key) });
}

async function printArea(level, text) {
  const subs = await allSubmissions();
  const c = collate(subs);
  if (level === "unit") {
    const u = unitDetail(c, text);
    if (!u) return console.log("no sheets for", text);
    const name = gazetteer.name(parseUnit(text), "unit");
    console.log(
      `${u.unit}${name ? " " + name : ""}: ${u.status}, confidence ${pct(u.confidence)}, ${u.sources} sheet(s)`,
    );
    if (u.votes)
      console.log(
        "  figures",
        JSON.stringify(u.votes),
        u.form && Object.keys(u.form).length ? JSON.stringify(u.form) : "",
      );
    else
      console.log("  not counted: the sheets disagree with no clear majority");
    for (const cl of u.claims)
      console.log(
        `  claim: support ${cl.support} (${cl.parties.join(", ") || "no party"} agents, ${cl.photos} citizen photo(s))`,
      );
    if (u.flags.length) console.log("  checks:", u.flags.join(", "));
    // Each sheet's capture stamp, as this peer verified it
    for (const sub of subs.filter((x) => x.unit === u.unit))
      console.log(
        `  sheet ${sub.who.slice(0, 12)} ${sub.source}${sub.origin ? " (" + sub.origin + ")" : ""}: stamp ${sub.evidence?.anchor ?? "missing"}${!sub.capture ? " (no capture record)" : !sub.capture.anchor ? " (record has no stamp)" : ""}` +
          (sub.evidence?.afterClose === false
            ? ", before polls closed"
            : sub.evidence?.afterClose
              ? ", after polls closed"
              : "") +
          (sub.capture?.location
            ? `, at ${sub.capture.location.lat.toFixed(3)},${sub.capture.location.lon.toFixed(3)}`
            : ""),
      );
    return;
  }
  const code = level === "national" ? 0 : codeFor(text, level);
  if (code === -1)
    return console.log("code like 24 (state), 24/01 (LGA), 24/01/05 (ward)");
  const area = rollup(c, code, level, gazetteer);
  printRollup(area, "");
  const inside = children(c, code, level, gazetteer).filter(
    (a) => a.units.reported > 0,
  );
  if (inside.length)
    console.log(`  reporting areas inside (${inside.length}):`);
  for (const a of inside.slice(0, 40)) printRollup(a, "    ", true);
}

function printRollup(a, indent, short = false) {
  const where = `${formatCode(a.code, a.level)} ${a.name || ""}`.trim();
  const cov =
    a.coverage === null ? "" : ` of ${a.units.expected} (${pct(a.coverage)})`;
  console.log(
    `${indent}${where}: ${a.units.reported} units${cov}, confidence ${pct(a.confidence)}`,
  );
  const top = Object.entries(a.votes)
    .slice(0, short ? 3 : 8)
    .map(([p, v]) => `${p} ${v}`)
    .join("  ");
  if (top) console.log(`${indent}  ${top}`);
  if (short) return;
  if (a.turnout !== null)
    console.log(
      `${indent}  turnout ${pct(a.turnout)} (${a.accredited} of ${a.registered} registered)`,
    );
  console.log(
    `${indent}  units: ${Object.entries(a.status)
      .map(([k, v]) => `${v} ${k}`)
      .join(", ")}`,
  );
  const flagged = Object.entries(a.flags).filter(([, n]) => n > 0);
  if (flagged.length)
    console.log(
      `${indent}  checks: ${flagged.map(([k, n]) => `${n} ${k}`).join(", ")}`,
    );
  if (a.lastDigit.chi2 !== null)
    console.log(
      `${indent}  last digits: ${a.lastDigit.suspicious ? "SUSPICIOUS" : "consistent with real counts"} (n ${a.lastDigit.n}, chi2 ${a.lastDigit.chi2.toFixed(1)})`,
    );
}

// "24", "24/01", "24/01/05" -> a code inside that area
function codeFor(text, level) {
  const parts = String(text).split(/[-/]/).map(Number);
  const need = LEVELS.indexOf(level);
  if (parts.length < need || parts.some((n) => !Number.isInteger(n) || n < 0))
    return -1;
  const [ss = 0, ll = 0, ww = 0] = parts;
  return ((ss * 100 + ll) * 100 + ww) * 1000;
}

function pct(x) {
  return (x * 100).toFixed(1) + "%";
}

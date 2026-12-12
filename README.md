# countersign

[![ci](https://github.com/danielAsaboro/countersign/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/danielAsaboro/countersign/actions/workflows/ci.yml?query=branch%3Amain)

A tamper-evident election tally on the Holepunch stack. Party agents photograph the result sheet (Form EC8A) at their polling unit and append it to their own signed log. A unit only counts when agents from rival parties post the same numbers. Every peer, including a journalist who holds only the election key, computes the same live totals. No server.

```bash
npm install
npm test        # 31 tests: the counting rules, then real multi-peer elections
npm run demo    # one simulated election with ten peers, printed step by step
```

## What this demonstrates

**The problem.** Nigerian results are collated by hand from Form EC8A sheets, and a sheet can change between the polling unit and the collation centre. IReV publishes photos, but nothing ties a photo to what the rival parties' agents saw. Here each agent's sheet is a signed block in their own log, and a unit only counts when agents from two rival parties post the same numbers. A journalist with nothing but the election key computes the same totals as the convener.

**How it uses the stack.**

- **Autobase** merges every agent's writer core into one order. `apply()` runs the counting rules on every peer, so nobody's server decides the result.
- **Hyperbee** is the view: sheets, units, totals. The Hyperbee extension is on, so a fresh phone reads cold in two or three round trips.
- **Hyperblobs** hold each agent's sheet photos in their own core; anyone can fetch one and check it against the hash in the signed sheet.
- **Hyperdrive** is the public evidence archive anyone can host and read.
- **Corestore** keeps one store per device, the archive on its own namespace, and the network identity on a namespace reserved for it.
- **Hyperswarm and HyperDHT** find peers on the election topic, report the NAT type, and take blind relays with `--relay` for phones behind random NATs.

**Runs on** macOS and Linux as a CLI (Node), and on iPad as an Expo app with the same `lib/` in a Bare worklet.

**App state** is three small Zustand stores (`mobile/src/state`): session, election and send. Screens read named hooks and change state through event actions; joining, submitting and adding members are async actions that call the peer passed to `connect(peer)`, and finishing onboarding or choosing a unit saves the session. The worklet peer or the `-demo` sample peer feeds the same stores, so no worklet handle sits in state. 46 Vitest tests run the stores in Node against both peers (`cd mobile && npm test`).

**Tests.** 31 tests, 139 asserts, all passing: the counting rules, then real multi-peer elections with Autobase.

```bash
npm install
npm test
npm run demo
```

**Lessons applied** from my Holepunch video scripts:

- [`bb32710`](https://github.com/danielAsaboro/countersign/commit/bb32710d4be9615ee859c062e396aa4dc5912080) Open the view with the Hyperbee extension on (Hyperbee script, 44:45)
- [`7217c6c`](https://github.com/danielAsaboro/countersign/commit/7217c6c80d1152ec39b48e73f8261935e81129f4) Derive the network identity on a namespace of its own (Corestore script, 12:59). Installs from before this get a new DHT key.
- [`3248791`](https://github.com/danielAsaboro/countersign/commit/3248791823d19544e946623e2fd83d5af684c098) Take blind relays with `--relay` (HyperDHT script, 37:03)

## The idea in one picture

```
 agent phone (LP)          agent phone (PDP)         agent phone (APC)
 ┌──────────────┐          ┌──────────────┐          ┌──────────────┐
 │ writer core  │ signed   │ writer core  │          │ writer core  │   each block signed by
 │ photo core   │ by Ada   │ photo core   │          │ photo core   │   the agent's key
 └──────┬───────┘          └──────┬───────┘          └──────┬───────┘
        └────────────── Autobase: one agreed order ─────────┘
                                   │  apply() runs the same rules on every peer
                                   ▼
                  Hyperbee view: sheets, units, totals, summary
```

Three things make it hard to cheat:

1. **Nobody can edit a sheet after posting it.** Each sheet is a block in the agent's own Hypercore, signed with that agent's key. Changing it would break the signature, and every peer that already has it would notice. A correction is a new sheet; the old one stays in the agent's log.
2. **One party cannot make a unit count.** `lib/tally.js` groups sheets by their numbers and counts distinct parties. A unit is *corroborated* only when two or more parties signed the same figures and no rival group is as large. Otherwise it is *disputed* (rivals disagree) or *pending* (one party so far). Totals only include corroborated units.
3. **A party cannot invent agents for its rivals.** Only the convener adds party desks. A desk can only add agents for its own party, and a sheet's party is taken from the agent's membership record, never from the sheet itself.

## Roles

| Role | Who in real life | Can do | Autobase |
|---|---|---|---|
| Convener | An observer group such as Yiaga | Add desks (and agents for any party) | Bootstrap writer, indexer |
| Desk | Each party's situation room | Add agents for its own party | Indexer |
| Agent | A party's polling-unit agent with a phone | Submit sheets | Writer, not an indexer |
| Observer | Journalist, voter, court | Read everything, fetch and check photos | Not a writer |

Desks are indexers because indexers' acknowledgements decide the final order (`autobase/README.md`, "Signed Length"). Spreading that across rival parties means no single party controls it. Agents' phones are plain writers because they can be offline for hours, and an offline indexer stalls finality (`autobase/DESIGN.md`, "Quorums").

## Where each piece of the stack is used

| Module | How it is used | Where | Proof |
|---|---|---|---|
| Hypercore | Every writer's log, the view, each agent's photo core and the archive's cores. Remote photo cores are opened by key and read sparse, one blob at a time | everywhere below; `lib/countersign.js:189` | photos fetched both ways between the iPad and the Mac, hash checked |
| Corestore | One store per device. Named cores (`sheet-photos`), a `namespace("archive")` so the drive's `db` core cannot collide with the election's, and a stable network identity from `createKeyPair("swarm", IDENTITY)` on a namespace reserved for it, so no named log can share the network key. Installs from before this change get a new DHT key on first start; nothing stores the old one, so peers just see a new key | `lib/countersign.js:37`, `lib/archive.js:19`, `lib/network.js`, `bin/countersign.js`, `mobile/worklet.mjs` | `peers` prints the same DHT key across restarts |
| Autobase | Merges every agent's log into one order. `apply` enforces the rules; desks are indexers, agents' phones are non-indexing writers added with `host.addWriter` | `lib/countersign.js:23`, `:263` | `test/countersign.test.js`; iPad and Mac agents corroborated a unit live |
| Hyperbee | The view: `election`, `members/`, `sheets/`, `units/`, `totals/`, `summary`, `rejected/` with range reads per prefix; also the index inside the Hyperdrive | `lib/countersign.js:202` | every screen reads it |
| Hyperblobs | Sheet photos, kept out of the log; the log holds the core key, blob id and hash | `lib/countersign.js:37` | `photo` command checks the hash |
| Hyperdrive | The public evidence archive: `/results.json`, `/units/<UNIT>.json`, `/units/<UNIT>/<agent>.jpg`. Writes skip unchanged files using a hash in entry metadata; readers need only the key and download only what they open | `lib/archive.js` | over the network a fresh reader held 1 of 11 blob blocks after `results`, 6 of 11 after one photo; `test/archive.test.js` asserts the same (6 of 28) |
| HyperDHT | One explicit node per peer, so the app can read its NAT: public address, firewalled, randomized ports | `bin/countersign.js:43`, `mobile/worklet.mjs:41` | `peers`: `98.97.76.149:24838, firewalled, consistent NAT (holepunchable)` |
| Hyperswarm | Built on that DHT with the stable keypair. Joins the election topic as client and server; the archive host joins its topic server-only, readers client-only. One connection replicates the whole Corestore | `bin/countersign.js:69`, `:273` | `peers` listed the real iPad at 192.168.1.241 and the PDP agent |
| hypercore-crypto | Hashes each photo so a picture can be matched to its sheet | `lib/countersign.js`, `lib/archive.js` | |

## Code map

- `lib/tally.js`: the counting rules. Pure functions, no I/O, so every peer reaches the same answer. Start here.
- `lib/countersign.js`: the `Countersign` class. Writes (`addDesk`, `addAgent`, `submitSheet`), reads (`getUnit`, `getTotals`, `getPhoto`, ...), and `_apply`, which turns the shared log into the view.
- `lib/archive.js`: the public Hyperdrive archive, written by any peer started with `--archive` and read by anyone with its key (`--read-archive <key>`).
- `bin/countersign.js`: a terminal app that joins the real network.
- `scripts/demo.js`: a whole election in one process.
- `test/`: `tally.test.js` for the rules, `countersign.test.js` for multi-peer behaviour.

The one rule to remember from Autobase: `apply` can be undone and replayed when late writes arrive, so it may only read and write the `view` it is given, and must give the same result on every peer. That is why `_apply` never calls `Date.now()` and why the rules live in a pure file.

## Run a real election across terminals

Each terminal is a separate device. Use separate `--storage` folders.

```bash
node bin/countersign.js --storage ./data/yiaga
```

It prints the **election key**. In a second terminal start a desk, passing that key:

```bash
node bin/countersign.js --storage ./data/lp-desk --join <election key>
```

It prints its **writer key**. Back in the convener's terminal:

```
> add-desk <lp desk writer key> LP LP situation room
```

Start an agent the same way, and add it from the LP desk with `add-agent <agent writer key> LP LA-01-05-012 Ada`. Once the agent shows `role agent LP` (run `whoami`), it can submit:

```
> submit LA-01-05-012 ./ec8a.jpg APC=120 LP=301 PDP=98
```

Add a PDP desk and agent, submit the same numbers, and the unit turns corroborated. To watch the totals live with only the key, as a journalist would:

```bash
node bin/countersign.js --storage ./data/press --join <election key> --watch
```

`rejected` lists any write the rules refused, with the reason.

### Phones behind random NATs: use a relay

A phone on mobile data is often behind a NAT that picks a random port for every connection. HyperDHT can only run one punch to such a device at a time, at least twenty seconds apart, so a coordinator collecting sheets from many of them would queue them one by one, and most would wait or fail.

Run a blind relay somewhere with an open port (`npx blind-relay`, from `blind-relay-service`; it prints its public key) and pass its key to every peer:

```bash
npm start -- --storage ./data/convener --relay <relay public key>
```

Several relays can be given, comma separated. Hyperswarm only uses them when this device's own NAT is random, or after a punch fails with one of the errors that call for a relay; otherwise peers still connect directly. The relay forwards sealed packets it cannot read. The iPad app does not take a relay yet.

## Anyone can upload; the country collates itself

Party agents are the strong signal, but they cannot be everywhere. So anyone
with the election key can upload a polling unit's result sheet (Form EC8A)
from their own Hypercore, with no account and no one's permission
(`lib/citizens.js`). Peers swap the keys of those cores over a Protomux
channel on the connection Corestore already uses, so a sheet reaches peers
its author never meets.

Every peer then collates everything it holds (`lib/collate.js`), up INEC's own
chain: polling unit (EC8A) → ward (EC8B) → LGA (EC8C) → state (EC8D) →
national (EC8E).

- **Confidence per unit** grows with independent agreement: a party agent's
  sheet weighs 3, each distinct citizen photo 1 (the same photo from many keys
  counts once). Disagreement flags the unit; an even split counts for nobody.
- **Checks**: more accredited than registered voters, more ballots than
  accredited voters, party votes that do not add up, unreconciled ballots,
  turnout far from the rest of its LGA (median and MAD), turnout above 95%,
  95% landslides, and a last-digit test per area (chi-square plus an effect
  size, so a big sample's natural lean is not mistaken for fraud).
- **Coverage** against the gazetteer: `gazetteer/nigeria.json`, 119,241 polling
  units with their INEC codes from github.com/aligorithm/allnigeria-api (MIT).
  It is INEC's pre-2021 delimitation; a newer unit still collates by its code
  (24-01-05-900 sits under ward 24/01/05), it just has no name.
- **Speed**: codes are packed integers (`lib/geo.js`), so every area is a
  contiguous slice. A whole country, 296k sheets across 119k units, collates
  in 0.2 s on a laptop (`node bench/nation.js`).
- **Later**: every sheet records how its numbers were read (`extraction:
  { method: "typed" | "qr" | "model", confidence }`), so QR and image-model
  readings slot in and can be weighed apart from typed ones.

```bash
node bin/countersign.js --storage data/me --join <election key>
> cite 24-01-05-012 sheet.jpg APC=120 LP=301 PDP=98 registered=900 accredited=540 valid=519
> collate                 # the nation
> collate state 24        # Lagos
> collate ward 24/01/05   # one ward and its units
```

## The iPad app

`mobile/` is an Expo app. The peer itself is `mobile/worklet.mjs`, which runs the same `lib/countersign.js` inside a Bare worklet (react-native-bare-kit), so the iPad is a full peer: its own Corestore, Autobase writer, Hyperblobs photo core and Hyperswarm connection. The screens read the worklet's view over IPC (`mobile/src/live.ts`).

```bash
cd mobile
npm run device -- <device id>          # build, sign and install on a connected iPad or iPhone
```

On a simulator, `-join <election key>` opens straight into joining, and `-demo "to=/results&feed=empty"` runs the screens on sample data for design review instead of the network.

Tested end to end on 2026-11-03: a Mac convener and a Mac PDP agent (the CLI) and the iPad app as an LP agent, over the public HyperDHT. The iPad found the election, was added by the convener, both agents signed the same figures, and the unit turned corroborated on every peer. Each side fetched the other's photo and checked its hash.

## What this does not solve yet

- **A false photo is still possible**, but it is signed by a named agent forever, and it only counts if a rival party signs the same numbers.
- **Agents cannot be removed**, and a lost phone keeps its key. Autobase has `host.removeWriter`; wiring it to a `remove-member` operation is a good next exercise.
- **The convener is trusted to add honest desks.** A stronger version would let desks vote new desks in.
- **The quorum is fixed at 2 parties** (`QUORUM` in `lib/tally.js`).
- **Peers find each other over the public HyperDHT**, which shows IP addresses to peers. Fine for party desks; think twice for agents in hostile areas.
- **Two peers started at the same moment may miss each other.** The CLI waits for its DHT announcement before continuing, so start the convener first.

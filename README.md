# countersign

A tamper-evident election tally on the Holepunch stack. Party agents photograph the result sheet (Form EC8A) at their polling unit and append it to their own signed log. A unit only counts when agents from rival parties post the same numbers. Every peer, including a journalist who holds only the election key, computes the same live totals. No server.

```bash
npm install
npm test        # 12 tests: the counting rules, then real multi-peer elections
npm run demo    # one simulated election with ten peers, printed step by step
```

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

| Module | In this repo | Read in the clone |
|---|---|---|
| Hypercore | Every agent's sheet log and photo store | `hypercore/README.md` |
| Corestore | One store per device holds all of its cores | `corestore/README.md` |
| Autobase | Merges every agent's log into one order; `apply` enforces the rules | `autobase/README.md`, `autobase/DESIGN.md` |
| Hyperbee | The view: `members/`, `sheets/`, `units/`, `totals/`, `summary`, `rejected/` | `hyperbee/README.md` |
| Hyperblobs | Sheet photos, kept out of the log; the log holds a pointer and a hash | `autobase/examples/external-pointer-pattern` |
| Hyperswarm | Finds peers by the election's discovery key | `hyperswarm/README.md` |
| hypercore-crypto | Hashes each photo so a picture can be matched to its sheet | `hypercore-crypto/index.js` |

## Code map

- `lib/tally.js`: the counting rules. Pure functions, no I/O, so every peer reaches the same answer. Start here.
- `lib/countersign.js`: the `Countersign` class. Writes (`addDesk`, `addAgent`, `submitSheet`), reads (`getUnit`, `getTotals`, `getPhoto`, ...), and `_apply`, which turns the shared log into the view.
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

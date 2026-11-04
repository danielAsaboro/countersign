# Performance pass, 2026-11-04

Measured old and new code interleaved in one process (`node bench/judge-ab.js`,
`UNITS=1000 node bench/apply-ab.js`), because other builds kept the machine at
a load of ~46 and separate runs were not comparable.

| Hot path                            | Before   | After   | Change                                                                                    |
| ----------------------------------- | -------- | ------- | ----------------------------------------------------------------------------------------- |
| `judge()`, 2 sheets agreeing        | 3.31 µs  | 0.97 µs | 3.4x                                                                                      |
| `judge()`, 6 sheets, 2 rival claims | 17.86 µs | 5.15 µs | 3.5x                                                                                      |
| Screens' state read, 1000 units     | 50.8 ms  | 16.2 ms | 3.1x (grows with units)                                                                   |
| Append + apply per sheet            | 30.5 ms  | 27.3 ms | 1.1x (noise; Autobase signing, hashing and RocksDB flushes dominate, per the CPU profile) |

What changed, per principle:

- Flat arrays instead of hash tables: `judge()` no longer builds a `Map` keyed
  by JSON strings. Parties are interned to columns, figures are rows of one
  `Int32Array`, rows are compared directly. The state read assigns sheets to
  units by binary search over the sorted unit array, not a map.
- Indices instead of pointers: claims refer to their first sheet by row index.
- Bitsets instead of bool arrays / sets: which parties signed a claim is a
  `Uint32Array` bitset with a popcount, not a `Set` of strings.
- No caches: the `_remotePhotos` map of open Hyperblobs is gone. Each fetch
  opens a session and closes it; Corestore already shares the core.
- Redesign instead of caching: the state read went from one range scan per unit
  (N+1) to one scan over all sheets.

Where a principle did not fit, and why:

- Packing hot data into upper bits of an index: the indices here are tiny
  (claims per unit), and there is no hot field worth packing.
- Structure of arrays for units and sheets: they cross the IPC bridge as JSON
  into React, which wants objects per row; converting both ways would cost more
  than it saves. `judge()`'s figure matrix is the one place a flat layout pays.
- Stack-allocated lists with inline capacity: JavaScript has no stack
  allocation. The closest thing, preallocated typed arrays, is what `judge()` uses.

Correctness: `apply` must build byte-identical views on every peer, so ties
between equal claims still use the old string order, and
`test/judge-equivalence.test.js` checks the new `judge()` against the old one
on 20,000 random elections.

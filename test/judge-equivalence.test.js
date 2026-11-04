import test from "brittle";
import { judge, canonical } from "../lib/tally.js";

// The judge() this repo shipped first, kept as the reference: the flat-array
// version must give exactly the same answer, since every peer's view depends on it
function reference(sheets, quorum = 2) {
  const groups = new Map();
  for (const { party, votes } of sheets) {
    const id = canonical(votes);
    if (!groups.has(id)) groups.set(id, { id, votes, parties: new Set() });
    groups.get(id).parties.add(party);
  }
  const ranked = [...groups.values()]
    .map((g) => ({ id: g.id, votes: g.votes, parties: [...g.parties].sort() }))
    .sort(
      (a, b) => b.parties.length - a.parties.length || (a.id < b.id ? -1 : 1),
    );
  const [top, next] = ranked;
  const claims = ranked.map(({ votes, parties }) => ({ votes, parties }));
  if (
    top.parties.length >= quorum &&
    (!next || next.parties.length < top.parties.length)
  ) {
    return { status: "corroborated", votes: top.votes, claims };
  }
  return {
    status: ranked.length > 1 ? "disputed" : "pending",
    votes: null,
    claims,
  };
}

test("flat-array judge matches the reference on random elections", (t) => {
  let seed = 42;
  const rand = (n) => (seed = (seed * 1103515245 + 12345) >>> 0) % n;
  const PARTIES = ["APC", "LP", "PDP", "NNPP", "ADC", "A", "AA", "B"];
  // Small value range, so agreements, ties and "1000" vs "999" cases all happen
  const VALUES = [0, 9, 10, 99, 100, 999, 1000];
  let mismatches = 0;
  for (let run = 0; run < 20000; run++) {
    const cols = PARTIES.slice(0, 1 + rand(5));
    const sheets = [];
    for (let i = 1 + rand(7); i > 0; i--) {
      const votes = {};
      // Shuffled key order and sometimes a missing party
      for (const p of [...cols].sort(() => rand(3) - 1))
        if (rand(9)) votes[p] = VALUES[rand(3) ? 0 : rand(VALUES.length)];
      if (!Object.keys(votes).length) votes[cols[0]] = 1;
      sheets.push({ party: PARTIES[rand(PARTIES.length)], votes });
    }
    if (JSON.stringify(judge(sheets)) !== JSON.stringify(reference(sheets)))
      mismatches++;
  }
  t.is(mismatches, 0, "20000 random elections, identical output");
});

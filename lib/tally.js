// Pure rules for deciding what a polling unit's result is.
// No I/O here, so the same input always gives the same answer on every peer.
// Autobase needs that: apply() may be undone and replayed when new writes arrive.

// Sheets from at least this many different parties must agree before a unit counts.
export const QUORUM = 2;

const UNIT = /^[A-Z0-9-]{1,40}$/;
const PARTY = /^[A-Z0-9]{1,10}$/;
const HEX_KEY = /^[0-9a-f]{64}$/;
const MAX_VOTES = 10_000_000;

export function isUnit(unit) {
  return typeof unit === "string" && UNIT.test(unit);
}

export function isParty(party) {
  return typeof party === "string" && PARTY.test(party);
}

export function isKey(key) {
  return typeof key === "string" && HEX_KEY.test(key);
}

export function isVotes(votes) {
  if (votes === null || typeof votes !== "object" || Array.isArray(votes))
    return false;
  const entries = Object.entries(votes);
  if (entries.length === 0 || entries.length > 30) return false;
  return entries.every(
    ([party, n]) =>
      isParty(party) && Number.isSafeInteger(n) && n >= 0 && n <= MAX_VOTES,
  );
}

// Two sheets agree when they carry the same numbers, whatever order the parties were typed in.
export function canonical(votes) {
  return JSON.stringify(
    Object.keys(votes)
      .sort()
      .map((p) => [p, votes[p]]),
  );
}

// sheets: [{ party, votes }], one per agent (an agent's latest sheet replaces its earlier one).
// Agents of the same party agreeing count once; the point is that rivals agree.
export function judge(sheets, quorum = QUORUM) {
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
  // Every distinct set of numbers on the table, and which parties signed it.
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

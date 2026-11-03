import test from "brittle";
import { judge, canonical, isVotes } from "../lib/tally.js";

const A = { APC: 120, PDP: 98, LP: 301 };
const B = { APC: 220, PDP: 98, LP: 201 };

test("one party alone is pending", (t) => {
  const r = judge([{ party: "LP", votes: A }]);
  t.is(r.status, "pending");
  t.is(r.votes, null);
});

test("two rival parties agreeing corroborate", (t) => {
  const r = judge([
    { party: "LP", votes: A },
    { party: "PDP", votes: { LP: 301, APC: 120, PDP: 98 } }, // same numbers, different order
  ]);
  t.is(r.status, "corroborated");
  t.alike(r.votes, A);
  t.alike(r.claims[0].parties, ["LP", "PDP"]);
});

test("two agents of the same party do not corroborate each other", (t) => {
  const r = judge([
    { party: "LP", votes: A },
    { party: "LP", votes: A },
  ]);
  t.is(r.status, "pending");
});

test("a lone dissenter is outvoted by two agreeing rivals", (t) => {
  const r = judge([
    { party: "LP", votes: A },
    { party: "PDP", votes: A },
    { party: "APC", votes: B },
  ]);
  t.is(r.status, "corroborated");
  t.alike(r.votes, A);
  t.alike(r.claims[1].parties, ["APC"]);
});

test("an even split is disputed", (t) => {
  const r = judge([
    { party: "LP", votes: A },
    { party: "APC", votes: B },
  ]);
  t.is(r.status, "disputed");
  t.is(r.votes, null);
  t.is(r.claims.length, 2);
});

test("canonical ignores key order", (t) => {
  t.is(canonical({ a: 1, b: 2 }), canonical({ b: 2, a: 1 }));
});

test("vote figures are validated", (t) => {
  t.ok(isVotes(A));
  t.absent(isVotes({}));
  t.absent(isVotes({ APC: -1 }));
  t.absent(isVotes({ APC: 1.5 }));
  t.absent(isVotes({ apc: 1 }));
  t.absent(isVotes([1, 2]));
});

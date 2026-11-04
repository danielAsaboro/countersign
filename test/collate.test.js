import test from "brittle";
import fs from "node:fs";
import { collate, rollup, children, unitDetail } from "../lib/collate.js";
import { Gazetteer, parseUnit } from "../lib/geo.js";

const gaz = new Gazetteer(
  JSON.parse(
    fs.readFileSync(new URL("../gazetteer/nigeria.json", import.meta.url)),
  ),
);
const AGEGE = "24-01-05-012"; // Lagos / Agege / ward 05 / unit 012
const form = {
  registered: 600,
  accredited: 300,
  valid: 290,
  rejected: 10,
  spoiled: 2,
  used: 302,
};
const votes = { APC: 120, LP: 140, PDP: 30 };
const citizen = (who, photo, v = votes, f = form, unit = AGEGE) => ({
  unit,
  source: "citizen",
  who,
  photo,
  votes: v,
  form: f,
});
const agent = (who, party, v = votes, unit = AGEGE) => ({
  unit,
  source: "agent",
  who,
  party,
  photo: "p" + who,
  votes: v,
  form,
});

test("independent matching sheets raise a unit's confidence", (t) => {
  const one = unitDetail(collate([citizen("a", "x")]), AGEGE);
  const two = unitDetail(
    collate([citizen("a", "x"), citizen("b", "y")]),
    AGEGE,
  );
  const three = unitDetail(
    collate([citizen("a", "x"), citizen("b", "y"), citizen("c", "z")]),
    AGEGE,
  );
  t.is(one.status, "single");
  t.is(two.status, "corroborated");
  t.ok(
    one.confidence < two.confidence && two.confidence < three.confidence,
    `${one.confidence} < ${two.confidence} < ${three.confidence}`,
  );

  // The same photo from ten keys is still one source
  const reposted = unitDetail(
    collate("abcdefghij".split("").map((k) => citizen(k, "same"))),
    AGEGE,
  );
  t.is(reposted.status, "single");
  t.is(reposted.confidence, one.confidence);

  // Rival party agents agreeing beats any number of citizens
  const signed = unitDetail(
    collate([agent("a", "LP"), agent("b", "APC")]),
    AGEGE,
  );
  t.is(signed.status, "countersigned");
  t.ok(signed.confidence > three.confidence);
});

test("a sheet that leaves the optional EC8A numbers blank still agrees", (t) => {
  const u = unitDetail(
    collate([
      citizen("a", "x"),
      citizen("b", "y"),
      citizen("c", "z", votes, null),
    ]),
    AGEGE,
  );
  t.is(u.status, "corroborated");
  t.is(u.claims.length, 1);
  t.is(
    u.form.registered,
    600,
    "the form comes from the sheets that filled it in",
  );
  t.absent(u.flags.includes("formMismatch"));

  const split = unitDetail(
    collate([
      citizen("a", "x"),
      citizen("b", "y", votes, { ...form, registered: 650 }),
    ]),
    AGEGE,
  );
  t.is(split.claims.length, 1, "same votes, one claim");
  t.ok(split.flags.includes("formMismatch"));
});

test("conflicting sheets are flagged and lower confidence", (t) => {
  const forged = { ...votes, APC: 400 };
  const c = collate([
    citizen("a", "x"),
    citizen("b", "y"),
    citizen("c", "z", forged, { ...form, valid: 570 }),
  ]);
  const u = unitDetail(c, AGEGE);
  t.is(u.status, "contested");
  t.ok(u.flags.includes("contested"));
  t.is(u.votes.APC, 120, "the better-supported figures still count");
  t.is(u.claims.length, 2);

  const tied = unitDetail(
    collate([citizen("a", "x"), citizen("b", "y", forged)]),
    AGEGE,
  );
  t.is(tied.counted, false, "an even split counts for nobody");
});

test("a sheet's own arithmetic is checked", (t) => {
  const bad = unitDetail(
    collate([
      citizen(
        "a",
        "x",
        { APC: 500, LP: 10 },
        {
          registered: 400,
          accredited: 450,
          valid: 500,
          rejected: 0,
          spoiled: 0,
          used: 480,
        },
      ),
    ]),
    AGEGE,
  );
  t.ok(bad.flags.includes("overAccredited"));
  t.ok(bad.flags.includes("overVoted"));
  t.ok(bad.flags.includes("sumMismatch"));
  t.ok(bad.flags.includes("unreconciled"));
  t.ok(bad.flags.includes("turnoutExtreme"));
  t.ok(bad.flags.includes("landslide"));
  t.alike(unitDetail(collate([citizen("a", "x")]), AGEGE).flags, []);
});

test("units roll up ward to LGA to state to nation, with coverage and turnout", (t) => {
  const subs = [];
  // 12 units in one Agege ward, one with stuffed turnout, plus a unit INEC
  // created after the gazetteer (unit 900) and one in Kano
  for (let p = 1; p <= 12; p++) {
    const unit = `24-01-05-${String(p).padStart(3, "0")}`;
    const f =
      p === 12
        ? { ...form, accredited: 590 }
        : { ...form, accredited: 290 + p };
    subs.push(citizen("c" + p, "photo" + p, votes, f, unit));
  }
  subs.push(citizen("n", "new", votes, form, "24-01-05-900"));
  subs.push(
    citizen(
      "k",
      "kano",
      { APC: 50, NNPP: 200 },
      { registered: 500, accredited: 260, valid: 250 },
      "20-01-01-001",
    ),
  );
  const c = collate(subs);

  const ward = rollup(c, parseUnit("24-01-05-001"), "ward", gaz);
  t.is(
    ward.units.reported,
    13,
    "the unit missing from the gazetteer still counts",
  );
  t.is(ward.votes.LP, 13 * 140);
  t.ok(ward.coverage > 0 && ward.coverage <= 13 / ward.units.expected + 1e-9);
  t.ok(
    ward.flags.turnoutOutlier >= 1,
    "the stuffed unit stands out from its LGA",
  );

  const lagos = rollup(c, parseUnit(AGEGE), "state", gaz);
  t.is(lagos.name, "Lagos");
  t.is(lagos.units.expected, gaz.count(parseUnit(AGEGE), "state"));
  t.ok(lagos.turnout > 0.45 && lagos.turnout < 0.6);

  const nation = rollup(c, 0, "national", gaz);
  t.is(nation.units.reported, 14);
  t.is(nation.votes.NNPP, 200);
  t.is(Object.keys(nation.votes)[0], "LP", "parties ordered by votes");

  const states = children(c, 0, "national", gaz);
  t.is(states.length, 37);
  t.is(states.filter((s) => s.units.reported > 0).length, 2);

  const units = children(c, parseUnit(AGEGE), "ward", gaz);
  t.ok(
    units.some((u) => u.code === parseUnit("24-01-05-900")),
    "new unit listed under its ward",
  );
});

test("invented last digits fail the uniformity test", (t) => {
  const honest = [];
  const forged = [];
  const rand = prng(7);
  for (let p = 1; p <= 80; p++) {
    const unit = `24-01-05-${String(p).padStart(3, "0")}`;
    honest.push(
      citizen(
        "h" + p,
        "h" + p,
        { APC: 40 + rand(300), LP: 40 + rand(300) },
        null,
        unit,
      ),
    );
    // A fabricator who likes round-ish numbers ending in 0 and 5
    forged.push(
      citizen(
        "f" + p,
        "f" + p,
        { APC: 50 + 5 * rand(60), LP: 50 + 5 * rand(60) },
        null,
        unit,
      ),
    );
  }
  t.is(
    rollup(collate(honest), parseUnit(AGEGE), "ward").lastDigit.suspicious,
    false,
  );
  t.is(
    rollup(collate(forged), parseUnit(AGEGE), "ward").lastDigit.suspicious,
    true,
  );
});

// mulberry32: a small PRNG whose low digits are uniform (a 32-bit LCG's are not)
function prng(seed) {
  return (n) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

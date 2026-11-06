import test from "brittle";
import Corestore from "corestore";
import b4a from "b4a";
import Citizens from "../lib/citizens.js";
import { collate, unitDetail } from "../lib/collate.js";

const ELECTION = b4a.alloc(32, 7);
const AGEGE = "24-01-05-012";
const votes = { APC: 120, LP: 140, PDP: 30 };
const form = { registered: 600, accredited: 300, valid: 290, rejected: 10 };

async function citizen(t, opts) {
  const store = new Corestore(await t.tmp());
  const c = new Citizens(store, ELECTION, opts);
  await c.ready();
  t.teardown(async () => {
    await c.close();
    await store.close();
  });
  return c;
}

// Corestore replication plus the gossip channel, over one stream pair
function link(t, a, b) {
  const s1 = a.store.replicate(true);
  const s2 = b.store.replicate(false);
  s1.pipe(s2).pipe(s1);
  a.attach(s1);
  b.attach(s2);
  t.teardown(() => {
    s1.destroy();
    s2.destroy();
  });
}

function until(c, test) {
  return new Promise((resolve) => {
    const check = () => test() && (c.off("update", check), resolve());
    c.on("update", check);
    check();
  });
}

test("a sheet spreads by gossip to peers that never met its author", async (t) => {
  const a = await citizen(t);
  const b = await citizen(t, { seedPhotos: true }); // relays photos too
  const c = await citizen(t);
  link(t, a, b);
  link(t, b, c);

  const photo = b4a.from("EC8A photo taken at Agege");
  await a.submit({ unit: AGEGE, votes, form, photo });

  await until(c, () => c.submissions().length === 1);
  const [sub] = c.submissions();
  t.is(sub.unit, AGEGE);
  t.is(sub.who, b4a.toString(a.key, "hex"));
  t.alike(sub.extraction, { method: "typed" });

  // C fetches A's photo through B, which seeded it, and checks the hash
  t.alike(await c.photo(a.key, AGEGE), photo);
});

test("matching sheets from different citizens raise confidence on every peer", async (t) => {
  const a = await citizen(t);
  const b = await citizen(t);
  const c = await citizen(t);
  link(t, a, b);
  link(t, b, c);

  await a.submit({ unit: AGEGE, votes, form, photo: b4a.from("photo one") });
  await b.submit({ unit: AGEGE, votes, form, photo: b4a.from("photo two") });
  await c.submit({
    unit: AGEGE,
    votes: { ...votes, APC: 400 },
    form,
    photo: b4a.from("photo three"),
  });

  for (const peer of [a, c]) {
    await until(peer, () => peer.submissions().length === 3);
    const u = unitDetail(collate(peer.submissions()), AGEGE);
    t.is(u.status, "contested");
    t.is(u.votes.APC, 120, "two agreeing photos outweigh one");
  }

  // A newer sheet from the same citizen replaces their old one
  await c.submit({
    unit: AGEGE,
    votes,
    form,
    photo: b4a.from("photo three, retaken"),
  });
  await until(a, () => a.submissions().every((s) => s.votes.APC === 120));
  const u = unitDetail(collate(a.submissions()), AGEGE);
  t.is(u.status, "corroborated");
  t.is(u.sources, 3);
});

test("bad sheets are refused at the source and ignored by readers", async (t) => {
  const a = await citizen(t);
  await t.exception(
    () => a.submit({ unit: "Lagos", votes, photo: b4a.from("x") }),
    /polling unit/,
  );
  await t.exception(
    () => a.submit({ unit: AGEGE, votes: { APC: -1 }, photo: b4a.from("x") }),
    /vote/,
  );
  await t.exception(
    () =>
      a.submit({
        unit: AGEGE,
        votes,
        form: { registered: "lots" },
        photo: b4a.from("x"),
      }),
    /form/,
  );
  await t.exception(
    () =>
      a.submit({
        unit: AGEGE,
        votes,
        photo: b4a.from("x"),
        extraction: { method: "guess" },
      }),
    /extraction/,
  );

  // Someone else's tampered client writing junk straight to its core
  const b = await citizen(t);
  await b.core.append({ unit: AGEGE, votes: "all of them" });
  await b.core.append({ unit: AGEGE, votes, photo: { hash: "nope" } });
  link(t, a, b);
  await new Promise((r) => setTimeout(r, 500));
  t.is(a.submissions().length, 0);
});

test("a restarted peer still knows sources it heard of, with no one online", async (t) => {
  const a = await citizen(t);
  const dir = await t.tmp();
  let store = new Corestore(dir);
  let b = new Citizens(store, ELECTION);
  await b.ready();
  link(t, a, b);
  await a.submit({ unit: AGEGE, votes, form, photo: b4a.from("photo") });
  await until(b, () => b.submissions().length === 1);
  await b.close();
  await store.close();

  // Same storage, no connections at all
  store = new Corestore(dir);
  b = new Citizens(store, ELECTION);
  await b.ready();
  t.teardown(async () => {
    await b.close();
    await store.close();
  });
  t.is(b.submissions().length, 1);
  t.is(b.submissions()[0].who, b4a.toString(a.key, "hex"));
});

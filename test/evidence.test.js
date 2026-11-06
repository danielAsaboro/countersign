import test from "brittle";
import Corestore from "corestore";
import b4a from "b4a";
import { replicate, sync } from "autobase-test-helpers";
import Countersign from "../lib/countersign.js";
import Citizens from "../lib/citizens.js";
import { anchorOf, verifyAnchor, makeCapture } from "../lib/capture.js";
import { annotate } from "../lib/evidence.js";
import { collate, unitDetail } from "../lib/collate.js";

const AGEGE = "24-01-05-012";
const votes = { APC: 120, LP: 140, PDP: 30 };

async function election(t) {
  const peers = [];
  const make = async (bootstrap) => {
    const store = new Corestore(await t.tmp());
    const p = new Countersign(store, { bootstrap, ackInterval: 10 });
    await p.ready();
    t.teardown(async () => {
      await p.close();
      await store.close();
    });
    peers.push(p);
    return p;
  };
  const convener = await make(null);
  const ada = await make(convener.key);
  await convener.addAgent(ada.writerKey, { name: "Ada", party: "LP" });
  const done = replicate(peers.map((p) => p.base));
  t.teardown(done, { order: -Infinity });
  const settle = () => sync(peers.map((p) => p.base));
  await settle();
  return { convener, ada, settle };
}

test("an edited photo is refused before it is signed", async (t) => {
  const { ada } = await election(t);
  const photo = b4a.from("the sheet as the camera saw it");
  const capture = makeCapture(photo);
  const edited = b4a.from("the sheet after someone touched it up");
  await t.exception(
    () => ada.submitSheet({ unit: AGEGE, votes, photo: edited, capture }),
    /changed after it was taken/,
  );
  await ada.submitSheet({ unit: AGEGE, votes, photo, capture });
});

test("a capture stamp proves the photo came after a point in the election log", async (t) => {
  const { convener, ada, settle } = await election(t);
  await convener.describeElection({
    name: "Lagos governorship",
    convener: "Yiaga Africa",
  });
  await settle();

  // The agent stamps from its own replica of the convener's core
  const early = await anchorOf(ada.store, convener.key);
  t.ok(early.length > 0);
  t.is(
    await verifyAnchor(convener.store, convener.key, early),
    "ok",
    "any peer can check it",
  );

  const forged = {
    ...early,
    hash: early.hash.replace(/^./, (c) => (c === "0" ? "1" : "0")),
  };
  t.is(
    await verifyAnchor(convener.store, convener.key, forged),
    "bad",
    "a made-up hash is caught",
  );
  t.is(
    await verifyAnchor(
      convener.store,
      convener.key,
      { ...early, length: early.length + 50 },
      { timeout: 200 },
    ),
    "unknown",
  );

  await convener.closePolls();
  await settle();
  const polls = await ada.getPolls();
  t.ok(polls.closed);
  const late = await anchorOf(ada.store, convener.key);
  t.ok(late.length >= polls.length);

  const subs = [
    {
      unit: AGEGE,
      source: "citizen",
      who: "a",
      photo: "p1",
      votes,
      capture: { ...makeCapture(b4a.from("1")), anchor: early },
    },
    {
      unit: AGEGE,
      source: "citizen",
      who: "b",
      photo: "p2",
      votes,
      capture: { ...makeCapture(b4a.from("2")), anchor: late },
    },
    {
      unit: AGEGE,
      source: "citizen",
      who: "c",
      photo: "p3",
      votes,
      capture: { ...makeCapture(b4a.from("3")), anchor: forged },
    },
  ];
  await annotate(ada.store, convener.key, subs, polls);
  t.alike(
    subs.map((s) => s.evidence),
    [
      { anchor: "ok", afterClose: false },
      { anchor: "ok", afterClose: true },
      { anchor: "bad", afterClose: null },
    ],
  );

  const u = unitDetail(collate(subs), AGEGE);
  t.ok(u.flags.includes("beforeClose"));
  t.is(
    (
      await annotate(ada.store, convener.key, [{ unit: AGEGE, votes }], polls)
    )[0].evidence.afterClose,
    null,
    "no stamp says nothing about when",
  );
  t.ok(u.flags.includes("badStamp"));
  t.is(
    u.claims[0].photos,
    2,
    "the sheet with a made-up stamp carries no weight",
  );
});

test("citizens' sheets carry the capture record to every peer", async (t) => {
  const { convener, settle } = await election(t);
  await convener.describeElection({ name: "x", convener: "y" });
  await settle();
  const store = new Corestore(await t.tmp());
  const c = new Citizens(store, convener.key);
  await c.ready();
  t.teardown(async () => {
    await c.close();
    await store.close();
  });
  const photo = b4a.from("citizen photo");
  const capture = {
    ...makeCapture(photo, { location: { lat: 6.62, lon: 3.32, accuracy: 15 } }),
    anchor: null,
  };
  await t.exception(
    () => c.submit({ unit: AGEGE, votes, photo: b4a.from("other"), capture }),
    /changed/,
  );
  await c.submit({ unit: AGEGE, votes, photo, capture });
  t.alike(c.submissions()[0].capture.location, {
    lat: 6.62,
    lon: 3.32,
    accuracy: 15,
  });
});

test("reused photos, far-apart sheets and IReV differences are flagged", (t) => {
  const at = (lat, lon) => ({
    ...makeCapture(b4a.from(lat + "," + lon)),
    location: { lat, lon, accuracy: 10 },
  });
  const c = collate([
    // One picture sent for two different units
    { unit: AGEGE, source: "citizen", who: "a", photo: "same", votes },
    { unit: "24-01-05-013", source: "citizen", who: "b", photo: "same", votes },
    // Two sheets of one unit taken 30 km apart (Agege vs Lekki)
    {
      unit: "24-01-05-014",
      source: "citizen",
      who: "c",
      photo: "c",
      votes,
      capture: at(6.62, 3.32),
    },
    {
      unit: "24-01-05-014",
      source: "citizen",
      who: "d",
      photo: "d",
      votes,
      capture: at(6.44, 3.55),
    },
    // INEC's IReV upload says something else
    {
      unit: AGEGE,
      origin: "irev",
      source: "citizen",
      who: "e",
      photo: "irev",
      votes: { ...votes, APC: 320 },
    },
  ]);
  t.ok(unitDetail(c, AGEGE).flags.includes("photoReused"));
  t.ok(unitDetail(c, "24-01-05-013").flags.includes("photoReused"));
  t.ok(unitDetail(c, "24-01-05-014").flags.includes("locationSpread"));
  t.ok(unitDetail(c, AGEGE).flags.includes("irevMismatch"));
  t.is(
    unitDetail(c, AGEGE).sources,
    1,
    "the IReV reading is not counted as a source",
  );
});

import test from "brittle";
import Corestore from "corestore";
import b4a from "b4a";
import { replicate, sync } from "autobase-test-helpers";
import Countersign from "../lib/countersign.js";

const photo = (text) => b4a.from("EC8A photo: " + text);

// Builds an election with a convener, one desk per party and one agent per name given.
async function election(t, agents = []) {
  const peers = [];
  const make = async (bootstrap) => {
    const store = new Corestore(await t.tmp());
    const peer = new Countersign(store, { bootstrap, ackInterval: 10 });
    await peer.ready();
    t.teardown(async () => {
      await peer.close();
      await store.close();
    });
    peers.push(peer);
    return peer;
  };

  const convener = await make(null);
  const desks = {};
  for (const party of ["APC", "LP", "PDP"]) {
    desks[party] = await make(convener.key);
    await convener.addDesk(desks[party].writerKey, {
      name: party + " situation room",
      party,
    });
  }

  const done = replicate(peers.map((p) => p.base));
  t.teardown(done, { order: -Infinity });
  await settle(peers);

  const out = {};
  for (const [name, party] of agents) {
    out[name] = await make(convener.key);
    await desks[party].addAgent(out[name].writerKey, { name });
  }

  // New peers need to join the replication mesh too.
  if (agents.length) {
    const more = replicate(peers.map((p) => p.base));
    t.teardown(more, { order: -Infinity });
    await settle(peers);
  }

  return { convener, desks, agents: out, peers };
}

function settle(peers) {
  return sync(peers.map((p) => p.base));
}

test("rival agents agreeing make a unit count toward the totals", async (t) => {
  const { agents, peers, convener } = await election(t, [
    ["ada", "LP"],
    ["bola", "PDP"],
  ]);
  const votes = { APC: 120, LP: 301, PDP: 98 };

  await agents.ada.submitSheet({
    unit: "LA-01-05-012",
    votes,
    photo: photo("ada"),
  });
  await settle(peers);
  t.is((await convener.getUnit("LA-01-05-012")).status, "pending");
  t.alike(await convener.getTotals(), {});

  await agents.bola.submitSheet({
    unit: "LA-01-05-012",
    votes,
    photo: photo("bola"),
  });
  await settle(peers);

  for (const peer of peers) {
    const unit = await peer.getUnit("LA-01-05-012");
    t.is(unit.status, "corroborated");
    t.alike(await peer.getTotals(), votes);
  }
  t.alike(await convener.getSummary(), {
    units: 1,
    corroborated: 1,
    disputed: 0,
    pending: 0,
  });
});

test("a disagreement is disputed and an agent correction resolves it", async (t) => {
  const { agents, peers, convener } = await election(t, [
    ["ada", "LP"],
    ["chidi", "APC"],
  ]);
  const honest = { APC: 120, LP: 301, PDP: 98 };

  await agents.ada.submitSheet({
    unit: "KN-02-11-004",
    votes: honest,
    photo: photo("ada"),
  });
  await agents.chidi.submitSheet({
    unit: "KN-02-11-004",
    votes: { APC: 420, LP: 1, PDP: 98 },
    photo: photo("chidi"),
  });
  await settle(peers);

  const disputed = await convener.getUnit("KN-02-11-004");
  t.is(disputed.status, "disputed");
  t.is(disputed.claims.length, 2);
  t.alike(await convener.getTotals(), {});

  await agents.chidi.submitSheet({
    unit: "KN-02-11-004",
    votes: honest,
    photo: photo("chidi 2"),
  });
  await settle(peers);

  t.is((await convener.getUnit("KN-02-11-004")).status, "corroborated");
  t.alike(await convener.getTotals(), honest);
  t.is(
    (await convener.getSheets("KN-02-11-004")).length,
    2,
    "the correction replaced the old sheet",
  );
});

test("a desk cannot add agents for another party, and desks cannot submit", async (t) => {
  const { desks, peers, convener } = await election(t);
  const outsider = new Corestore(await t.tmp());
  const stranger = new Countersign(outsider, { bootstrap: convener.key });
  await stranger.ready();
  t.teardown(async () => {
    await stranger.close();
    await outsider.close();
  });

  await desks.APC.addAgent(stranger.writerKey, {
    name: "fake LP agent",
    party: "LP",
  });
  await desks.APC.submitSheet({
    unit: "OY-03-01-001",
    votes: { APC: 1 },
    photo: photo("desk"),
  });
  await settle(peers);

  t.is(await convener.getMember(stranger.writerKey), null);
  t.is(await convener.getUnit("OY-03-01-001"), null);
  const reasons = (await convener.listRejected()).map((r) => r.reason).sort();
  t.alike(reasons, [
    "a desk can only add agents for its own party",
    "only party agents can submit sheets",
  ]);
});

test("anyone can fetch a sheet photo from the agent and check it", async (t) => {
  const { agents, peers, convener } = await election(t, [["ada", "LP"]]);
  const picture = photo("the real sheet");

  await agents.ada.submitSheet({
    unit: "RI-04-07-020",
    votes: { LP: 9 },
    photo: picture,
  });
  await settle(peers);

  const fetched = await convener.getPhoto("RI-04-07-020", agents.ada.writerKey);
  t.alike(fetched, picture);
});

test("a read-only observer with just the key sees the same totals", async (t) => {
  const { agents, peers, convener } = await election(t, [
    ["ada", "LP"],
    ["bola", "PDP"],
  ]);
  const votes = { APC: 5, LP: 7, PDP: 3 };
  await agents.ada.submitSheet({
    unit: "FC-01-01-001",
    votes,
    photo: photo("a"),
  });
  await agents.bola.submitSheet({
    unit: "FC-01-01-001",
    votes,
    photo: photo("b"),
  });
  await settle(peers);

  const store = new Corestore(await t.tmp());
  const observer = new Countersign(store, { bootstrap: convener.key });
  await observer.ready();
  t.teardown(async () => {
    await observer.close();
    await store.close();
  });

  const all = [...peers, observer];
  const done = replicate(all.map((p) => p.base));
  t.teardown(done, { order: -Infinity });
  await settle(all);

  t.absent(observer.base.writable);
  t.ok(
    observer.base.view.extension,
    "the view has the Hyperbee extension, so a cold read asks a peer which blocks to fetch",
  );
  t.alike(await observer.getTotals(), votes);
});

test("the convener names the election and agents carry their polling unit", async (t) => {
  const { convener, desks, peers } = await election(t);
  const store = new Corestore(await t.tmp());
  const agent = new Countersign(store, { bootstrap: convener.key });
  await agent.ready();
  t.teardown(async () => {
    await agent.close();
    await store.close();
  });
  const all = [...peers, agent];
  const done = replicate(all.map((p) => p.base));
  t.teardown(done, { order: -Infinity });

  await convener.describeElection({
    name: "Lagos governorship",
    convener: "Yiaga Africa",
  });
  await desks.LP.describeElection({ name: "Hijacked", convener: "LP" });
  await desks.LP.addAgent(agent.writerKey, {
    name: "Ada",
    unit: "LA-01-05-012",
  });
  await settle(all);

  t.alike(await agent.getElection(), {
    name: "Lagos governorship",
    convener: "Yiaga Africa",
  });
  t.is((await agent.getRole()).unit, "LA-01-05-012");
  t.is((await agent.listMembers()).length, 4);
});

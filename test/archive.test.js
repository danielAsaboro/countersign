import test from "brittle";
import Corestore from "corestore";
import b4a from "b4a";
import { replicate, sync } from "autobase-test-helpers";
import Countersign from "../lib/countersign.js";
import Archive from "../lib/archive.js";

test("the archive mirrors the signed log and readers fetch only what they open", async (t) => {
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
  const settle = () => sync(peers.map((p) => p.base));

  const convener = await make(null);
  const ada = await make(convener.key);
  const bola = await make(convener.key);
  await convener.addAgent(ada.writerKey, { name: "Ada", party: "LP" });
  await convener.addAgent(bola.writerKey, { name: "Bola", party: "PDP" });
  const done = replicate(peers.map((p) => p.base));
  t.teardown(done, { order: -Infinity });
  await settle();

  // Big enough photos that each spans several blob blocks
  const photo = (who) => b4a.alloc(200 * 1024, who);
  const votes = { APC: 120, LP: 301, PDP: 98 };
  for (const unit of ["LA-01-05-012", "LA-01-05-019", "LA-12-02-004"]) {
    await ada.submitSheet({ unit, votes, photo: photo("a" + unit) });
    await bola.submitSheet({ unit, votes, photo: photo("b" + unit) });
  }
  await settle();

  const archive = new Archive(convener.store);
  await archive.ready();
  t.teardown(() => archive.close());
  t.ok((await archive.publish(convener)) > 0, "first publish writes files");
  t.is(await archive.publish(convener), 0, "nothing changed, nothing written");

  // A reader with only the archive key: no Autobase, no membership
  const readerStore = new Corestore(await t.tmp());
  t.teardown(() => readerStore.close());
  const a = convener.store.replicate(true);
  const b = readerStore.replicate(false);
  a.pipe(b).pipe(a);
  t.teardown(() => {
    a.destroy();
    b.destroy();
  });

  const reader = new Archive(readerStore, archive.key);
  await reader.ready();
  t.teardown(() => reader.close());

  await reader.update();
  const results = await reader.results();
  t.is(results.summary.corroborated, 3);
  t.alike(results.totals, { APC: 360, LP: 903, PDP: 294 });

  const got = await reader.photo(
    "LA-01-05-019",
    b4a.toString(ada.writerKey, "hex"),
  );
  t.alike(got, photo("aLA-01-05-019"), "photo matches the signed hash");

  const held = await reader.held();
  t.ok(
    held.blobs.have < held.blobs.length / 3,
    `sparse: ${held.blobs.have} of ${held.blobs.length} blob blocks`,
  );
});

import test from "brittle";
import Corestore from "corestore";
import b4a from "b4a";
import { swarmKeyPair } from "../lib/network.js";

test("the network identity is stable and kept apart from named logs", async (t) => {
  const dir = await t.tmp();
  let store = new Corestore(dir);
  const first = await swarmKeyPair(store);

  // A log with the same name, or the old identity name, signs with a different key.
  const log = store.get({ name: "swarm" });
  await log.ready();
  t.absent(b4a.equals(log.keyPair.publicKey, first.publicKey), "a log named swarm has its own key");
  const old = await store.createKeyPair("countersign-swarm");
  t.absent(b4a.equals(old.publicKey, first.publicKey), "not the pre-namespace identity");
  await store.close();

  store = new Corestore(dir);
  const again = await swarmKeyPair(store);
  t.ok(b4a.equals(again.publicKey, first.publicKey), "same key after a restart");
  await store.close();
});

import crypto from "hypercore-crypto";
import b4a from "b4a";

// The network identity is derived on a namespace reserved for it. Corestore's
// createKeyPair(name) uses the same key space as named logs, so a log that
// happened to be called "countersign-swarm" would sign with the network key.
// No namespace() chain can reach this one: it is hashed from its own label,
// the way Corestore makes its own root namespace.
const [IDENTITY] = crypto.namespace("countersign/identity", 1);

export function swarmKeyPair(store) {
  return store.createKeyPair("swarm", IDENTITY);
}

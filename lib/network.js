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

// --relay takes one or more blind-relay public keys, comma separated, for
// Hyperswarm's relayThrough. Hyperswarm uses them only when this device's NAT
// is random, or after a punch fails with one of the errors that call for a
// relay, so a coordinator facing many phones behind random NATs is not held
// to one punch every twenty seconds.
export function relayKeys(value) {
  if (!value) return null;
  const keys = value
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean)
    .map((k) => {
      if (!/^[0-9a-f]{64}$/i.test(k)) {
        throw new Error("A relay key is 64 hex characters: " + k);
      }
      return b4a.from(k, "hex");
    });
  return keys.length ? keys : null;
}

// Structural sharing for the plain JSON a peer sends, after TanStack Query's
// replaceEqualDeep: whatever is deep-equal to what the store already holds
// comes back as the held object, so a hook reading it sees no change.

const isPlain = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && Object.getPrototypeOf(x) === Object.prototype

export function share<T>(prev: unknown, next: T): T {
  if (Object.is(prev, next)) return prev as T
  if (Array.isArray(prev) && Array.isArray(next)) {
    return pick(
      prev,
      next,
      next.map((x, i) => share(prev[i], x))
    ) as T
  }
  if (isPlain(prev) && isPlain(next)) {
    const keys = Object.keys(next)
    let same = keys.length === Object.keys(prev).length
    const out: Record<string, unknown> = {}
    for (const k of keys) {
      out[k] = share(prev[k], next[k])
      if (out[k] !== prev[k] || !(k in prev)) same = false
    }
    return (same ? prev : out) as T
  }
  return next
}

// The held list if nothing changed, the incoming one if nothing was reused
function pick<T>(prev: T[], next: T[], out: T[]) {
  if (out.length === prev.length && out.every((x, i) => x === prev[i])) return prev
  return out.every((x, i) => x === next[i]) ? next : out
}

// A list of records matched by key rather than position, so one record added
// at the top doesn't make every record after it look new
export function shareList<T>(prev: T[], next: T[], keyOf: (x: T) => string): T[] {
  const held = new Map(prev.map((x) => [keyOf(x), x]))
  return pick(
    prev,
    next,
    next.map((x) => share(held.get(keyOf(x)), x))
  )
}

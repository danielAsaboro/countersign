// Requests to the worklet waiting for their reply, by id. A handle, so it
// lives with the live peer and never in a store. When the worklet stops,
// crashes or is replaced, every waiting call is rejected, so no screen awaits
// a reply that can no longer come.

type Reply = { id: number; ok: boolean; result?: unknown; error?: string }

export function createCalls() {
  const waiting = new Map<number, { resolve(v: unknown): void; reject(e: Error): void }>()
  let nextId = 0

  return {
    get size() {
      return waiting.size
    },

    // Sends one request through `write`; rejects at once if it can't be sent
    open<T>(write: ((line: string) => void) | null, cmd: string, args: object): Promise<T> {
      if (!write) return Promise.reject(new Error(`Peer is not running (${cmd})`))
      const id = ++nextId
      return new Promise<T>((resolve, reject) => {
        waiting.set(id, { resolve: resolve as (v: unknown) => void, reject })
        try {
          write(JSON.stringify({ id, cmd, args }) + '\n')
        } catch (err) {
          waiting.delete(id)
          reject(err as Error)
        }
      })
    },

    // A reply from the worklet; one with no waiting call is ignored
    settle(msg: Reply) {
      const call = waiting.get(msg.id)
      if (!call) return
      waiting.delete(msg.id)
      if (msg.ok) call.resolve(msg.result)
      else call.reject(new Error(msg.error))
    },

    rejectAll(reason: string) {
      const calls = [...waiting.values()]
      waiting.clear()
      for (const call of calls) call.reject(new Error(reason))
    }
  }
}

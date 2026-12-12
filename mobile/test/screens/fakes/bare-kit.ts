// react-native-bare-kit without the native Bare thread. src/live.ts, src/calls.ts
// and src/state run unchanged against it; only the worklet's side of the IPC
// line protocol is played here: `ready`, `announced` and `state` events on
// start, and a reply to each request by its `cmd`. Tests change the view
// (worklet.state), answer a request by hand (worklet.hold), make it fail
// (worklet.fail) or stop the worklet (worklet.crash).

import { jest } from '@jest/globals'
import b4a from 'b4a'
import { children, collate, rollup, unitDetail } from '../../../../lib/collate.js'
import { formatUnit } from '../../../../lib/geo.js'
import type { LiveState } from '../../../src/state/fromLive'
import { units } from '../../../src/mock'
import { ELECTION, WRITER, liveState, place } from '../fixtures'

type Request = { id: number; cmd: string; args: any }
type Listener = (data?: unknown) => void

// What the worklet answers when a test has said nothing else
const answers: Record<string, (args: any) => unknown> = {
  unitName: (args) => place(args.unit),
  photo: () => null,
  capture: () => null,
  // The gazetteer, cut down to the sample units
  searchUnits: ({ q }) =>
    units
      .map((u, i) => ({ code: i + 1, unit: u.unit, name: u.place }))
      .filter((u) => u.name.toLowerCase().includes(q.toLowerCase())),
  // Collated by the same lib/collate.js the worklet runs, over no citizen sheets
  area: ({ level, code }) => {
    const c = collate([])
    if (level === 'unit') return { unit: unitDetail(c, formatUnit(code)), name: null }
    return { area: rollup(c, code, level), children: children(c, code, level) }
  },
  describe: () => null,
  submit: () => ({ outcome: 'sent' }),
  cite: () => ({ outcome: 'sent' })
}

export class Worklet {
  args: string[] = []
  private listeners = new Map<string, Set<Listener>>()

  IPC = {
    on: (event: string, fn: Listener) => {
      if (!this.listeners.has(event)) this.listeners.set(event, new Set())
      this.listeners.get(event)!.add(fn)
    },
    write: jest.fn((data: Uint8Array) => {
      for (const line of b4a.toString(data).split('\n').filter(Boolean)) {
        this.request(JSON.parse(line))
      }
    })
  }

  start(_filename: string, _source: unknown, args: string[]) {
    this.args = args
    worklet.current = this
    worklet.started.push(args[1] || null)
    // live.ts attaches its IPC listeners just after start(), so speak a tick
    // later. A promise, not queueMicrotask: renderRouter turns on Jest's fake
    // timers, which hold queueMicrotask until they are advanced
    Promise.resolve().then(() => {
      if (worklet.current !== this) return
      this.send({ event: 'ready', key: args[1] || ELECTION, writerKey: WRITER, convener: !args[1] })
      this.send({ event: 'announced' })
      if (worklet.state) this.send({ event: 'state', state: worklet.state })
    })
  }

  // Like the real one: terminating destroys the IPC stream, which closes
  terminate = jest.fn(() => this.emit('close'))

  send(msg: object) {
    this.emit('data', b4a.from(JSON.stringify(msg) + '\n'))
  }

  emit(event: string, data?: unknown) {
    for (const fn of this.listeners.get(event) ?? []) fn(data)
  }

  private request(req: Request) {
    worklet.requests.push(req)
    const held = worklet.held.get(req.cmd)
    if (held) {
      worklet.held.delete(req.cmd)
      held.resolve(req)
      return
    }
    const failure = worklet.failures.get(req.cmd)
    Promise.resolve().then(() => {
      if (failure !== undefined) this.send({ id: req.id, ok: false, error: failure })
      else this.send({ id: req.id, ok: true, result: (answers[req.cmd] ?? (() => null))(req.args) })
    })
  }
}

type Held = { resolve(req: Request): void }

export const worklet = {
  // The view the next worklet reports on start; null reports none (still syncing)
  state: null as LiveState | null,
  current: null as Worklet | null,
  // The election key each start was given (null when starting a new election)
  started: [] as (string | null)[],
  requests: [] as Request[],
  held: new Map<string, Held>(),
  failures: new Map<string, string>(),

  reset(state: LiveState | null = liveState()) {
    worklet.state = state
    worklet.current = null
    worklet.started = []
    worklet.requests = []
    worklet.held.clear()
    worklet.failures.clear()
  },

  // A new view, as after a sync
  push(state: LiveState) {
    worklet.state = state
    worklet.current?.send({ event: 'state', state })
  },

  // The next `cmd` request waits for the test: resolves with it, to reply by hand
  hold(cmd: string) {
    return new Promise<Request>((resolve) => worklet.held.set(cmd, { resolve }))
  },

  reply(req: Request, result: unknown) {
    worklet.current?.send({ id: req.id, ok: true, result })
  },

  // Every `cmd` request is refused with this error
  fail(cmd: string, error: string) {
    worklet.failures.set(cmd, error)
  },

  // The worklet exits on its own (a crash, or the OS ended it)
  crash() {
    const w = worklet.current
    worklet.current = null
    w?.emit('close')
  },

  sent(cmd: string) {
    return worklet.requests.filter((r) => r.cmd === cmd).map((r) => r.args)
  }
}

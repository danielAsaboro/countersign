import { File, Paths } from 'expo-file-system'
import { Worklet } from 'react-native-bare-kit'
import b4a from 'b4a'
import bundle from '../bundle/worklet.bundle.mjs'
import { createCalls } from './calls'
import { fromLive, type LiveState } from './state/fromLive'
import type { Peer, PeerHost } from './state/peer'
import type { Capture, SendOutcome } from './state/types'

// The real peer: worklet.js runs lib/countersign.js in a Bare thread, and each
// view it sends becomes a `peer/synced` action in the store

const session = new File(Paths.document, 'countersign-session.json')

export function createLivePeer(): Peer {
  let host: PeerHost
  let worklet: Worklet | null = null
  const calls = createCalls()
  let waiters: ((s: LiveState) => void)[] = []
  const ending: (() => void)[] = []
  let latest: LiveState | null = null
  let writerKey = ''

  function start(join: string | null) {
    stop('Peer restarted')
    latest = null
    writerKey = ''
    host.peerReset()
    const w = new Worklet()
    w.start('/worklet.bundle', bundle, [Paths.document.uri, join || ''])
    let buffered = ''
    w.IPC.on('data', (data: unknown) => {
      buffered += b4a.toString(data as Uint8Array)
      let nl
      while ((nl = buffered.indexOf('\n')) !== -1) {
        const msg = JSON.parse(buffered.slice(0, nl))
        buffered = buffered.slice(nl + 1)
        if (msg.event === 'ready') {
          writerKey = msg.writerKey
          host.peerReady({ key: msg.key, writerKey: msg.writerKey, convener: msg.convener })
        } else if (msg.event === 'announced') host.peerAnnounced()
        else if (msg.event === 'error') host.peerFailed(msg.error)
        else if (msg.event === 'state') {
          latest = msg.state
          host.peerSynced(fromLive(msg.state, writerKey))
          for (const fn of waiters.splice(0)) fn(msg.state)
        } else calls.settle(msg)
      }
    })
    // The worklet exited on its own (a crash, or the OS ended it)
    w.IPC.on('error', () => {}) // close follows
    w.IPC.on('close', () => {
      if (worklet !== w) return
      worklet = null
      calls.rejectAll('Peer stopped')
      giveUp()
    })
    worklet = w
  }

  function stop(reason = 'Peer stopped') {
    const w = worklet
    worklet = null
    calls.rejectAll(reason)
    giveUp()
    w?.terminate()
  }

  // A stopped worklet sends no more state: waits end now, not at their timeout
  function giveUp() {
    waiters.length = 0
    for (const end of ending.splice(0)) end()
  }

  function call<T = any>(cmd: string, args: object = {}): Promise<T> {
    const w = worklet
    return calls.open<T>(w && ((line) => w.IPC.write(b4a.from(line))), cmd, args)
  }

  // Resolves with the first state that passes `test`, or null after `ms` or
  // when the worklet stops
  function until(test: (s: LiveState) => boolean, ms: number) {
    return new Promise<LiveState | null>((resolve) => {
      const done = (s: LiveState | null) => {
        clearTimeout(timer)
        const i = ending.indexOf(end)
        if (i !== -1) ending.splice(i, 1)
        resolve(s)
      }
      const end = () => done(null)
      const timer = setTimeout(end, ms)
      ending.push(end)
      const check = (s: LiveState) => {
        if (test(s)) done(s)
        else waiters.push(check)
      }
      // Already true? A device that is already a member gets no further update
      if (latest) check(latest)
      else waiters.push(check)
    })
  }

  return {
    live: true,

    attach(h) {
      host = h
    },

    // Pick up the election this iPad was in last time
    boot() {
      try {
        if (session.exists) {
          const saved = JSON.parse(session.textSync())
          start(saved.join)
          host.sessionRestored({ watching: !!saved.watching, unit: saved.unit || '' })
        }
      } catch {}
    },

    stop: () => stop(),

    restart() {
      stop('Peer restarted')
      waiters = []
      latest = null
      writerKey = ''
      try {
        if (session.exists) session.delete()
      } catch {}
      host.peerReset()
    },

    save(saved) {
      try {
        session.write(JSON.stringify(saved))
      } catch {}
    },

    async join(key) {
      const k = key.trim().toLowerCase()
      if (!/^[0-9a-f]{64}$/.test(k)) return 'not-found'
      start(k)
      // Found once a peer has handed over the election's history
      const s = await until(
        (x) => x.peers > 0 && (x.members.length > 0 || x.election !== null),
        30000
      )
      return s ? 'found' : 'not-found'
    },

    async waitToBeAdded() {
      const s = await until((x) => x.role !== null && x.writable, 24 * 3600 * 1000)
      if (!s) throw new Error('Peer stopped')
    },

    async startElection(name, convener) {
      start(null)
      await until(() => true, 30000)
      await call('describe', { name, convener })
    },

    onboarded() {},

    submit(sheet, onStep) {
      const photo =
        sheet.photo ?? b4a.toString(b4a.from(`sample sheet ${sheet.unit} ${Date.now()}`), 'base64')
      // Party agents sign into the shared log; anyone else into their own core
      const asAgent = latest?.role?.role === 'agent' && !host.getState().session.watching
      const done = call<{ outcome: SendOutcome; reason?: string }>(asAgent ? 'submit' : 'cite', {
        unit: sheet.unit,
        votes: sheet.votes,
        form: sheet.form ?? null,
        photo,
        capture: sheet.capture ?? null
      })
      setTimeout(() => onStep('sending'), 400)
      return done
    },

    async addMember(m) {
      if (m.role === 'desk') await call('addDesk', { key: m.key, party: m.party, name: m.name })
      else await call('addAgent', { key: m.key, party: m.party, name: m.name, unit: m.unit })
    },

    photo: (unit, agent) => call<string | null>('photo', { unit, agent }),
    capture: (photo, location) => call<Capture>('capture', { photo, location }),
    area: (level, code) => call<any>('area', { level, code }),
    searchUnits: (q) => call('searchUnits', { q }),
    unitName: (unit) => call<string | null>('unitName', { unit })
  }
}

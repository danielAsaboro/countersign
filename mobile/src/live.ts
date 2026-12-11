import { File, Paths } from 'expo-file-system'
import { Worklet } from 'react-native-bare-kit'
import b4a from 'b4a'
import bundle from '../bundle/worklet.bundle.mjs'
import {
  peerAnnounced,
  peerFailed,
  peerReady,
  peerReset,
  peerSynced,
  sessionRestored
} from './state/actions'
import { fromLive, type LiveState } from './state/fromLive'
import type { Peer, PeerHost } from './state/peer'
import type { Capture, SendOutcome } from './state/types'

// The real peer: worklet.js runs lib/countersign.js in a Bare thread, and each
// view it sends becomes a `peer/synced` action in the store

const session = new File(Paths.document, 'countersign-session.json')

export function createLivePeer(): Peer {
  let host: PeerHost
  let worklet: Worklet | null = null
  const calls = new Map<number, (msg: any) => void>()
  let nextId = 0
  let waiters: ((s: LiveState) => void)[] = []
  let latest: LiveState | null = null
  let writerKey = ''

  function start(join: string | null) {
    worklet?.terminate()
    latest = null
    writerKey = ''
    host.dispatch(peerReset())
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
          host.dispatch(
            peerReady({ key: msg.key, writerKey: msg.writerKey, convener: msg.convener })
          )
        } else if (msg.event === 'announced') host.dispatch(peerAnnounced())
        else if (msg.event === 'error') host.dispatch(peerFailed(msg.error))
        else if (msg.event === 'state') {
          latest = msg.state
          host.dispatch(peerSynced(fromLive(msg.state, writerKey)))
          for (const fn of waiters.splice(0)) fn(msg.state)
        } else calls.get(msg.id)?.(msg)
      }
    })
    worklet = w
  }

  function stop() {
    worklet?.terminate()
    worklet = null
  }

  function call<T = any>(cmd: string, args: object = {}): Promise<T> {
    const id = ++nextId
    return new Promise((resolve, reject) => {
      calls.set(id, (msg) => {
        calls.delete(id)
        msg.ok ? resolve(msg.result) : reject(new Error(msg.error))
      })
      worklet?.IPC.write(b4a.from(JSON.stringify({ id, cmd, args }) + '\n'))
    })
  }

  // Resolves with the first state that passes `test`, or null after `ms`
  function until(test: (s: LiveState) => boolean, ms: number) {
    return new Promise<LiveState | null>((resolve) => {
      const timer = setTimeout(() => resolve(null), ms)
      const check = (s: LiveState) => {
        if (test(s)) {
          clearTimeout(timer)
          resolve(s)
        } else waiters.push(check)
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
          host.dispatch(sessionRestored({ watching: !!saved.watching, unit: saved.unit || '' }))
        }
      } catch {}
    },

    stop,

    restart() {
      stop()
      waiters = []
      latest = null
      writerKey = ''
      try {
        if (session.exists) session.delete()
      } catch {}
      host.dispatch(peerReset())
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
      await until((x) => x.role !== null && x.writable, 24 * 3600 * 1000)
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

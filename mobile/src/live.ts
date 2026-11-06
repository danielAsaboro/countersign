import { File, Paths } from 'expo-file-system'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Worklet } from 'react-native-bare-kit'
import b4a from 'b4a'
import bundle from '../bundle/worklet.bundle.mjs'
import {
  units as gazetteer,
  type Member,
  type Party,
  type Sheet,
  type Unit,
  type Votes
} from './mock'
import type { Feed, JoinState, Network, RoleKind, SendOutcome } from './store'

// The real peer: worklet.js runs lib/countersign.js in a Bare thread, and this
// hook mirrors its view into the same shape the screens already use.

type LiveSheet = {
  unit: string
  agent: string
  name: string
  party: Party
  votes: Votes
  at: string | null
}
type LiveUnit = {
  unit: string
  status: Unit['status']
  votes: Votes | null
  claims: Unit['claims']
  sheets: number
  sheetList: LiveSheet[]
}
type LiveMember = {
  key: string
  name: string
  party: Party
  role: 'desk' | 'agent'
  unit?: string | null
}
type LiveState = {
  election: { name: string; convener: string } | null
  role: {
    role: 'convener' | 'desk' | 'agent'
    party: Party | null
    name?: string
    unit?: string | null
  } | null
  units: LiveUnit[]
  members: LiveMember[]
  peers: number
  writable: boolean
  citizens: number
  myUploads: { unit: string; votes: Votes; form: Form | null; at: string }[]
}

// The EC8A numbers besides each party's votes
export type Form = Partial<
  Record<
    'registered' | 'accredited' | 'issued' | 'unused' | 'spoiled' | 'rejected' | 'valid' | 'used',
    number
  >
>
export type Level = 'national' | 'state' | 'lga' | 'ward' | 'unit'
export type Location = { lat: number; lon: number; accuracy: number }
// lib/capture.js: what a photo carries besides its pixels, fixed at the shutter
export type Capture = {
  photo: { hash: string; size: number }
  takenAt: string
  anchor: { length: number; hash: string } | null
  location: Location | null
  attestation: null
}

const session = new File(Paths.document, 'countersign-session.json')
const time = (iso: string | null) => (iso ? new Date(iso).toTimeString().slice(0, 5) : '')

function place(code: string) {
  const known = gazetteer.find((u) => u.unit === code)
  return known ? { place: known.place, ward: known.ward } : { place: code, ward: '' }
}

function newest(sheets: LiveSheet[]) {
  const at =
    sheets
      .map((s) => s.at || '')
      .sort()
      .pop() || null
  return { updated: time(at), updatedAt: at ?? undefined }
}

function toSheet(s: LiveSheet): Sheet {
  return {
    id: `${s.unit}-${s.agent}`,
    unit: s.unit,
    agent: s.agent,
    name: s.name,
    party: s.party,
    votes: s.votes,
    at: time(s.at)
  }
}

export function useLiveStore() {
  const worklet = useRef<Worklet | null>(null)
  const calls = useRef(new Map<number, (msg: any) => void>())
  const nextId = useRef(0)
  const waiters = useRef<((s: LiveState) => void)[]>([])
  const latest = useRef<LiveState | null>(null)
  const [keys, setKeys] = useState<{ key: string; writerKey: string; convener: boolean } | null>(
    null
  )
  const [live, setLive] = useState<LiveState | null>(null)
  const [announced, setAnnounced] = useState(false)
  const [onboarded, setOnboarded] = useState(false)
  const [watching, setWatching] = useState(false)
  // The polling unit someone uploading without a party role chose
  const [chosenUnit, setChosenUnit] = useState('')
  const [error, setError] = useState<string | null>(null)

  function start(join: string | null) {
    worklet.current?.terminate()
    latest.current = null
    setLive(null)
    setAnnounced(false)
    const w = new Worklet()
    w.start('/worklet.bundle', bundle, [Paths.document.uri, join || ''])
    let buffered = ''
    w.IPC.on('data', (data: unknown) => {
      buffered += b4a.toString(data as Uint8Array)
      let nl
      while ((nl = buffered.indexOf('\n')) !== -1) {
        const msg = JSON.parse(buffered.slice(0, nl))
        buffered = buffered.slice(nl + 1)
        if (msg.event === 'ready')
          setKeys({ key: msg.key, writerKey: msg.writerKey, convener: msg.convener })
        else if (msg.event === 'announced') setAnnounced(true)
        else if (msg.event === 'error') setError(msg.error)
        else if (msg.event === 'state') {
          latest.current = msg.state
          setLive(msg.state)
          for (const fn of waiters.current.splice(0)) fn(msg.state)
        } else calls.current.get(msg.id)?.(msg)
      }
    })
    worklet.current = w
  }

  function call<T = any>(cmd: string, args: object = {}): Promise<T> {
    const id = ++nextId.current
    return new Promise((resolve, reject) => {
      calls.current.set(id, (msg) => {
        calls.current.delete(id)
        msg.ok ? resolve(msg.result) : reject(new Error(msg.error))
      })
      worklet.current?.IPC.write(b4a.from(JSON.stringify({ id, cmd, args }) + '\n'))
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
        } else waiters.current.push(check)
      }
      // Already true? A device that is already a member gets no further update
      if (latest.current) check(latest.current)
      else waiters.current.push(check)
    })
  }

  // Pick up the election this iPad was in last time
  useEffect(() => {
    try {
      if (session.exists) {
        const saved = JSON.parse(session.textSync())
        start(saved.join)
        setWatching(!!saved.watching)
        setChosenUnit(saved.unit || '')
        setOnboarded(true)
      }
    } catch {}
    return () => worklet.current?.terminate()
  }, [])

  const save = (join: string | null, watch: boolean, unit = chosenUnit) => {
    try {
      session.write(JSON.stringify({ join, watching: watch, unit }))
    } catch {}
  }

  const units: Unit[] = useMemo(
    () =>
      (live?.units || []).map((u) => ({
        unit: u.unit,
        ...place(u.unit),
        status: u.status,
        votes: u.votes,
        claims: u.claims,
        sheets: u.sheetList.map(toSheet),
        ...newest(u.sheetList)
      })),
    [live]
  )

  const roleRecord = live?.role ?? null
  const role: RoleKind = watching ? 'observer' : (roleRecord?.role ?? 'agent')
  const party = (roleRecord?.party ?? 'LP') as Party
  const network: Network = !announced ? 'syncing' : live && live.peers > 0 ? 'live' : 'offline'
  const feed: Feed = !live ? 'loading' : 'live'
  const writerKey = keys?.writerKey ?? ''

  const members: Member[] = (live?.members || []).map((m) => ({
    key: m.key,
    name: m.name,
    party: m.party,
    role: m.role,
    unit: m.unit ?? undefined,
    added: '',
    state: 'active'
  }))

  return {
    live: true as const,
    onboarded,
    role,
    party,
    network,
    feed,
    nextSend: 'succeeds' as const,
    units,
    members,
    // A party agent's sheets live in the shared log; anyone else's in their own core
    mine: (units.flatMap((u) => u.sheets).filter((x) => x.agent === writerKey) as Sheet[]).concat(
      (live?.myUploads ?? []).map((u) => ({
        id: `${u.unit}-mine`,
        unit: u.unit,
        agent: writerKey,
        name: 'You',
        party: party,
        votes: u.votes,
        at: time(u.at)
      }))
    ),
    peers: live?.peers ?? 0,
    error,
    election: {
      name: live?.election?.name ?? 'Election',
      date: '',
      key: keys?.key ?? '',
      convener: live?.election?.convener ?? ''
    },
    me: {
      key: writerKey,
      name: roleRecord?.name ?? '',
      party,
      unit: roleRecord?.unit ?? chosenUnit
    },
    patch: (_: object) => {},

    async join(key: string): Promise<JoinState> {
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

    finishOnboarding(as: RoleKind) {
      const watch = as === 'observer'
      setWatching(watch)
      setOnboarded(true)
      save(keys?.convener ? null : (keys?.key ?? null), watch)
    },

    async startElection(name: string, convener: string) {
      start(null)
      await until(() => true, 30000)
      await call('describe', { name, convener })
    },

    async submit(
      sheet: { unit: string; votes: Votes; form?: Form | null; photo?: string; capture?: Capture | null },
      onStep: (step: 'signing' | 'sending') => void
    ): Promise<{ outcome: SendOutcome; reason?: string }> {
      onStep('signing')
      const photo =
        sheet.photo ?? b4a.toString(b4a.from(`sample sheet ${sheet.unit} ${Date.now()}`), 'base64')
      // Party agents sign into the shared log; anyone else into their own core
      const asAgent = roleRecord?.role === 'agent' && !watching
      const done = call<{ outcome: SendOutcome; reason?: string }>(asAgent ? 'submit' : 'cite', {
        unit: sheet.unit,
        votes: sheet.votes,
        form: sheet.form ?? null,
        photo,
        capture: sheet.capture ?? null
      })
      setTimeout(() => onStep('sending'), 400)
      // A refusal from the worklet (say the photo changed since the shutter)
      // is an outcome to show, not a crash
      return done.catch((err: Error) => ({ outcome: 'refused' as const, reason: err.message }))
    },

    async addMember(m: Omit<Member, 'added' | 'state'>) {
      if (m.role === 'desk') await call('addDesk', { key: m.key, party: m.party, name: m.name })
      else await call('addAgent', { key: m.key, party: m.party, name: m.name, unit: m.unit })
    },

    photo(unit: string, agent: string) {
      return call<string | null>('photo', { unit, agent })
    },

    // At the shutter: hash + election-log stamp (+ where, if allowed)
    capture(photo: string, location: Location | null) {
      return call<Capture>('capture', { photo, location })
    },

    // One area of the country, collated on the worklet from every sheet held
    area(level: Level, code: number) {
      return call<any>('area', { level, code })
    },

    searchUnits(q: string) {
      return call<{ code: number; unit: string; name: string }[]>('searchUnits', { q })
    },

    unitName(unit: string) {
      return call<string | null>('unitName', { unit })
    },

    chooseUnit(unit: string) {
      setChosenUnit(unit)
      save(keys?.convener ? null : (keys?.key ?? null), watching, unit)
    },

    citizens: live?.citizens ?? 0,

    unit(code: string) {
      return units.find((u) => u.unit === code) || null
    },

    restart() {
      worklet.current?.terminate()
      worklet.current = null
      try {
        if (session.exists) session.delete()
      } catch {}
      setKeys(null)
      setLive(null)
      setOnboarded(false)
      setWatching(false)
    }
  }
}

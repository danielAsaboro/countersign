import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { Settings } from 'react-native'
import { useLiveStore, type Capture, type Form, type Level, type Location } from './live'
import { collate, rollup, children, unitDetail } from '../../lib/collate.js'
import { parseUnit, formatUnit } from '../../lib/geo.js'
import {
  election,
  me,
  members as seedMembers,
  units as seedUnits,
  type Member,
  type Party,
  type Sheet,
  type Unit,
  type Votes
} from './mock'

// Two stores with one shape: the live peer (src/live.ts), and a stand-in with
// sample data for design review, used when the app is launched with -demo.
// Every stand-in action takes about as long as the real one would.

export type RoleKind = 'agent' | 'desk' | 'convener' | 'observer'
export type Network = 'live' | 'syncing' | 'offline'
export type Feed = 'live' | 'loading' | 'empty'
export type SendOutcome = 'sent' | 'queued' | 'refused'
export type JoinState = 'idle' | 'connecting' | 'found' | 'not-found'

type State = {
  onboarded: boolean
  role: RoleKind
  party: Party
  network: Network
  feed: Feed
  nextSend: 'succeeds' | 'refused'
  units: Unit[]
  members: Member[]
  mine: Sheet[]
  peers: number
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function useMockStore() {
  const [s, set] = useState<State>({
    onboarded: false,
    role: 'agent',
    party: me.party,
    network: 'live',
    feed: 'live',
    nextSend: 'succeeds',
    units: seedUnits,
    members: seedMembers,
    mine: seedUnits.flatMap((u) => u.sheets).filter((x) => x.agent === me.key),
    peers: 6
  })
  const state = useRef(s)
  state.current = s
  const patch = (p: Partial<State>) => set((prev) => ({ ...prev, ...p }))

  return useMemo(
    () => ({
      live: false as const,
      error: null as string | null,
      ...s,
      election,
      me,
      units: s.feed === 'empty' ? [] : s.units,
      patch,

      async join(key: string): Promise<JoinState> {
        await wait(1600)
        return /^[0-9a-f]{64}$/.test(key.trim()) ? 'found' : 'not-found'
      },

      // Resolves when a desk has added this device
      async waitToBeAdded() {
        await wait(4200)
      },

      finishOnboarding(role: RoleKind) {
        patch({ onboarded: true, role, feed: 'loading' })
        setTimeout(() => patch({ feed: 'live' }), 1800)
      },

      // Sample collation for design review: the stand-in units under real codes
      async area(level: Level, code: number) {
        const c = collate(sampleCitizens())
        if (level === 'unit') return { unit: unitDetail(c, formatUnit(code)), name: null }
        return { area: rollup(c, code, level), children: children(c, code, level) }
      },

      async searchUnits(q: string) {
        return sampleCitizens()
          .map((x) => ({ code: parseUnit(x.unit), unit: x.unit, name: 'Sample unit ' + x.unit }))
          .filter((x) => x.unit.includes(q) || x.name.toLowerCase().includes(q.toLowerCase()))
      },

      async unitName(_unit: string): Promise<string | null> {
        return null
      },

      chooseUnit(_unit: string) {},

      async capture(_photo: string, _location: Location | null): Promise<Capture | null> {
        return null
      },

      citizens: 0,

      async startElection(_name: string, _convener: string) {
        await wait(1400)
      },

      async photo(_unit: string, _agent: string): Promise<string | null> {
        return null
      },

      async submit(
        sheet: { unit: string; votes: Votes; form?: Form | null; photo?: string; capture?: Capture | null },
        onStep: (step: 'signing' | 'sending') => void
      ): Promise<{ outcome: SendOutcome; reason?: string }> {
        onStep('signing')
        await wait(900)
        if (state.current.network === 'offline') return { outcome: 'queued' }
        onStep('sending')
        await wait(1200)
        if (state.current.nextSend === 'refused') {
          return { outcome: 'refused', reason: 'This device is not an agent for that polling unit' }
        }
        const fresh: Sheet = {
          id: `${sheet.unit}-${Date.now()}`,
          unit: sheet.unit,
          agent: me.key,
          name: me.name,
          party: state.current.party,
          votes: sheet.votes,
          at: new Date().toTimeString().slice(0, 5)
        }
        patch({ mine: [fresh, ...state.current.mine.filter((x) => x.unit !== sheet.unit)] })
        return { outcome: 'sent' }
      },

      async addMember(m: Omit<Member, 'added' | 'state'>) {
        const added = new Date().toTimeString().slice(0, 5)
        patch({ members: [{ ...m, added, state: 'adding' }, ...state.current.members] })
        await wait(2000)
        patch({
          members: state.current.members.map((x) =>
            x.key === m.key ? { ...x, state: 'active' } : x
          )
        })
      },

      unit(code: string) {
        return s.units.find((u) => u.unit === code) || null
      },

      restart() {
        patch({ onboarded: false, feed: 'live', network: 'live', nextSend: 'succeeds' })
      }
    }),
    [s]
  )
}

type Store = ReturnType<typeof useMockStore> | ReturnType<typeof useLiveStore>
const Ctx = createContext<Store | null>(null)

const demo = typeof Settings.get('demo') === 'string'

function MockProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useMockStore()}>{children}</Ctx.Provider>
}

function LiveProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useLiveStore()}>{children}</Ctx.Provider>
}

export function StoreProvider({ children }: { children: ReactNode }) {
  return demo ? <MockProvider>{children}</MockProvider> : <LiveProvider>{children}</LiveProvider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore outside StoreProvider')
  return s
}

// A spread of agreeing and contested citizen sheets in two Lagos wards
function sampleCitizens() {
  const out: any[] = []
  for (let p = 1; p <= 9; p++) {
    const unit = `24-01-05-${String(p).padStart(3, '0')}`
    const votes = { APC: 100 + p * 7, LP: 180 + p * 11, PDP: 40 + p, NNPP: 9 + p }
    const valid = votes.APC + votes.LP + votes.PDP + votes.NNPP
    const form = { registered: 900, accredited: valid + 8, valid, rejected: 8 }
    for (let k = 0; k < 1 + (p % 3); k++)
      out.push({ unit, source: 'citizen', who: `${p}-${k}`, photo: `${p}-${k}`, votes, form })
    if (p === 4)
      out.push({
        unit,
        source: 'citizen',
        who: 'x',
        photo: 'x',
        votes: { ...votes, APC: 400 },
        form
      })
  }
  return out
}

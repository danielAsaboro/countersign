import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { Settings } from 'react-native'
import { useLiveStore } from './live'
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

      async startElection(_name: string, _convener: string) {
        await wait(1400)
      },

      async photo(_unit: string, _agent: string): Promise<string | null> {
        return null
      },

      async submit(
        sheet: { unit: string; votes: Votes; photo?: string },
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

import { shallow } from 'zustand/shallow'
import type { Member, Sheet } from '../mock'
import { electionStore, initialElection, type NetworkState } from './election'
import { sendStore } from './send'
import { sessionStore, type SessionState } from './session'
import { shareList } from './share'
import type {
  Feed,
  JoinState,
  Network,
  NewMember,
  NextSend,
  RoleKind,
  SendResult,
  SendStep,
  Snapshot
} from './types'

// Every write to the stores, named for what happened. Peers report the `peer/*`
// ones through their host (actions.ts); screens reach the rest through the
// actions in actions.ts. Each reads current state inside setState, never a
// value captured earlier. An event that touches more than one store writes
// each under the same name, so DevTools shows them together.

// An object the screens draw keeps its identity while its fields are unchanged,
// so a sync that changes nothing re-renders nothing
const keep = <T extends object>(prev: T, next: T) => (shallow(prev, next) ? prev : next)

const withStatus = (n: NetworkState): NetworkState => ({
  ...n,
  status: !n.announced ? 'syncing' : n.peers > 0 ? 'live' : 'offline'
})

// A role the screens draw: a device that joined to watch stays an observer
const watch = (role: RoleKind): Pick<SessionState, 'watching' | 'role'> => ({
  watching: role === 'observer',
  role
})

// Peer events

export function driverAttached(live: boolean) {
  sessionStore.setState({ live }, false, 'peer/attached')
}

// The worklet has opened its storage: the election key and this device's writer key
export function peerReady(p: { key: string; writerKey: string; convener: boolean }) {
  electionStore.setState(
    (s) => ({
      election: { ...s.election, key: p.key },
      identity: { ...s.identity, key: p.writerKey, startedHere: p.convener }
    }),
    false,
    'peer/ready'
  )
}

// Announced on the DHT, so peers can find this device
export function peerAnnounced() {
  electionStore.setState(
    (s) => ({ network: withStatus({ ...s.network, announced: true }) }),
    false,
    'peer/announced'
  )
}

export function peerSynced(snap: Snapshot) {
  electionStore.setState(
    (s) => ({
      election: keep(s.election, { ...snap.election, key: s.election.key }),
      identity: keep(s.identity, { ...s.identity, ...snap.me }),
      network: keep(s.network, withStatus({ ...s.network, peers: snap.peers })),
      // Lists keep each unchanged record, and the list itself when none changed
      feed: keep(s.feed, {
        status: s.feed.status === 'loading' ? 'live' : s.feed.status,
        units: shareList(s.feed.units, snap.units, (u) => u.unit),
        citizens: snap.citizens
      }),
      members: shareList(s.members, snap.members, (m) => m.key),
      mine: shareList(s.mine, snap.mine, (x) => x.id)
    }),
    false,
    'peer/synced'
  )
  sessionStore.setState(
    (s) => ({ role: s.watching ? 'observer' : (snap.role ?? 'agent') }),
    false,
    'peer/synced'
  )
}

// A new peer is starting (or the old one stopped): nothing is known yet, but
// the last error stays
export function peerReset() {
  electionStore.setState(
    (s) => {
      const fresh = initialElection()
      return { ...fresh, network: { ...fresh.network, error: s.network.error } }
    },
    false,
    'peer/reset'
  )
  sessionStore.setState((s) => ({ role: s.watching ? 'observer' : 'agent' }), false, 'peer/reset')
}

export function peerFailed(error: string) {
  electionStore.setState((s) => ({ network: { ...s.network, error } }), false, 'peer/failed')
}

// Session events

export function sessionRestored(p: { watching: boolean; unit: string }) {
  sessionStore.setState(
    { onboarded: true, chosenUnit: p.unit, ...(p.watching && watch('observer')) },
    false,
    'session/restored'
  )
}

export function onboardingFinished(role: RoleKind) {
  sessionStore.setState({ onboarded: true, ...watch(role) }, false, 'session/onboardingFinished')
}

export function unitChosen(unit: string) {
  sessionStore.setState({ chosenUnit: unit }, false, 'session/unitChosen')
}

export function restarted() {
  sessionStore.setState(
    { onboarded: false, watching: false, join: 'idle' },
    false,
    'session/restarted'
  )
  sendStore.setState({ next: 'succeeds' }, false, 'session/restarted')
}

export function joinStarted() {
  sessionStore.setState({ join: 'connecting' }, false, 'session/joinStarted')
}

export function joinSettled(join: JoinState) {
  sessionStore.setState({ join }, false, 'session/joinSettled')
}

// Design review only (the -demo launch): put any screen in any state
export type ReviewPatch = Partial<{
  onboarded: boolean
  role: RoleKind
  network: Network
  feed: Feed
  nextSend: NextSend
  mine: Sheet[]
}>

export function reviewPatched(p: ReviewPatch) {
  sessionStore.setState(
    (s) => ({
      onboarded: p.onboarded ?? s.onboarded,
      ...(p.role && watch(p.role))
    }),
    false,
    'review/patched'
  )
  electionStore.setState(
    (s) => ({
      network: p.network ? { ...s.network, status: p.network } : s.network,
      feed: p.feed ? { ...s.feed, status: p.feed } : s.feed,
      mine: p.mine ?? s.mine
    }),
    false,
    'review/patched'
  )
  if (p.nextSend) sendStore.setState({ next: p.nextSend }, false, 'review/patched')
}

// Sending a sheet

export function sheetSigning() {
  sendStore.setState({ step: 'signing', last: null }, false, 'send/signing')
}

export function sendStepped(step: Exclude<SendStep, 'idle' | 'signing'>) {
  // A step reported after the outcome is stale
  sendStore.setState((s) => (s.step === 'idle' ? s : { step }), false, 'send/stepped')
}

export function sheetSettled(r: SendResult & { sheet?: Sheet }) {
  sendStore.setState(
    { step: 'idle', last: { outcome: r.outcome, ...(r.reason && { reason: r.reason }) } },
    false,
    'send/settled'
  )
  // A sheet the peer handed back replaces this device's earlier one for its unit
  const sheet = r.sheet
  if (sheet)
    electionStore.setState(
      (s) => ({ mine: [sheet, ...s.mine.filter((x) => x.unit !== sheet.unit)] }),
      false,
      'send/settled'
    )
}

// Members

export function memberAdding(member: NewMember, added: string) {
  electionStore.setState(
    (s) => ({
      members: [
        { ...member, added, state: 'adding' as const },
        ...s.members.filter((m) => m.key !== member.key)
      ]
    }),
    false,
    'members/adding'
  )
}

export function memberAdded(key: string) {
  electionStore.setState(
    (s) => ({
      members: s.members.map((m) => (m.key === key ? { ...m, state: 'active' as const } : m))
    }),
    false,
    'members/added'
  )
}

// Takes the 'adding' row away. A member who was already there before the
// re-add is put back as they were, where they were.
export function memberRefused(key: string, previous: { row: Member; at: number } | null) {
  electionStore.setState(
    (s) => {
      const i = s.members.findIndex((m) => m.key === key && m.state === 'adding')
      // A sync has replaced the row already
      if (i === -1) return s
      const members = s.members.filter((_, j) => j !== i)
      if (previous) members.splice(Math.min(previous.at, members.length), 0, previous.row)
      return { members }
    },
    false,
    'members/refused'
  )
}

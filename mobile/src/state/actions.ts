import type { Sheet } from '../mock'
import { electionStore, initialElection } from './election'
import {
  driverAttached,
  joinSettled,
  joinStarted,
  memberAdded,
  memberAdding,
  memberRefused,
  onboardingFinished,
  peerAnnounced,
  peerFailed,
  peerReady,
  peerReset,
  peerSynced,
  restarted,
  reviewPatched,
  sendStepped,
  sessionRestored,
  sheetSettled,
  sheetSigning,
  unitChosen,
  type ReviewPatch
} from './events'
import type { Peer, PeerHost } from './peer'
import { savedSessionOf } from './selectors'
import { initialSend, sendStore } from './send'
import { initialSession, sessionStore } from './session'
import type { Draft, JoinState, Level, Location, NewMember, RoleKind, SendResult } from './types'

// What screens do. Each action calls the peer connect() was given, then reports
// the outcome as events (events.ts). The peer is a handle, so it lives here,
// never in a store.

let peer: Peer | null = null

function current() {
  if (!peer) throw new Error('No peer connected')
  return peer
}

// The events a peer reports through, and a read of the stores
const host: PeerHost = {
  peerReady,
  peerAnnounced,
  peerSynced,
  peerReset,
  peerFailed,
  sessionRestored,
  reviewPatched,
  getState: () => ({
    ...electionStore.getState(),
    session: sessionStore.getState(),
    send: sendStore.getState()
  })
}

export function resetStores() {
  sessionStore.setState(initialSession(), true)
  electionStore.setState(initialElection(), true)
  sendStore.setState(initialSend(), true)
}

// Start the app on one peer, from empty stores, before anything renders
export function connect(p: Peer) {
  resetStores()
  peer = p
  driverAttached(p.live)
  p.attach(host)
}

export const clock = () => new Date().toTimeString().slice(0, 5)

// Keep the session on disk in step with the store, so the next launch rejoins.
// Saved on the two events that change it, onboarding finished and a unit
// chosen, and nowhere else: a session restored at launch, a new peer's key or
// a restart must not write it (the restart has just deleted it).
function saveSession() {
  current().save(savedSessionOf(electionStore.getState(), sessionStore.getState()))
}

export const boot = () => current().boot()
export const shutdown = () => current().stop()

// A peer that fails counts as not found
export async function joinElection(key: string): Promise<JoinState> {
  const p = current()
  joinStarted()
  let found: JoinState
  try {
    found = await p.join(key)
  } catch {
    found = 'not-found'
  }
  joinSettled(found)
  return found
}

// Resolves when a desk has added this device
export const waitToBeAdded = () => current().waitToBeAdded()

export const startElection = (name: string, convener: string) =>
  current().startElection(name, convener)

export function finishOnboarding(role: RoleKind) {
  const p = current()
  onboardingFinished(role)
  saveSession()
  p.onboarded(role)
}

export function chooseUnit(unit: string) {
  unitChosen(unit)
  saveSession()
}

export function restart() {
  const p = current()
  restarted()
  p.restart()
}

// Never rejects: a refusal from the peer (say the photo changed since the
// shutter) is an outcome to show, not a crash
export async function submitSheet(draft: Draft) {
  const p = current()
  sheetSigning()
  let r: SendResult & { sheet?: Sheet }
  try {
    r = await p.submit(draft, sendStepped)
  } catch (err) {
    r = { outcome: 'refused', reason: (err as Error).message }
  }
  sheetSettled(r)
  return r
}

// Shows the member at once, stamped with the time it was asked for; takes the
// row away again if the peer refuses, putting back the member it replaced
export async function addMember(member: NewMember) {
  const p = current()
  const members = electionStore.getState().members
  const at = members.findIndex((m) => m.key === member.key)
  const previous = at === -1 ? null : { row: members[at], at }
  memberAdding(member, clock())
  try {
    await p.addMember(member)
  } catch (err) {
    memberRefused(member.key, previous)
    throw err
  }
  memberAdded(member.key)
}

// Review states exist only for the demo peer; the live peer's state is the network's
export function review(patch: ReviewPatch) {
  if (!sessionStore.getState().live) reviewPatched(patch)
}

// Reads go straight to the peer and come back to the caller
export const fetchArea = (level: Level, code: number) => current().area(level, code)
export const searchUnits = (q: string) => current().searchUnits(q)
export const fetchUnitName = (unit: string) => current().unitName(unit)
export const fetchPhoto = (unit: string, agent: string) => current().photo(unit, agent)
export const stampPhoto = (photo: string, location: Location | null) =>
  current().capture(photo, location)

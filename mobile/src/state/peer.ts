import type { Sheet } from '../mock'
import type { ElectionState } from './election'
import type {
  peerAnnounced,
  peerFailed,
  peerReady,
  peerReset,
  peerSynced,
  reviewPatched,
  sessionRestored
} from './events'
import type { SendState } from './send'
import type { SessionState } from './session'
import type {
  Capture,
  Draft,
  JoinState,
  Level,
  Location,
  NewMember,
  RoleKind,
  SavedSession,
  SendResult,
  UnitHit
} from './types'

// Where the app's data comes from. The live peer (src/live.ts) runs
// lib/countersign.js in a Bare worklet; the demo peer (src/demo.ts) plays back
// sample data for design review. Either one reports into the same stores
// through the events its host hands it, and the actions in actions.ts reach
// the one connect() was given, so worklet handles and timers never enter state.
export type PeerView = ElectionState & { session: SessionState; send: SendState }
export type PeerHost = {
  peerReady: typeof peerReady
  peerAnnounced: typeof peerAnnounced
  peerSynced: typeof peerSynced
  peerReset: typeof peerReset
  peerFailed: typeof peerFailed
  sessionRestored: typeof sessionRestored
  reviewPatched: typeof reviewPatched
  // What the stores hold now, for a peer that decides by it
  getState(): PeerView
}

export interface Peer {
  readonly live: boolean
  // Called once by connect(), before anything renders
  attach(host: PeerHost): void
  // Pick up the election from the last launch, if any
  boot(): void
  stop(): void
  restart(): void
  save(session: SavedSession): void

  join(key: string): Promise<Exclude<JoinState, 'idle' | 'connecting'>>
  // Resolves when a desk has added this device
  waitToBeAdded(): Promise<void>
  startElection(name: string, convener: string): Promise<void>
  onboarded(role: RoleKind): void
  // Calls onStep('sending') once the signed sheet leaves this device. A sheet
  // the peer accepted for this device's own list comes back as `sheet`.
  submit(draft: Draft, onStep: (step: 'sending') => void): Promise<SendResult & { sheet?: Sheet }>
  addMember(member: NewMember): Promise<void>

  // Reads, answered by the peer rather than held in the store
  photo(unit: string, agent: string): Promise<string | null>
  // At the shutter: hash + election-log stamp (+ where, if allowed)
  capture(photo: string, location: Location | null): Promise<Capture | null>
  // One area of the country, collated from every sheet held
  area(level: Level, code: number): Promise<any>
  searchUnits(q: string): Promise<UnitHit[]>
  unitName(unit: string): Promise<string | null>
}

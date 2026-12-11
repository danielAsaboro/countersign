import type { Dispatch, UnknownAction } from '@reduxjs/toolkit'
import type { Sheet } from '../mock'
import type { RootState } from './store'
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
// sample data for design review. Either one reports into the same slices
// through the `peer/*` actions, and thunks reach it as their extra argument,
// so worklet handles and timers never enter the Redux state.
export type PeerHost = { dispatch: Dispatch<UnknownAction>; getState: () => RootState }

export interface Peer {
  readonly live: boolean
  // Called once by createAppStore, before anything renders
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

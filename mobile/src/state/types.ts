import type { Member, Party, Sheet, Unit, Votes } from '../mock'

export type RoleKind = 'agent' | 'desk' | 'convener' | 'observer'
export type Network = 'live' | 'syncing' | 'offline'
export type Feed = 'live' | 'loading' | 'empty'
export type SendOutcome = 'sent' | 'queued' | 'refused'
export type SendStep = 'idle' | 'signing' | 'sending'
export type JoinState = 'idle' | 'connecting' | 'found' | 'not-found'
export type NextSend = 'succeeds' | 'refused'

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

export type Draft = {
  unit: string
  votes: Votes
  form?: Form | null
  photo?: string
  capture?: Capture | null
}
export type SendResult = { outcome: SendOutcome; reason?: string }

export type Election = { name: string; date: string; key: string; convener: string }
export type Me = { key: string; name: string; party: Party; unit: string }
export type NewMember = Omit<Member, 'added' | 'state'>
export type UnitHit = { code: number; unit: string; name: string }

// Everything a peer knows about the election at one moment, in the shape the
// screens draw. The live peer builds one from each worklet update; the demo
// peer from its sample data.
export type Snapshot = {
  election: Omit<Election, 'key'>
  // unit: the polling unit an agent was registered for
  me: { name: string; party: Party; unit: string | null }
  // The role this device holds in the election, if any
  role: Exclude<RoleKind, 'observer'> | null
  units: Unit[]
  members: Member[]
  mine: Sheet[]
  peers: number
  citizens: number
}

// What the live peer keeps on disk to pick the election up again on launch
export type SavedSession = { join: string | null; watching: boolean; unit: string }

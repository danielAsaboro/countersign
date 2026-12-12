import type { Member, Party, Sheet, Unit } from '../mock'
import { storeOf } from './create'
import type { Election, Feed, Network } from './types'

// Everything the peer reports about the election: who this device is in it,
// the network, every unit's collated result, the members and this device's
// own sheets. Only peer events (and the demo's review states) write it.

export type Identity = {
  // Writer key, hex
  key: string
  name: string
  party: Party
  // The polling unit a party agent was registered for
  unit: string | null
  // This device started the election, so it rejoins by its own storage, not a key
  startedHere: boolean
}

export type NetworkState = {
  status: Network
  // Announced on the DHT, so other peers can find this device
  announced: boolean
  peers: number
  error: string | null
}

// Every polling unit's collated result, as the peer last reported it
export type FeedState = { status: Feed; units: Unit[]; citizens: number }

export type ElectionState = {
  identity: Identity
  election: Election
  network: NetworkState
  feed: FeedState
  // Desks and agents registered in the election. A member being added shows
  // at once as 'adding' and turns 'active' when the peer has written it.
  members: Member[]
  // The sheets this device signed, newest first, one per polling unit
  mine: Sheet[]
}

export const initialElection = (): ElectionState => ({
  identity: { key: '', name: '', party: 'LP', unit: null, startedHere: false },
  election: { name: 'Election', date: '', key: '', convener: '' },
  network: { status: 'syncing', announced: false, peers: 0, error: null },
  feed: { status: 'loading', units: [], citizens: 0 },
  members: [],
  mine: []
})

// Exported for events.ts, peers and tests; screens read it through hooks.ts
export const electionStore = storeOf('countersign/election', initialElection)

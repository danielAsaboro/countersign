import { vi } from 'vitest'
import { electionStore } from '../src/state/election'
import type { LiveState } from '../src/state/fromLive'
import type { Peer, PeerHost } from '../src/state/peer'
import { meOf, unitsShown } from '../src/state/selectors'
import { sendStore } from '../src/state/send'
import { sessionStore } from '../src/state/session'

export const ELECTION = 'e'.repeat(64)
export const WRITER = 'a'.repeat(64)
export const RIVAL = 'b'.repeat(64)

// A stand-in for the worklet peer: every method is a spy, and `host` lets a
// test push the events the worklet would send
export function fakePeer(overrides: Partial<Peer> = {}) {
  const peer = {
    live: true,
    host: null as PeerHost | null,
    attach: vi.fn((h: PeerHost) => {
      peer.host = h
    }),
    boot: vi.fn(),
    stop: vi.fn(),
    restart: vi.fn(),
    save: vi.fn(),
    join: vi.fn(async () => 'found' as const),
    waitToBeAdded: vi.fn(async () => {}),
    startElection: vi.fn(async () => {}),
    onboarded: vi.fn(),
    submit: vi.fn(async () => ({ outcome: 'sent' as const })),
    addMember: vi.fn(async () => {}),
    photo: vi.fn(async () => null),
    capture: vi.fn(async () => null),
    area: vi.fn(async () => ({ area: null, children: [] })),
    searchUnits: vi.fn(async () => []),
    unitName: vi.fn(async () => 'Agege Primary School I'),
    ...overrides
  }
  return peer
}

// What lib/countersign.js sends: one corroborated unit with sheets from this
// device and a rival party, plus one citizen upload
export function liveState(over: Partial<LiveState> = {}): LiveState {
  return {
    election: { name: 'Lagos governorship', convener: 'Yiaga Africa' },
    role: { role: 'agent', party: 'APC', name: 'Bola', unit: 'LA-01-05-012' },
    units: [
      {
        unit: 'LA-01-05-012',
        status: 'corroborated',
        votes: { APC: 120, LP: 301 },
        claims: [{ votes: { APC: 120, LP: 301 }, parties: ['APC', 'LP'] }],
        sheets: 2,
        sheetList: [
          {
            unit: 'LA-01-05-012',
            agent: WRITER,
            name: 'Bola',
            party: 'APC',
            votes: { APC: 120, LP: 301 },
            at: '2027-03-11T14:52:00.000Z'
          },
          {
            unit: 'LA-01-05-012',
            agent: RIVAL,
            name: 'Ada',
            party: 'LP',
            votes: { APC: 120, LP: 301 },
            at: '2027-03-11T15:01:00.000Z'
          }
        ]
      },
      {
        unit: 'XX-99-99-999',
        status: 'pending',
        votes: null,
        claims: [],
        sheets: 0,
        sheetList: []
      }
    ],
    members: [
      { key: WRITER, name: 'Bola', party: 'APC', role: 'agent', unit: 'LA-01-05-012' },
      { key: RIVAL, name: 'Ada', party: 'LP', role: 'desk', unit: null }
    ],
    peers: 3,
    writable: true,
    citizens: 1,
    myUploads: [
      { unit: 'LA-02-01-001', votes: { LP: 10 }, form: null, at: '2027-03-11T16:00:00.000Z' }
    ],
    ...over
  }
}

// Let pending promises and zero-length timers run
export const settle = () => new Promise((r) => setTimeout(r, 0))

// All three stores at once, as a peer's host sees them
export const state = () => ({
  ...electionStore.getState(),
  session: sessionStore.getState(),
  send: sendStore.getState()
})

// What the useMe and useUnits hooks return for the current state
export const me = () => meOf(electionStore.getState().identity, sessionStore.getState().chosenUnit)
export const shownUnits = () => unitsShown(electionStore.getState().feed)

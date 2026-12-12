// What lib/countersign.js would report for an APC agent in Agege: one unit
// corroborated by APC and LP, one disputed, one waiting for a rival. Unit codes
// come from src/mock.ts, so the app finds their place names as it would live.

import type { LiveState, LiveUnit } from '../../src/state/fromLive'
import { units } from '../../src/mock'

export const ELECTION = 'e'.repeat(64)
export const WRITER = 'a'.repeat(64)
export const RIVAL = 'b'.repeat(64)
export const OTHER = 'c'.repeat(64)

export const place = (code: string) => units.find((u) => u.unit === code)?.place ?? null

const agreed = { APC: 120, LP: 301, PDP: 98, NNPP: 14 }

const at = (time: string) => `2027-03-11T${time}:00.000Z`

export const corroborated: LiveUnit = {
  unit: 'LA-01-05-012',
  status: 'corroborated',
  votes: agreed,
  claims: [{ votes: agreed, parties: ['APC', 'LP'] }],
  sheets: 2,
  sheetList: [
    {
      unit: 'LA-01-05-012',
      agent: WRITER,
      name: 'Bola Adebayo',
      party: 'APC',
      votes: agreed,
      at: at('14:52')
    },
    {
      unit: 'LA-01-05-012',
      agent: RIVAL,
      name: 'Ada Okafor',
      party: 'LP',
      votes: agreed,
      at: at('15:01')
    }
  ]
}

export const disputed: LiveUnit = {
  unit: 'LA-12-02-004',
  status: 'disputed',
  votes: null,
  claims: [
    { votes: { APC: 80, LP: 210, PDP: 33, NNPP: 6 }, parties: ['LP'] },
    { votes: { APC: 280, LP: 10, PDP: 33, NNPP: 6 }, parties: ['APC'] }
  ],
  sheets: 2,
  sheetList: [
    {
      unit: 'LA-12-02-004',
      agent: RIVAL,
      name: 'Dayo Coker',
      party: 'LP',
      votes: { APC: 80, LP: 210, PDP: 33, NNPP: 6 },
      at: at('15:21')
    },
    {
      unit: 'LA-12-02-004',
      agent: OTHER,
      name: 'Emeka Nwosu',
      party: 'APC',
      votes: { APC: 280, LP: 10, PDP: 33, NNPP: 6 },
      at: at('15:24')
    }
  ]
}

export const pending: LiveUnit = {
  unit: 'LA-20-08-031',
  status: 'pending',
  votes: null,
  claims: [{ votes: { APC: 97, LP: 276, PDP: 51, NNPP: 4 }, parties: ['LP'] }],
  sheets: 1,
  sheetList: [
    {
      unit: 'LA-20-08-031',
      agent: RIVAL,
      name: 'Ifeoma Kalu',
      party: 'LP',
      votes: { APC: 97, LP: 276, PDP: 51, NNPP: 4 },
      at: at('15:38')
    }
  ]
}

export function liveState(over: Partial<LiveState> = {}): LiveState {
  return {
    election: { name: 'Lagos governorship', convener: 'Yiaga Africa' },
    role: { role: 'agent', party: 'APC', name: 'Bola Adebayo', unit: 'LA-01-05-012' },
    units: [corroborated, disputed, pending],
    members: [
      { key: WRITER, name: 'Bola Adebayo', party: 'APC', role: 'agent', unit: 'LA-01-05-012' },
      { key: RIVAL, name: 'Ada Okafor', party: 'LP', role: 'desk', unit: null }
    ],
    peers: 3,
    writable: true,
    citizens: 0,
    myUploads: [],
    ...over
  }
}

// Someone who joined to upload and follow results: no party role, no unit yet
export const watcherState = () => liveState({ role: null, myUploads: [] })

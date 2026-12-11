import { units as gazetteer, type Party, type Sheet, type Unit, type Votes } from '../mock'
import type { Form, Snapshot } from './types'

// The view lib/countersign.js sends from the worklet on every change, and its
// translation into the shape the screens draw

export type LiveSheet = {
  unit: string
  agent: string
  name: string
  party: Party
  votes: Votes
  at: string | null
}
export type LiveUnit = {
  unit: string
  status: Unit['status']
  votes: Votes | null
  claims: Unit['claims']
  sheets: number
  sheetList: LiveSheet[]
}
export type LiveMember = {
  key: string
  name: string
  party: Party
  role: 'desk' | 'agent'
  unit?: string | null
}
export type LiveState = {
  election: { name: string; convener: string } | null
  role: {
    role: 'convener' | 'desk' | 'agent'
    party: Party | null
    name?: string
    unit?: string | null
  } | null
  units: LiveUnit[]
  members: LiveMember[]
  peers: number
  writable: boolean
  citizens: number
  myUploads: { unit: string; votes: Votes; form: Form | null; at: string }[]
}

const time = (iso: string | null) => (iso ? new Date(iso).toTimeString().slice(0, 5) : '')

function place(code: string) {
  const known = gazetteer.find((u) => u.unit === code)
  return known ? { place: known.place, ward: known.ward } : { place: code, ward: '' }
}

function newest(sheets: LiveSheet[]) {
  const at =
    sheets
      .map((s) => s.at || '')
      .sort()
      .pop() || null
  return { updated: time(at), updatedAt: at ?? undefined }
}

function toSheet(s: LiveSheet): Sheet {
  return {
    id: `${s.unit}-${s.agent}`,
    unit: s.unit,
    agent: s.agent,
    name: s.name,
    party: s.party,
    votes: s.votes,
    at: time(s.at)
  }
}

export function fromLive(live: LiveState, writerKey: string): Snapshot {
  const units: Unit[] = live.units.map((u) => ({
    unit: u.unit,
    ...place(u.unit),
    status: u.status,
    votes: u.votes,
    claims: u.claims,
    sheets: u.sheetList.map(toSheet),
    ...newest(u.sheetList)
  }))
  const record = live.role
  const party = (record?.party ?? 'LP') as Party

  return {
    election: {
      name: live.election?.name ?? 'Election',
      date: '',
      convener: live.election?.convener ?? ''
    },
    me: { name: record?.name ?? '', party, unit: record?.unit ?? null },
    role: record?.role ?? null,
    units,
    members: live.members.map((m) => ({
      key: m.key,
      name: m.name,
      party: m.party,
      role: m.role,
      unit: m.unit ?? undefined,
      added: '',
      state: 'active'
    })),
    // A party agent's sheets live in the shared log; anyone else's in their own core
    mine: units
      .flatMap((u) => u.sheets)
      .filter((x) => x.agent === writerKey)
      .concat(
        live.myUploads.map((u) => ({
          id: `${u.unit}-mine`,
          unit: u.unit,
          agent: writerKey,
          name: 'You',
          party,
          votes: u.votes,
          at: time(u.at)
        }))
      ),
    peers: live.peers,
    citizens: live.citizens
  }
}

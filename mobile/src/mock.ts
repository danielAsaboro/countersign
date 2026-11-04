// Plausible data for designing every screen before the peer is wired in.
// The shapes match what lib/countersign.js puts in its Hyperbee view.

export type Party = 'APC' | 'LP' | 'PDP' | 'NNPP'
export type Votes = Partial<Record<Party, number>>
export type Status = 'corroborated' | 'disputed' | 'pending'

export type Sheet = {
  id: string
  unit: string
  agent: string // writer key, hex
  name: string
  party: Party
  votes: Votes
  at: string
}

export type Claim = { votes: Votes; parties: Party[] }

export type Unit = {
  unit: string
  place: string
  ward: string
  status: Status
  votes: Votes | null
  claims: Claim[]
  sheets: Sheet[]
  updated: string
  // ISO time of the newest sheet, so units sort across days
  updatedAt?: string
}

export type Member = {
  key: string
  name: string
  party: Party
  role: 'desk' | 'agent'
  unit?: string
  added: string
  state: 'active' | 'adding'
}

export const PARTIES: Party[] = ['APC', 'LP', 'PDP', 'NNPP']

export const election = {
  name: 'Lagos governorship',
  date: '2027-03-11',
  key: 'e2e51648ab0bd7ae5e66b12eec4648c4de0f3b120c464c3c72e28220318a79dd',
  convener: 'Yiaga Africa'
}

export const me = {
  key: 'a91c07d24f6be8803c1a55e0f2d9b7c64e18f0a3d5c2b79e6a40c81f37d52e9b',
  name: 'Ada Okafor',
  party: 'LP' as Party,
  unit: 'LA-01-05-012'
}

// Stable fake keys, so the same person always shows the same key
const hex = (seed: number) => {
  let s = (seed + 1) * 2654435761
  let out = ''
  for (let i = 0; i < 64; i++) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0
    out += ((s >>> 16) & 15).toString(16)
  }
  return out
}

const sheet = (
  unit: string,
  name: string,
  party: Party,
  votes: Votes,
  at: string,
  seed: number
): Sheet => ({
  id: `${unit}-${seed}`,
  unit,
  agent: seed === 0 ? me.key : hex(seed),
  name,
  party,
  votes,
  at
})

const unit = (
  code: string,
  place: string,
  ward: string,
  status: Status,
  sheets: Sheet[],
  updated: string
): Unit => {
  const groups = new Map<string, Claim>()
  for (const s of sheets) {
    const id = JSON.stringify(Object.entries(s.votes).sort())
    if (!groups.has(id)) groups.set(id, { votes: s.votes, parties: [] })
    const g = groups.get(id)!
    if (!g.parties.includes(s.party)) g.parties.push(s.party)
  }
  const claims = [...groups.values()].sort((a, b) => b.parties.length - a.parties.length)
  return {
    unit: code,
    place,
    ward,
    status,
    votes: status === 'corroborated' ? claims[0].votes : null,
    claims,
    sheets,
    updated
  }
}

export const units: Unit[] = [
  unit(
    'LA-01-05-012',
    'Agege Primary School I',
    'Ward 05 · Agege',
    'corroborated',
    [
      sheet(
        'LA-01-05-012',
        'Ada Okafor',
        'LP',
        { APC: 120, LP: 301, PDP: 98, NNPP: 14 },
        '14:52',
        0
      ),
      sheet(
        'LA-01-05-012',
        'Bola Adeyemi',
        'PDP',
        { APC: 120, LP: 301, PDP: 98, NNPP: 14 },
        '14:58',
        2
      ),
      sheet('LA-01-05-012', 'Chidi Eze', 'APC', { APC: 420, LP: 1, PDP: 98, NNPP: 14 }, '15:03', 3)
    ],
    '15:03'
  ),
  unit(
    'LA-01-05-019',
    'Oke-Koto Market Square',
    'Ward 05 · Agege',
    'corroborated',
    [
      sheet(
        'LA-01-05-019',
        'Tunde Bakare',
        'APC',
        { APC: 211, LP: 187, PDP: 40, NNPP: 9 },
        '15:10',
        4
      ),
      sheet('LA-01-05-019', 'Ngozi Obi', 'LP', { APC: 211, LP: 187, PDP: 40, NNPP: 9 }, '15:16', 5)
    ],
    '15:16'
  ),
  unit(
    'LA-12-02-004',
    'Ikeja Grammar School',
    'Ward 02 · Ikeja',
    'disputed',
    [
      sheet('LA-12-02-004', 'Dayo Coker', 'LP', { APC: 80, LP: 210, PDP: 33, NNPP: 6 }, '15:21', 6),
      sheet(
        'LA-12-02-004',
        'Emeka Nwosu',
        'APC',
        { APC: 280, LP: 10, PDP: 33, NNPP: 6 },
        '15:24',
        7
      )
    ],
    '15:24'
  ),
  unit(
    'LA-12-02-007',
    'Alausa Community Hall',
    'Ward 02 · Ikeja',
    'corroborated',
    [
      sheet(
        'LA-12-02-007',
        'Funke Ade',
        'PDP',
        { APC: 164, LP: 243, PDP: 71, NNPP: 12 },
        '15:30',
        8
      ),
      sheet(
        'LA-12-02-007',
        'Garba Musa',
        'NNPP',
        { APC: 164, LP: 243, PDP: 71, NNPP: 12 },
        '15:33',
        9
      ),
      sheet(
        'LA-12-02-007',
        'Hauwa Bello',
        'APC',
        { APC: 164, LP: 243, PDP: 71, NNPP: 12 },
        '15:35',
        10
      )
    ],
    '15:35'
  ),
  unit(
    'LA-20-08-031',
    'Surulere Town Hall',
    'Ward 08 · Surulere',
    'pending',
    [
      sheet(
        'LA-20-08-031',
        'Ifeoma Kalu',
        'LP',
        { APC: 97, LP: 276, PDP: 51, NNPP: 4 },
        '15:38',
        11
      )
    ],
    '15:38'
  ),
  unit(
    'LA-20-08-033',
    'Bode Thomas Primary',
    'Ward 08 · Surulere',
    'corroborated',
    [
      sheet(
        'LA-20-08-033',
        'Jide Olu',
        'APC',
        { APC: 188, LP: 205, PDP: 66, NNPP: 7 },
        '15:41',
        12
      ),
      sheet(
        'LA-20-08-033',
        'Kemi Lawal',
        'PDP',
        { APC: 188, LP: 205, PDP: 66, NNPP: 7 },
        '15:44',
        13
      )
    ],
    '15:44'
  ),
  unit(
    'LA-07-03-015',
    'Ebute Metta Health Centre',
    'Ward 03 · Mainland',
    'pending',
    [
      sheet(
        'LA-07-03-015',
        'Lanre Ajayi',
        'APC',
        { APC: 230, LP: 150, PDP: 45, NNPP: 10 },
        '15:47',
        14
      )
    ],
    '15:47'
  )
]

export const members: Member[] = [
  {
    key: hex(20),
    name: 'APC situation room',
    party: 'APC',
    role: 'desk',
    added: '09:02',
    state: 'active'
  },
  {
    key: hex(21),
    name: 'LP situation room',
    party: 'LP',
    role: 'desk',
    added: '09:04',
    state: 'active'
  },
  {
    key: hex(22),
    name: 'PDP situation room',
    party: 'PDP',
    role: 'desk',
    added: '09:05',
    state: 'active'
  },
  {
    key: hex(23),
    name: 'NNPP situation room',
    party: 'NNPP',
    role: 'desk',
    added: '09:11',
    state: 'active'
  },
  {
    key: me.key,
    name: 'Ada Okafor',
    party: 'LP',
    role: 'agent',
    unit: 'LA-01-05-012',
    added: '10:14',
    state: 'active'
  },
  {
    key: hex(5),
    name: 'Ngozi Obi',
    party: 'LP',
    role: 'agent',
    unit: 'LA-01-05-019',
    added: '10:20',
    state: 'active'
  },
  {
    key: hex(6),
    name: 'Dayo Coker',
    party: 'LP',
    role: 'agent',
    unit: 'LA-12-02-004',
    added: '10:22',
    state: 'active'
  },
  {
    key: hex(11),
    name: 'Ifeoma Kalu',
    party: 'LP',
    role: 'agent',
    unit: 'LA-20-08-031',
    added: '10:31',
    state: 'active'
  },
  {
    key: hex(30),
    name: 'Musa Danjuma',
    party: 'LP',
    role: 'agent',
    unit: 'LA-07-03-016',
    added: '15:49',
    state: 'adding'
  }
]

export function totals(list: Unit[]) {
  const t: Record<string, number> = {}
  for (const u of list) {
    if (!u.votes) continue
    for (const [p, n] of Object.entries(u.votes)) t[p] = (t[p] || 0) + (n || 0)
  }
  return Object.entries(t).sort((a, b) => b[1] - a[1]) as [Party, number][]
}

export function shortKey(key: string) {
  return `${key.slice(0, 6)}…${key.slice(-4)}`
}

export function sum(votes: Votes) {
  return Object.values(votes).reduce((a, b) => a + (b || 0), 0)
}

// Names for polling-unit codes the app knows, plus sample figures for the
// camera's stand-in sheet. Codes it does not know show as themselves.
export function unitInfo(code: string) {
  const known = units.find((u) => u.unit === code)
  return {
    unit: code,
    place: known?.place ?? code,
    ward: known?.ward ?? '',
    sample: known?.claims[0].votes ?? units[0].claims[0].votes
  }
}

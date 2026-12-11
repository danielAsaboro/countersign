import { collate, rollup, children, unitDetail } from '../../lib/collate.js'
import { parseUnit, formatUnit } from '../../lib/geo.js'
import { election, me, members, units, type Sheet } from './mock'
import { peerAnnounced, peerReady, peerSynced, reviewPatched } from './state/actions'
import type { Peer, PeerHost } from './state/peer'
import type { Level } from './state/types'

// A stand-in peer with sample data, for design review: the app launched with
// -demo. Every action takes about as long as the real one would; `pace` scales
// that (tests run at 0).
export function createDemoPeer({ pace = 1 }: { pace?: number } = {}): Peer {
  let host: PeerHost
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms * pace))

  return {
    live: false,

    attach(h) {
      host = h
      host.dispatch(peerReady({ key: election.key, writerKey: me.key, convener: false }))
      host.dispatch(peerAnnounced())
      host.dispatch(
        peerSynced({
          election: { name: election.name, date: election.date, convener: election.convener },
          me: { name: me.name, party: me.party, unit: me.unit },
          role: 'agent',
          units,
          members,
          mine: units.flatMap((u) => u.sheets).filter((x) => x.agent === me.key),
          peers: 6,
          citizens: 0
        })
      )
    },
    boot() {},
    stop() {},
    save() {},

    restart() {
      host.dispatch(reviewPatched({ feed: 'live', network: 'live' }))
    },

    async join(key) {
      await wait(1600)
      return /^[0-9a-f]{64}$/.test(key.trim()) ? 'found' : 'not-found'
    },

    async waitToBeAdded() {
      await wait(4200)
    },

    async startElection() {
      await wait(1400)
    },

    onboarded() {
      host.dispatch(reviewPatched({ feed: 'loading' }))
      setTimeout(() => host.dispatch(reviewPatched({ feed: 'live' })), 1800 * pace)
    },

    async submit(draft, onStep) {
      await wait(900)
      const s = host.getState()
      if (s.network.status === 'offline') return { outcome: 'queued' }
      onStep('sending')
      await wait(1200)
      if (host.getState().send.next === 'refused') {
        return { outcome: 'refused', reason: 'This device is not an agent for that polling unit' }
      }
      const sheet: Sheet = {
        id: `${draft.unit}-${Date.now()}`,
        unit: draft.unit,
        agent: s.identity.key,
        name: s.identity.name,
        party: s.identity.party,
        votes: draft.votes,
        at: new Date().toTimeString().slice(0, 5)
      }
      return { outcome: 'sent', sheet }
    },

    async addMember() {
      await wait(2000)
    },

    // Sample collation for design review: the stand-in units under real codes
    async area(level: Level, code: number) {
      const c = collate(sampleCitizens())
      if (level === 'unit') return { unit: unitDetail(c, formatUnit(code)), name: null }
      return { area: rollup(c, code, level), children: children(c, code, level) }
    },

    async searchUnits(q) {
      return sampleCitizens()
        .map((x) => ({ code: parseUnit(x.unit), unit: x.unit, name: 'Sample unit ' + x.unit }))
        .filter((x) => x.unit.includes(q) || x.name.toLowerCase().includes(q.toLowerCase()))
    },

    async unitName() {
      return null
    },
    async capture() {
      return null
    },
    async photo() {
      return null
    }
  }
}

// A spread of agreeing and contested citizen sheets in two Lagos wards
function sampleCitizens() {
  const out: any[] = []
  for (let p = 1; p <= 9; p++) {
    const unit = `24-01-05-${String(p).padStart(3, '0')}`
    const votes = { APC: 100 + p * 7, LP: 180 + p * 11, PDP: 40 + p, NNPP: 9 + p }
    const valid = votes.APC + votes.LP + votes.PDP + votes.NNPP
    const form = { registered: 900, accredited: valid + 8, valid, rejected: 8 }
    for (let k = 0; k < 1 + (p % 3); k++)
      out.push({ unit, source: 'citizen', who: `${p}-${k}`, photo: `${p}-${k}`, votes, form })
    if (p === 4)
      out.push({
        unit,
        source: 'citizen',
        who: 'x',
        photo: 'x',
        votes: { ...votes, APC: 400 },
        form
      })
  }
  return out
}

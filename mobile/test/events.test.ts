import { beforeEach, describe, expect, it } from 'vitest'
import { resetStores } from '../src/state/actions'
import {
  driverAttached,
  onboardingFinished,
  peerAnnounced,
  peerFailed,
  peerReady,
  peerReset,
  peerSynced,
  reviewPatched,
  sessionRestored,
  unitChosen
} from '../src/state/events'
import { fromLive } from '../src/state/fromLive'
import { findUnit, memberCounts, savedSessionOf, unitsShown } from '../src/state/selectors'
import { ELECTION, RIVAL, WRITER, liveState, me, shownUnits, state } from './helpers'

// Each event straight against the stores, no peer: what the slice reducers
// covered under Redux Toolkit

const synced = (over = {}) => peerSynced(fromLive(liveState(over), WRITER))

beforeEach(resetStores)

describe('initial state', () => {
  it('waits for a peer: not onboarded, syncing, results loading', () => {
    const s = state()
    expect(s.session).toMatchObject({ live: false, onboarded: false, role: 'agent', join: 'idle' })
    expect(s.network.status).toBe('syncing')
    expect(s.feed).toEqual({ status: 'loading', units: [], citizens: 0 })
    expect(s.send).toEqual({ step: 'idle', last: null, next: 'succeeds' })
  })

  it('records which peer drives it', () => {
    driverAttached(true)
    expect(state().session.live).toBe(true)
  })
})

describe('fromLive', () => {
  const snap = fromLive(liveState(), WRITER)

  it('names known units from the gazetteer and leaves unknown codes as they are', () => {
    expect(snap.units[0]).toMatchObject({ unit: 'LA-01-05-012', place: 'Agege Primary School I' })
    expect(snap.units[1]).toMatchObject({ place: 'XX-99-99-999', ward: '', updated: '' })
    expect(snap.units[0].updatedAt).toBe('2027-03-11T15:01:00.000Z')
    expect(snap.units[0].sheets.map((x) => x.id)).toEqual([
      `LA-01-05-012-${WRITER}`,
      `LA-01-05-012-${RIVAL}`
    ])
  })

  it("collects this device's sheets from the shared log and its own uploads", () => {
    expect(snap.mine.map((x) => [x.unit, x.agent, x.party])).toEqual([
      ['LA-01-05-012', WRITER, 'APC'],
      ['LA-02-01-001', WRITER, 'APC']
    ])
    expect(snap.mine[1]).toMatchObject({ id: 'LA-02-01-001-mine', name: 'You' })
  })

  it('falls back when the device holds no role and the election is not described', () => {
    const bare = fromLive(liveState({ role: null, election: null }), WRITER)
    expect(bare.role).toBeNull()
    expect(bare.me).toEqual({ name: '', party: 'LP', unit: null })
    expect(bare.election).toEqual({ name: 'Election', date: '', convener: '' })
    expect(bare.members[1]).toMatchObject({ unit: undefined, state: 'active', added: '' })
  })
})

describe('peer events', () => {
  it('network: syncing until announced, then live with peers and offline without', () => {
    synced()
    expect(state().network.status).toBe('syncing')
    resetStores()
    peerAnnounced()
    synced()
    expect(state().network.status).toBe('live')
    resetStores()
    peerAnnounced()
    synced({ peers: 0 })
    expect(state().network.status).toBe('offline')
  })

  it('a sync fills every store and the role comes from the role record', () => {
    peerReady({ key: ELECTION, writerKey: WRITER, convener: false })
    peerAnnounced()
    synced({ role: { role: 'desk', party: 'PDP', name: 'Chidi', unit: null } })
    const s = state()
    expect(s.session.role).toBe('desk')
    expect(s.identity).toMatchObject({ key: WRITER, name: 'Chidi', party: 'PDP', unit: null })
    expect(s.election).toEqual({
      name: 'Lagos governorship',
      date: '',
      key: ELECTION,
      convener: 'Yiaga Africa'
    })
    expect(s.feed.status).toBe('live')
    expect(s.feed.citizens).toBe(1)
    expect(s.members).toHaveLength(2)
    expect(s.network.peers).toBe(3)
  })

  it('a watching device stays an observer whatever its role record says', () => {
    onboardingFinished('observer')
    synced()
    expect(state().session.role).toBe('observer')
    expect(state().session.watching).toBe(true)
  })

  it('a reset forgets everything the old peer reported, but not the error', () => {
    peerReady({ key: ELECTION, writerKey: WRITER, convener: true })
    peerAnnounced()
    synced()
    peerFailed('boom')
    peerReset()
    const s = state()
    expect(s.feed.status).toBe('loading')
    expect(s.mine).toEqual([])
    expect(s.members).toEqual([])
    expect(s.identity.key).toBe('')
    expect(s.election.key).toBe('')
    expect(s.network).toEqual({ status: 'syncing', announced: false, peers: 0, error: 'boom' })
  })

  it('a restored session is onboarded, with the unit and watching it saved', () => {
    sessionRestored({ watching: true, unit: 'LA-02-01-001' })
    expect(state().session).toMatchObject({ onboarded: true, watching: true, role: 'observer' })
    expect(me().unit).toBe('LA-02-01-001')
  })

  // New with the port: what a sync leaves unchanged keeps its identity, so the
  // hooks on it (useElection, useMe, the network pill) do not re-render
  it('a sync that changes nothing keeps election, identity and network as they were', () => {
    peerReady({ key: ELECTION, writerKey: WRITER, convener: false })
    peerAnnounced()
    synced()
    const before = state()
    const meBefore = me()
    synced()
    const after = state()
    expect(after.election).toBe(before.election)
    expect(after.identity).toBe(before.identity)
    expect(after.network).toBe(before.network)
    expect(me()).toBe(meBefore)
    synced({ peers: 4 })
    expect(state().network).not.toBe(before.network)
    expect(state().network.peers).toBe(4)
  })
  it('a sync that changes nothing keeps the units, members and sheets lists', () => {
    synced()
    const before = state()
    synced()
    const after = state()
    expect(after.feed).toBe(before.feed)
    expect(after.feed.units).toBe(before.feed.units)
    expect(after.members).toBe(before.members)
    expect(after.mine).toBe(before.mine)
  })

  it('a sync that changes one record keeps every other record', () => {
    synced()
    const before = state()
    const [first, second] = liveState().units
    synced({ units: [{ ...first, votes: { APC: 121, LP: 301 } }, second] })
    const after = state()
    expect(after.feed.units).not.toBe(before.feed.units)
    expect(after.feed.units[0]).not.toBe(before.feed.units[0])
    expect(after.feed.units[0].votes).toEqual({ APC: 121, LP: 301 })
    // The changed unit's untouched parts are shared too
    expect(after.feed.units[0].sheets).toBe(before.feed.units[0].sheets)
    expect(after.feed.units[1]).toBe(before.feed.units[1])
    expect(after.members).toBe(before.members)
  })

  it('records are matched by key, so one added at the top keeps the rest', () => {
    synced()
    const before = state().members
    const added = { key: 'c'.repeat(64), name: 'Chidi', party: 'PDP', role: 'desk', unit: null }
    synced({ members: [added, ...liveState().members] })
    const after = state().members
    expect(after).toHaveLength(3)
    expect(after[1]).toBe(before[0])
    expect(after[2]).toBe(before[1])
  })
})

describe('selectors', () => {
  it('an empty feed shows no units, and the result is memoised', () => {
    synced()
    const units = shownUnits()
    expect(units).toHaveLength(2)
    unitChosen('x')
    expect(shownUnits()).toBe(units)
    reviewPatched({ feed: 'empty' })
    expect(shownUnits()).toEqual([])
    // The same empty list every time, so useUnits never loops on a new array
    expect(shownUnits()).toBe(unitsShown(state().feed))
    // A unit can still be opened by its code
    const all = state().feed.units
    expect(findUnit(all, 'LA-01-05-012')?.status).toBe('corroborated')
    expect(findUnit(all, 'nope')).toBeNull()
  })

  it("me: a registered agent's unit wins over the one chosen", () => {
    synced({ role: null })
    unitChosen('LA-02-01-001')
    expect(me().unit).toBe('LA-02-01-001')
    resetStores()
    synced()
    unitChosen('LA-02-01-001')
    expect(me().unit).toBe('LA-01-05-012')
    expect(me()).toBe(me())
  })

  it('counts desks and agents', () => {
    synced()
    expect(memberCounts(state().members)).toEqual({ desks: 1, agents: 1 })
  })

  it('a convener rejoins by its own storage, anyone else by the election key', () => {
    peerReady({ key: ELECTION, writerKey: WRITER, convener: false })
    expect(savedSessionOf(state(), state().session)).toEqual({
      join: ELECTION,
      watching: false,
      unit: ''
    })
    peerReady({ key: ELECTION, writerKey: WRITER, convener: true })
    expect(savedSessionOf(state(), state().session).join).toBeNull()
  })
})

describe('review states', () => {
  it('patch role, network, feed, next sheet and my sheets', () => {
    peerAnnounced()
    synced()
    reviewPatched({
      onboarded: true,
      role: 'convener',
      network: 'offline',
      feed: 'empty',
      nextSend: 'refused',
      mine: []
    })
    const s = state()
    expect(s.session).toMatchObject({ onboarded: true, role: 'convener', watching: false })
    expect(s.network.status).toBe('offline')
    expect(s.feed.status).toBe('empty')
    expect(s.send.next).toBe('refused')
    expect(s.mine).toEqual([])
  })
})

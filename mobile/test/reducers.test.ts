import { describe, expect, it } from 'vitest'
import {
  driverAttached,
  onboardingFinished,
  peerAnnounced,
  peerFailed,
  peerReady,
  peerReset,
  peerSynced,
  reviewPatched,
  sessionRestored
} from '../src/state/actions'
import { fromLive } from '../src/state/fromLive'
import {
  selectMe,
  selectMemberCounts,
  selectNetwork,
  selectRole,
  selectSavedSession,
  selectUnit,
  selectUnits
} from '../src/state/selectors'
import { unitChosen } from '../src/state/session'
import { rootReducer, type RootState } from '../src/state/store'
import { ELECTION, RIVAL, WRITER, liveState } from './helpers'

const run = (...actions: Parameters<typeof rootReducer>[1][]) =>
  actions.reduce<RootState>((s, a) => rootReducer(s, a), rootReducer(undefined, { type: '@@init' }))

const synced = (over = {}) => peerSynced(fromLive(liveState(over), WRITER))

describe('initial state', () => {
  it('waits for a peer: not onboarded, syncing, results loading', () => {
    const s = run()
    expect(s.session).toMatchObject({ live: false, onboarded: false, role: 'agent', join: 'idle' })
    expect(s.network.status).toBe('syncing')
    expect(s.feed).toEqual({ status: 'loading', units: [], citizens: 0 })
    expect(s.send).toEqual({ step: 'idle', last: null, next: 'succeeds' })
  })

  it('records which peer drives it', () => {
    expect(run(driverAttached({ live: true })).session.live).toBe(true)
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
    expect(selectNetwork(run(synced()))).toBe('syncing')
    expect(selectNetwork(run(peerAnnounced(), synced()))).toBe('live')
    expect(selectNetwork(run(peerAnnounced(), synced({ peers: 0 })))).toBe('offline')
  })

  it('a sync fills every slice and the role comes from the role record', () => {
    const s = run(
      peerReady({ key: ELECTION, writerKey: WRITER, convener: false }),
      peerAnnounced(),
      synced({ role: { role: 'desk', party: 'PDP', name: 'Chidi', unit: null } })
    )
    expect(selectRole(s)).toBe('desk')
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
    const s = run(onboardingFinished('observer'), synced())
    expect(selectRole(s)).toBe('observer')
    expect(s.session.watching).toBe(true)
  })

  it('a reset forgets everything the old peer reported, but not the error', () => {
    const s = run(
      peerReady({ key: ELECTION, writerKey: WRITER, convener: true }),
      peerAnnounced(),
      synced(),
      peerFailed('boom'),
      peerReset()
    )
    expect(s.feed.status).toBe('loading')
    expect(s.mine).toEqual([])
    expect(s.members).toEqual([])
    expect(s.identity.key).toBe('')
    expect(s.election.key).toBe('')
    expect(s.network).toEqual({ status: 'syncing', announced: false, peers: 0, error: 'boom' })
  })

  it('a restored session is onboarded, with the unit and watching it saved', () => {
    const s = run(sessionRestored({ watching: true, unit: 'LA-02-01-001' }))
    expect(s.session).toMatchObject({ onboarded: true, watching: true, role: 'observer' })
    expect(selectMe(s).unit).toBe('LA-02-01-001')
  })
})

describe('selectors', () => {
  it('an empty feed shows no units, and the result is memoised', () => {
    const s = run(synced())
    expect(selectUnits(s)).toHaveLength(2)
    expect(selectUnits(s)).toBe(selectUnits(rootReducer(s, unitChosen('x'))))
    const empty = rootReducer(s, reviewPatched({ feed: 'empty' }))
    expect(selectUnits(empty)).toEqual([])
    // A unit can still be opened by its code
    expect(selectUnit(empty, 'LA-01-05-012')?.status).toBe('corroborated')
    expect(selectUnit(empty, 'nope')).toBeNull()
  })

  it("me: a registered agent's unit wins over the one chosen", () => {
    const chosen = run(synced({ role: null }), unitChosen('LA-02-01-001'))
    expect(selectMe(chosen).unit).toBe('LA-02-01-001')
    const agent = run(synced(), unitChosen('LA-02-01-001'))
    expect(selectMe(agent).unit).toBe('LA-01-05-012')
    expect(selectMe(agent)).toBe(selectMe(agent))
  })

  it('counts desks and agents', () => {
    expect(selectMemberCounts(run(synced()))).toEqual({ desks: 1, agents: 1 })
  })

  it('a convener rejoins by its own storage, anyone else by the election key', () => {
    const member = run(peerReady({ key: ELECTION, writerKey: WRITER, convener: false }))
    expect(selectSavedSession(member)).toEqual({ join: ELECTION, watching: false, unit: '' })
    const convener = run(peerReady({ key: ELECTION, writerKey: WRITER, convener: true }))
    expect(selectSavedSession(convener).join).toBeNull()
  })
})

describe('review states', () => {
  it('patch role, network, feed, next sheet and my sheets', () => {
    const s = run(
      peerAnnounced(),
      synced(),
      reviewPatched({
        onboarded: true,
        role: 'convener',
        network: 'offline',
        feed: 'empty',
        nextSend: 'refused',
        mine: []
      })
    )
    expect(s.session).toMatchObject({ onboarded: true, role: 'convener', watching: false })
    expect(s.network.status).toBe('offline')
    expect(s.feed.status).toBe('empty')
    expect(s.send.next).toBe('refused')
    expect(s.mine).toEqual([])
  })
})

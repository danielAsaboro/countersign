import { describe, expect, it } from 'vitest'
import { createDemoPeer } from '../src/demo'
import { election, me, members, units } from '../src/mock'
import { selectMe, selectNetwork, selectRole, selectUnits } from '../src/state/selectors'
import { createAppStore } from '../src/state/store'
import {
  addMember,
  finishOnboarding,
  joinElection,
  restart,
  review,
  searchUnits,
  submitSheet
} from '../src/state/thunks'
import { settle } from './helpers'

// The same store and slices, fed by the sample-data peer the -demo launch uses

const setup = () => createAppStore(createDemoPeer({ pace: 0 }))
const draft = { unit: 'LA-01-05-012', votes: { APC: 1, LP: 2 } }

describe('demo peer', () => {
  it('fills the store with sample data before anything renders', () => {
    const s = setup().getState()
    expect(s.session.live).toBe(false)
    expect(selectNetwork(s)).toBe('live')
    expect(s.network.peers).toBe(6)
    expect(s.feed.status).toBe('live')
    expect(selectUnits(s)).toBe(units)
    expect(s.members).toBe(members)
    expect(s.election.key).toBe(election.key)
    expect(selectMe(s)).toEqual(me)
    expect(s.mine.length).toBeGreaterThan(0)
    expect(s.mine.every((x) => x.agent === me.key)).toBe(true)
  })

  it('join finds any well-formed key', async () => {
    const store = setup()
    expect(await store.dispatch(joinElection('f'.repeat(64))).unwrap()).toBe('found')
    expect(await store.dispatch(joinElection('nope')).unwrap()).toBe('not-found')
    expect(store.getState().session.join).toBe('not-found')
  })

  it('finishing onboarding loads the results for a moment', async () => {
    const store = setup()
    store.dispatch(finishOnboarding('observer'))
    expect(store.getState().feed.status).toBe('loading')
    expect(selectRole(store.getState())).toBe('observer')
    await settle()
    expect(store.getState().feed.status).toBe('live')
  })

  it('sent: the new sheet replaces the earlier one for its unit', async () => {
    const store = setup()
    const before = store.getState().mine.length
    const r = await store.dispatch(submitSheet(draft)).unwrap()
    expect(r.outcome).toBe('sent')
    const mine = store.getState().mine
    expect(mine[0]).toMatchObject({ unit: draft.unit, votes: draft.votes, agent: me.key })
    expect(mine.filter((x) => x.unit === draft.unit)).toHaveLength(1)
    expect(mine).toHaveLength(before)
  })

  it('queued while offline, without ever sending', async () => {
    const store = setup()
    store.dispatch(review({ network: 'offline' }))
    const seen: string[] = []
    const unsubscribe = store.subscribe(() => seen.push(store.getState().send.step))
    expect((await store.dispatch(submitSheet(draft)).unwrap()).outcome).toBe('queued')
    unsubscribe()
    expect(seen).not.toContain('sending')
  })

  it('refused when the review state says so', async () => {
    const store = setup()
    store.dispatch(review({ nextSend: 'refused' }))
    const r = await store.dispatch(submitSheet(draft)).unwrap()
    expect(r).toEqual({
      outcome: 'refused',
      reason: 'This device is not an agent for that polling unit'
    })
  })

  it('adds a member: adding, then active', async () => {
    const store = setup()
    const adding = store.dispatch(
      addMember({ key: 'd'.repeat(64), name: 'Tunde', party: 'LP', role: 'desk' })
    )
    expect(store.getState().members[0].state).toBe('adding')
    await adding
    expect(store.getState().members[0].state).toBe('active')
    expect(store.getState().members).toHaveLength(members.length + 1)
  })

  it('searches the sample units', async () => {
    const hits = await setup().dispatch(searchUnits('24-01-05-004'))
    expect(hits.length).toBeGreaterThan(0)
    for (const hit of hits)
      expect(hit).toEqual({
        code: 240105004,
        unit: '24-01-05-004',
        name: 'Sample unit 24-01-05-004'
      })
  })

  it('restart: onboarding again, with the review states reset', () => {
    const store = setup()
    store.dispatch(
      review({ onboarded: true, network: 'offline', feed: 'empty', nextSend: 'refused' })
    )
    store.dispatch(restart())
    const s = store.getState()
    expect(s.session.onboarded).toBe(false)
    expect(s.network.status).toBe('live')
    expect(s.feed.status).toBe('live')
    expect(s.send.next).toBe('succeeds')
    // Sample data stays
    expect(selectUnits(s)).toBe(units)
  })
})

import { describe, expect, it } from 'vitest'
import { createDemoPeer } from '../src/demo'
import { election, me as sample, members, units } from '../src/mock'
import {
  addMember,
  connect,
  finishOnboarding,
  joinElection,
  restart,
  review,
  searchUnits,
  submitSheet
} from '../src/state/actions'
import { sendStore } from '../src/state/send'
import { me, settle, shownUnits, state } from './helpers'

// The same stores and events, fed by the sample-data peer the -demo launch uses

const setup = () => connect(createDemoPeer({ pace: 0 }))
const draft = { unit: 'LA-01-05-012', votes: { APC: 1, LP: 2 } }

describe('demo peer', () => {
  it('fills the stores with sample data before anything renders', () => {
    setup()
    const s = state()
    expect(s.session.live).toBe(false)
    expect(s.network.status).toBe('live')
    expect(s.network.peers).toBe(6)
    expect(s.feed.status).toBe('live')
    expect(shownUnits()).toBe(units)
    expect(s.members).toBe(members)
    expect(s.election.key).toBe(election.key)
    expect(me()).toEqual(sample)
    expect(s.mine.length).toBeGreaterThan(0)
    expect(s.mine.every((x) => x.agent === sample.key)).toBe(true)
  })

  it('join finds any well-formed key', async () => {
    setup()
    expect(await joinElection('f'.repeat(64))).toBe('found')
    expect(await joinElection('nope')).toBe('not-found')
    expect(state().session.join).toBe('not-found')
  })

  it('finishing onboarding loads the results for a moment', async () => {
    setup()
    finishOnboarding('observer')
    expect(state().feed.status).toBe('loading')
    expect(state().session.role).toBe('observer')
    await settle()
    expect(state().feed.status).toBe('live')
  })

  it('sent: the new sheet replaces the earlier one for its unit', async () => {
    setup()
    const before = state().mine.length
    const r = await submitSheet(draft)
    expect(r.outcome).toBe('sent')
    const mine = state().mine
    expect(mine[0]).toMatchObject({ unit: draft.unit, votes: draft.votes, agent: sample.key })
    expect(mine.filter((x) => x.unit === draft.unit)).toHaveLength(1)
    expect(mine).toHaveLength(before)
  })

  it('queued while offline, without ever sending', async () => {
    setup()
    review({ network: 'offline' })
    const seen: string[] = []
    const unsubscribe = sendStore.subscribe((s) => seen.push(s.step))
    expect((await submitSheet(draft)).outcome).toBe('queued')
    unsubscribe()
    expect(seen).not.toContain('sending')
  })

  it('refused when the review state says so', async () => {
    setup()
    review({ nextSend: 'refused' })
    const r = await submitSheet(draft)
    expect(r).toEqual({
      outcome: 'refused',
      reason: 'This device is not an agent for that polling unit'
    })
  })

  it('adds a member: adding, then active', async () => {
    setup()
    const adding = addMember({ key: 'd'.repeat(64), name: 'Tunde', party: 'LP', role: 'desk' })
    expect(state().members[0].state).toBe('adding')
    await adding
    expect(state().members[0].state).toBe('active')
    expect(state().members).toHaveLength(members.length + 1)
  })

  it('searches the sample units', async () => {
    setup()
    const hits = await searchUnits('24-01-05-004')
    expect(hits.length).toBeGreaterThan(0)
    for (const hit of hits)
      expect(hit).toEqual({
        code: 240105004,
        unit: '24-01-05-004',
        name: 'Sample unit 24-01-05-004'
      })
  })

  it('restart: onboarding again, with the review states reset', () => {
    setup()
    review({ onboarded: true, network: 'offline', feed: 'empty', nextSend: 'refused' })
    restart()
    const s = state()
    expect(s.session.onboarded).toBe(false)
    expect(s.network.status).toBe('live')
    expect(s.feed.status).toBe('live')
    expect(s.send.next).toBe('succeeds')
    // Sample data stays
    expect(shownUnits()).toBe(units)
  })
})

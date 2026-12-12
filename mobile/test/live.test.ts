import { describe, expect, it, vi } from 'vitest'
import {
  addMember,
  boot,
  chooseUnit,
  connect,
  fetchArea,
  fetchUnitName,
  finishOnboarding,
  joinElection,
  restart,
  review,
  shutdown,
  startElection,
  submitSheet,
  waitToBeAdded
} from '../src/state/actions'
import { electionStore } from '../src/state/election'
import { onboardingFinished } from '../src/state/events'
import { fromLive } from '../src/state/fromLive'
import { sendStore } from '../src/state/send'
import { sessionStore } from '../src/state/session'
import { ELECTION, WRITER, fakePeer, liveState, me, settle, shownUnits, state } from './helpers'

// The stores driven by a peer like the worklet one, faked: actions reach it
// through connect() and it reports back through its host's peer events

function setup(overrides = {}) {
  const peer = fakePeer(overrides)
  connect(peer)
  const host = peer.host!
  const connectPeer = (over = {}) => {
    host.peerReady({ key: ELECTION, writerKey: WRITER, convener: false })
    host.peerAnnounced()
    host.peerSynced(fromLive(liveState(over), WRITER))
  }
  return { peer, host, connect: connectPeer }
}

const draft = { unit: 'LA-01-05-012', votes: { APC: 120, LP: 301 } }

describe('live peer', () => {
  it('starts empty, attached and live, until the peer reports', () => {
    const { peer } = setup()
    expect(peer.attach).toHaveBeenCalledOnce()
    const s = state()
    expect(s.session.live).toBe(true)
    expect(s.network.status).toBe('syncing')
    expect(shownUnits()).toEqual([])
    boot()
    expect(peer.boot).toHaveBeenCalledOnce()
    shutdown()
    expect(peer.stop).toHaveBeenCalledOnce()
  })

  it('fills the stores from the worklet view and keeps them serializable', () => {
    const { connect } = setup()
    connect()
    const s = state()
    expect(s.network.status).toBe('live')
    expect(s.session.role).toBe('agent')
    expect(me()).toEqual({ key: WRITER, name: 'Bola', party: 'APC', unit: 'LA-01-05-012' })
    expect(shownUnits()).toHaveLength(2)
    // Data only: actions and the peer live outside the stores
    for (const store of [sessionStore, electionStore, sendStore]) {
      const data = store.getState()
      expect(JSON.parse(JSON.stringify(data))).toEqual(data)
      expect(Object.values(data).some((v) => typeof v === 'function')).toBe(false)
    }
  })

  // New with the port: connect() starts from empty stores, so a second peer
  // (a remount, or the next test) never sees the last one's state
  it('connecting a new peer starts from empty stores', () => {
    const { connect } = setup()
    connect()
    finishOnboarding('observer')
    const { peer } = setup({ live: false })
    expect(peer.attach).toHaveBeenCalledOnce()
    expect(state().session).toMatchObject({ live: false, onboarded: false, watching: false })
    expect(state().members).toEqual([])
  })
})

describe('onboarding', () => {
  it('join: connecting, then whatever the peer found', async () => {
    let found!: (v: 'found') => void
    const { peer } = setup({ join: vi.fn(() => new Promise((r) => (found = r))) })
    const joining = joinElection(ELECTION)
    expect(state().session.join).toBe('connecting')
    found('found')
    expect(await joining).toBe('found')
    expect(peer.join).toHaveBeenCalledWith(ELECTION)
    expect(state().session.join).toBe('found')
  })

  it('join: a peer that fails counts as not found', async () => {
    setup({ join: vi.fn(async () => Promise.reject(new Error('dht down'))) })
    // The caller gets the same answer as the store, so the join screen never
    // stays on "connecting"
    expect(await joinElection(ELECTION)).toBe('not-found')
    expect(state().session.join).toBe('not-found')
  })

  it('waits to be added, starts an election, and finishes as the chosen role', async () => {
    const { peer } = setup()
    await waitToBeAdded()
    await startElection('Lagos', 'Yiaga')
    expect(peer.startElection).toHaveBeenCalledWith('Lagos', 'Yiaga')
    finishOnboarding('convener')
    expect(state().session).toMatchObject({ onboarded: true, role: 'convener' })
    expect(peer.onboarded).toHaveBeenCalledWith('convener')
  })

  it('waiting and starting pass a peer failure on to the screen', async () => {
    setup({
      waitToBeAdded: vi.fn(async () => Promise.reject(new Error('gone'))),
      startElection: vi.fn(async () => Promise.reject(new Error('no storage')))
    })
    await expect(waitToBeAdded()).rejects.toThrow('gone')
    await expect(startElection('Lagos', 'Yiaga')).rejects.toThrow('no storage')
  })

  it('saves the session when onboarding finishes and when a unit is chosen', () => {
    const { peer, connect } = setup()
    connect()
    finishOnboarding('observer')
    expect(peer.save).toHaveBeenLastCalledWith({ join: ELECTION, watching: true, unit: '' })
    chooseUnit('LA-02-01-001')
    expect(peer.save).toHaveBeenLastCalledWith({
      join: ELECTION,
      watching: true,
      unit: 'LA-02-01-001'
    })
    expect(peer.save).toHaveBeenCalledTimes(2)
  })

  // The listener middleware matched those two events only; keep it that way
  it('saves before telling the peer onboarding finished', () => {
    const order: string[] = []
    setup({
      save: vi.fn(() => order.push('save')),
      onboarded: vi.fn(() => order.push('onboarded'))
    })
    finishOnboarding('agent')
    expect(order).toEqual(['save', 'onboarded'])
  })

  it('never saves on a restored session, a new peer key or a restart', () => {
    const { peer, host, connect } = setup()
    host.peerReset()
    host.sessionRestored({ watching: false, unit: 'LA-02-01-001' })
    connect()
    host.peerReady({ key: 'f'.repeat(64), writerKey: WRITER, convener: false })
    restart()
    expect(peer.save).not.toHaveBeenCalled()
  })

  it('restart: leaves the election and tells the peer', () => {
    const { peer, connect } = setup()
    connect()
    onboardingFinished('observer')
    restart()
    expect(peer.restart).toHaveBeenCalledOnce()
    expect(state().session).toMatchObject({ onboarded: false, watching: false })
  })

  it('ignores review patches: the live state is the network’s', () => {
    const { connect } = setup()
    connect()
    review({ network: 'offline', feed: 'empty' })
    expect(state().network.status).toBe('live')
    expect(state().feed.status).toBe('live')
  })
})

describe('submitting a sheet', () => {
  it('sent: signing, then sending, then the outcome', async () => {
    const steps: string[] = []
    setup({
      submit: vi.fn(async (_d, onStep) => {
        steps.push(state().send.step)
        onStep('sending')
        steps.push(state().send.step)
        return { outcome: 'sent' as const }
      })
    })
    const r = await submitSheet(draft)
    expect(r).toEqual({ outcome: 'sent' })
    expect(steps).toEqual(['signing', 'sending'])
    expect(state().send).toMatchObject({ step: 'idle', last: { outcome: 'sent' } })
  })

  it('queued: kept on this device while offline', async () => {
    setup({ submit: vi.fn(async () => ({ outcome: 'queued' as const })) })
    expect(await submitSheet(draft)).toEqual({ outcome: 'queued' })
  })

  it('refused: a peer error is an outcome, not a crash', async () => {
    setup({
      submit: vi.fn(async () => Promise.reject(new Error('photo changed since the shutter')))
    })
    const r = await submitSheet(draft)
    expect(r).toEqual({ outcome: 'refused', reason: 'photo changed since the shutter' })
    expect(state().send.last).toEqual(r)
  })

  it('a step reported after the outcome is ignored', async () => {
    let late!: (s: 'sending') => void
    setup({
      submit: vi.fn(async (_d, onStep) => {
        late = onStep
        return { outcome: 'sent' as const }
      })
    })
    await submitSheet(draft)
    late('sending')
    expect(state().send.step).toBe('idle')
  })

  it('the live peer’s sheets arrive with the next sync, not from the submit', async () => {
    const { connect } = setup()
    connect({ myUploads: [] })
    const before = state().mine
    await submitSheet(draft)
    expect(state().mine).toBe(before)
  })
})

describe('members', () => {
  const member = {
    key: 'c'.repeat(64),
    name: 'Ngozi',
    party: 'LP' as const,
    role: 'agent' as const
  }

  it('shows a new member at once as adding, then active', async () => {
    let written!: () => void
    setup({ addMember: vi.fn(() => new Promise<void>((r) => (written = r))) })
    const adding = addMember(member)
    expect(state().members[0]).toMatchObject({ key: member.key, state: 'adding' })
    expect(state().members[0].added).toMatch(/^\d\d:\d\d$/)
    written()
    await adding
    expect(state().members[0].state).toBe('active')
  })

  it('takes the row away again if the peer refuses', async () => {
    setup({ addMember: vi.fn(async () => Promise.reject(new Error('no'))) })
    await expect(addMember(member)).rejects.toThrow('no')
    expect(state().members).toEqual([])
  })

  it('a refused re-add puts the existing member back at once, where they were', async () => {
    const { connect } = setup({ addMember: vi.fn(async () => Promise.reject(new Error('no'))) })
    connect()
    const before = state().members
    const rival = before[1]
    await expect(addMember({ ...member, key: rival.key })).rejects.toThrow()
    // Under Redux the optimistic row replaced them and they stayed hidden until the next sync
    expect(state().members).toEqual(before)
    expect(state().members[1]).toBe(rival)
  })

  it('a refusal after a sync has replaced the adding row changes nothing', async () => {
    let refuse!: (e: Error) => void
    const { connect } = setup({
      addMember: vi.fn(() => new Promise<void>((_, r) => (refuse = r)))
    })
    connect()
    const rival = state().members[1]
    const adding = addMember({ ...member, key: rival.key })
    connect()
    const synced = state().members
    refuse(new Error('no'))
    await expect(adding).rejects.toThrow()
    expect(state().members).toBe(synced)
  })
})

describe('reads', () => {
  it('go to the peer and come back to the caller', async () => {
    const { peer } = setup()
    expect(await fetchUnitName('LA-01-05-012')).toBe('Agege Primary School I')
    await fetchArea('ward', 240105)
    expect(peer.area).toHaveBeenCalledWith('ward', 240105)
    await settle()
  })
})

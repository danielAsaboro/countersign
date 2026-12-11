import { isPlain } from '@reduxjs/toolkit'
import { describe, expect, it, vi } from 'vitest'
import { onboardingFinished, peerAnnounced, peerReady, peerSynced } from '../src/state/actions'
import { fromLive } from '../src/state/fromLive'
import { selectMe, selectNetwork, selectRole, selectUnits } from '../src/state/selectors'
import { unitChosen } from '../src/state/session'
import { createAppStore } from '../src/state/store'
import {
  addMember,
  boot,
  fetchArea,
  fetchUnitName,
  finishOnboarding,
  joinElection,
  restart,
  review,
  startElection,
  submitSheet,
  waitToBeAdded
} from '../src/state/thunks'
import { ELECTION, WRITER, fakePeer, liveState, settle } from './helpers'

// The store driven by a peer like the worklet one, faked: thunks reach it as
// their extra argument and it reports back through the peer/* actions

function setup(overrides = {}) {
  const peer = fakePeer(overrides)
  const store = createAppStore(peer)
  const host = peer.host!
  const connect = (over = {}) => {
    host.dispatch(peerReady({ key: ELECTION, writerKey: WRITER, convener: false }))
    host.dispatch(peerAnnounced())
    host.dispatch(peerSynced(fromLive(liveState(over), WRITER)))
  }
  return { peer, store, connect }
}

const draft = { unit: 'LA-01-05-012', votes: { APC: 120, LP: 301 } }

describe('live peer', () => {
  it('starts empty, attached and live, until the peer reports', () => {
    const { peer, store } = setup()
    expect(peer.attach).toHaveBeenCalledOnce()
    const s = store.getState()
    expect(s.session.live).toBe(true)
    expect(selectNetwork(s)).toBe('syncing')
    expect(selectUnits(s)).toEqual([])
    store.dispatch(boot())
    expect(peer.boot).toHaveBeenCalledOnce()
  })

  it('fills the store from the worklet view and keeps it serializable', () => {
    const { store, connect } = setup()
    connect()
    const s = store.getState()
    expect(selectNetwork(s)).toBe('live')
    expect(selectRole(s)).toBe('agent')
    expect(selectMe(s)).toEqual({ key: WRITER, name: 'Bola', party: 'APC', unit: 'LA-01-05-012' })
    expect(selectUnits(s)).toHaveLength(2)
    expect(JSON.parse(JSON.stringify(s))).toEqual(s)
    expect(isPlain(s)).toBe(true)
  })
})

describe('onboarding', () => {
  it('join: connecting, then whatever the peer found', async () => {
    let found!: (v: 'found') => void
    const { peer, store } = setup({ join: vi.fn(() => new Promise((r) => (found = r))) })
    const joining = store.dispatch(joinElection(ELECTION))
    expect(store.getState().session.join).toBe('connecting')
    found('found')
    expect(await joining.unwrap()).toBe('found')
    expect(peer.join).toHaveBeenCalledWith(ELECTION)
    expect(store.getState().session.join).toBe('found')
  })

  it('join: a peer that fails counts as not found', async () => {
    const { store } = setup({ join: vi.fn(async () => Promise.reject(new Error('dht down'))) })
    await store.dispatch(joinElection(ELECTION))
    expect(store.getState().session.join).toBe('not-found')
  })

  it('waits to be added, starts an election, and finishes as the chosen role', async () => {
    const { peer, store } = setup()
    await store.dispatch(waitToBeAdded()).unwrap()
    await store.dispatch(startElection({ name: 'Lagos', convener: 'Yiaga' })).unwrap()
    expect(peer.startElection).toHaveBeenCalledWith('Lagos', 'Yiaga')
    store.dispatch(finishOnboarding('convener'))
    expect(store.getState().session).toMatchObject({ onboarded: true, role: 'convener' })
    expect(peer.onboarded).toHaveBeenCalledWith('convener')
  })

  it('saves the session when onboarding finishes and when a unit is chosen', () => {
    const { peer, store, connect } = setup()
    connect()
    store.dispatch(finishOnboarding('observer'))
    expect(peer.save).toHaveBeenLastCalledWith({ join: ELECTION, watching: true, unit: '' })
    store.dispatch(unitChosen('LA-02-01-001'))
    expect(peer.save).toHaveBeenLastCalledWith({
      join: ELECTION,
      watching: true,
      unit: 'LA-02-01-001'
    })
    expect(peer.save).toHaveBeenCalledTimes(2)
  })

  it('restart: leaves the election and tells the peer', () => {
    const { peer, store, connect } = setup()
    connect()
    store.dispatch(onboardingFinished('observer'))
    store.dispatch(restart())
    expect(peer.restart).toHaveBeenCalledOnce()
    expect(store.getState().session).toMatchObject({ onboarded: false, watching: false })
  })

  it('ignores review patches: the live state is the network’s', () => {
    const { store, connect } = setup()
    connect()
    store.dispatch(review({ network: 'offline', feed: 'empty' }))
    expect(store.getState().network.status).toBe('live')
    expect(store.getState().feed.status).toBe('live')
  })
})

describe('submitting a sheet', () => {
  it('sent: signing, then sending, then the outcome', async () => {
    const steps: string[] = []
    const { store } = setup({
      submit: vi.fn(async (_d, onStep) => {
        steps.push(store.getState().send.step)
        onStep('sending')
        steps.push(store.getState().send.step)
        return { outcome: 'sent' as const }
      })
    })
    const r = await store.dispatch(submitSheet(draft)).unwrap()
    expect(r).toEqual({ outcome: 'sent' })
    expect(steps).toEqual(['signing', 'sending'])
    expect(store.getState().send).toMatchObject({ step: 'idle', last: { outcome: 'sent' } })
  })

  it('queued: kept on this device while offline', async () => {
    const { store } = setup({ submit: vi.fn(async () => ({ outcome: 'queued' as const })) })
    expect(await store.dispatch(submitSheet(draft)).unwrap()).toEqual({ outcome: 'queued' })
  })

  it('refused: a peer error is an outcome, not a crash', async () => {
    const { store } = setup({
      submit: vi.fn(async () => Promise.reject(new Error('photo changed since the shutter')))
    })
    const r = await store.dispatch(submitSheet(draft)).unwrap()
    expect(r).toEqual({ outcome: 'refused', reason: 'photo changed since the shutter' })
    expect(store.getState().send.last).toEqual(r)
  })

  it('a step reported after the outcome is ignored', async () => {
    let late!: (s: 'sending') => void
    const { store } = setup({
      submit: vi.fn(async (_d, onStep) => {
        late = onStep
        return { outcome: 'sent' as const }
      })
    })
    await store.dispatch(submitSheet(draft))
    late('sending')
    expect(store.getState().send.step).toBe('idle')
  })

  it('the live peer’s sheets arrive with the next sync, not from the submit', async () => {
    const { store, connect } = setup()
    connect({ myUploads: [] })
    const before = store.getState().mine
    await store.dispatch(submitSheet(draft))
    expect(store.getState().mine).toBe(before)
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
    const { store } = setup({ addMember: vi.fn(() => new Promise<void>((r) => (written = r))) })
    const adding = store.dispatch(addMember(member))
    expect(store.getState().members[0]).toMatchObject({ key: member.key, state: 'adding' })
    expect(store.getState().members[0].added).toMatch(/^\d\d:\d\d$/)
    written()
    await adding
    expect(store.getState().members[0].state).toBe('active')
  })

  it('takes the row away again if the peer refuses', async () => {
    const { store } = setup({ addMember: vi.fn(async () => Promise.reject(new Error('no'))) })
    await store.dispatch(addMember(member))
    expect(store.getState().members).toEqual([])
  })
})

describe('reads', () => {
  it('go to the peer and come back to the caller', async () => {
    const { peer, store } = setup()
    expect(await store.dispatch(fetchUnitName('LA-01-05-012'))).toBe('Agege Primary School I')
    await store.dispatch(fetchArea('ward', 240105))
    expect(peer.area).toHaveBeenCalledWith('ward', 240105)
    await settle()
  })
})

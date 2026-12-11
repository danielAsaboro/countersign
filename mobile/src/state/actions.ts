import { createAction } from '@reduxjs/toolkit'
import type { Sheet } from '../mock'
import type { Feed, Network, NextSend, RoleKind, Snapshot } from './types'

// Events more than one slice listens to. Peers dispatch the `peer/*` ones;
// screens reach the rest through thunks in thunks.ts.

export const driverAttached = createAction<{ live: boolean }>('peer/attached')
// The worklet has opened its storage: the election key and this device's writer key
export const peerReady = createAction<{ key: string; writerKey: string; convener: boolean }>(
  'peer/ready'
)
// Announced on the DHT, so peers can find this device
export const peerAnnounced = createAction('peer/announced')
export const peerSynced = createAction<Snapshot>('peer/synced')
// A new peer is starting (or the old one stopped): nothing is known yet
export const peerReset = createAction('peer/reset')
export const peerFailed = createAction<string>('peer/failed')

export const sessionRestored = createAction<{ watching: boolean; unit: string }>('session/restored')
export const onboardingFinished = createAction<RoleKind>('session/onboardingFinished')
export const restarted = createAction('session/restarted')

// Design review only (the -demo launch): put any screen in any state
export type ReviewPatch = Partial<{
  onboarded: boolean
  role: RoleKind
  network: Network
  feed: Feed
  nextSend: NextSend
  mine: Sheet[]
}>
export const reviewPatched = createAction<ReviewPatch>('review/patched')

export const sendStepped = createAction<'sending'>('send/stepped')

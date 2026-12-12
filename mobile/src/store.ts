import { useEffect, useState } from 'react'
import { Settings } from 'react-native'
import { createDemoPeer } from './demo'
import { createLivePeer } from './live'
import { boot, connect, shutdown } from './state/actions'

export type {
  Capture,
  Feed,
  Form,
  JoinState,
  Level,
  Location,
  Network,
  RoleKind,
  SendOutcome
} from './state/types'
export * from './state/hooks'
export {
  addMember,
  chooseUnit,
  fetchArea,
  fetchPhoto,
  fetchUnitName,
  finishOnboarding,
  joinElection,
  restart,
  review,
  searchUnits,
  startElection,
  stampPhoto,
  submitSheet,
  waitToBeAdded
} from './state/actions'

// Three small Zustand stores (src/state), fed by one of two peers chosen at
// launch: the live peer (src/live.ts), or sample data for design review when
// the app is launched with -demo (src/demo.ts)
const demo = typeof Settings.get('demo') === 'string'

// Called once by the root layout: connects the peer before any screen
// renders, starts it on mount and stops it on unmount
export function usePeer() {
  useState(() => connect(demo ? createDemoPeer() : createLivePeer()))
  useEffect(() => {
    boot()
    return shutdown
  }, [])
}

import { useCallback } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { electionStore } from './election'
import { findUnit, memberCounts, meOf, unitsShown } from './selectors'
import { sendStore } from './send'
import { sessionStore } from './session'

// Everything a screen reads, one named hook per value. Each re-renders its
// screen only when that value changes.

// Session
export const useIsLive = () => useStore(sessionStore, (s) => s.live)
export const useOnboarded = () => useStore(sessionStore, (s) => s.onboarded)
export const useRole = () => useStore(sessionStore, (s) => s.role)
export const useJoinState = () => useStore(sessionStore, (s) => s.join)

// Election, as the peer reports it
export const useParty = () => useStore(electionStore, (s) => s.identity.party)
export const useElection = () => useStore(electionStore, (s) => s.election)
export const useNetwork = () => useStore(electionStore, (s) => s.network.status)
export const usePeers = () => useStore(electionStore, (s) => s.network.peers)
export const usePeerError = () => useStore(electionStore, (s) => s.network.error)
export const useFeed = () => useStore(electionStore, (s) => s.feed.status)
export const useCitizens = () => useStore(electionStore, (s) => s.feed.citizens)
export const useMembers = () => useStore(electionStore, (s) => s.members)
export const useMine = () => useStore(electionStore, (s) => s.mine)

// The units the results screens draw (none while the feed looks empty). The
// same array until the peer reports new results, so the tallies stay put.
export const useUnits = () => useStore(electionStore, (s) => unitsShown(s.feed))

// Look a unit up by code, empty feed or not
export function useUnitLookup() {
  const units = useStore(electionStore, (s) => s.feed.units)
  return useCallback((code: string) => findUnit(units, code), [units])
}

export const useMemberCounts = () =>
  useStore(
    electionStore,
    useShallow((s) => memberCounts(s.members))
  )

// Who this device is, with the unit it uploads for
export const useMe = () =>
  meOf(
    useStore(electionStore, (s) => s.identity),
    useStore(sessionStore, (s) => s.chosenUnit)
  )

// The sheet on its way out
export const useSendStep = () => useStore(sendStore, (s) => s.step)
export const useNextSend = () => useStore(sendStore, (s) => s.next)

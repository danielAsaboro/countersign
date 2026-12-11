import { createSelector } from '@reduxjs/toolkit'
import type { RootState } from './store'
import type { Me, SavedSession } from './types'

export const selectIsLive = (s: RootState) => s.session.live
export const selectOnboarded = (s: RootState) => s.session.onboarded
export const selectRole = (s: RootState) => s.session.role
export const selectJoinState = (s: RootState) => s.session.join
export const selectParty = (s: RootState) => s.identity.party
export const selectElection = (s: RootState) => s.election
export const selectNetwork = (s: RootState) => s.network.status
export const selectPeers = (s: RootState) => s.network.peers
export const selectError = (s: RootState) => s.network.error
export const selectFeed = (s: RootState) => s.feed.status
export const selectCitizens = (s: RootState) => s.feed.citizens
export const selectMembers = (s: RootState) => s.members
export const selectMine = (s: RootState) => s.mine
export const selectSendStep = (s: RootState) => s.send.step
export const selectNextSend = (s: RootState) => s.send.next

const selectAllUnits = (s: RootState) => s.feed.units

// What the results screens draw: nothing while the feed is (made to look) empty
export const selectUnits = createSelector([selectAllUnits, selectFeed], (units, feed) =>
  feed === 'empty' ? [] : units
)

export const selectUnit = (s: RootState, code: string) =>
  selectAllUnits(s).find((u) => u.unit === code) ?? null

// Someone without a registered unit uploads for the one they chose
export const selectMe = createSelector(
  [(s: RootState) => s.identity, (s: RootState) => s.session.chosenUnit],
  (id, chosen): Me => ({ key: id.key, name: id.name, party: id.party, unit: id.unit ?? chosen })
)

export const selectMemberCounts = createSelector([selectMembers], (members) => ({
  desks: members.filter((m) => m.role === 'desk').length,
  agents: members.filter((m) => m.role === 'agent').length
}))

// A convener's device holds the election in its own storage; anyone else
// rejoins by the election key
export const selectSavedSession = createSelector(
  [
    (s: RootState) => s.identity.startedHere,
    (s: RootState) => s.election.key,
    (s: RootState) => s.session
  ],
  (startedHere, key, session): SavedSession => ({
    join: startedHere ? null : key || null,
    watching: session.watching,
    unit: session.chosenUnit
  })
)

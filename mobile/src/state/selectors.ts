import type { Member, Unit } from '../mock'
import type { ElectionState, FeedState, Identity } from './election'
import type { SessionState } from './session'
import type { Me, SavedSession } from './types'

// Derived data, as plain functions over store state so they run in Node.
// Each returns something already in a store, or a memoised result, so a hook
// built on it never hands React a fresh object for the same state.

// Remembers its last arguments and result
function memoLast<A extends unknown[], R>(fn: (...args: A) => R) {
  let last: { args: A; out: R } | null = null
  return (...args: A): R => {
    if (last && args.every((a, i) => Object.is(a, last!.args[i]))) return last.out
    last = { args, out: fn(...args) }
    return last.out
  }
}

const NO_UNITS: Unit[] = []

// What the results screens draw: nothing while the feed is (made to look) empty
export const unitsShown = (feed: FeedState) => (feed.status === 'empty' ? NO_UNITS : feed.units)

// A unit can still be opened by its code while the feed looks empty
export const findUnit = (units: Unit[], code: string) => units.find((u) => u.unit === code) ?? null

// Someone without a registered unit uploads for the one they chose
export const meOf = memoLast(
  (id: Identity, chosenUnit: string): Me => ({
    key: id.key,
    name: id.name,
    party: id.party,
    unit: id.unit ?? chosenUnit
  })
)

export const memberCounts = (members: Member[]) => ({
  desks: members.filter((m) => m.role === 'desk').length,
  agents: members.filter((m) => m.role === 'agent').length
})

// A convener's device holds the election in its own storage; anyone else
// rejoins by the election key
export const savedSessionOf = (
  e: Pick<ElectionState, 'identity' | 'election'>,
  session: SessionState
): SavedSession => ({
  join: e.identity.startedHere ? null : e.election.key || null,
  watching: session.watching,
  unit: session.chosenUnit
})

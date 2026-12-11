import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Settings } from 'react-native'
import { Provider } from 'react-redux'
import { createDemoPeer } from './demo'
import { createLivePeer } from './live'
import { type ReviewPatch } from './state/actions'
import { useAppDispatch, useAppSelector } from './state/hooks'
import {
  selectCitizens,
  selectElection,
  selectError,
  selectFeed,
  selectIsLive,
  selectMe,
  selectMembers,
  selectMine,
  selectNetwork,
  selectNextSend,
  selectOnboarded,
  selectParty,
  selectPeers,
  selectRole,
  selectUnits
} from './state/selectors'
import { unitChosen } from './state/session'
import { createAppStore } from './state/store'
import {
  addMember,
  boot,
  fetchArea,
  fetchPhoto,
  fetchUnitName,
  finishOnboarding,
  joinElection,
  restart,
  review,
  searchUnits,
  shutdown,
  startElection,
  stampPhoto,
  submitSheet,
  waitToBeAdded
} from './state/thunks'
import type { Draft, Level, Location, NewMember, RoleKind } from './state/types'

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
export { useAppDispatch, useAppSelector } from './state/hooks'

// One Redux store (src/state), fed by one of two peers chosen at launch: the
// live peer (src/live.ts), or sample data for design review when the app is
// launched with -demo (src/demo.ts)
const demo = typeof Settings.get('demo') === 'string'

export function StoreProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => createAppStore(demo ? createDemoPeer() : createLivePeer()))
  useEffect(() => {
    store.dispatch(boot())
    return () => store.dispatch(shutdown())
  }, [store])
  return <Provider store={store}>{children}</Provider>
}

// Everything the screens read, and the actions they take, in one object.
// Screens that need one value select it with useAppSelector instead.
export function useStore() {
  const dispatch = useAppDispatch()
  const live = useAppSelector(selectIsLive)
  const onboarded = useAppSelector(selectOnboarded)
  const role = useAppSelector(selectRole)
  const party = useAppSelector(selectParty)
  const network = useAppSelector(selectNetwork)
  const feed = useAppSelector(selectFeed)
  const nextSend = useAppSelector(selectNextSend)
  const units = useAppSelector(selectUnits)
  const allUnits = useAppSelector((s) => s.feed.units)
  const members = useAppSelector(selectMembers)
  const mine = useAppSelector(selectMine)
  const peers = useAppSelector(selectPeers)
  const citizens = useAppSelector(selectCitizens)
  const error = useAppSelector(selectError)
  const election = useAppSelector(selectElection)
  const me = useAppSelector(selectMe)

  const actions = useMemo(
    () => ({
      patch: (p: ReviewPatch) => dispatch(review(p)),
      join: (key: string) => dispatch(joinElection(key)).unwrap(),
      waitToBeAdded: () => dispatch(waitToBeAdded()).unwrap(),
      finishOnboarding: (as: RoleKind) => dispatch(finishOnboarding(as)),
      startElection: (name: string, convener: string) =>
        dispatch(startElection({ name, convener })).unwrap(),
      submit: (draft: Draft) => dispatch(submitSheet(draft)).unwrap(),
      addMember: (m: NewMember) => dispatch(addMember(m)).unwrap(),
      photo: (unit: string, agent: string) => dispatch(fetchPhoto(unit, agent)),
      capture: (photo: string, location: Location | null) => dispatch(stampPhoto(photo, location)),
      area: (level: Level, code: number) => dispatch(fetchArea(level, code)),
      searchUnits: (q: string) => dispatch(searchUnits(q)),
      unitName: (unit: string) => dispatch(fetchUnitName(unit)),
      chooseUnit: (unit: string) => dispatch(unitChosen(unit)),
      restart: () => dispatch(restart())
    }),
    [dispatch]
  )

  return useMemo(
    () => ({
      live,
      onboarded,
      role,
      party,
      network,
      feed,
      nextSend,
      units,
      members,
      mine,
      peers,
      citizens,
      error,
      election,
      me,
      unit: (code: string) => allUnits.find((u) => u.unit === code) ?? null,
      ...actions
    }),
    [
      live,
      onboarded,
      role,
      party,
      network,
      feed,
      nextSend,
      units,
      allUnits,
      members,
      mine,
      peers,
      citizens,
      error,
      election,
      me,
      actions
    ]
  )
}

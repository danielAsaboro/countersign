import { createAsyncThunk, type ThunkAction, type UnknownAction } from '@reduxjs/toolkit'
import {
  onboardingFinished,
  restarted,
  reviewPatched,
  sendStepped,
  type ReviewPatch
} from './actions'
import type { Extra, RootState } from './store'
import type { Draft, Level, Location, NewMember, RoleKind } from './types'

export type AppThunk<R = void> = ThunkAction<R, RootState, Extra, UnknownAction>

const createAppAsyncThunk = createAsyncThunk.withTypes<{ state: RootState; extra: Extra }>()

export const clock = () => new Date().toTimeString().slice(0, 5)

export const joinElection = createAppAsyncThunk('session/join', (key: string, { extra }) =>
  extra.peer.join(key)
)

export const waitToBeAdded = createAppAsyncThunk('session/waitToBeAdded', (_: void, { extra }) =>
  extra.peer.waitToBeAdded()
)

export const startElection = createAppAsyncThunk(
  'session/startElection',
  (e: { name: string; convener: string }, { extra }) => extra.peer.startElection(e.name, e.convener)
)

// Never rejects: a refusal from the peer (say the photo changed since the
// shutter) is an outcome to show, not a crash
export const submitSheet = createAppAsyncThunk(
  'send/submit',
  async (draft: Draft, { extra, dispatch }) => {
    try {
      return await extra.peer.submit(draft, (step) => dispatch(sendStepped(step)))
    } catch (err) {
      return { outcome: 'refused' as const, reason: (err as Error).message }
    }
  }
)

// Stamps the time it was asked for, so the member can show at once
export const addMember = createAsyncThunk.withTypes<{
  state: RootState
  extra: Extra
  pendingMeta: { added: string }
}>()('members/add', (member: NewMember, { extra }) => extra.peer.addMember(member), {
  getPendingMeta: () => ({ added: clock() })
})

export const finishOnboarding =
  (role: RoleKind): AppThunk =>
  (dispatch, _, { peer }) => {
    dispatch(onboardingFinished(role))
    peer.onboarded(role)
  }

export const restart =
  (): AppThunk =>
  (dispatch, _, { peer }) => {
    dispatch(restarted())
    peer.restart()
  }

export const boot =
  (): AppThunk =>
  (_, __, { peer }) =>
    peer.boot()
export const shutdown =
  (): AppThunk =>
  (_, __, { peer }) =>
    peer.stop()

// Review states exist only for the demo peer; the live peer's state is the network's
export const review =
  (patch: ReviewPatch): AppThunk =>
  (dispatch, getState) => {
    if (!getState().session.live) dispatch(reviewPatched(patch))
  }

// Reads go straight to the peer and come back to the caller
export const fetchArea =
  (level: Level, code: number): AppThunk<Promise<any>> =>
  (_, __, { peer }) =>
    peer.area(level, code)
export const searchUnits =
  (q: string): AppThunk<ReturnType<Extra['peer']['searchUnits']>> =>
  (_, __, { peer }) =>
    peer.searchUnits(q)
export const fetchUnitName =
  (unit: string): AppThunk<Promise<string | null>> =>
  (_, __, { peer }) =>
    peer.unitName(unit)
export const fetchPhoto =
  (unit: string, agent: string): AppThunk<Promise<string | null>> =>
  (_, __, { peer }) =>
    peer.photo(unit, agent)
export const stampPhoto =
  (photo: string, location: Location | null): AppThunk<ReturnType<Extra['peer']['capture']>> =>
  (_, __, { peer }) =>
    peer.capture(photo, location)

import { isAnyOf, type TypedStartListening } from '@reduxjs/toolkit'
import { onboardingFinished } from './actions'
import { selectSavedSession } from './selectors'
import { unitChosen } from './session'
import type { AppDispatch, Extra, RootState } from './store'

export type AppStartListening = TypedStartListening<RootState, AppDispatch, Extra>

// Keep the session on disk in step with the store, so the next launch rejoins
export function persistSession(startListening: AppStartListening) {
  startListening({
    matcher: isAnyOf(onboardingFinished, unitChosen),
    effect: (_, api) => api.extra.peer.save(selectSavedSession(api.getState()))
  })
}

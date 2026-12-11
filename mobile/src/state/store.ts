import {
  combineReducers,
  configureStore,
  createListenerMiddleware,
  type ThunkDispatch,
  type UnknownAction
} from '@reduxjs/toolkit'
import { driverAttached } from './actions'
import { election } from './election'
import { feed } from './feed'
import { identity } from './identity'
import { persistSession } from './listeners'
import { members } from './members'
import { mine } from './mine'
import { network } from './network'
import type { Peer } from './peer'
import { send } from './send'
import { session } from './session'

export const rootReducer = combineReducers({
  [session.reducerPath]: session.reducer,
  [identity.reducerPath]: identity.reducer,
  [election.reducerPath]: election.reducer,
  [network.reducerPath]: network.reducer,
  [feed.reducerPath]: feed.reducer,
  [members.reducerPath]: members.reducer,
  [mine.reducerPath]: mine.reducer,
  [send.reducerPath]: send.reducer
})

export type RootState = ReturnType<typeof rootReducer>
// Handed to every thunk and listener: the one place the peer lives
export type Extra = { peer: Peer }
export type AppDispatch = ThunkDispatch<RootState, Extra, UnknownAction>

export function createAppStore(peer: Peer) {
  const extra: Extra = { peer }
  const listener = createListenerMiddleware<RootState, AppDispatch, Extra>({ extra })
  persistSession(listener.startListening)

  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ thunk: { extraArgument: extra } }).prepend(listener.middleware)
  })
  store.dispatch(driverAttached({ live: peer.live }))
  peer.attach({ dispatch: store.dispatch, getState: store.getState })
  return store
}

export type AppStore = ReturnType<typeof createAppStore>

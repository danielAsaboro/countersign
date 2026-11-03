import { Redirect, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { useStore, type Feed, type Network, type RoleKind } from '../src/store'

// Opens any screen in a given state, for design review:
// countersign://demo?to=/results&role=desk&network=offline&feed=empty
export default function Demo() {
  const p = useLocalSearchParams<{
    to?: string
    role?: RoleKind
    network?: Network
    feed?: Feed
    send?: 'succeeds' | 'refused'
  }>()
  const store = useStore()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    store.patch({
      onboarded: true,
      ...(p.role && { role: p.role }),
      ...(p.network && { network: p.network }),
      ...(p.feed && { feed: p.feed }),
      ...(p.send && { nextSend: p.send })
    })
    setReady(true)
  }, [])

  return ready ? <Redirect href={(p.to || '/results') as any} /> : null
}

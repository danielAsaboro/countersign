import { useEffect, useState } from 'react'
import { unitInfo } from './mock'
import { fetchUnitName } from './store'

// A polling unit's name from the gazetteer on the worklet, falling back to the
// sample names while it loads or for units the gazetteer does not know
export function useUnitName(unit: string) {
  const [name, setName] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    setName(null)
    if (unit)
      fetchUnitName(unit)
        .then((n) => live && setName(n))
        .catch(() => {})
    return () => {
      live = false
    }
  }, [unit])
  const fallback = unitInfo(unit).place
  return name ?? (fallback === unit ? '' : fallback)
}

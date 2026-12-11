import { useLocalSearchParams } from 'expo-router'
import { Area } from '../../../src/components/Area'
import type { Level } from '../../../src/store'

// area is "<level>-<code>", e.g. "lga-240100000"
export default function AreaScreen() {
  const { area } = useLocalSearchParams<{ area: string }>()
  const [level, code] = area.split('-')
  return <Area level={level as Level} code={Number(code)} />
}

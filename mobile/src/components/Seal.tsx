import { useEffect, useRef } from 'react'
import { Animated, Easing, useColorScheme } from 'react-native'
import Svg, { Circle, Defs, Path, Text as SvgText, TextPath } from 'react-native-svg'
import { sealInk } from '../theme'

// The signature detail: a round ink stamp with the party's initials.
// It only ever appears where that party has countersigned.

type Props = {
  party: string
  size?: number
  tilt?: number
  color?: string
  stamp?: boolean // animate in as if pressed onto the page
  delay?: number
}

export function Seal({ party, size = 44, tilt = -8, color, stamp = false, delay = 0 }: Props) {
  const scheme = useColorScheme()
  color = color ?? sealInk(scheme)
  const press = useRef(new Animated.Value(stamp ? 0 : 1)).current

  useEffect(() => {
    if (!stamp) return
    Animated.timing(press, {
      toValue: 1,
      duration: 360,
      delay,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true
    }).start()
  }, [stamp, delay, press])

  const r = 46
  const ring = 'M50,50 m-36,0 a36,36 0 1,1 72,0 a36,36 0 1,1 -72,0'

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        opacity: press.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.9, 0.88] }),
        transform: [
          { rotate: `${tilt}deg` },
          { scale: press.interpolate({ inputRange: [0, 1], outputRange: [1.35, 1] }) }
        ]
      }}
    >
      <Svg viewBox='0 0 100 100' width={size} height={size}>
        <Defs>
          <Path id='ring' d={ring} />
        </Defs>
        <Circle cx={50} cy={50} r={r} stroke={color} strokeWidth={4} fill='none' />
        <Circle cx={50} cy={50} r={r - 9} stroke={color} strokeWidth={1.5} fill='none' />
        {size >= 56 && (
          <SvgText fill={color} fontSize={9} fontWeight='600' letterSpacing={1.5}>
            <TextPath href='#ring' startOffset='4%'>
              COUNTERSIGNED · COUNTERSIGNED ·
            </TextPath>
          </SvgText>
        )}
        <SvgText
          x={50}
          y={party.length > 3 ? 57 : 59}
          fill={color}
          fontSize={party.length > 3 ? 20 : 25}
          fontWeight='700'
          textAnchor='middle'
        >
          {party}
        </SvgText>
      </Svg>
    </Animated.View>
  )
}

// Overlapping seals, like stamps pressed one after another
export function SealRow({
  parties,
  size = 28,
  stamp = false
}: {
  parties: string[]
  size?: number
  stamp?: boolean
}) {
  return (
    <Animated.View style={{ flexDirection: 'row' }}>
      {parties.map((p, i) => (
        <Animated.View key={p} style={{ marginLeft: i === 0 ? 0 : -size * 0.28 }}>
          <Seal party={p} size={size} tilt={[-8, 6, -3, 9][i % 4]} stamp={stamp} delay={i * 140} />
        </Animated.View>
      ))}
    </Animated.View>
  )
}

import { BlurView } from 'expo-blur'
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect'
import * as Haptics from 'expo-haptics'
import { SymbolView, type SFSymbol } from 'expo-symbols'
import type { ReactNode } from 'react'
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  useColorScheme,
  type StyleProp,
  type ViewStyle
} from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import type { Status } from '../mock'
import { c, radius, sealInk, space, statusColor, type } from '../theme'

const liquid = isLiquidGlassAvailable()

// Liquid Glass on iOS 26 and later, a system blur before that
export function Glass({
  children,
  style,
  interactive = false,
  tint
}: {
  children?: ReactNode
  style?: StyleProp<ViewStyle>
  interactive?: boolean
  tint?: string
}) {
  if (liquid) {
    return (
      <GlassView
        style={style}
        glassEffectStyle='regular'
        isInteractive={interactive}
        tintColor={tint}
      >
        {children}
      </GlassView>
    )
  }
  return (
    <BlurView intensity={60} tint='systemChromeMaterial' style={[style, { overflow: 'hidden' }]}>
      {children}
    </BlurView>
  )
}

export function Icon({
  name,
  size = 18,
  color = c.secondary
}: {
  name: SFSymbol
  size?: number
  color?: any
}) {
  return <SymbolView name={name} size={size} tintColor={color} />
}

type ButtonProps = {
  label: string
  onPress?: () => void
  kind?: 'primary' | 'secondary' | 'glass' | 'plain' | 'destructive'
  icon?: SFSymbol
  busy?: boolean
  disabled?: boolean
  style?: StyleProp<ViewStyle>
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  icon,
  busy,
  disabled,
  style
}: ButtonProps) {
  const fg =
    kind === 'primary'
      ? c.onAccent
      : kind === 'plain'
        ? c.accent
        : kind === 'destructive'
          ? c.disputed
          : kind === 'glass'
            ? '#FFFFFF'
            : c.text
  const content = (
    <View style={s.buttonInner}>
      {busy ? (
        <ActivityIndicator color={fg as string} />
      ) : (
        <>
          {icon && <Icon name={icon} size={17} color={fg} />}
          <Text style={[type.headline, { color: fg }]}>{label}</Text>
        </>
      )}
    </View>
  )
  const press = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    onPress?.()
  }
  return (
    <Pressable
      onPress={press}
      disabled={disabled || busy}
      // Named by its label even while the spinner replaces it
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      style={({ pressed }) => [
        s.button,
        kind === 'primary' && { backgroundColor: c.accent },
        kind === 'secondary' && { backgroundColor: c.fill },
        (disabled || busy) && { opacity: 0.45 },
        pressed && { transform: [{ scale: 0.98 }], opacity: 0.9 },
        style
      ]}
    >
      {kind === 'glass' ? (
        <Glass interactive style={[StyleSheet.absoluteFill, { borderRadius: 26 }]} />
      ) : null}
      {content}
    </Pressable>
  )
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>
}

export function SectionTitle({
  children,
  trailing
}: {
  children: ReactNode
  trailing?: ReactNode
}) {
  return (
    <View style={s.sectionTitle}>
      <Text style={[type.title, { color: c.text }]}>{children}</Text>
      {trailing}
    </View>
  )
}

export function Row({
  title,
  detail,
  value,
  icon,
  onPress,
  last,
  trailing
}: {
  title: string
  detail?: string
  value?: string
  icon?: SFSymbol
  onPress?: () => void
  last?: boolean
  trailing?: ReactNode
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: c.fill }]}
    >
      {icon && (
        <View style={s.rowIcon}>
          <Icon name={icon} size={18} color={c.accent} />
        </View>
      )}
      <View style={[s.rowBody, !last && s.rowRule]}>
        <View style={{ flex: 1 }}>
          <Text style={[type.body, { color: c.text }]} numberOfLines={1}>
            {title}
          </Text>
          {detail ? (
            <Text style={[type.footnote, { color: c.secondary }]} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
        {value ? (
          <Text style={[type.body, type.figure, { color: c.secondary }]}>{value}</Text>
        ) : null}
        {trailing}
        {onPress && <Icon name='chevron.right' size={13} color={c.muted} />}
      </View>
    </Pressable>
  )
}

export const statusLabel: Record<Status, string> = {
  corroborated: 'Corroborated',
  disputed: 'Disputed',
  pending: 'Waiting for a rival'
}

export function StatusLabel({ status, short }: { status: Status; short?: boolean }) {
  return (
    <View style={s.status}>
      <View style={[s.dot, { backgroundColor: statusColor[status] }]} />
      <Text style={[type.footnote, { color: statusColor[status], fontWeight: '500' }]}>
        {short && status === 'pending' ? 'Pending' : statusLabel[status]}
      </Text>
    </View>
  )
}

export function Empty({
  icon,
  title,
  body,
  action
}: {
  icon: SFSymbol
  title: string
  body?: string
  action?: ReactNode
}) {
  return (
    <View style={s.empty}>
      <Icon name={icon} size={40} color={c.muted} />
      <Text accessibilityRole='header' style={[type.title, { color: c.text, textAlign: 'center' }]}>
        {title}
      </Text>
      {body ? (
        <Text style={[type.subhead, { color: c.secondary, textAlign: 'center', maxWidth: 320 }]}>
          {body}
        </Text>
      ) : null}
      {action}
    </View>
  )
}

export function Mark({
  size = 40,
  color,
  on = c.paper
}: {
  size?: number
  color?: string
  on?: string
}) {
  const scheme = useColorScheme()
  color = color ?? sealInk(scheme)
  return (
    <Svg width={size * (672 / 472)} height={size} viewBox='176 276 672 472'>
      <Path d='M512 336.6 A200 200 0 0 1 512 687.4 A200 200 0 0 1 512 336.6 Z' fill={color} />
      <Circle cx={416} cy={512} r={200} stroke={color} strokeWidth={36} fill='none' />
      <Circle cx={608} cy={512} r={200} stroke={color} strokeWidth={36} fill='none' />
      <Path
        d='M466 516 L500 550 L560 474'
        stroke={on}
        strokeWidth={34}
        strokeLinecap='round'
        strokeLinejoin='round'
        fill='none'
      />
    </Svg>
  )
}

const s = StyleSheet.create({
  button: {
    height: 52,
    borderRadius: 26,
    paddingHorizontal: space.xxl,
    justifyContent: 'center'
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s
  },
  card: {
    backgroundColor: c.card,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden'
  },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: space.xxl,
    marginBottom: space.s
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.l, minHeight: 52 },
  rowIcon: { width: 28, marginRight: space.m, alignItems: 'center' },
  rowBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingRight: space.l,
    paddingVertical: space.m,
    alignSelf: 'stretch'
  },
  rowRule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  empty: { alignItems: 'center', gap: space.m, paddingVertical: 48, paddingHorizontal: space.xxl }
})

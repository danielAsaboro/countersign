import { DynamicColorIOS, PlatformColor, type ColorValue } from 'react-native'

// Surfaces and text use Apple's dynamic system colors, so light, dark and
// increased contrast all come from iOS itself. Only the ink colors are ours.
export const c = {
  bg: PlatformColor('systemGroupedBackground'),
  card: PlatformColor('secondarySystemGroupedBackground'),
  raised: PlatformColor('tertiarySystemGroupedBackground'),
  fill: PlatformColor('tertiarySystemFill'),
  text: PlatformColor('label'),
  secondary: PlatformColor('secondaryLabel'),
  muted: PlatformColor('tertiaryLabel'),
  separator: PlatformColor('separator'),

  // Ink green: the brand, the primary action, and "corroborated".
  // Each lifts in dark mode so it keeps its contrast on black.
  accent: DynamicColorIOS({ light: '#0B7A4B', dark: '#3DBE7E' }),
  onAccent: DynamicColorIOS({ light: '#FFFFFF', dark: '#04261A' }),
  // Stamp red and carbon amber
  disputed: DynamicColorIOS({ light: '#C2412D', dark: '#F0735B' }),
  pending: DynamicColorIOS({ light: '#A36A00', dark: '#E0A93B' }),
  // The same inks as plain strings, for SVG which cannot take dynamic colors
  inkGreen: '#0B7A4B',
  inkGreenDark: '#3DBE7E',

  // The physical sheet keeps its own colors in both themes
  paper: '#F6F3EC',
  paperLine: 'rgba(31, 27, 22, 0.14)',
  paperText: '#2A251E',
  paperMuted: '#7B7266',
  ballpoint: '#1D3F8F'
} satisfies Record<string, ColorValue>

export const sealInk = (scheme: string | null | undefined) => (scheme === 'dark' ? c.inkGreenDark : c.inkGreen)

export const statusColor = {
  corroborated: c.accent,
  disputed: c.disputed,
  pending: c.pending
} as const

export const radius = { control: 10, card: 16, panel: 20, sheet: 6 }

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 24, page: 20 }

export const type = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700' as const },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '600' as const },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' as const },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400' as const },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400' as const },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400' as const },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' as const },
  figure: { fontVariant: ['tabular-nums' as const] },
  mono: { fontFamily: 'Menlo' }
}

// Bradley Hand ships with iOS; it stands in for figures written on the sheet in ballpoint.
export const handwriting = 'Bradley Hand'

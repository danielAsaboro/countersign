import { router } from 'expo-router'
import { useRef, useState } from 'react'
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ResultSheet } from '../../src/components/ResultSheet'
import { TallyBar } from '../../src/components/Tally'
import { Button, Card, Glass, Icon, Mark } from '../../src/components/ui'
import { totals, units } from '../../src/mock'
import { c, space, type } from '../../src/theme'

const votes = units[0].claims[0].votes

const pages = [
  {
    title: 'Every result sheet, signed',
    body: 'Agents photograph the sheet at the polling unit and sign it with a key only their phone holds'
  },
  {
    title: 'A unit counts when rivals agree',
    body: 'Figures join the tally only after an agent from another party signs the same numbers'
  },
  {
    title: 'Totals nobody can quietly change',
    body: 'Every device keeps the same copy, and every number traces back to a photo and a signature'
  }
]

export default function Welcome() {
  const { width, height } = useWindowDimensions()
  const [page, setPage] = useState(0)
  const scroller = useRef<ScrollView>(null)
  const visual = Math.min(width - 64, width >= 700 ? 520 : 380, height * 0.42)

  // The page a tap is heading to. A ref, so taps during the slide still count,
  // and only a swipe (not our own scrollTo) may move it.
  const target = useRef(0)
  const dragging = useRef(false)

  const next = () => {
    if (target.current === pages.length - 1) return router.push('/onboarding/choose')
    target.current += 1
    scroller.current?.scrollTo({ x: width * target.current, animated: true })
    setPage(target.current)
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={s.brand}>
          <Mark size={22} />
          <Text style={[type.headline, { color: c.text }]}>countersign</Text>
        </View>

        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScrollBeginDrag={() => {
            dragging.current = true
          }}
          onMomentumScrollEnd={(e) => {
            if (!dragging.current) return
            dragging.current = false
            target.current = Math.round(e.nativeEvent.contentOffset.x / width)
            setPage(target.current)
          }}
        >
          {pages.map((p, i) => (
            <View key={p.title} style={[s.page, { width }]}>
              <View style={[s.visual, { height: visual * 1.05 }]}>
                {i === 0 && (
                  <View>
                    <ResultSheet
                      unit='LA-01-05-012'
                      place='Agege Primary School I'
                      votes={votes}
                      width={visual * 0.82}
                      tilt={-2}
                    />
                    <Glass style={s.signedChip}>
                      <Icon name='signature' size={15} color={c.accent} />
                      <Text style={[type.footnote, { color: c.text, fontWeight: '500' }]}>
                        Signed by Ada Okafor · LP
                      </Text>
                    </Glass>
                  </View>
                )}
                {i === 1 && (
                  <ResultSheet
                    key={page === 1 ? 'on' : 'off'}
                    unit='LA-01-05-012'
                    place='Agege Primary School I'
                    votes={votes}
                    seals={['LP', 'PDP']}
                    stamp={page === 1}
                    width={visual * 0.82}
                    tilt={1.5}
                  />
                )}
                {i === 2 && (
                  <Card style={{ width: visual, padding: space.xl }}>
                    <Text style={[type.footnote, { color: c.secondary, marginBottom: space.m }]}>
                      Corroborated votes · 4 of 7 units
                    </Text>
                    <TallyBar totals={totals(units)} />
                  </Card>
                )}
              </View>
              <View style={s.copy}>
                <Text style={[type.largeTitle, { color: c.text, textAlign: 'center' }]}>
                  {p.title}
                </Text>
                <Text style={[type.body, { color: c.secondary, textAlign: 'center' }]}>
                  {p.body}
                </Text>
              </View>
            </View>
          ))}
        </ScrollView>

        <View style={s.footer}>
          <View style={s.dots}>
            {pages.map((_, i) => (
              <View
                key={i}
                style={[
                  s.dot,
                  { backgroundColor: i === page ? c.accent : c.fill, width: i === page ? 20 : 8 }
                ]}
              />
            ))}
          </View>
          <Button
            label={page === pages.length - 1 ? 'Get started' : 'Continue'}
            onPress={next}
            style={s.cta}
          />
        </View>
      </SafeAreaView>
    </View>
  )
}

const s = StyleSheet.create({
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
    paddingTop: space.s
  },
  page: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 32 },
  visual: { alignItems: 'center', justifyContent: 'center' },
  signedChip: {
    position: 'absolute',
    bottom: -18,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18
  },
  copy: { gap: space.m, maxWidth: 520 },
  footer: {
    paddingHorizontal: space.page,
    paddingBottom: space.l,
    gap: space.xxl,
    alignItems: 'center'
  },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { height: 8, borderRadius: 4 },
  cta: { maxWidth: 480, width: '100%' }
})

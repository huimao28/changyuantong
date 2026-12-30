import { useCallback, useEffect, useState } from 'react'
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Droplet } from 'lucide-react-native'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AccessControlPanel } from '../../components/AccessControlPanel'
import { GlassSegmented, GlassSurface, PaperPageHeader } from '../../components/PaperUI'
import { TabBlurTarget } from '../../components/TabBlurTarget'
import { WaterDispenserPanel } from '../../components/WaterDispenserPanel'
import { useApp } from '../../state/AppProvider'
import { useTheme } from '../../state/ThemeProvider'
import { weekNumberFor } from '../../utils/date'
import { UtilityScreen } from './utility'

export type LifeSegment = 'water' | 'hotwater' | 'access'

const VALID_SEGMENTS: LifeSegment[] = ['water', 'hotwater', 'access']

function normalizeSegment(raw?: string): LifeSegment | null {
  if (!raw) return null
  if (raw === 'dispenser') return 'hotwater'
  return VALID_SEGMENTS.includes(raw as LifeSegment) ? (raw as LifeSegment) : null
}

function LifeScreenBody() {
  const { colors, mode, motion } = useTheme()
  const nav = useRouter()
  const insets = useSafeAreaInsets()
  const { schedule, semesterStart } = useApp()
  const params = useLocalSearchParams<{ segment?: string; scan?: string; scanTs?: string }>()
  const initial: LifeSegment = normalizeSegment(params.segment) ?? 'water'
  const [segment, setSegment] = useState<LifeSegment>(initial)
  const contentOpacity = useSharedValue(1)
  const contentY = useSharedValue(0)

  useFocusEffect(
    useCallback(() => {
      const next = normalizeSegment(params.segment)
      if (!next) {
        return undefined
      }
      const timer = setTimeout(() => setSegment(next), 0)
      return () => clearTimeout(timer)
    }, [params.segment]),
  )

  useEffect(() => {
    contentOpacity.value = 0
    contentY.value = 8
    contentOpacity.value = withTiming(1, { duration: motion.duration.base })
    contentY.value = withSpring(0, motion.springSoft)
  }, [contentOpacity, contentY, motion.duration.base, motion.springSoft, segment])

  const contentStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
    transform: [{ translateY: contentY.value }],
  }))

  const week = Math.max(1, weekNumberFor(new Date(), semesterStart, schedule.weekStart))

  return (
    <View style={[styles.root, { paddingTop: insets.top + 4 }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={styles.headerWrap}>
        <PaperPageHeader
          micro={`第 ${week} 周 · 常院生活`}
          title="生活"
          subtitle="校园卡水电与热水、饮水机、咕咚门禁"
          right={
            <GlassSurface
              blur={false}
              style={styles.headGlass}
              contentStyle={styles.headGlassContent}
            >
              <Droplet size={19} color={colors.indigo} />
            </GlassSurface>
          }
        />
        <GlassSegmented
          options={[
            { value: 'water', label: '校园卡与水电' },
            { value: 'hotwater', label: '饮水机' },
            { value: 'access', label: '门禁' },
          ]}
          value={segment}
          onChange={(value) => {
            setSegment(value)
            nav.setParams({ segment: value })
          }}
          style={styles.segment}
        />
      </View>

      <Animated.View style={[styles.content, contentStyle]}>
        {segment === 'water' ? (
          <UtilityScreen embedded />
        ) : segment === 'hotwater' ? (
          <WaterDispenserPanel
            incomingScan={typeof params.scan === 'string' ? params.scan : undefined}
            incomingScanTs={typeof params.scanTs === 'string' ? params.scanTs : undefined}
          />
        ) : (
          <AccessControlPanel
            incomingScan={typeof params.scan === 'string' ? params.scan : undefined}
            incomingScanTs={typeof params.scanTs === 'string' ? params.scanTs : undefined}
          />
        )}
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerWrap: { paddingHorizontal: 16, paddingBottom: 2 },
  headGlass: { width: 40, height: 40, borderRadius: 20 },
  headGlassContent: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  segment: { marginTop: 12 },
  content: { flex: 1, overflow: 'hidden' },
})

export default function LifeScreen() {
  return (
    <TabBlurTarget name="life">
      <LifeScreenBody />
    </TabBlurTarget>
  )
}

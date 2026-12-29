import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import {
  Droplets,
  House,
  LayoutGrid,
  UserRound,
  type LucideIcon,
} from 'lucide-react-native'
import { useTheme } from '../state/ThemeProvider'
import { PAPER_FONT } from '../theme/paper'
import { PressableScale } from './PressableScale'

const TAB_ORDER = ['today', 'life', 'services', 'profile'] as const
type TabName = (typeof TAB_ORDER)[number]

const TAB_META: Record<TabName, { label: string; icon: LucideIcon }> = {
  today: { label: '今日', icon: House },
  life: { label: '生活', icon: Droplets },
  services: { label: '服务', icon: LayoutGrid },
  profile: { label: '我的', icon: UserRound },
}

interface CapsuleTabBarProps {
  state: {
    index: number
    routes: { key: string; name: string }[]
  }
  navigateToTab: (routeKey: string) => void
  insets: { bottom: number }
}

function TabButton({
  routeKey,
  name,
  focused,
  onPress,
}: {
  routeKey: string
  name: TabName
  focused: boolean
  onPress: () => void
}) {
  const { colors, motion } = useTheme()
  const meta = TAB_META[name]
  const Icon = meta.icon
  const progress = useSharedValue(focused ? 1 : 0)

  useEffect(() => {
    progress.value = withSpring(focused ? 1 : 0, motion.springSnappy)
  }, [focused, motion.springSnappy, progress])

  const contentStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -1 * progress.value },
      { scale: 0.94 + progress.value * 0.08 },
    ],
  }))

  return (
    <PressableScale
      key={routeKey}
      scaleTo={0.9}
      accessibilityRole="tab"
      accessibilityLabel={meta.label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      style={styles.tab}
    >
      <Animated.View style={[styles.tabInner, contentStyle]}>
        <Icon
          size={20}
          color={focused ? colors.indigo : colors.muted}
          strokeWidth={focused ? 2.35 : 1.85}
        />
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            { color: focused ? colors.indigo : colors.muted },
            focused && styles.labelActive,
          ]}
        >
          {meta.label}
        </Text>
      </Animated.View>
    </PressableScale>
  )
}

/**
 * Material 3 Expressive Floating Navigation Bar：
 * 悬浮全胶囊工具栏 + M3 Primary Container 灵动弹性选中指示胶囊。
 */
export function CapsuleTabBar({ state, navigateToTab, insets }: CapsuleTabBarProps) {
  const { colors, mode, motion } = useTheme()
  const [barWidth, setBarWidth] = useState(0)
  const activeRoute = state.routes[state.index]
  const visibleRoutes = TAB_ORDER.map((name) =>
    state.routes.find((route) => route.name === name),
  ).filter((route): route is { key: string; name: TabName } => Boolean(route))
  const activeIndex = visibleRoutes.findIndex((route) => route.key === activeRoute?.key)
  const count = visibleRoutes.length
  const slot = barWidth > 0 && count > 0 ? barWidth / count : 0
  const indicatorX = useSharedValue(0)
  const stretch = useSharedValue(1)
  const squash = useSharedValue(1)
  const indicatorOpacity = useSharedValue(activeIndex >= 0 ? 1 : 0)

  useEffect(() => {
    if (activeIndex < 0) {
      indicatorOpacity.value = withTiming(0, { duration: 140 })
      return
    }
    if (slot <= 0) return
    indicatorOpacity.value = withTiming(1, { duration: 140 })
    indicatorX.value = withSpring(activeIndex * slot, motion.springSnappy)
    stretch.value = withSequence(
      withTiming(1.11, { duration: 55 }),
      withSpring(1, motion.spring),
    )
    squash.value = withSequence(
      withTiming(0.89, { duration: 55 }),
      withSpring(1, motion.spring),
    )
  }, [
    activeIndex,
    indicatorOpacity,
    indicatorX,
    motion.spring,
    motion.springSnappy,
    slot,
    squash,
    stretch,
  ])

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: indicatorOpacity.value,
    transform: [
      { translateX: indicatorX.value },
      { scaleX: stretch.value },
      { scaleY: squash.value },
    ],
  }))

  if (!visibleRoutes.length) return null

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) + 8 }]}
    >
      <View
        style={[
          styles.island,
          {
            backgroundColor: colors.navBg,
            borderColor: colors.navBorder,
            boxShadow:
              mode === 'dark'
                ? '0px 10px 26px rgba(0, 0, 0, 0.45)'
                : '0px 10px 26px rgba(78, 29, 30, 0.14)',
          },
        ]}
        onLayout={(event) => setBarWidth(Math.floor(event.nativeEvent.layout.width) - 12)}
      >
        <View style={styles.islandTrack}>
          {slot > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.indicator,
                {
                  width: Math.max(slot - 4, 0),
                  backgroundColor: colors.indigoSoft,
                },
                indicatorStyle,
              ]}
            />
          ) : null}

          {visibleRoutes.map((route) => (
            <TabButton
              key={route.key}
              routeKey={route.key}
              name={route.name}
              focused={route.key === activeRoute?.key}
              onPress={() => {
                if (route.key !== activeRoute?.key) navigateToTab(route.key)
              }}
            />
          ))}
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
    alignItems: 'center',
  },
  island: {
    alignSelf: 'stretch',
    marginHorizontal: 14,
    height: 64,
    borderRadius: 32,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    justifyContent: 'center',
  },
  islandTrack: {
    height: 52,
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
  },
  indicator: {
    position: 'absolute',
    zIndex: 1,
    left: 2,
    top: 2,
    height: 48,
    borderRadius: 24,
  },
  tab: {
    flex: 1,
    zIndex: 3,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  label: {
    fontFamily: PAPER_FONT.label,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.15,
  },
  labelActive: { fontWeight: '800' },
})
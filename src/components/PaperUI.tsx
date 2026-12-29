import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import type { BlurTint } from 'expo-blur'
import { LinearGradient } from 'expo-linear-gradient'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useTheme } from '../state/ThemeProvider'
import {
  PAPER_BODY_FONT,
  PAPER_LABEL_FONT,
  PAPER_RADIUS,
  PAPER_SERIF_FONT,
  PAPER_SPACE,
  PAPER_TYPE,
} from '../theme/paper'
import { PressableScale } from './PressableScale'

export type GlassTargetRef = RefObject<ComponentRef<typeof View> | null>

const GlassBackdropContext = createContext<GlassTargetRef | null>(null)

export function GlassBackdropProvider({
  targetRef,
  children,
}: {
  targetRef: GlassTargetRef
  children: ReactNode
}) {
  return (
    <GlassBackdropContext.Provider value={targetRef}>
      {children}
    </GlassBackdropContext.Provider>
  )
}

export function useGlassBackdrop() {
  return useContext(GlassBackdropContext)
}

type GlassTone = 'paper' | 'moss' | 'dark'

/**
 * Material 3 Expressive Tonal Container：
 * 以清晰、温润的 M3 Surface Container 色调和大气圆角承载内容，
 * 保留外部 props 签名以兼容全站页面调用。
 */
export function GlassSurface({
  children,
  style,
  contentStyle,
  tone = 'paper',
  fill,
  rim,
  overlayColors,
  onLayout,
}: {
  children?: ReactNode
  style?: StyleProp<ViewStyle>
  contentStyle?: StyleProp<ViewStyle>
  blurTarget?: GlassTargetRef
  intensity?: number
  tint?: BlurTint
  tone?: GlassTone
  blur?: boolean
  fill?: string
  rim?: string
  overlayColors?: readonly [string, string, string]
  onLayout?: (event: LayoutChangeEvent) => void
}) {
  const { colors, mode, glass, radius: radiusTokens } = useTheme()
  const flat = StyleSheet.flatten(style) ?? {}
  const radius =
    typeof flat.borderRadius === 'number' ? flat.borderRadius : radiusTokens.card
  const stretch = typeof flat.height === 'number' || flat.flex != null

  const baseFill =
    tone === 'moss'
      ? colors.indigoSoft
      : tone === 'dark'
        ? mode === 'dark'
          ? colors.surfaceAlt
          : '#2B2120'
        : glass.surface

  const backgroundColor = fill ?? baseFill
  const borderColor =
    rim ?? (tone === 'paper' ? glass.border : 'transparent')

  return (
    <View
      onLayout={onLayout}
      style={[
        style,
        styles.shadowHost,
        {
          backgroundColor: 'transparent',
          borderWidth: 0,
          overflow: 'visible',
          borderRadius: radius,
          boxShadow:
            mode === 'dark'
              ? '0px 6px 18px rgba(0, 0, 0, 0.30)'
              : '0px 4px 14px rgba(78, 29, 30, 0.06)',
        },
      ]}
    >
      <View
        style={[
          styles.surfaceClip,
          {
            borderRadius: radius,
            borderColor,
            backgroundColor,
          },
          stretch && styles.fill,
        ]}
      >
        {overlayColors ? (
          <LinearGradient
            pointerEvents="none"
            colors={overlayColors}
            locations={[0, 0.5, 1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        <View style={[styles.surfaceContent, contentStyle]}>{children}</View>
      </View>
    </View>
  )
}

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
}

/**
 * Material 3 Expressive Connected Pill Segmented Bar：
 * 全胶囊轨道 + M3 Primary Container 灵动弹性滑块。
 */
export function GlassSegmented<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  style?: StyleProp<ViewStyle>
  blurTarget?: GlassTargetRef
  intensity?: number
}) {
  const { colors, mode, motion } = useTheme()
  const [trackWidth, setTrackWidth] = useState(0)
  const count = options.length
  const slot = trackWidth > 0 && count > 0 ? trackWidth / count : 0
  const activeIndex = Math.max(
    0,
    options.findIndex((item) => item.value === value),
  )
  const lensX = useSharedValue(0)
  const stretch = useSharedValue(1)
  const squash = useSharedValue(1)

  useEffect(() => {
    if (slot <= 0) return
    lensX.value = withSpring(activeIndex * slot, motion.springSnappy)
    stretch.value = withSequence(
      withTiming(1.07, { duration: 55 }),
      withSpring(1, motion.spring),
    )
    squash.value = withSequence(
      withTiming(0.91, { duration: 55 }),
      withSpring(1, motion.spring),
    )
  }, [activeIndex, lensX, motion.spring, motion.springSnappy, slot, squash, stretch])

  const lensStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: lensX.value },
      { scaleX: stretch.value },
      { scaleY: squash.value },
    ],
  }))

  return (
    <View
      style={[
        styles.segShell,
        {
          backgroundColor: colors.surfaceAlt,
          borderColor: colors.line,
        },
        style,
      ]}
    >
      <View
        style={styles.segTrack}
        onLayout={(event) => setTrackWidth(Math.floor(event.nativeEvent.layout.width))}
      >
        {slot > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.segLens,
              {
                width: Math.max(slot - 2, 0),
                backgroundColor: colors.indigoSoft,
                boxShadow:
                  mode === 'dark'
                    ? '0px 3px 10px rgba(0, 0, 0, 0.28)'
                    : '0px 2px 8px rgba(156, 37, 43, 0.12)',
              },
              lensStyle,
            ]}
          />
        ) : null}
        {options.map((item) => {
          const active = item.value === value
          return (
            <PressableScale
              key={item.value}
              scaleTo={0.95}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (!active) onChange(item.value)
              }}
              style={styles.segOption}
            >
              {item.icon ? <View style={styles.segOptionIcon}>{item.icon}</View> : null}
              <Text
                numberOfLines={1}
                style={[
                  styles.segLabel,
                  { color: active ? colors.indigo : colors.muted },
                  active && styles.segLabelActive,
                ]}
              >
                {item.label}
              </Text>
            </PressableScale>
          )
        })}
      </View>
    </View>
  )
}

export function PaperTabs<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  style?: StyleProp<ViewStyle>
}) {
  const { colors, motion } = useTheme()
  const [width, setWidth] = useState(0)
  const count = options.length
  const slot = width > 0 && count > 0 ? width / count : 0
  const activeIndex = Math.max(
    0,
    options.findIndex((item) => item.value === value),
  )
  const underlineX = useSharedValue(0)

  useEffect(() => {
    if (slot <= 0) return
    underlineX.value = withSpring(activeIndex * slot, motion.springSnappy)
  }, [activeIndex, motion.springSnappy, slot, underlineX])

  const underlineStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: underlineX.value }],
  }))

  return (
    <View
      style={[styles.paperTabs, { borderBottomColor: colors.line }, style]}
      onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}
    >
      {slot > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.paperTabLine,
            {
              width: Math.max(slot - 28, 22),
              backgroundColor: colors.indigo,
            },
            underlineStyle,
          ]}
        />
      ) : null}
      {options.map((item) => {
        const active = item.value === value
        return (
          <PressableScale
            key={item.value}
            scaleTo={0.96}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) onChange(item.value)
            }}
            style={styles.paperTab}
          >
            <Text
              style={[
                styles.paperTabText,
                { color: active ? colors.indigo : colors.muted },
                active && styles.paperTabTextActive,
              ]}
            >
              {item.label}
            </Text>
          </PressableScale>
        )
      })}
    </View>
  )
}

export function PaperLedger({
  children,
  style,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  const { colors, mode, radius } = useTheme()
  return (
    <View
      style={[
        styles.ledger,
        {
          borderRadius: radius.card,
          backgroundColor: colors.surface,
          borderColor: colors.line,
          boxShadow:
            mode === 'dark'
              ? '0px 6px 16px rgba(0, 0, 0, 0.28)'
              : '0px 4px 14px rgba(78, 29, 30, 0.05)',
        },
        style,
      ]}
    >
      {children}
    </View>
  )
}

export function PaperSectionHeader({
  title,
  note,
  onPress,
  style,
}: {
  title: string
  note?: string
  onPress?: () => void
  style?: StyleProp<ViewStyle>
}) {
  const { colors } = useTheme()
  const content = (
    <View style={[styles.sectionHeader, style]}>
      <View style={styles.sectionTitleRow}>
        <View style={[styles.sectionMark, { backgroundColor: colors.indigo }]} />
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
      </View>
      {note ? (
        onPress ? (
          <View style={[styles.sectionNotePill, { backgroundColor: colors.indigoSoft }]}>
            <Text style={[styles.sectionNote, { color: colors.indigo }]}>{note}</Text>
          </View>
        ) : (
          <Text style={[styles.sectionNote, { color: colors.muted }]}>{note}</Text>
        )
      ) : null}
    </View>
  )
  if (!onPress) return content
  return (
    <PressableScale
      scaleTo={0.97}
      onPress={onPress}
      accessibilityRole="button"
    >
      {content}
    </PressableScale>
  )
}

export function PaperPageHeader({
  micro,
  title,
  subtitle,
  right,
}: {
  micro: string
  title: string
  subtitle?: string
  right?: ReactNode
}) {
  const { colors } = useTheme()
  return (
    <View style={styles.pageHeader}>
      <View style={styles.pageHeaderMain}>
        <View style={[styles.pageMicroPill, { backgroundColor: colors.indigoSoft }]}>
          <Text style={[styles.pageMicro, { color: colors.indigo }]}>{micro}</Text>
        </View>
        <Text style={[styles.pageTitle, { color: colors.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.pageSubtitle, { color: colors.muted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {right}
    </View>
  )
}

export const paperText = StyleSheet.create({
  serif: { fontFamily: PAPER_SERIF_FONT },
  body: { fontSize: PAPER_TYPE.body, fontFamily: PAPER_BODY_FONT },
  label: { fontSize: PAPER_TYPE.label, fontFamily: PAPER_LABEL_FONT },
})

const styles = StyleSheet.create({
  shadowHost: {
    position: 'relative',
  },
  surfaceClip: {
    position: 'relative',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 1,
  },
  fill: { flex: 1 },
  surfaceContent: { position: 'relative', zIndex: 1 },
  segShell: {
    borderRadius: PAPER_RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
  },
  segTrack: {
    height: 44,
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  segLens: {
    position: 'absolute',
    zIndex: 1,
    left: 1,
    top: 1,
    bottom: 1,
    borderRadius: PAPER_RADIUS.pill,
  },
  segOption: {
    flex: 1,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  segOptionIcon: { alignItems: 'center', justifyContent: 'center' },
  segLabel: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 18,
  },
  segLabelActive: { fontWeight: '800' },
  paperTabs: {
    height: 44,
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  paperTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  paperTabText: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  paperTabTextActive: { fontWeight: '800' },
  paperTabLine: {
    position: 'absolute',
    bottom: 0,
    left: 14,
    height: 3.5,
    borderRadius: 999,
  },
  ledger: {
    borderRadius: PAPER_RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: PAPER_SPACE.md,
    marginTop: PAPER_SPACE.xl,
    marginBottom: PAPER_SPACE.sm + 2,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1 },
  sectionMark: { width: 5, height: 18, borderRadius: 999 },
  sectionTitle: {
    fontFamily: PAPER_SERIF_FONT,
    fontSize: PAPER_TYPE.title,
    lineHeight: 26,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  sectionNotePill: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: PAPER_RADIUS.pill,
  },
  sectionNote: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: PAPER_TYPE.caption,
    fontWeight: '700',
    letterSpacing: 0.15,
  },
  pageHeader: {
    paddingTop: PAPER_SPACE.sm,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: PAPER_SPACE.md,
  },
  pageHeaderMain: { flex: 1, minWidth: 0 },
  pageMicroPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: PAPER_RADIUS.pill,
  },
  pageMicro: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: PAPER_TYPE.caption,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  pageTitle: {
    marginTop: 7,
    fontFamily: PAPER_SERIF_FONT,
    fontSize: PAPER_TYPE.hero,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  pageSubtitle: {
    marginTop: 3,
    fontFamily: PAPER_BODY_FONT,
    fontSize: 13,
    lineHeight: 19,
  },
})
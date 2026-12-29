import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react-native'
import { X } from 'lucide-react-native'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../state/ThemeProvider'
import type { RadiusTokens, ThemeColors, ThemeMode } from '../theme'
import { PAPER_BODY_FONT, PAPER_LABEL_FONT, PAPER_SERIF_FONT } from '../theme/paper'
import { PressableScale } from './PressableScale'

export type Tone = 'green' | 'amber' | 'red' | 'blue' | 'indigo' | 'grey'

function toneColors(colors: ThemeColors, tone: Tone): { fg: string; bg: string } {
  switch (tone) {
    case 'green':
      return { fg: colors.green, bg: colors.greenSoft }
    case 'amber':
      return { fg: colors.amber, bg: colors.amber + '22' }
    case 'red':
      return { fg: colors.red, bg: colors.redSoft }
    case 'blue':
      return { fg: colors.sky, bg: colors.skySoft }
    case 'indigo':
      return { fg: colors.indigo, bg: colors.indigoSoft }
    default:
      return { fg: colors.muted, bg: colors.surfaceAlt }
  }
}

function createStyles(colors: ThemeColors, mode: ThemeMode, radius: RadiusTokens) {
  return StyleSheet.create({
    card: {
      borderRadius: radius.card,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      boxShadow:
        mode === 'dark'
          ? '0px 6px 16px rgba(0,0,0,0.26)'
          : '0px 4px 14px rgba(78,29,30,0.05)',
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 20,
      marginBottom: 10,
      marginLeft: 2,
      marginRight: 2,
      gap: 12,
    },
    sectionTitle: {
      color: colors.text,
      fontFamily: PAPER_SERIF_FONT,
      fontSize: 19,
      lineHeight: 24,
      fontWeight: '800',
      letterSpacing: -0.35,
    },
    sectionAction: {
      color: colors.indigo,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 12,
      fontWeight: '700',
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 4.5,
      borderRadius: 999,
    },
    pillText: {
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 11,
      fontWeight: '700',
    },
    segmented: {
      flexDirection: 'row',
      padding: 4,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      position: 'relative',
      overflow: 'hidden',
    },
    segmentIndicator: {
      position: 'absolute',
      top: 4,
      bottom: 4,
      left: 4,
      borderRadius: 999,
      backgroundColor: colors.indigoSoft,
      boxShadow:
        mode === 'dark'
          ? '0px 2px 8px rgba(0,0,0,0.26)'
          : '0px 2px 8px rgba(156,37,43,0.12)',
    },
    segment: {
      flex: 1,
      height: 40,
      borderRadius: 999,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      zIndex: 1,
    },
    segmentText: {
      color: colors.muted,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 13,
      fontWeight: '600',
    },
    segmentTextActive: {
      color: colors.indigo,
      fontWeight: '800',
    },
    button: {
      height: 48,
      borderRadius: radius.button,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 20,
    },
    buttonText: {
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 14,
      fontWeight: '700',
      letterSpacing: 0.1,
    },
    sheetOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    sheetCard: {
      maxHeight: '88%',
      marginHorizontal: 8,
      marginBottom: 8,
      borderTopLeftRadius: radius.sheet,
      borderTopRightRadius: radius.sheet,
      borderBottomLeftRadius: Math.max(radius.sheet - 6, 24),
      borderBottomRightRadius: Math.max(radius.sheet - 6, 24),
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      paddingHorizontal: 20,
      paddingTop: 12,
      boxShadow: '0px 14px 32px rgba(35,25,24,0.28)',
    },
    sheetHandle: {
      alignSelf: 'center',
      width: 36,
      height: 4,
      borderRadius: 999,
      backgroundColor: colors.subtle,
      opacity: 0.45,
      marginBottom: 14,
    },
    sheetHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginBottom: 14,
      paddingBottom: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    sheetAccent: {
      width: 5,
      height: 36,
      borderRadius: 999,
    },
    sheetTitle: {
      color: colors.text,
      fontFamily: PAPER_SERIF_FONT,
      fontSize: 21,
      lineHeight: 26,
      fontWeight: '800',
      letterSpacing: -0.4,
    },
    sheetSub: {
      marginTop: 3,
      color: colors.muted,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 12,
      lineHeight: 17,
    },
    sheetClose: {
      width: 36,
      height: 36,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 12,
      borderRadius: 18,
      backgroundColor: colors.redSoft,
    },
    errorText: {
      flex: 1,
      color: colors.red,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 12,
      lineHeight: 17,
      fontWeight: '600',
    },
    infoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    infoLabel: {
      flex: 1,
      color: colors.muted,
      fontFamily: PAPER_BODY_FONT,
      fontSize: 12.5,
    },
    infoValue: {
      color: colors.text,
      fontFamily: PAPER_LABEL_FONT,
      fontSize: 13,
      fontWeight: '700',
      maxWidth: '62%',
      textAlign: 'right',
    },
  })
}

function useUiStyles() {
  const { colors, mode, radius } = useTheme()
  return useMemo(() => createStyles(colors, mode, radius), [colors, mode, radius])
}

export function Card({
  children,
  style,
  padded = true,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  padded?: boolean
}) {
  const styles = useUiStyles()
  return <View style={[styles.card, padded && { padding: 16 }, style]}>{children}</View>
}

export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string
  action?: string
  onAction?: () => void
}) {
  const styles = useUiStyles()
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <PressableScale scaleTo={0.94} onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{action}</Text>
        </PressableScale>
      ) : null}
    </View>
  )
}

export function StatusPill({
  label,
  tone = 'grey',
  dot = true,
}: {
  label: string
  tone?: Tone
  dot?: boolean
}) {
  const { colors } = useTheme()
  const styles = useUiStyles()
  const { fg, bg } = toneColors(colors, tone)
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} /> : null}
      <Text style={[styles.pillText, { color: fg }]}>{label}</Text>
    </View>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; icon?: LucideIcon }[]
  value: T
  onChange: (value: T) => void
}) {
  const { colors, motion } = useTheme()
  const styles = useUiStyles()
  const [width, setWidth] = useState(0)
  const count = options.length
  const index = Math.max(0, options.findIndex((item) => item.value === value))
  const gap = 4
  const segWidth = count > 0 && width > 0 ? (width - 8 - (count - 1) * gap) / count : 0
  const progress = useSharedValue(index)

  useEffect(() => {
    progress.value = withSpring(index, motion.springSnappy)
  }, [index, motion.springSnappy, progress])

  const indicatorStyle = useAnimatedStyle(() => ({
    width: segWidth,
    transform: [{ translateX: progress.value * (segWidth + gap) }],
  }))

  return (
    <View style={styles.segmented} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {segWidth > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.segmentIndicator, indicatorStyle]} />
      ) : null}
      {options.map(({ value: key, label, icon: Icon }) => {
        const active = key === value
        return (
          <PressableScale
            key={key}
            scaleTo={0.95}
            onPress={() => {
              if (!active) onChange(key)
            }}
            style={styles.segment}
          >
            {Icon ? <Icon size={15} color={active ? colors.indigo : colors.muted} /> : null}
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
          </PressableScale>
        )
      })}
    </View>
  )
}

export function ActionButton({
  label,
  icon: Icon,
  onPress,
  loading = false,
  disabled = false,
  variant = 'primary',
  color,
  style,
}: {
  label: string
  icon?: LucideIcon
  onPress: () => void
  loading?: boolean
  disabled?: boolean
  variant?: 'primary' | 'soft' | 'danger' | 'ghost'
  color?: string
  style?: StyleProp<ViewStyle>
}) {
  const { colors } = useTheme()
  const styles = useUiStyles()
  const blocked = disabled || loading
  let bg: string = color ?? colors.indigo
  let fg = colors.onAccent
  let borderColor = 'transparent'
  let borderWidth = 0
  if (variant === 'soft') {
    bg = color ? `${color}22` : colors.indigoSoft
    fg = color ?? colors.indigo
  } else if (variant === 'danger') {
    bg = colors.redSoft
    fg = colors.red
  } else if (variant === 'ghost') {
    bg = 'transparent'
    fg = color ?? colors.indigo
    borderColor = colors.line
    borderWidth = 1.25
  }
  return (
    <PressableScale
      scaleTo={0.95}
      onPress={onPress}
      disabled={blocked}
      style={[
        styles.button,
        { backgroundColor: bg, borderColor, borderWidth },
        blocked && { opacity: 0.45 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : Icon ? (
        <Icon size={17} color={fg} />
      ) : null}
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </PressableScale>
  )
}

export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  scroll = true,
  accentColor,
}: {
  visible: boolean
  onClose: () => void
  title: string
  subtitle?: string
  children: ReactNode
  scroll?: boolean
  accentColor?: string
}) {
  const { colors, motion } = useTheme()
  const styles = useUiStyles()
  const insets = useSafeAreaInsets()
  const accent = accentColor ?? colors.indigo
  const [mounted, setMounted] = useState(visible)
  const mountedRef = useRef(visible)
  const opacity = useSharedValue(0)
  const translateY = useSharedValue(48)

  useEffect(() => {
    if (visible) {
      const timer = setTimeout(() => {
        mountedRef.current = true
        setMounted(true)
        opacity.value = 0
        translateY.value = 48
        opacity.value = withTiming(1, {
          duration: motion.duration.base,
          easing: Easing.out(Easing.cubic),
        })
        translateY.value = withSpring(0, motion.springSoft)
      }, 0)
      return () => clearTimeout(timer)
    }
    if (!mountedRef.current) return undefined
    opacity.value = withTiming(0, {
      duration: motion.close,
      easing: Easing.in(Easing.quad),
    })
    translateY.value = withTiming(
      48,
      { duration: motion.close, easing: Easing.in(Easing.cubic) },
      (finished) => {
        if (finished) {
          mountedRef.current = false
          runOnJS(setMounted)(false)
        }
      },
    )
    return undefined
  }, [visible, opacity, translateY, motion])

  const backdropStyle = useAnimatedStyle(() => ({ opacity: opacity.value }))
  const cardStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }))

  if (!mounted && !visible) return null

  return (
    <Modal
      visible={mounted || visible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      hardwareAccelerated
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.sheetOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, backdropStyle]}
        />
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View
          renderToHardwareTextureAndroid
          style={[
            styles.sheetCard,
            cardStyle,
            { paddingBottom: Math.max(insets.bottom, 12) + 6 },
          ]}
        >
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHead}>
            <View style={[styles.sheetAccent, { backgroundColor: accent }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>{title}</Text>
              {subtitle ? <Text style={styles.sheetSub}>{subtitle}</Text> : null}
            </View>
            <PressableScale
              scaleTo={0.88}
              onPress={onClose}
              style={styles.sheetClose}
              accessibilityLabel="关闭"
            >
              <X size={17} color={colors.muted} />
            </PressableScale>
          </View>
          {scroll ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={{ paddingBottom: 10 }}
            >
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

export function ErrorBanner({ message }: { message: string | null }) {
  const styles = useUiStyles()
  if (!message) return null
  return (
    <View style={[styles.errorBox, { marginTop: 10 }]}>
      <Text style={styles.errorText}>{message}</Text>
    </View>
  )
}

export function InfoRow({
  label,
  value,
  tint,
  icon: Icon,
  last = false,
}: {
  label: string
  value: string
  tint?: string
  icon?: LucideIcon
  last?: boolean
}) {
  const { colors } = useTheme()
  const styles = useUiStyles()
  return (
    <View style={[styles.infoRow, last && { borderBottomWidth: 0 }]}>
      {Icon ? <Icon size={15} color={tint ?? colors.indigo} /> : null}
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  )
}

export function EmptyHint({
  icon: Icon,
  title,
  text,
}: {
  icon: LucideIcon
  title: string
  text: string
}) {
  const { colors } = useTheme()
  return (
    <View style={{ alignItems: 'center', paddingVertical: 24, paddingHorizontal: 16 }}>
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 999,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.indigoSoft,
        }}
      >
        <Icon size={20} color={colors.indigo} />
      </View>
      <Text
        style={{
          marginTop: 10,
          color: colors.text,
          fontFamily: PAPER_SERIF_FONT,
          fontSize: 16,
          fontWeight: '800',
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          marginTop: 4,
          color: colors.muted,
          fontFamily: PAPER_BODY_FONT,
          fontSize: 12,
          lineHeight: 17,
          textAlign: 'center',
        }}
      >
        {text}
      </Text>
    </View>
  )
}
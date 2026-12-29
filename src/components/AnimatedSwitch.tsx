import { useEffect } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { useTheme } from '../state/ThemeProvider'

/**
 * Material 3 Expressive Switch：
 * 52×32 胶囊轨道 + 关闭态轮廓描边 + 开关切换时滑块由 16px 灵动放大至 24px。
 */
export function AnimatedSwitch({
  value,
  onValueChange,
  disabled,
  accessibilityLabel,
}: {
  value: boolean
  onValueChange: (next: boolean) => void
  disabled?: boolean
  accessibilityLabel?: string
}) {
  const { colors, motion } = useTheme()
  const progress = useSharedValue(value ? 1 : 0)
  const press = useSharedValue(1)

  useEffect(() => {
    progress.value = withSpring(value ? 1 : 0, motion.springSnappy)
  }, [motion.springSnappy, progress, value])

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [colors.surfaceAlt, colors.indigo],
    ),
    borderColor: interpolateColor(
      progress.value,
      [0, 1],
      [colors.subtle, colors.indigo],
    ),
  }))

  const thumbStyle = useAnimatedStyle(() => {
    const baseScale = interpolate(progress.value, [0, 1], [0.68, 1])
    return {
      backgroundColor: interpolateColor(
        progress.value,
        [0, 1],
        [colors.subtle, colors.onAccent],
      ),
      transform: [
        { translateX: interpolate(progress.value, [0, 1], [1, 20]) },
        { scale: baseScale * press.value },
      ],
    }
  })

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: Boolean(disabled) }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => onValueChange(!value)}
      onPressIn={() => {
        press.value = withSpring(1.14, motion.springSnappy)
      }}
      onPressOut={() => {
        press.value = withSpring(1, motion.springSnappy)
      }}
      style={[styles.wrap, disabled && { opacity: 0.45 }]}
    >
      <Animated.View style={[styles.track, trackStyle]}>
        <Animated.View style={[styles.thumb, thumbStyle]} />
      </Animated.View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  wrap: {
    paddingVertical: 2,
  },
  track: {
    width: 52,
    height: 32,
    borderRadius: 16,
    padding: 3,
    justifyContent: 'center',
    borderWidth: 2,
  },
  thumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
})
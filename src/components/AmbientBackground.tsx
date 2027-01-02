import { StyleSheet, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg'
import { useTheme } from '../state/ThemeProvider'

/**
 * Material 3 Expressive 柔和色调画布：
 * 以纯净 M3 Surface 渐变为主体，仅在角落铺设极轻柔的主题色与辅色有机色晕，
 * 突出前景 Tonal Surface 容器的几何层次与高可读对比。
 */
export function AmbientBackground() {
  const { colors, mode } = useTheme()
  const dark = mode === 'dark'
  const primaryOpacity = dark ? 0.14 : 0.11
  const tertiaryOpacity = dark ? 0.09 : 0.08

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, overflow: 'hidden' }]}
    >
      <LinearGradient
        colors={[
          /^#[0-9a-f]{6}$/i.test(colors.indigo) ? `${colors.indigo}${dark ? '59' : '38'}` : colors.canvas[0],
          /^#[0-9a-f]{6}$/i.test(colors.indigo) ? `${colors.indigo}${dark ? '2E' : '1A'}` : colors.canvas[0],
          colors.background,
          colors.canvas[2],
        ]}
        locations={[0, 0.28, 0.62, 1]}
        style={StyleSheet.absoluteFill}
      />

      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 400 800"
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <RadialGradient id="m3PrimaryBloom" cx="350" cy="36" r="300" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.indigo} stopOpacity={primaryOpacity} />
            <Stop offset="0.5" stopColor={colors.indigo} stopOpacity={primaryOpacity * 0.28} />
            <Stop offset="1" stopColor={colors.indigo} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="m3TertiaryBloom" cx="20" cy="700" r="290" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.amber} stopOpacity={tertiaryOpacity} />
            <Stop offset="0.52" stopColor={colors.amber} stopOpacity={tertiaryOpacity * 0.24} />
            <Stop offset="1" stopColor={colors.amber} stopOpacity={0} />
          </RadialGradient>
        </Defs>

        <Ellipse cx="350" cy="36" rx="300" ry="290" fill="url(#m3PrimaryBloom)" />
        <Ellipse cx="20" cy="700" rx="290" ry="280" fill="url(#m3TertiaryBloom)" />
      </Svg>
    </View>
  )
}
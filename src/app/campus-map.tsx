import { useMemo, useState } from 'react'
import * as Clipboard from 'expo-clipboard'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ChevronLeft,
  Copy,
  MapPin,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  Dimensions,
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GlassSegmented, GlassSurface } from '../components/PaperUI'
import { PressableScale } from '../components/PressableScale'
import { showToast } from '../components/Toast'
import { CAMPUS_ADDRESS, CAMPUS_MAP_SLIDES } from '../services/campusInfo'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

const { width: SCREEN_WIDTH } = Dimensions.get('window')

export default function CampusMapScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [slideId, setSlideId] = useState(CAMPUS_MAP_SLIDES[0].id)
  const [imgLoading, setImgLoading] = useState(true)

  const activeSlide =
    CAMPUS_MAP_SLIDES.find((s) => s.id === slideId) ?? CAMPUS_MAP_SLIDES[0]

  const scale = useSharedValue(1)
  const savedScale = useSharedValue(1)
  const translateX = useSharedValue(0)
  const translateY = useSharedValue(0)
  const savedX = useSharedValue(0)
  const savedY = useSharedValue(0)

  const resetZoom = () => {
    scale.value = withSpring(1)
    savedScale.value = 1
    translateX.value = withSpring(0)
    translateY.value = withSpring(0)
    savedX.value = 0
    savedY.value = 0
  }

  const stepZoom = (delta: number) => {
    const next = Math.max(1, Math.min(4, savedScale.value + delta))
    scale.value = withSpring(next)
    savedScale.value = next
    if (next === 1) {
      translateX.value = withSpring(0)
      translateY.value = withSpring(0)
      savedX.value = 0
      savedY.value = 0
    }
  }

  const pinchGesture = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = Math.max(1, Math.min(4.5, savedScale.value * e.scale))
    })
    .onEnd(() => {
      savedScale.value = scale.value
      if (scale.value <= 1.02) {
        scale.value = withSpring(1)
        savedScale.value = 1
        translateX.value = withSpring(0)
        translateY.value = withSpring(0)
        savedX.value = 0
        savedY.value = 0
      }
    })

  const panGesture = Gesture.Pan()
    .onUpdate((e) => {
      if (scale.value <= 1.02) return
      const bound = (SCREEN_WIDTH * (scale.value - 1)) / 2
      translateX.value = Math.max(-bound, Math.min(bound, savedX.value + e.translationX))
      translateY.value = Math.max(-bound, Math.min(bound, savedY.value + e.translationY))
    })
    .onEnd(() => {
      savedX.value = translateX.value
      savedY.value = translateY.value
    })

  const gesture = Gesture.Simultaneous(pinchGesture, panGesture)

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }))

  return (
    <View style={[styles.root, { paddingTop: insets.top + 6 }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={styles.header}>
        <PressableScale onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>常院地图</Text>
          <Text style={styles.subtitle}>{activeSlide.subtitle}</Text>
        </View>
        <PressableScale onPress={resetZoom} style={styles.backBtn}>
          <RotateCcw size={17} color={colors.indigo} />
        </PressableScale>
      </View>

      <View style={styles.segmentWrap}>
        <GlassSegmented
          options={CAMPUS_MAP_SLIDES.map((s) => ({ value: s.id, label: s.label }))}
          value={slideId}
          onChange={(val) => {
            setSlideId(val)
            setImgLoading(true)
            resetZoom()
          }}
        />
      </View>

      <View style={styles.canvasWrap}>
        <GestureDetector gesture={gesture}>
          <Animated.View style={[styles.imageFrame, animatedStyle]}>
            <Image
              source={{ uri: activeSlide.uri }}
              style={styles.mapImage}
              resizeMode="contain"
              onLoadEnd={() => setImgLoading(false)}
            />
          </Animated.View>
        </GestureDetector>
        {imgLoading ? (
          <View style={styles.loadingOverlay} pointerEvents="none">
            <ActivityIndicator size="large" color={colors.indigo} />
            <Text style={styles.loadingText}>正在加载高清校园图…</Text>
          </View>
        ) : null}

        <View style={styles.zoomBar}>
          <PressableScale onPress={() => stepZoom(-0.7)} style={styles.zoomBtn}>
            <ZoomOut size={17} color={colors.text} />
          </PressableScale>
          <PressableScale onPress={() => stepZoom(0.7)} style={styles.zoomBtn}>
            <ZoomIn size={17} color={colors.text} />
          </PressableScale>
        </View>
      </View>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        <GlassSurface style={styles.addrCard} contentStyle={styles.addrInner}>
          <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
            <MapPin size={18} color={colors.indigo} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.addrTitle}>常德学院</Text>
            <Text style={styles.addrSub}>{CAMPUS_ADDRESS}</Text>
          </View>
          <PressableScale
            onPress={async () => {
              await Clipboard.setStringAsync(CAMPUS_ADDRESS)
              showToast('已复制学校地址')
            }}
            style={styles.copyBtn}
          >
            <Copy size={14} color={colors.indigo} />
            <Text style={styles.copyBtnText}>复制</Text>
          </PressableScale>
        </GlassSurface>
      </View>
    </View>
  )
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingBottom: 8,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontSize: 18,
      fontWeight: '700',
      color: c.text,
      fontFamily: PAPER_SERIF_FONT,
    },
    subtitle: {
      marginTop: 2,
      fontSize: 12,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    segmentWrap: {
      paddingHorizontal: 16,
      paddingBottom: 10,
    },
    canvasWrap: {
      flex: 1,
      marginHorizontal: 16,
      borderRadius: 26,
      overflow: 'hidden',
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    imageFrame: {
      width: '100%',
      height: '100%',
    },
    mapImage: {
      width: '100%',
      height: '100%',
    },
    loadingOverlay: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      backgroundColor: c.surface + 'CC',
    },
    loadingText: {
      fontSize: 13,
      color: c.subtle,
    },
    zoomBar: {
      position: 'absolute',
      right: 12,
      bottom: 12,
      flexDirection: 'row',
      gap: 8,
    },
    zoomBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    footer: {
      paddingHorizontal: 16,
      paddingTop: 10,
    },
    addrCard: { borderRadius: 22 },
    addrInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
    },
    iconBox: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addrTitle: {
      fontSize: 14.5,
      fontWeight: '700',
      color: c.text,
      fontFamily: PAPER_SERIF_FONT,
    },
    addrSub: {
      marginTop: 2,
      fontSize: 12,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    copyBtn: {
      height: 36,
      paddingHorizontal: 12,
      borderRadius: 999,
      backgroundColor: c.indigoSoft,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    copyBtnText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: c.indigo,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

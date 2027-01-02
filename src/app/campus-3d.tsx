import { useMemo, useState } from 'react'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { ChevronLeft, RotateCcw } from 'lucide-react-native'
import { StyleSheet, Text, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { runOnJS } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Campus3DScene, { type CamState } from '../components/campus3d/Campus3DScene'
import { VIEWS, type BuildingInfo, type ViewId } from '../components/campus3d/data'
import { PressableScale } from '../components/PressableScale'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

export default function Campus3DScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [viewId, setViewId] = useState<ViewId>('all')
  const [cam, setCam] = useState<CamState>(() => {
    const v = VIEWS[0]
    return { target: [...v.target], dist: v.dist, az: v.az, pol: v.pol }
  })
  const [selected, setSelected] = useState<BuildingInfo | null>(null)

  const goView = (id: ViewId) => {
    const v = VIEWS.find((x) => x.id === id) ?? VIEWS[0]
    const next: CamState = { target: [...v.target], dist: v.dist, az: v.az, pol: v.pol }
    setViewId(id)
    setCam(next)
  }

  const applyPan = (dx: number, dy: number) => {
    setCam((c) => ({ ...c, az: c.az - dx * 0.005, pol: clamp(c.pol - dy * 0.004, 0.35, 1.35) }))
  }
  const applyPinch = (scaleChange: number) => {
    setCam((c) => ({ ...c, dist: clamp(c.dist / Math.max(scaleChange, 0.5), 180, 1600) }))
  }

  const pan = Gesture.Pan().onChange((e) => { runOnJS(applyPan)(e.changeX, e.changeY) })
  const pinch = Gesture.Pinch().onChange((e) => { runOnJS(applyPinch)(e.scaleChange) })
  const gesture = Gesture.Simultaneous(pan, pinch)

  return (
    <View style={[styles.root, { paddingTop: insets.top + 6 }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={styles.header}>
        <PressableScale onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>常德学院 3D 模型</Text>
          <Text style={styles.subtitle}>拖动旋转 · 双指缩放 · 点建筑看说明</Text>
        </View>
        <PressableScale onPress={() => goView(viewId)} style={styles.backBtn}>
          <RotateCcw size={17} color={colors.indigo} />
        </PressableScale>
      </View>

      <View style={styles.canvasWrap}>
        <GestureDetector gesture={gesture}>
          <View style={styles.canvas}>
            <Campus3DScene cam={cam} selected={selected?.id ?? null} onSelect={setSelected} />
          </View>
        </GestureDetector>
        <View style={styles.legend} pointerEvents="none">
          <Text style={styles.legendText}>实心 = 已建成 · 半透明 = 规划/未建</Text>
        </View>
      </View>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
        <View style={styles.chips}>
          {VIEWS.map((v) => (
            <PressableScale
              key={v.id}
              onPress={() => goView(v.id)}
              style={[styles.chip, viewId === v.id && styles.chipActive]}
            >
              <Text style={[styles.chipText, viewId === v.id && styles.chipTextActive]}>{v.label}</Text>
            </PressableScale>
          ))}
        </View>
        <View style={styles.infoCard}>
          <Text style={styles.infoName}>{selected?.name ?? '校园全景'}</Text>
          <Text style={styles.infoMeta}>{selected?.meta ?? '规划用地 709.36 亩 · 总建筑面积约 33.19 万㎡'}</Text>
          <Text style={styles.infoDesc} numberOfLines={3}>
            {selected?.desc ?? '坐标按规划总平面图、官网常院地图航拍、高德卫星图与 OSM 校准：图书馆与善德湖正对北区南门，人文艺术学院与教育学院同在精进楼。'}
          </Text>
        </View>
      </View>
    </View>
  )
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
    backBtn: {
      width: 40, height: 40, borderRadius: 20, backgroundColor: c.surface,
      borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center',
    },
    title: { fontSize: 18, fontWeight: '700', color: c.text, fontFamily: PAPER_SERIF_FONT },
    subtitle: { marginTop: 2, fontSize: 12, color: c.subtle, fontFamily: PAPER_BODY_FONT },
    canvasWrap: {
      flex: 1, marginHorizontal: 16, borderRadius: 26, overflow: 'hidden',
      backgroundColor: '#cfe4ec', borderWidth: 1, borderColor: c.line,
    },
    canvas: { flex: 1 },
    legend: {
      position: 'absolute', top: 10, left: 10, paddingHorizontal: 10, paddingVertical: 6,
      borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.88)',
    },
    legendText: { fontSize: 11, color: '#33505c', fontFamily: PAPER_BODY_FONT },
    footer: { paddingHorizontal: 16, paddingTop: 10, gap: 10 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
      backgroundColor: c.surface, borderWidth: 1, borderColor: c.line,
    },
    chipActive: { backgroundColor: c.indigo, borderColor: c.indigo },
    chipText: { fontSize: 13, fontWeight: '600', color: c.text, fontFamily: PAPER_BODY_FONT },
    chipTextActive: { color: c.onAccent },
    infoCard: {
      padding: 14, borderRadius: 22, backgroundColor: c.surface,
      borderWidth: 1, borderColor: c.line, gap: 4,
    },
    infoName: { fontSize: 15, fontWeight: '700', color: c.text, fontFamily: PAPER_SERIF_FONT },
    infoMeta: { fontSize: 12, color: c.indigo, fontFamily: PAPER_BODY_FONT },
    infoDesc: { fontSize: 12.5, lineHeight: 18, color: c.subtle, fontFamily: PAPER_BODY_FONT },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

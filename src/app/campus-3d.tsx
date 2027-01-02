/* eslint-disable react-hooks/refs -- 手势/补间回调有意读写相机 ref（每帧渲染不走 React state） */
import { useEffect, useRef, useState } from 'react'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { ChevronLeft } from 'lucide-react-native'
import {
  ScrollView, StyleSheet, Text, useWindowDimensions, View,
} from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { runOnJS } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Campus3DScene, { type CamState } from '../components/campus3d/Campus3DScene'
import type { BuildingInfo } from '../components/campus3d/data'
import { CAM_VIEWS, type CamViewId } from '../components/campus3d/labels'
import { PressableScale } from '../components/PressableScale'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

// 视觉对齐空间版 chang-de-xue-yuan-3dmo-xing：毛玻璃卡（RN 无 backdrop
// blur，用半透明底近似）、宋体标题、指北针、图例、信息面板、7 视角胶囊条。

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const easeInOutQuad = (t: number) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2)

type Vec3 = [number, number, number]

export default function Campus3DScreen() {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const aspect = width / Math.max(height, 1)
  const [viewId, setViewId] = useState<CamViewId>('all')
  const [selected, setSelected] = useState<BuildingInfo | null>(null)
  const [labelsVisible, setLabelsVisible] = useState(true)
  const [azimuth, setAzimuth] = useState(0)

  const aspectScale = (a: number) => (a < 0.8 ? 1.55 : a < 1.2 ? 1.25 : 1)
  const viewCam = (id: CamViewId, a: number): CamState => {
    const v = CAM_VIEWS.find((x) => x.id === id) ?? CAM_VIEWS[0]
    const s = aspectScale(a)
    const target = [...v.target] as Vec3
    const pos = v.pos.map((p, i) => target[i] + (p - target[i]) * s) as Vec3
    return { pos, target }
  }

  const camRef = useRef<CamState>(viewCam('all', aspect))
  const autoRotateRef = useRef(true)
  const tweenRef = useRef(0)
  useEffect(() => () => cancelAnimationFrame(tweenRef.current), [])

  const goView = (id: CamViewId) => {
    setViewId(id)
    setSelected(null)
    const from: CamState = {
      pos: [...camRef.current.pos] as Vec3,
      target: [...camRef.current.target] as Vec3,
    }
    const to = viewCam(id, aspect)
    cancelAnimationFrame(tweenRef.current)
    let frame = 0
    const step = () => {
      frame++
      const t = easeInOutQuad(Math.min(1, frame / 46))
      camRef.current = {
        pos: from.pos.map((p, i) => p + (to.pos[i] - p) * t) as Vec3,
        target: from.target.map((p, i) => p + (to.target[i] - p) * t) as Vec3,
      }
      if (frame < 46) tweenRef.current = requestAnimationFrame(step)
    }
    tweenRef.current = requestAnimationFrame(step)
  }

  const stopAuto = () => {
    autoRotateRef.current = false
    cancelAnimationFrame(tweenRef.current)
  }

  const applyPan = (dx: number, dy: number) => {
    const c = camRef.current
    const off: Vec3 = [c.pos[0] - c.target[0], c.pos[1] - c.target[1], c.pos[2] - c.target[2]]
    const dist = Math.hypot(...off)
    let az = Math.atan2(off[0], off[2]) - dx * 0.005
    let pol = Math.acos(clamp(off[1] / dist, -1, 1)) - dy * 0.004
    pol = clamp(pol, 0.15, 1.45)
    az = az % (Math.PI * 2)
    const sp = Math.sin(pol)
    camRef.current = {
      target: c.target,
      pos: [
        c.target[0] + dist * sp * Math.sin(az),
        c.target[1] + dist * Math.cos(pol),
        c.target[2] + dist * sp * Math.cos(az),
      ],
    }
  }
  const applyPinch = (scaleChange: number) => {
    const c = camRef.current
    const off: Vec3 = [c.pos[0] - c.target[0], c.pos[1] - c.target[1], c.pos[2] - c.target[2]]
    const dist = Math.hypot(...off)
    const next = clamp(dist / Math.max(scaleChange, 0.5), 110, 2400)
    const k = next / dist
    camRef.current = {
      target: c.target,
      pos: [
        c.target[0] + off[0] * k,
        c.target[1] + off[1] * k,
        c.target[2] + off[2] * k,
      ],
    }
  }

  const pan = Gesture.Pan()
    .onBegin(() => { runOnJS(stopAuto)() })
    .onChange((e) => { runOnJS(applyPan)(e.changeX, e.changeY) })
  const pinch = Gesture.Pinch()
    .onBegin(() => { runOnJS(stopAuto)() })
    .onChange((e) => { runOnJS(applyPinch)(e.scaleChange) })
  const gesture = Gesture.Simultaneous(pan, pinch)

  const metaChips = (selected?.meta ?? '规划用地 709.36 亩 · 总建筑面积约 33.19 万㎡')
    .split('·').map((s) => s.trim()).filter(Boolean)

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <GestureDetector gesture={gesture}>
        <View style={styles.canvas}>
          <Campus3DScene
            camRef={camRef}
            autoRotateRef={autoRotateRef}
            selected={selected?.id ?? null}
            labelsVisible={labelsVisible}
            onSelect={setSelected}
            onAzimuth={setAzimuth}
          />
        </View>
      </GestureDetector>

      {/* 左上标题卡 */}
      <View style={[styles.titleCard, { top: insets.top + 10 }]}>
        <View style={styles.titleRow}>
          <PressableScale onPress={() => router.back()} style={styles.backBtn}>
            <ChevronLeft size={20} color="#0e3a49" />
          </PressableScale>
          <Text style={styles.title}>常德学院</Text>
        </View>
        <Text style={styles.motto}>常德常新 · 惟精惟一</Text>
        <Text style={styles.source}>
          坐标按规划总平面图、官网航拍、高德卫星图与 OSM 校准
        </Text>
      </View>

      {/* 右上指北针 + 标签开关 */}
      <View style={[styles.topRight, { top: insets.top + 10 }]}>
        <View style={styles.compass}>
          <View style={[styles.needleWrap, { transform: [{ rotate: `${azimuth}deg` }] }]}>
            <View style={styles.needle} />
          </View>
          <Text style={styles.compassNorth}>北</Text>
        </View>
        <PressableScale
          onPress={() => setLabelsVisible((v) => !v)}
          style={[styles.labelToggle, labelsVisible && styles.labelToggleOn]}
        >
          <Text style={[styles.labelToggleText, labelsVisible && styles.labelToggleTextOn]}>
            标签
          </Text>
        </PressableScale>
      </View>

      {/* 图例 */}
      <View style={[styles.legend, { top: insets.top + 132 }]} pointerEvents="none">
        <View style={styles.legendRow}>
          <View style={[styles.legendSwatch, styles.legendSolid]} />
          <Text style={styles.legendText}>卫星实景已建成</Text>
        </View>
        <View style={styles.legendRow}>
          <View style={[styles.legendSwatch, styles.legendPlanned]} />
          <Text style={styles.legendText}>半透明虚线 = 规划 · 未建</Text>
        </View>
        <View style={styles.legendRow}>
          <View style={[styles.legendSwatch, styles.legendRoad]} />
          <Text style={styles.legendText}>宽 = 市政主干道 · 窄浅 = 校内路步道</Text>
        </View>
      </View>

      {/* 底部：信息面板 + 7 视角 */}
      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 10) + 6 }]}>
        <View style={styles.infoCard}>
          <Text style={styles.infoName}>{selected?.name ?? '校园全景'}</Text>
          <View style={styles.metaRow}>
            {metaChips.map((m) => (
              <View key={m} style={styles.metaChip}>
                <Text style={styles.metaText}>{m}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.infoDesc} numberOfLines={3}>
            {selected?.desc
              ?? '拖动旋转、双指缩放，点建筑或地物看说明。图书馆与善德湖正对北区南门，人文艺术学院与教育学院同在精进楼。'}
          </Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {CAM_VIEWS.map((v) => (
            <PressableScale
              key={v.id}
              onPress={() => goView(v.id)}
              style={[styles.chip, viewId === v.id && styles.chipActive]}
            >
              <Text style={[styles.chipText, viewId === v.id && styles.chipTextActive]}>
                {v.label}
              </Text>
            </PressableScale>
          ))}
        </ScrollView>
      </View>
    </View>
  )
}

const glass = {
  backgroundColor: 'rgba(252,253,251,0.88)',
  borderWidth: 1,
  borderColor: 'rgba(18,64,80,0.14)',
  borderRadius: 16,
  shadowColor: '#0e3a49',
  shadowOpacity: 0.16,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 6,
} as const

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#bfd9e8' },
  canvas: { flex: 1 },
  titleCard: {
    ...glass,
    position: 'absolute',
    left: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    maxWidth: 300,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderWidth: 1, borderColor: 'rgba(18,64,80,0.14)',
    alignItems: 'center', justifyContent: 'center',
  },
  title: {
    fontSize: 26, fontWeight: '700', letterSpacing: 3.6,
    color: '#0e3a49', fontFamily: PAPER_SERIF_FONT,
  },
  motto: {
    marginTop: 4, fontSize: 13, letterSpacing: 4.4,
    color: '#b8862b', fontFamily: PAPER_BODY_FONT,
  },
  source: {
    marginTop: 5, fontSize: 12, lineHeight: 16,
    color: '#5b7480', fontFamily: PAPER_BODY_FONT,
  },
  topRight: {
    position: 'absolute', right: 14, alignItems: 'center', gap: 10,
  },
  compass: {
    ...glass,
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
  },
  needleWrap: {
    position: 'absolute', width: 40, height: 40,
    alignItems: 'center', justifyContent: 'flex-start',
  },
  needle: {
    marginTop: 4, width: 0, height: 0,
    borderLeftWidth: 5, borderRightWidth: 5, borderBottomWidth: 14,
    borderLeftColor: 'transparent', borderRightColor: 'transparent',
    borderBottomColor: '#c0392b',
  },
  compassNorth: { fontSize: 10, fontWeight: '700', color: '#0e3a49', marginTop: 12 },
  labelToggle: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999,
    backgroundColor: 'rgba(252,253,251,0.88)',
    borderWidth: 1, borderColor: 'rgba(18,64,80,0.14)',
  },
  labelToggleOn: { backgroundColor: '#0e4a5c', borderColor: '#0e4a5c' },
  labelToggleText: { fontSize: 13, fontWeight: '600', color: '#12303c', fontFamily: PAPER_BODY_FONT },
  labelToggleTextOn: { color: '#ffffff' },
  legend: {
    ...glass,
    position: 'absolute', left: 14,
    paddingHorizontal: 12, paddingVertical: 9, gap: 5,
  },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendSwatch: { width: 16, height: 11, borderRadius: 3 },
  legendSolid: { backgroundColor: '#a63a2c' },
  legendPlanned: {
    backgroundColor: 'rgba(143,192,216,0.35)',
    borderWidth: 1, borderStyle: 'dashed', borderColor: '#3f7592',
  },
  legendRoad: { backgroundColor: '#454b4e', height: 6 },
  legendText: { fontSize: 11.5, color: '#3c5561', fontFamily: PAPER_BODY_FONT },
  bottom: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingHorizontal: 14, gap: 10,
  },
  infoCard: {
    ...glass,
    alignSelf: 'flex-start',
    maxWidth: 460, width: '100%',
    paddingHorizontal: 16, paddingVertical: 13, gap: 7,
  },
  infoName: {
    fontSize: 19, fontWeight: '700', color: '#0e3a49', fontFamily: PAPER_SERIF_FONT,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  metaChip: {
    paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999,
    backgroundColor: 'rgba(14,74,92,0.1)',
    borderWidth: 1, borderColor: 'rgba(18,64,80,0.12)',
  },
  metaText: { fontSize: 11.5, fontWeight: '600', color: '#0e4a5c', fontFamily: PAPER_BODY_FONT },
  infoDesc: {
    fontSize: 13.5, lineHeight: 22.5, color: '#3c5561', fontFamily: PAPER_BODY_FONT,
  },
  chips: { flexDirection: 'row', gap: 8, paddingRight: 4 },
  chip: {
    paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999,
    backgroundColor: 'rgba(252,253,251,0.88)',
    borderWidth: 1, borderColor: 'rgba(18,64,80,0.14)',
  },
  chipActive: { backgroundColor: '#0e4a5c', borderColor: '#0e4a5c' },
  chipText: { fontSize: 13.5, fontWeight: '600', color: '#12303c', fontFamily: PAPER_BODY_FONT },
  chipTextActive: { color: '#ffffff' },
})

import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Droplets,
  Eye,
  Gauge,
  KeyRound,
  MapPin,
  RefreshCw,
  Shirt,
  SlidersHorizontal,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Umbrella,
  Wind,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from 'react-native-svg'
import { PressableScale } from '../components/PressableScale'
import { showToast } from '../components/Toast'
import { Sheet } from '../components/ui'
import { WeatherIcon } from '../components/WeatherIcon'
import { formatRelativeTime } from '../components/WeatherInline'
import { WeatherScene } from '../components/WeatherScene'
import { SCHOOL_LOCATION } from '../services/location'
import {
  apparentTemperature,
  fetchAirQuality,
  WEATHER_TEXT,
} from '../services/weather'
import {
  getWeatherSourceMeta,
  readWeatherApiKeys,
  saveWeatherApiKeys,
  WEATHER_SOURCES,
  type WeatherApiKeys,
  type WeatherSourceId,
} from '../services/weatherSources'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_FONT, PAPER_SERIF_FONT } from '../theme/paper'
import type { AirQualityData, HourWeather, WeatherDay, WeatherKind } from '../types'
import { isoDate, parseISODate, weekdayCN } from '../utils/date'

interface HourlySlot {
  key: string
  label: string
  hour: HourWeather
  isNow: boolean
}

function parseHHmmMinutes(hhmm?: string): number | null {
  if (!hhmm) return null
  const m = hhmm.match(/^(\d{1,2}):(\d{2})/)
  if (!m) return null
  return Number(m[1]) * 60 + Number(m[2])
}

function formatDaylightDuration(sunrise?: string, sunset?: string): string {
  const s = parseHHmmMinutes(sunrise)
  const e = parseHHmmMinutes(sunset)
  if (s === null || e === null || e <= s) return '日照约 11 小时'
  const diff = e - s
  const h = Math.floor(diff / 60)
  const m = diff % 60
  return `日照 ${h} 小时 ${m} 分`
}

function aqiMeta(aqi: number): { label: string; color: string; advice: string } {
  if (aqi <= 50) {
    return { label: '优', color: '#22C55E', advice: '空气清新，适合户外运动与开窗通风' }
  }
  if (aqi <= 100) {
    return { label: '良', color: '#EAB308', advice: '空气质量良好，正常进行校园户外活动' }
  }
  if (aqi <= 150) {
    return { label: '轻度污染', color: '#F97316', advice: '敏感人群减少长时间高强度户外运动' }
  }
  if (aqi <= 200) {
    return { label: '中度污染', color: '#EF4444', advice: '外出建议佩戴口罩，减少室外逗留' }
  }
  if (aqi <= 300) {
    return { label: '重度污染', color: '#A855F7', advice: '尽量留在室内，关闭门窗' }
  }
  return { label: '严重污染', color: '#991B1B', advice: '避免户外活动，做好呼吸防护' }
}

function uvMeta(uv?: number): { label: string; color: string; advice: string } {
  if (uv === undefined || !Number.isFinite(uv)) {
    return { label: '未知', color: '#94A3B8', advice: '暂无实时紫外线指数' }
  }
  if (uv <= 2) return { label: '最弱', color: '#22C55E', advice: '无需特别防晒' }
  if (uv <= 5) return { label: '中等', color: '#EAB308', advice: '外出可戴遮阳帽或涂防晒' }
  if (uv <= 7) return { label: '强', color: '#F97316', advice: '建议涂抹防晒霜并撑遮阳伞' }
  if (uv <= 10) return { label: '很强', color: '#EF4444', advice: '正午减少暴晒，做好全面防晒' }
  return { label: '极强', color: '#A855F7', advice: '尽量避免午间户外直射' }
}

function feelsHint(temp: number, feels: number): string {
  const diff = feels - temp
  if (diff >= 3) return '受湿度影响，体感偏闷热'
  if (diff <= -3) return '受风寒影响，体感偏凉'
  if (feels <= 8) return '偏冷，出门注意保暖'
  if (feels >= 30) return '炎热，注意防暑补水'
  return '与实际气温接近，较为舒适'
}

function buildCampusAdvice(params: {
  temp: number
  high?: number
  low?: number
  pop: number
  uv?: number
  wind: string
  aqi?: number
}): { title: string; desc: string }[] {
  const tips: { title: string; desc: string }[] = []

  // 穿衣建议
  if (params.temp <= 6) {
    tips.push({ title: '穿衣', desc: '气温较低，建议羽绒服、厚大衣搭配保暖内搭。' })
  } else if (params.temp <= 14) {
    tips.push({ title: '穿衣', desc: '早晚偏凉，建议卫衣、针织衫外搭风衣或夹克。' })
  } else if (params.temp <= 22) {
    tips.push({ title: '穿衣', desc: '温度舒适，长袖衬衫、薄卫衣或薄外套即可。' })
  } else if (params.temp <= 28) {
    tips.push({ title: '穿衣', desc: '偏暖，建议短袖或透气轻薄衣物。' })
  } else {
    tips.push({ title: '穿衣', desc: '天气炎热，穿清凉透气夏装，注意防暑降温。' })
  }

  // 带伞建议
  if (params.pop >= 50) {
    tips.push({ title: '雨具', desc: `降水概率 ${params.pop}%，上课与外出请随身携带雨伞。` })
  } else if (params.pop >= 25) {
    tips.push({ title: '雨具', desc: `局部有阵雨可能（${params.pop}%），建议备一把折叠伞。` })
  } else {
    tips.push({ title: '出行', desc: '降水概率较低，适合校园步行、骑行或晚间操场散步。' })
  }

  // 温差 / 防晒 / 空气
  if (params.high !== undefined && params.low !== undefined && params.high - params.low >= 10) {
    tips.push({
      title: '昼夜温差',
      desc: `今日温差达 ${params.high - params.low}°，晚自习回寝注意添衣。`,
    })
  } else if (params.uv !== undefined && params.uv >= 6) {
    tips.push({ title: '防晒', desc: `紫外线较强（指数 ${params.uv}），户外活动注意防晒。` })
  } else if (params.aqi !== undefined && params.aqi > 100) {
    tips.push({ title: '防护', desc: `空气质量指数 ${params.aqi}，户外运动可适当减量。` })
  }

  return tips
}

const HOUR_COL_WIDTH = 66
const CHART_HEIGHT = 76

function HourlyTrendChart({
  slots,
  colors,
}: {
  slots: HourlySlot[]
  colors: ThemeColors
}) {
  if (slots.length < 2) return null
  const width = slots.length * HOUR_COL_WIDTH
  const temps = slots.map((s) => s.hour.temp)
  const minT = Math.min(...temps)
  const maxT = Math.max(...temps)
  const span = Math.max(1, maxT - minT)
  const padTop = 24
  const padBottom = 14
  const usableH = CHART_HEIGHT - padTop - padBottom

  const points = slots.map((slot, i) => {
    const x = i * HOUR_COL_WIDTH + HOUR_COL_WIDTH / 2
    const ratio = (slot.hour.temp - minT) / span
    const y = padTop + (1 - ratio) * usableH
    return { x, y, temp: slot.hour.temp, isNow: slot.isNow }
  })

  let lineD = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i]
    const p1 = points[i + 1]
    const cx = (p0.x + p1.x) / 2
    lineD += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`
  }
  const areaD = `${lineD} L ${points[points.length - 1].x.toFixed(1)} ${CHART_HEIGHT} L ${points[0].x.toFixed(1)} ${CHART_HEIGHT} Z`

  return (
    <View style={{ width, height: CHART_HEIGHT, position: 'relative' }}>
      <Svg width={width} height={CHART_HEIGHT}>
        <Defs>
          <SvgLinearGradient id="tempFill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.indigo} stopOpacity={0.22} />
            <Stop offset="1" stopColor={colors.indigo} stopOpacity={0.01} />
          </SvgLinearGradient>
        </Defs>
        <Path d={areaD} fill="url(#tempFill)" />
        <Path
          d={lineD}
          fill="none"
          stroke={colors.indigo}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
        {points.map((pt, idx) => (
          <Circle
            key={idx}
            cx={pt.x}
            cy={pt.y}
            r={pt.isNow ? 4.5 : 3}
            fill={pt.isNow ? colors.indigo : colors.surface}
            stroke={colors.indigo}
            strokeWidth={pt.isNow ? 2.5 : 2}
          />
        ))}
      </Svg>
      {points.map((pt, idx) => (
        <Text
          key={`t-${idx}`}
          style={{
            position: 'absolute',
            left: pt.x - 22,
            top: Math.max(0, pt.y - 20),
            width: 44,
            textAlign: 'center',
            fontSize: 12,
            fontWeight: pt.isNow ? '800' : '700',
            color: pt.isNow ? colors.indigo : colors.text,
            fontFamily: PAPER_FONT.numeric,
          }}
        >
          {pt.temp}°
        </Text>
      ))}
    </View>
  )
}

function SunArcDiagram({
  sunrise,
  sunset,
  now,
  colors,
}: {
  sunrise: string
  sunset: string
  now: Date
  colors: ThemeColors
}) {
  const sMin = parseHHmmMinutes(sunrise) ?? 6 * 60 + 30
  const eMin = parseHHmmMinutes(sunset) ?? 18 * 60 + 30
  const curMin = now.getHours() * 60 + now.getMinutes()
  const span = Math.max(1, eMin - sMin)
  const rawProgress = (curMin - sMin) / span
  const clamped = Math.max(0, Math.min(1, rawProgress))
  const isDaytime = rawProgress >= 0 && rawProgress <= 1

  const W = 300
  const H = 104
  const padX = 24
  const horizonY = 82
  const amp = 62

  const pointAt = (t: number) => {
    const x = padX + t * (W - padX * 2)
    const y = horizonY - Math.sin(t * Math.PI) * amp
    return { x, y }
  }

  const buildArcPath = (endT: number) => {
    const steps = Math.max(2, Math.round(endT * 36))
    let d = ''
    for (let i = 0; i <= steps; i += 1) {
      const t = (i / steps) * endT
      const pt = pointAt(t)
      d += `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)} `
    }
    return d.trim()
  }

  const fullArc = buildArcPath(1)
  const elapsedArc = clamped > 0 ? buildArcPath(clamped) : ''
  const sunPt = pointAt(clamped)

  return (
    <View style={{ alignItems: 'center', marginTop: 6 }}>
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        <Line
          x1={padX - 8}
          y1={horizonY}
          x2={W - padX + 8}
          y2={horizonY}
          stroke={colors.line}
          strokeWidth={1.2}
          strokeDasharray="4 4"
        />
        <Path
          d={fullArc}
          fill="none"
          stroke={colors.line}
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        {elapsedArc ? (
          <Path
            d={elapsedArc}
            fill="none"
            stroke="#F59E0B"
            strokeWidth={3}
            strokeLinecap="round"
          />
        ) : null}
        <Circle cx={padX} cy={horizonY} r={3.5} fill="#F59E0B" />
        <Circle cx={W - padX} cy={horizonY} r={3.5} fill="#FB923C" />
        {isDaytime ? (
          <>
            <Circle cx={sunPt.x} cy={sunPt.y} r={11} fill="rgba(245, 158, 11, 0.22)" />
            <Circle
              cx={sunPt.x}
              cy={sunPt.y}
              r={5.5}
              fill="#F59E0B"
              stroke="#FFFBEB"
              strokeWidth={2}
            />
          </>
        ) : null}
      </Svg>
    </View>
  )
}

export default function WeatherDetailScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { weather } = useApp()

  const [now, setNow] = useState(() => new Date())
  const [airQuality, setAirQuality] = useState<AirQualityData | null>(null)
  const [aqiLoading, setAqiLoading] = useState(true)
  const [expandedIso, setExpandedIso] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  // 天气源选择抽屉
  const [sourceSheetOpen, setSourceSheetOpen] = useState(false)
  const [apiKeys, setApiKeys] = useState<WeatherApiKeys>({
    qweatherHost: '',
    qweatherKey: '',
    openWeatherKey: '',
  })
  const [editingKeyFor, setEditingKeyFor] = useState<'qweather' | 'openweather' | null>(null)
  const [draftQwHost, setDraftQwHost] = useState('')
  const [draftQwKey, setDraftQwKey] = useState('')
  const [draftOwKey, setDraftOwKey] = useState('')
  const [savingKey, setSavingKey] = useState(false)

  const openSourceSheet = useCallback(() => {
    setEditingKeyFor(null)
    setSourceSheetOpen(true)
    void readWeatherApiKeys().then((keys) => {
      setApiKeys(keys)
      setDraftQwHost(keys.qweatherHost)
      setDraftQwKey(keys.qweatherKey)
      setDraftOwKey(keys.openWeatherKey)
    })
  }, [])

  const selectSource = useCallback(
    (id: WeatherSourceId) => {
      if (id === 'qweather' && (!apiKeys.qweatherHost.trim() || !apiKeys.qweatherKey.trim())) {
        setEditingKeyFor('qweather')
        return
      }
      if (id === 'openweather' && !apiKeys.openWeatherKey.trim()) {
        setEditingKeyFor('openweather')
        return
      }
      weather.setSource(id)
      setSourceSheetOpen(false)
      showToast(`已切换天气源：${getWeatherSourceMeta(id).shortName}`)
    },
    [apiKeys.openWeatherKey, apiKeys.qweatherHost, apiKeys.qweatherKey, weather],
  )

  const saveKeyAndSelect = useCallback(
    async (id: 'qweather' | 'openweather') => {
      if (savingKey) return
      if (id === 'qweather' && (!draftQwHost.trim() || !draftQwKey.trim())) {
        showToast('请完整填写和风天气 API Host 与 API Key')
        return
      }
      if (id === 'openweather' && !draftOwKey.trim()) {
        showToast('请填写 OpenWeather API Key')
        return
      }
      setSavingKey(true)
      try {
        const next = await saveWeatherApiKeys(
          id === 'qweather'
            ? { qweatherHost: draftQwHost, qweatherKey: draftQwKey }
            : { openWeatherKey: draftOwKey },
        )
        setApiKeys(next)
        setEditingKeyFor(null)
        weather.setSource(id)
        setSourceSheetOpen(false)
        showToast(`已保存 Key 并切换至 ${getWeatherSourceMeta(id).shortName}`)
      } finally {
        setSavingKey(false)
      }
    },
    [draftOwKey, draftQwHost, draftQwKey, savingKey, weather],
  )

  const loadAqi = useCallback(async (signal?: AbortSignal) => {
    const data = await fetchAirQuality(SCHOOL_LOCATION, signal)
    if (!signal?.aborted) {
      setAirQuality(data)
      setAqiLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void fetchAirQuality(SCHOOL_LOCATION, controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setAirQuality(data)
        setAqiLoading(false)
      }
    })
    const tick = setInterval(() => setNow(new Date()), 60000)
    return () => {
      controller.abort()
      clearInterval(tick)
    }
  }, [])

  const handleRefresh = useCallback(() => {
    setRefreshing(true)
    setAqiLoading(true)
    weather.refresh()
    void loadAqi().finally(() => {
      setNow(new Date())
      setRefreshing(false)
      showToast('已刷新常德学院实时天气')
    })
  }, [loadAqi, weather])

  const current = weather.current
  const forecast = weather.forecast
  const todayIso = isoDate(now)
  const todayDay = forecast?.days[todayIso] ?? null

  const currentKind: WeatherKind = current?.kind ?? 'partly'
  const isDay = current?.isDay ?? (now.getHours() >= 6 && now.getHours() < 18)

  // 构造未来 24 小时逐时槽位
  const hourlySlots = useMemo<HourlySlot[]>(() => {
    if (!forecast?.days) return []
    const out: HourlySlot[] = []
    const startHour = now.getHours()
    for (let offset = 0; offset < 24; offset += 1) {
      const target = new Date(now.getTime() + offset * 3600 * 1000)
      const dIso = isoDate(target)
      const h = target.getHours()
      const slot = forecast.days[dIso]?.hourly[h]
      if (!slot) continue
      out.push({
        key: `${dIso}-${h}`,
        label: offset === 0 && h === startHour ? '现在' : `${String(h).padStart(2, '0')}:00`,
        hour: slot,
        isNow: offset === 0,
      })
    }
    return out
  }, [forecast, now])

  // 构造未来 7 日预报列表
  const dailyList = useMemo<WeatherDay[]>(() => {
    if (!forecast?.days) return []
    const sorted = Object.values(forecast.days)
      .filter((d) => d.iso >= todayIso)
      .sort((a, b) => a.iso.localeCompare(b.iso))
    return sorted.slice(0, 7)
  }, [forecast, todayIso])

  const weekTempBounds = useMemo(() => {
    if (!dailyList.length) return { min: 0, max: 30, span: 30 }
    const min = Math.min(...dailyList.map((d) => d.low))
    const max = Math.max(...dailyList.map((d) => d.high))
    return { min, max, span: Math.max(1, max - min) }
  }, [dailyList])

  const effectiveFeels = useMemo(() => {
    if (!current) return null
    if (typeof current.feels === 'number') return current.feels
    const curHour = todayDay?.hourly[now.getHours()]
    if (typeof curHour?.feels === 'number') return curHour.feels
    return apparentTemperature(current.temp, current.humidity, current.windSpeed ?? 8)
  }, [current, now, todayDay])

  const sunriseStr = todayDay?.sunrise ?? '07:10'
  const sunsetStr = todayDay?.sunset ?? '17:45'
  const uvValue = current?.uvIndex ?? todayDay?.uvIndex
  const uvInfo = uvMeta(uvValue)
  const aqiInfo = airQuality ? aqiMeta(airQuality.aqi) : null

  const campusTips = useMemo(
    () =>
      buildCampusAdvice({
        temp: current?.temp ?? 15,
        high: todayDay?.high,
        low: todayDay?.low,
        pop: Math.max(current?.pop ?? 0, todayDay?.pop ?? 0),
        uv: uvValue,
        wind: current?.wind ?? '',
        aqi: airQuality?.aqi,
      }),
    [airQuality?.aqi, current?.pop, current?.temp, current?.wind, todayDay?.high, todayDay?.low, todayDay?.pop, uvValue],
  )

  const dayLabelFor = (iso: string, index: number) => {
    if (index === 0 || iso === todayIso) return '今天'
    if (index === 1) return '明天'
    return weekdayCN(parseISODate(iso))
  }

  const shortDateFor = (iso: string) => {
    const [, m, d] = iso.split('-')
    return `${Number(m)}/${Number(d)}`
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing || weather.status === 'loading'}
            onRefresh={handleRefresh}
            tintColor="#fff"
            colors={[colors.indigo]}
          />
        }
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 32 }}
      >
        {/* Breezy Weather 风格全出血动态天气头图 */}
        <View style={[styles.heroWrap, { paddingTop: insets.top + 8 }]}>
          <WeatherScene
            kind={currentKind}
            night={!isDay}
            topInset={insets.top}
            topArea={310}
          />
          <LinearGradient
            colors={['rgba(7,12,24,0.28)', 'rgba(7,12,24,0.06)', 'rgba(7,12,24,0.42)']}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          {/* 顶部导航栏 */}
          <View style={styles.topBar}>
            <PressableScale
              onPress={() => router.back()}
              style={styles.heroCircleBtn}
              hitSlop={8}
              accessibilityLabel="返回"
            >
              <ArrowLeft size={20} color="#fff" />
            </PressableScale>

            <View style={styles.locationPill}>
              <MapPin size={13} color="#fff" />
              <Text style={styles.locationText}>
                {SCHOOL_LOCATION.name} · {SCHOOL_LOCATION.city}
              </Text>
            </View>

            <View style={styles.topRightActions}>
              <PressableScale
                onPress={openSourceSheet}
                style={styles.heroCircleBtn}
                hitSlop={8}
                accessibilityLabel="切换天气源"
              >
                <SlidersHorizontal size={16} color="#fff" />
              </PressableScale>
              <PressableScale
                onPress={handleRefresh}
                style={styles.heroCircleBtn}
                hitSlop={8}
                accessibilityLabel="刷新天气"
              >
                {refreshing || weather.status === 'loading' ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <RefreshCw size={17} color="#fff" />
                )}
              </PressableScale>
            </View>
          </View>

          {/* 核心实况温度区 */}
          <View style={styles.heroBody}>
            <View style={styles.heroTempRow}>
              <Text style={styles.heroTemp}>
                {current ? Math.round(current.temp) : '--'}
              </Text>
              <Text style={styles.heroDeg}>°</Text>
            </View>

            <View style={styles.heroConditionRow}>
              <Text style={styles.heroCondition}>
                {current ? WEATHER_TEXT[current.kind] : '加载中'}
              </Text>
              {todayDay ? (
                <View style={styles.heroHiLoPill}>
                  <Text style={styles.heroHiLoText}>
                    ↑{todayDay.high}°  ↓{todayDay.low}°
                  </Text>
                </View>
              ) : null}
              {aqiInfo && airQuality ? (
                <View style={styles.heroHiLoPill}>
                  <View style={[styles.heroAqiDot, { backgroundColor: aqiInfo.color }]} />
                  <Text style={styles.heroHiLoText}>
                    AQI {airQuality.aqi} · {aqiInfo.label}
                  </Text>
                </View>
              ) : null}
            </View>

            <Text style={styles.heroMeta}>
              {effectiveFeels !== null ? `体感 ${effectiveFeels}° · ` : ''}
              {formatRelativeTime(weather.observedAt, now.getTime())}更新
              {weather.source ? ` · ${weather.source}` : ''}
            </Text>
          </View>
        </View>

        {/* Material 3 Expressive 内容卡片区 */}
        <View style={styles.cardsWrap}>
          {weather.error ? (
            <PressableScale onPress={openSourceSheet} style={styles.noticeBanner}>
              <Text style={styles.noticeBannerText}>{weather.error}</Text>
            </PressableScale>
          ) : null}
          {/* 1. 24 小时逐时预报（带 SVG 温度趋势曲线） */}
          <View style={styles.m3Card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>逐时预报</Text>
              <View style={styles.cardBadge}>
                <Text style={styles.cardBadgeText}>未来 24 小时</Text>
              </View>
            </View>

            {hourlySlots.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.hourlyScroll}
              >
                <View>
                  <HourlyTrendChart slots={hourlySlots} colors={colors} />
                  <View style={styles.hourlyRow}>
                    {hourlySlots.map((slot) => (
                      <View
                        key={slot.key}
                        style={[
                          styles.hourCol,
                          slot.isNow && {
                            backgroundColor: colors.indigoSoft,
                            borderRadius: 16,
                          },
                        ]}
                      >
                        <WeatherIcon
                          kind={slot.hour.kind}
                          size={20}
                          color={slot.isNow ? colors.indigo : colors.text}
                        />
                        <View style={styles.hourPopRow}>
                          <Droplets
                            size={10}
                            color={slot.hour.pop >= 20 ? '#0284C7' : colors.subtle}
                          />
                          <Text
                            style={[
                              styles.hourPop,
                              slot.hour.pop >= 20 && { color: '#0284C7', fontWeight: '700' },
                            ]}
                          >
                            {slot.hour.pop}%
                          </Text>
                        </View>
                        <Text style={styles.hourWind} numberOfLines={1}>
                          {slot.hour.wind}
                        </Text>
                        <Text
                          style={[
                            styles.hourTime,
                            slot.isNow && { color: colors.indigo, fontWeight: '800' },
                          ]}
                        >
                          {slot.label}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              </ScrollView>
            ) : (
              <Text style={styles.emptyText}>暂无逐时预报数据，下拉可重新刷新</Text>
            )}
          </View>

          {/* 2. 7 日预报（Breezy 标志性彩色温差范围条 + 点击展开详情） */}
          <View style={styles.m3Card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>7 日预报</Text>
              <Text style={styles.cardHint}>点击某天展开详情</Text>
            </View>

            {dailyList.length > 0 ? (
              <View style={styles.dailyList}>
                {dailyList.map((day, idx) => {
                  const leftPct = ((day.low - weekTempBounds.min) / weekTempBounds.span) * 100
                  const widthPct = Math.max(
                    12,
                    ((day.high - day.low) / weekTempBounds.span) * 100,
                  )
                  const safeLeft = Math.min(100 - widthPct, Math.max(0, leftPct))
                  const isToday = idx === 0 || day.iso === todayIso
                  const curDotPct =
                    isToday && current
                      ? Math.max(
                          0,
                          Math.min(
                            100,
                            ((current.temp - weekTempBounds.min) / weekTempBounds.span) * 100,
                          ),
                        )
                      : null
                  const expanded = expandedIso === day.iso

                  return (
                    <View
                      key={day.iso}
                      style={[
                        styles.dailyItemWrap,
                        idx < dailyList.length - 1 && {
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: colors.line,
                        },
                      ]}
                    >
                      <PressableScale
                        onPress={() => setExpandedIso(expanded ? null : day.iso)}
                        style={styles.dailyRow}
                      >
                        <View style={styles.dailyLeft}>
                          <Text
                            style={[
                              styles.dailyDay,
                              isToday && { color: colors.indigo, fontWeight: '800' },
                            ]}
                          >
                            {dayLabelFor(day.iso, idx)}
                          </Text>
                          <Text style={styles.dailyDate}>{shortDateFor(day.iso)}</Text>
                        </View>

                        <View style={styles.dailyIconBox}>
                          <WeatherIcon
                            kind={day.kind}
                            size={19}
                            color={isToday ? colors.indigo : colors.text}
                          />
                          {day.pop >= 15 ? (
                            <Text style={styles.dailyPop}>{day.pop}%</Text>
                          ) : null}
                        </View>

                        <Text style={styles.dailyLow}>{day.low}°</Text>

                        <View style={styles.rangeTrack}>
                          <LinearGradient
                            colors={['#38BDF8', '#FBBF24', '#F97316']}
                            start={{ x: 0, y: 0.5 }}
                            end={{ x: 1, y: 0.5 }}
                            style={[
                              styles.rangeFill,
                              { left: `${safeLeft}%`, width: `${widthPct}%` },
                            ]}
                          />
                          {curDotPct !== null ? (
                            <View
                              style={[
                                styles.curTempDot,
                                {
                                  left: `${curDotPct}%`,
                                  borderColor: colors.indigo,
                                },
                              ]}
                            />
                          ) : null}
                        </View>

                        <Text style={styles.dailyHigh}>{day.high}°</Text>
                        {expanded ? (
                          <ChevronUp size={14} color={colors.subtle} />
                        ) : (
                          <ChevronDown size={14} color={colors.subtle} />
                        )}
                      </PressableScale>

                      {expanded ? (
                        <View style={styles.dailyDetailBox}>
                          <Text style={styles.dailyDetailLine}>
                            {day.text} · 湿度 {day.humidity}% · {day.windDir ? `${day.windDir} ` : ''}
                            {day.wind}
                          </Text>
                          <Text style={styles.dailyDetailSub}>
                            降水概率 {day.pop}%
                            {typeof day.precip === 'number' && day.precip > 0
                              ? ` · 降水量 ${day.precip.toFixed(1)}mm`
                              : ''}
                            {day.sunrise && day.sunset
                              ? ` · 日出 ${day.sunrise} / 日落 ${day.sunset}`
                              : ''}
                            {typeof day.uvIndex === 'number' ? ` · 紫外线 ${day.uvIndex}` : ''}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  )
                })}
              </View>
            ) : (
              <Text style={styles.emptyText}>暂无 7 日预报数据</Text>
            )}
          </View>

          {/* 3. 空气质量 AQI 卡片 */}
          <View style={styles.m3Card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>空气质量</Text>
              {aqiInfo && airQuality ? (
                <View style={[styles.aqiBadge, { backgroundColor: `${aqiInfo.color}22` }]}>
                  <View style={[styles.aqiBadgeDot, { backgroundColor: aqiInfo.color }]} />
                  <Text style={[styles.aqiBadgeText, { color: aqiInfo.color }]}>
                    {aqiInfo.label}
                  </Text>
                </View>
              ) : (
                <Text style={styles.cardHint}>{aqiLoading ? '获取中…' : '暂不可用'}</Text>
              )}
            </View>

            {airQuality && aqiInfo ? (
              <>
                <View style={styles.aqiHeroRow}>
                  <Text style={styles.aqiBigNum}>{airQuality.aqi}</Text>
                  <Text style={styles.aqiAdvice}>{aqiInfo.advice}</Text>
                </View>

                <View style={styles.aqiScaleWrap}>
                  <LinearGradient
                    colors={['#22C55E', '#EAB308', '#F97316', '#EF4444', '#A855F7']}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={styles.aqiScaleBar}
                  />
                  <View
                    style={[
                      styles.aqiPin,
                      {
                        left: `${Math.min(96, Math.max(2, (airQuality.aqi / 300) * 100))}%`,
                        borderColor: aqiInfo.color,
                      },
                    ]}
                  />
                </View>

                <View style={styles.pollutantGrid}>
                  {[
                    { label: 'PM2.5', value: airQuality.pm25, unit: 'μg/m³' },
                    { label: 'PM10', value: airQuality.pm10, unit: 'μg/m³' },
                    { label: 'O₃', value: airQuality.o3, unit: 'μg/m³' },
                    { label: 'NO₂', value: airQuality.no2, unit: 'μg/m³' },
                    { label: 'SO₂', value: airQuality.so2, unit: 'μg/m³' },
                    { label: 'CO', value: airQuality.co, unit: 'mg/m³' },
                  ].map((item) => (
                    <View key={item.label} style={styles.pollutantCell}>
                      <Text style={styles.pollutantLabel}>{item.label}</Text>
                      <Text style={styles.pollutantVal}>
                        {item.value !== undefined ? item.value : '--'}
                      </Text>
                      <Text style={styles.pollutantUnit}>{item.unit}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <Text style={styles.emptyText}>
                {aqiLoading ? '正在拉取实时空气质量数据…' : '当前网络暂未返回空气质量数据'}
              </Text>
            )}
          </View>

          {/* 4. 日出日落 · 太阳轨迹卡片 */}
          <View style={styles.m3Card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>日出与日落</Text>
              <View style={styles.cardBadge}>
                <Text style={styles.cardBadgeText}>
                  {formatDaylightDuration(sunriseStr, sunsetStr)}
                </Text>
              </View>
            </View>

            <SunArcDiagram
              sunrise={sunriseStr}
              sunset={sunsetStr}
              now={now}
              colors={colors}
            />

            <View style={styles.sunFooterRow}>
              <View style={styles.sunFooterItem}>
                <Sunrise size={16} color="#F59E0B" />
                <View>
                  <Text style={styles.sunFooterLabel}>日出</Text>
                  <Text style={styles.sunFooterTime}>{sunriseStr}</Text>
                </View>
              </View>
              <View style={[styles.sunFooterItem, { justifyContent: 'flex-end' }]}>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.sunFooterLabel}>日落</Text>
                  <Text style={styles.sunFooterTime}>{sunsetStr}</Text>
                </View>
                <Sunset size={16} color="#FB923C" />
              </View>
            </View>
          </View>

          {/* 5. Breezy 风格 2 列气象详情 Bento 网格 */}
          <View style={styles.bentoGrid}>
            <View style={styles.bentoCard}>
              <View style={styles.bentoHead}>
                <Thermometer size={15} color={colors.indigo} />
                <Text style={styles.bentoLabel}>体感温度</Text>
              </View>
              <Text style={styles.bentoValue}>
                {effectiveFeels !== null ? `${effectiveFeels}°` : '--'}
              </Text>
              <Text style={styles.bentoSub} numberOfLines={2}>
                {current && effectiveFeels !== null
                  ? feelsHint(current.temp, effectiveFeels)
                  : '综合湿度与风速估算'}
              </Text>
            </View>

            <View style={styles.bentoCard}>
              <View style={styles.bentoHead}>
                <Droplets size={15} color="#0284C7" />
                <Text style={styles.bentoLabel}>相对湿度</Text>
              </View>
              <Text style={styles.bentoValue}>
                {current ? `${current.humidity}%` : '--'}
              </Text>
              <View style={styles.miniBarTrack}>
                <View
                  style={[
                    styles.miniBarFill,
                    {
                      width: `${Math.min(100, Math.max(0, current?.humidity ?? 0))}%`,
                      backgroundColor: '#0284C7',
                    },
                  ]}
                />
              </View>
              <Text style={styles.bentoSub}>
                {typeof current?.dewPoint === 'number'
                  ? `露点温度 ${current.dewPoint}°`
                  : '适宜室内通风'}
              </Text>
            </View>

            <View style={styles.bentoCard}>
              <View style={styles.bentoHead}>
                <Wind size={15} color={colors.green} />
                <Text style={styles.bentoLabel}>风速与风向</Text>
              </View>
              <Text style={styles.bentoValue}>{current?.wind || '--'}</Text>
              <Text style={styles.bentoSub}>
                {[
                  current?.windDir || todayDay?.windDir || '微风',
                  typeof current?.windSpeed === 'number' ? `${current.windSpeed} km/h` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>

            <View style={styles.bentoCard}>
              <View style={styles.bentoHead}>
                <Sun size={15} color={uvInfo.color} />
                <Text style={styles.bentoLabel}>紫外线指数</Text>
              </View>
              <View style={styles.bentoValRow}>
                <Text style={styles.bentoValue}>
                  {uvValue !== undefined ? uvValue : '--'}
                </Text>
                <View style={[styles.uvTag, { backgroundColor: `${uvInfo.color}22` }]}>
                  <Text style={[styles.uvTagText, { color: uvInfo.color }]}>
                    {uvInfo.label}
                  </Text>
                </View>
              </View>
              <Text style={styles.bentoSub} numberOfLines={2}>
                {uvInfo.advice}
              </Text>
            </View>

            <View style={styles.bentoCard}>
              <View style={styles.bentoHead}>
                <Umbrella size={15} color={colors.indigo} />
                <Text style={styles.bentoLabel}>降水概率</Text>
              </View>
              <Text style={styles.bentoValue}>
                {current ? `${Math.max(current.pop, todayDay?.pop ?? 0)}%` : '--'}
              </Text>
              <Text style={styles.bentoSub}>
                今日累计 {todayDay?.precip ? `${todayDay.precip.toFixed(1)} mm` : '0 mm'}
              </Text>
            </View>

            <View style={styles.bentoCard}>
              <View style={styles.bentoHead}>
                {typeof current?.pressure === 'number' ? (
                  <Gauge size={15} color={colors.amber} />
                ) : typeof current?.visibility === 'number' ? (
                  <Eye size={15} color={colors.amber} />
                ) : (
                  <Cloud size={15} color={colors.amber} />
                )}
                <Text style={styles.bentoLabel}>
                  {typeof current?.pressure === 'number'
                    ? '地面气压'
                    : typeof current?.visibility === 'number'
                      ? '能见度'
                      : '天空云量'}
                </Text>
              </View>
              <Text style={styles.bentoValue}>
                {typeof current?.pressure === 'number'
                  ? `${current.pressure}`
                  : typeof current?.visibility === 'number'
                    ? `${current.visibility} km`
                    : typeof current?.cloudCover === 'number'
                      ? `${current.cloudCover}%`
                      : '--'}
              </Text>
              <Text style={styles.bentoSub}>
                {typeof current?.pressure === 'number'
                  ? `hPa${typeof current?.cloudCover === 'number' ? ` · 云量 ${current.cloudCover}%` : ''}`
                  : typeof current?.cloudCover === 'number'
                    ? `当前云量 ${current.cloudCover}%`
                    : '实时大气状态'}
              </Text>
            </View>
          </View>

          {/* 6. 校园出行与穿衣建议 */}
          <View style={styles.m3Card}>
            <View style={styles.cardHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <Shirt size={16} color={colors.indigo} />
                <Text style={styles.cardTitle}>校园出行建议</Text>
              </View>
              <Text style={styles.cardHint}>常德学院实时贴士</Text>
            </View>
            <View style={styles.tipsList}>
              {campusTips.map((tip, idx) => (
                <View key={`${tip.title}-${idx}`} style={styles.tipItem}>
                  <View style={styles.tipTag}>
                    <Text style={styles.tipTagText}>{tip.title}</Text>
                  </View>
                  <Text style={styles.tipDesc}>{tip.desc}</Text>
                </View>
              ))}
            </View>
          </View>

          <PressableScale onPress={openSourceSheet} style={{ paddingVertical: 4 }}>
            <Text style={styles.footerNote}>
              当前天气源：{weather.source || getWeatherSourceMeta(weather.sourceId).shortName}（点击切换） · 空气质量：Open-Meteo Air Quality（{mode === 'dark' ? '深色' : '浅色'}模式）
            </Text>
          </PressableScale>
        </View>
      </ScrollView>

      <Sheet
        visible={sourceSheetOpen}
        onClose={() => setSourceSheetOpen(false)}
        title="选择天气源"
        subtitle="固定定位常德学院坐标，切换后立即生效并记住选择"
      >
        <ScrollView style={{ maxHeight: 480 }} showsVerticalScrollIndicator={false}>
          <Text style={styles.sheetGroupLabel}>免费免 Key（开箱即用）</Text>
          <View style={styles.sourceList}>
            {WEATHER_SOURCES.filter((s) => !s.requiresKey).map((item) => {
              const active = weather.sourceId === item.id
              return (
                <PressableScale
                  key={item.id}
                  onPress={() => selectSource(item.id)}
                  style={[
                    styles.sourceRow,
                    active && {
                      backgroundColor: colors.indigoSoft,
                      borderColor: colors.indigo,
                    },
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.sourceTitleRow}>
                      <Text
                        style={[
                          styles.sourceName,
                          active && { color: colors.indigo },
                        ]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      <View style={styles.sourceTagPill}>
                        <Text style={styles.sourceTagText}>{item.tag}</Text>
                      </View>
                    </View>
                    <Text style={styles.sourceDesc}>{item.desc}</Text>
                  </View>
                  {active ? <Check size={17} color={colors.indigo} /> : null}
                </PressableScale>
              )
            })}
          </View>

          <Text style={[styles.sheetGroupLabel, { marginTop: 14 }]}>
            自备免费 Key（仅加密存于本机 SecureStore）
          </Text>
          <View style={styles.sourceList}>
            {WEATHER_SOURCES.filter((s) => s.requiresKey).map((item) => {
              const active = weather.sourceId === item.id
              const configured =
                item.id === 'qweather'
                  ? Boolean(apiKeys.qweatherHost.trim() && apiKeys.qweatherKey.trim())
                  : Boolean(apiKeys.openWeatherKey.trim())
              const isEditing = editingKeyFor === item.id

              return (
                <View
                  key={item.id}
                  style={[
                    styles.sourceCardWrap,
                    active && {
                      backgroundColor: colors.indigoSoft,
                      borderColor: colors.indigo,
                    },
                  ]}
                >
                  <PressableScale
                    onPress={() => selectSource(item.id)}
                    style={styles.sourceRowInner}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.sourceTitleRow}>
                        <Text
                          style={[
                            styles.sourceName,
                            active && { color: colors.indigo },
                          ]}
                          numberOfLines={1}
                        >
                          {item.name}
                        </Text>
                        <View
                          style={[
                            styles.sourceTagPill,
                            configured && { backgroundColor: colors.greenSoft },
                          ]}
                        >
                          <Text
                            style={[
                              styles.sourceTagText,
                              configured && { color: colors.green },
                            ]}
                          >
                            {configured ? '已配置' : '未配置'}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.sourceDesc}>{item.desc}</Text>
                    </View>
                    <PressableScale
                      onPress={() =>
                        setEditingKeyFor(
                          isEditing
                            ? null
                            : (item.id as 'qweather' | 'openweather'),
                        )
                      }
                      style={styles.keyEditBtn}
                    >
                      <KeyRound size={13} color={colors.indigo} />
                      <Text style={styles.keyEditText}>
                        {isEditing ? '收起' : configured ? '改 Key' : '配置'}
                      </Text>
                    </PressableScale>
                  </PressableScale>

                  {isEditing ? (
                    <View style={styles.keyFormBox}>
                      {item.id === 'qweather' ? (
                        <>
                          <TextInput
                            value={draftQwHost}
                            onChangeText={setDraftQwHost}
                            placeholder="API Host（如 xxxx.qweatherapi.com）"
                            placeholderTextColor={colors.subtle}
                            autoCapitalize="none"
                            autoCorrect={false}
                            style={styles.keyInput}
                          />
                          <TextInput
                            value={draftQwKey}
                            onChangeText={setDraftQwKey}
                            placeholder="和风天气 API Key"
                            placeholderTextColor={colors.subtle}
                            autoCapitalize="none"
                            autoCorrect={false}
                            secureTextEntry
                            style={styles.keyInput}
                          />
                        </>
                      ) : (
                        <TextInput
                          value={draftOwKey}
                          onChangeText={setDraftOwKey}
                          placeholder="OpenWeather 免费 API Key"
                          placeholderTextColor={colors.subtle}
                          autoCapitalize="none"
                          autoCorrect={false}
                          secureTextEntry
                          style={styles.keyInput}
                        />
                      )}
                      <PressableScale
                        onPress={() =>
                          void saveKeyAndSelect(item.id as 'qweather' | 'openweather')
                        }
                        disabled={savingKey}
                        style={[styles.saveKeyBtn, savingKey && { opacity: 0.65 }]}
                      >
                        <Text style={styles.saveKeyText}>
                          {savingKey ? '保存中…' : '保存并切换'}
                        </Text>
                      </PressableScale>
                    </View>
                  ) : null}
                </View>
              )
            })}
          </View>
        </ScrollView>
      </Sheet>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    topRightActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    noticeBanner: {
      borderRadius: 16,
      backgroundColor: 'rgba(217, 119, 6, 0.14)',
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    noticeBannerText: {
      color: colors.text,
      fontSize: 12,
      lineHeight: 18,
      fontWeight: '600',
    },
    sheetGroupLabel: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '700',
      marginBottom: 8,
    },
    sourceList: {
      gap: 8,
    },
    sourceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 13,
      paddingVertical: 12,
      borderRadius: 18,
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    sourceCardWrap: {
      borderRadius: 18,
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: 'transparent',
      overflow: 'hidden',
    },
    sourceRowInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 13,
      paddingVertical: 12,
    },
    sourceTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    sourceName: {
      color: colors.text,
      fontSize: 13.5,
      fontWeight: '800',
    },
    sourceTagPill: {
      paddingHorizontal: 8,
      paddingVertical: 2.5,
      borderRadius: 999,
      backgroundColor: colors.surface,
    },
    sourceTagText: {
      color: colors.muted,
      fontSize: 10,
      fontWeight: '700',
    },
    sourceDesc: {
      marginTop: 4,
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 16,
    },
    keyEditBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      height: 30,
      borderRadius: 999,
      backgroundColor: colors.surface,
    },
    keyEditText: {
      color: colors.indigo,
      fontSize: 11.5,
      fontWeight: '700',
    },
    keyFormBox: {
      paddingHorizontal: 13,
      paddingBottom: 13,
      gap: 8,
    },
    keyInput: {
      height: 40,
      borderRadius: 12,
      paddingHorizontal: 12,
      backgroundColor: colors.surface,
      color: colors.text,
      fontSize: 12.5,
    },
    saveKeyBtn: {
      height: 38,
      borderRadius: 999,
      backgroundColor: colors.indigo,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveKeyText: {
      color: colors.onAccent,
      fontSize: 12.5,
      fontWeight: '700',
    },
    heroWrap: {
      minHeight: 326,
      paddingHorizontal: 18,
      paddingBottom: 28,
      justifyContent: 'space-between',
      overflow: 'hidden',
      borderBottomLeftRadius: 32,
      borderBottomRightRadius: 32,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    heroCircleBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(15, 23, 42, 0.26)',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(255,255,255,0.2)',
    },
    locationPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 14,
      height: 36,
      borderRadius: 999,
      backgroundColor: 'rgba(15, 23, 42, 0.26)',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: 'rgba(255,255,255,0.2)',
    },
    locationText: {
      color: '#fff',
      fontSize: 13,
      fontWeight: '700',
    },
    heroBody: {
      marginTop: 46,
    },
    heroTempRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    heroTemp: {
      color: '#fff',
      fontSize: 78,
      lineHeight: 84,
      fontFamily: PAPER_FONT.numeric,
      fontWeight: '300',
      letterSpacing: -3,
      textShadowColor: 'rgba(8, 16, 40, 0.35)',
      textShadowOffset: { width: 0, height: 2 },
      textShadowRadius: 10,
    },
    heroDeg: {
      color: '#fff',
      fontSize: 34,
      fontWeight: '400',
      marginTop: 8,
    },
    heroConditionRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
      marginTop: 4,
    },
    heroCondition: {
      color: '#fff',
      fontSize: 20,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '800',
      textShadowColor: 'rgba(8, 16, 40, 0.35)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 6,
    },
    heroHiLoPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: 'rgba(15, 23, 42, 0.28)',
    },
    heroHiLoText: {
      color: 'rgba(255,255,255,0.95)',
      fontSize: 12,
      fontWeight: '700',
    },
    heroAqiDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    heroMeta: {
      marginTop: 8,
      color: 'rgba(255,255,255,0.82)',
      fontSize: 12,
      fontFamily: PAPER_BODY_FONT,
    },
    cardsWrap: {
      paddingHorizontal: 16,
      paddingTop: 14,
      gap: 12,
    },
    m3Card: {
      borderRadius: 24,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      padding: 16,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    cardTitle: {
      color: colors.text,
      fontSize: 15.5,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '800',
    },
    cardBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
    },
    cardBadgeText: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: '700',
    },
    cardHint: {
      color: colors.muted,
      fontSize: 11.5,
    },
    hourlyScroll: {
      paddingRight: 6,
    },
    hourlyRow: {
      flexDirection: 'row',
      marginTop: 2,
    },
    hourCol: {
      width: HOUR_COL_WIDTH,
      alignItems: 'center',
      paddingVertical: 8,
      gap: 5,
    },
    hourPopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    hourPop: {
      color: colors.muted,
      fontSize: 10.5,
    },
    hourWind: {
      color: colors.muted,
      fontSize: 10.5,
    },
    hourTime: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '600',
    },
    dailyList: {
      marginTop: 2,
    },
    dailyItemWrap: {
      paddingVertical: 2,
    },
    dailyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 10,
    },
    dailyLeft: {
      width: 56,
    },
    dailyDay: {
      color: colors.text,
      fontSize: 13.5,
      fontWeight: '700',
    },
    dailyDate: {
      marginTop: 1,
      color: colors.muted,
      fontSize: 11,
    },
    dailyIconBox: {
      width: 48,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
    },
    dailyPop: {
      color: '#0284C7',
      fontSize: 10.5,
      fontWeight: '700',
    },
    dailyLow: {
      width: 30,
      textAlign: 'right',
      color: colors.muted,
      fontSize: 13,
      fontFamily: PAPER_FONT.numeric,
      fontWeight: '700',
    },
    rangeTrack: {
      flex: 1,
      height: 6,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
      position: 'relative',
      justifyContent: 'center',
    },
    rangeFill: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      borderRadius: 999,
    },
    curTempDot: {
      position: 'absolute',
      width: 10,
      height: 10,
      borderRadius: 5,
      marginLeft: -5,
      backgroundColor: '#fff',
      borderWidth: 2,
    },
    dailyHigh: {
      width: 30,
      color: colors.text,
      fontSize: 13,
      fontFamily: PAPER_FONT.numeric,
      fontWeight: '800',
    },
    dailyDetailBox: {
      marginBottom: 8,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 14,
      backgroundColor: colors.surfaceAlt,
    },
    dailyDetailLine: {
      color: colors.text,
      fontSize: 12.5,
      fontWeight: '700',
    },
    dailyDetailSub: {
      marginTop: 3,
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 17,
    },
    aqiBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    aqiBadgeDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    aqiBadgeText: {
      fontSize: 11.5,
      fontWeight: '800',
    },
    aqiHeroRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    aqiBigNum: {
      color: colors.text,
      fontSize: 38,
      fontFamily: PAPER_FONT.numeric,
      fontWeight: '800',
      letterSpacing: -1,
    },
    aqiAdvice: {
      flex: 1,
      color: colors.muted,
      fontSize: 12.5,
      lineHeight: 18,
    },
    aqiScaleWrap: {
      marginTop: 12,
      marginBottom: 14,
      height: 12,
      justifyContent: 'center',
      position: 'relative',
    },
    aqiScaleBar: {
      height: 6,
      borderRadius: 999,
    },
    aqiPin: {
      position: 'absolute',
      width: 12,
      height: 12,
      borderRadius: 6,
      marginLeft: -6,
      backgroundColor: '#fff',
      borderWidth: 2.5,
    },
    pollutantGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    pollutantCell: {
      width: '31%',
      borderRadius: 14,
      backgroundColor: colors.surfaceAlt,
      paddingVertical: 8,
      paddingHorizontal: 10,
    },
    pollutantLabel: {
      color: colors.muted,
      fontSize: 10.5,
      fontWeight: '700',
    },
    pollutantVal: {
      marginTop: 2,
      color: colors.text,
      fontSize: 16,
      fontFamily: PAPER_FONT.numeric,
      fontWeight: '800',
    },
    pollutantUnit: {
      color: colors.subtle,
      fontSize: 9.5,
    },
    sunFooterRow: {
      marginTop: 4,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sunFooterItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    sunFooterLabel: {
      color: colors.muted,
      fontSize: 11,
    },
    sunFooterTime: {
      color: colors.text,
      fontSize: 15,
      fontFamily: PAPER_FONT.numeric,
      fontWeight: '800',
    },
    bentoGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: 12,
    },
    bentoCard: {
      width: '48.3%',
      borderRadius: 22,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      padding: 15,
    },
    bentoHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    bentoLabel: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: '700',
    },
    bentoValRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 8,
    },
    bentoValue: {
      marginTop: 8,
      color: colors.text,
      fontSize: 26,
      fontFamily: PAPER_FONT.numeric,
      fontWeight: '800',
      letterSpacing: -0.5,
    },
    uvTag: {
      marginTop: 8,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 999,
    },
    uvTagText: {
      fontSize: 11,
      fontWeight: '800',
    },
    miniBarTrack: {
      marginTop: 8,
      height: 5,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
      overflow: 'hidden',
    },
    miniBarFill: {
      height: '100%',
      borderRadius: 999,
    },
    bentoSub: {
      marginTop: 6,
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 16,
    },
    tipsList: {
      gap: 10,
    },
    tipItem: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 9,
    },
    tipTag: {
      paddingHorizontal: 9,
      paddingVertical: 3.5,
      borderRadius: 999,
      backgroundColor: colors.indigoSoft,
    },
    tipTagText: {
      color: colors.indigo,
      fontSize: 11,
      fontWeight: '800',
    },
    tipDesc: {
      flex: 1,
      color: colors.text,
      fontSize: 12.5,
      lineHeight: 19,
    },
    emptyText: {
      color: colors.muted,
      fontSize: 12.5,
      paddingVertical: 10,
    },
    footerNote: {
      textAlign: 'center',
      color: colors.subtle,
      fontSize: 11,
      marginTop: 4,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

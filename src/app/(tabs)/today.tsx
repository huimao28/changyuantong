import * as Clipboard from 'expo-clipboard'
import * as IntentLauncher from 'expo-intent-launcher'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { router, useFocusEffect } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  CalendarDays,
  ChevronRight,
  Copy,
  CreditCard,
  Droplets,
  Flame,
  LayoutGrid,
  LockKeyhole,
  MapPin,
  ScanLine,
  WashingMachine,
  Zap,
} from 'lucide-react-native'
import { Image, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  GlassSurface,
  PaperLedger,
  PaperPageHeader,
  PaperSectionHeader,
} from '../../components/PaperUI'
import { PressableScale } from '../../components/PressableScale'
import { TabBlurTarget } from '../../components/TabBlurTarget'
import { TimetableBannerHost } from '../../components/TimetableBanner'
import { showToast } from '../../components/Toast'
import { Sheet } from '../../components/ui'
import { WeatherIcon } from '../../components/WeatherIcon'
import { classifyCampusQr } from '../../services/qrRouter'
import { WEATHER_TEXT } from '../../services/weather'
import { useApp } from '../../state/AppProvider'
import { useTheme } from '../../state/ThemeProvider'
import { useUtility } from '../../state/UtilityProvider'
import { setScanHandler } from '../../utils/scanEvents'
import {
  PAPER_BODY_FONT,
  PAPER_FONT,
  PAPER_LABEL_FONT,
  PAPER_SERIF_FONT,
  PAPER_SPACE,
  PAPER_TYPE,
} from '../../theme/paper'
import {
  isoDate,
  weekDates,
  weekdayCN,
  weekNumberFor,
} from '../../utils/date'
import {
  buildPeriodTimes,
  countdownLabel,
  findLiveAndNext,
  type SessionSlot,
} from '../../utils/schedule'

const MASCOT_AVATAR = require('../../../assets/ai-mascot-avatar.jpg')

function formatClock(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function hasClassOn(courses: ReturnType<typeof useApp>['courses'], day: number, week: number) {
  return courses.some((course) =>
    course.sessions.some(
      (session) =>
        session.day === day &&
        week >= session.weeks.from &&
        week <= session.weeks.to &&
        (session.weeks.parity === undefined ||
          session.weeks.parity === 'all' ||
          (session.weeks.parity === 'odd' ? week % 2 === 1 : week % 2 === 0)),
    ),
  )
}

function todayClassCount(courses: ReturnType<typeof useApp>['courses'], day: number, week: number) {
  return courses.reduce(
    (total, course) =>
      total +
      course.sessions.filter(
        (session) =>
          session.day === day &&
          week >= session.weeks.from &&
          week <= session.weeks.to &&
          (session.weeks.parity === undefined ||
            session.weeks.parity === 'all' ||
            (session.weeks.parity === 'odd' ? week % 2 === 1 : week % 2 === 0)),
      ).length,
    0,
  )
}

function TodayScreenBody() {
  const { colors, mode } = useTheme()
  const insets = useSafeAreaInsets()
  const { student, courses, schedule, semesterStart, weather } = useApp()
  const { card, elec, hbeu } = useUtility()
  const [now, setNow] = useState(() => new Date())
  const [unknownQr, setUnknownQr] = useState<string | null>(null)

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(timer)
  }, [])

  useFocusEffect(
    useCallback(() => {
      setNow(new Date())
      return undefined
    }, []),
  )

  const periods = useMemo(() => buildPeriodTimes(schedule), [schedule])
  const week = Math.max(1, weekNumberFor(now, semesterStart, schedule.weekStart))
  const dates = useMemo(
    () => weekDates(week, semesterStart, schedule.weekStart),
    [schedule.weekStart, semesterStart, week],
  )
  const { live, next } = useMemo(
    () => findLiveAndNext(courses, semesterStart, periods, now, schedule.weekStart),
    [courses, now, periods, schedule.weekStart, semesterStart],
  )
  const slot: SessionSlot | null = live ?? next
  const todayDay = ((now.getDay() + 6) % 7) + 1
  const classCount = todayClassCount(courses, todayDay, week)

  const cardValue = card ? `¥${card.balance.toFixed(2)}` : hbeu ? '刷新查看' : '未登录'
  const cardSub = hbeu ? '常德学院一卡通' : '登录后查余额账单'
  const elecValue = elec
    ? `${elec.surplus.toFixed(elec.unit === '元' ? 2 : 1)}${elec.unit ? ` ${elec.unit}` : ''}`
    : '去查看'
  const elecSub = elec
    ? elec.usedAmp > 0
      ? `已用 ${elec.usedAmp.toFixed(1)}`
      : elec.tipInfo || '点击查看水电详情'
    : '电费冷水余量'

  const goLife = (segment: 'water' | 'hotwater' | 'access') => {
    router.push({ pathname: '/(tabs)/life', params: { segment } })
  }
  const openTimetable = () => router.push('/timetable')

  const openYixiaoyuanHotWater = useCallback(() => {
    if (Platform.OS === 'android') {
      try {
        IntentLauncher.openApplication('cn.com.yunma.school.app')
        showToast('正在打开易校园热水…')
        return
      } catch {
        /* 回退至生活页水电与热水面板 */
      }
    }
    router.push({ pathname: '/(tabs)/life', params: { segment: 'water' } })
    showToast('已进入水电与热水页，可在下方打开易校园')
  }, [])

  const routeToTarget = useCallback(
    (target: 'qingning' | 'jingxiang' | 'hotwater' | 'gudong', raw: string) => {
      const scanTs = String(Date.now())
      if (target === 'qingning') {
        showToast('已识别青柠饮水机，正在前往…')
        router.push({
          pathname: '/(tabs)/life',
          params: { segment: 'hotwater', scan: raw, scanTs },
        })
        return
      }
      if (target === 'jingxiang') {
        showToast('已识别净享洗衣机，正在前往…')
        router.push({ pathname: '/jingxiang', params: { scan: raw, scanTs } })
        return
      }
      if (target === 'gudong') {
        showToast('已识别咕咚门禁码，正在前往…')
        router.push({
          pathname: '/(tabs)/life',
          params: { segment: 'access', scan: raw, scanTs },
        })
        return
      }
      openYixiaoyuanHotWater()
    },
    [openYixiaoyuanHotWater],
  )

  const startUnifiedScan = useCallback(() => {
    setScanHandler((raw) => {
      const decision = classifyCampusQr(raw)
      if (decision.target === 'unknown') {
        setUnknownQr(decision.raw)
        return
      }
      routeToTarget(decision.target, decision.raw)
    })
    router.push({
      pathname: '/scan',
      params: {
        title: '校园扫一扫',
        hint: '自动识别青柠饮水机、净享洗衣机、易校园热水与咕咚门禁码',
      },
    })
  }, [routeToTarget])

  const statusCells = [
    {
      key: 'card',
      label: '校园卡',
      value: cardValue,
      sub: cardSub,
      icon: CreditCard,
      onPress: () => goLife('water'),
    },
    {
      key: 'elec',
      label: '电费冷水',
      value: elecValue,
      sub: elecSub,
      icon: Zap,
      onPress: () => goLife('water'),
    },
    {
      key: 'hotwater',
      label: '饮水机',
      value: '青柠原生',
      sub: '扫码取水 / 查余额',
      icon: Droplets,
      onPress: () => goLife('hotwater'),
    },
    {
      key: 'access',
      label: '门禁',
      value: '咕咚智能',
      sub: '公寓智能门锁',
      icon: LockKeyhole,
      onPress: () => goLife('access'),
    },
  ]

  const quickActions = [
    { label: '扫一扫', icon: ScanLine, onPress: startUnifiedScan },
    { label: '水电', icon: Zap, onPress: () => goLife('water') },
    { label: '门禁', icon: LockKeyhole, onPress: () => goLife('access') },
    { label: '服务大厅', icon: LayoutGrid, onPress: () => router.push('/(tabs)/services') },
  ]

  const greeting =
    now.getHours() < 11 ? '上午好' : now.getHours() < 18 ? '下午好' : '晚上好'
  const displayName = student?.name?.trim() || '同学'
  const currentWeather = weather.current
  const ticketKicker = live ? '正在上课' : next ? '下一节课' : '今日课程'

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 8) + 96 }}
      >
        <View style={[styles.content, { paddingTop: insets.top + 4 }]}>
          <PaperPageHeader
            micro={`${now.getMonth() + 1}.${now.getDate()} · 第 ${week} 周`}
            title={`${greeting}，${displayName}`}
            subtitle={
              classCount > 0
                ? `今天 ${classCount} 节课${slot && !live ? `，下一节 ${formatClock(slot.start)}` : ''}`
                : '今天没有课程'
            }
            right={
              <View style={styles.headerRightRow}>
                <PressableScale
                  onPress={startUnifiedScan}
                  style={styles.headerScanTouch}
                  accessibilityRole="button"
                  accessibilityLabel="校园扫一扫"
                >
                  <GlassSurface
                    style={styles.headerScanPill}
                    contentStyle={styles.headerScanContent}
                    blur={false}
                  >
                    <ScanLine size={18} color={colors.indigo} />
                  </GlassSurface>
                </PressableScale>
                <PressableScale
                  onPress={() => router.push('/weather')}
                  accessibilityRole="button"
                  accessibilityLabel="查看常德学院天气详情"
                >
                  <GlassSurface
                    style={styles.weatherPill}
                    contentStyle={styles.weatherPillContent}
                    blur={false}
                  >
                    <WeatherIcon
                      kind={currentWeather?.kind ?? 'partly'}
                      size={18}
                      color={colors.amber}
                    />
                    <View style={styles.weatherCopy}>
                      <Text style={[styles.weatherTemp, { color: colors.text }]}>
                        {currentWeather ? `${Math.round(currentWeather.temp)}°` : '--°'}
                      </Text>
                      <Text style={[styles.weatherDesc, { color: colors.muted }]}>
                        {currentWeather ? WEATHER_TEXT[currentWeather.kind] : '天气'}
                      </Text>
                    </View>
                  </GlassSurface>
                </PressableScale>
              </View>
            }
          />

          <TimetableBannerHost style={styles.noticeStrip} />

          <PressableScale
            scaleTo={0.985}
            onPress={openTimetable}
            accessibilityRole="button"
            accessibilityLabel="打开课表"
            style={styles.classCardTouch}
          >
            <GlassSurface
              blur
              intensity={30}
              style={styles.classCard}
              contentStyle={styles.classCardContent}
            >
              <View style={styles.ticketTop}>
                <View style={styles.ticketKickerRow}>
                  <CalendarDays size={13} color={colors.amber} />
                  <Text style={[styles.ticketKicker, { color: colors.muted }]}>
                    {ticketKicker}
                  </Text>
                </View>
                {slot ? (
                  <Text style={[styles.ticketPeriod, { color: colors.muted }]}>
                    {slot.session.end - slot.session.start + 1} 节 · {formatClock(slot.start)}
                  </Text>
                ) : null}
              </View>

              {slot ? (
                <>
                  <Text style={[styles.ticketCourse, { color: colors.text }]} numberOfLines={2}>
                    {slot.course.name}
                  </Text>
                  <View style={styles.ticketPlaceRow}>
                    <MapPin size={13} color={colors.muted} />
                    <Text style={[styles.ticketPlace, { color: colors.muted }]} numberOfLines={1}>
                      {slot.course.location || '地点待定'}
                      {slot.course.teacher ? ` · ${slot.course.teacher}` : ''}
                    </Text>
                  </View>
                  <View style={[styles.ticketBottom, { borderTopColor: colors.line }]}>
                    <Text style={[styles.ticketCount, { color: colors.muted }]}>
                      {live ? '距下课还有 ' : '还有 '}
                      <Text style={[styles.ticketCountStrong, { color: colors.text }]}>
                        {countdownLabel(live ? live.end : slot.start, now)}
                      </Text>
                    </Text>
                    <View style={[styles.ticketLink, { borderColor: colors.line }]}>
                      <Text style={[styles.ticketLinkText, { color: colors.indigo }]}>查看课表</Text>
                      <ChevronRight size={13} color={colors.indigo} />
                    </View>
                  </View>
                </>
              ) : (
                <View style={styles.emptyClassRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.emptyClassTitle, { color: colors.text }]}>今日无课</Text>
                    <Text style={[styles.emptyClassSub, { color: colors.muted }]}>
                      点击查看本周完整安排
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.emptyClassLink,
                      { borderColor: colors.line, backgroundColor: colors.surfaceAlt },
                    ]}
                  >
                    <Text style={[styles.ticketLinkText, { color: colors.indigo }]}>查看课表</Text>
                    <ChevronRight size={14} color={colors.indigo} />
                  </View>
                </View>
              )}
            </GlassSurface>
          </PressableScale>

          <View style={styles.weekStrip}>
            {dates.map((date) => {
              const current = isoDate(date) === isoDate(now)
              const hasClass = hasClassOn(courses, ((date.getDay() + 6) % 7) + 1, week)
              return (
                <PressableScale
                  key={date.toISOString()}
                  scaleTo={0.92}
                  onPress={openTimetable}
                  style={styles.weekItem}
                >
                  <Text
                    style={[
                      styles.weekLabel,
                      { color: current ? colors.indigo : colors.muted },
                      current && styles.weekLabelCurrent,
                    ]}
                  >
                    {weekdayCN(date).replace('周', '')}
                  </Text>
                  <View
                    style={[
                      styles.weekDate,
                      current
                        ? { backgroundColor: colors.indigo }
                        : { backgroundColor: 'transparent' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.weekDateText,
                        { color: current ? colors.onAccent : colors.text },
                      ]}
                    >
                      {date.getDate()}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.weekDot,
                      hasClass && !current ? { backgroundColor: colors.amber } : null,
                    ]}
                  />
                </PressableScale>
              )
            })}
          </View>

          <PaperSectionHeader
            title="生活状态"
            note="全部  →"
            onPress={() => goLife('water')}
          />
          <PaperLedger>
            <View style={styles.statusGrid}>
              {statusCells.map((item, index) => {
                const Icon = item.icon
                return (
                  <PressableScale
                    key={item.key}
                    scaleTo={0.975}
                    onPress={item.onPress}
                    style={[
                      styles.statusCell,
                      index % 2 === 0 && {
                        borderRightWidth: StyleSheet.hairlineWidth,
                        borderRightColor: colors.line,
                      },
                      index < 2 && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.line,
                      },
                    ]}
                  >
                    <View style={styles.statusLabelRow}>
                      <Icon size={15} color={colors.indigo} />
                      <Text style={[styles.statusLabel, { color: colors.muted }]}>{item.label}</Text>
                    </View>
                    <Text style={[styles.statusValue, { color: colors.text }]} numberOfLines={1}>
                      {item.value}
                    </Text>
                    <Text style={[styles.statusSub, { color: colors.muted }]} numberOfLines={1}>
                      {item.sub}
                    </Text>
                  </PressableScale>
                )
              })}
            </View>
          </PaperLedger>

          <PressableScale
            scaleTo={0.985}
            onPress={() => router.push('/ai-assistant')}
            style={styles.aiCardTouch}
            accessibilityRole="button"
            accessibilityLabel="打开常小桃 AI 助手"
          >
            <GlassSurface
              blur={false}
              style={styles.aiCard}
              contentStyle={styles.aiCardContent}
            >
              <Image source={MASCOT_AVATAR} style={styles.aiCardAvatar} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.aiCardTitleRow}>
                  <Text style={[styles.aiCardTitle, { color: colors.text }]}>常小桃</Text>
                  <View style={[styles.aiCardBadge, { backgroundColor: colors.indigoSoft }]}>
                    <Text style={[styles.aiCardBadgeText, { color: colors.indigo }]}>
                      AI 助手
                    </Text>
                  </View>
                </View>
                <Text style={[styles.aiCardSub, { color: colors.muted }]} numberOfLines={1}>
                  问课表、查天气、看余额，支持中转与自备 Key
                </Text>
              </View>
              <ChevronRight size={16} color={colors.subtle} />
            </GlassSurface>
          </PressableScale>

          <PaperSectionHeader title="快捷操作" note="常用服务" />
          <View style={styles.quickRow}>
            {quickActions.map((item) => {
              const Icon = item.icon
              return (
                <PressableScale
                  key={item.label}
                  onPress={item.onPress}
                  scaleTo={0.92}
                  style={styles.quickItem}
                >
                  <View
                    style={[
                      styles.quickIcon,
                      { borderColor: colors.line, backgroundColor: colors.surface },
                    ]}
                  >
                    <Icon size={18} color={colors.indigo} strokeWidth={2} />
                  </View>
                  <Text style={[styles.quickLabel, { color: colors.text }]}>{item.label}</Text>
                </PressableScale>
              )
            })}
          </View>
        </View>
      </ScrollView>

      <Sheet
        visible={Boolean(unknownQr)}
        onClose={() => setUnknownQr(null)}
        title="未自动识别该二维码"
        subtitle="请选择要分发到的校园服务，或复制原始扫码内容"
      >
        {unknownQr ? (
          <View>
            <View style={[styles.qrPreviewBox, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.qrPreviewText, { color: colors.muted }]} numberOfLines={3}>
                {unknownQr}
              </Text>
            </View>
            <View style={styles.qrChoiceList}>
              <PressableScale
                onPress={() => {
                  const val = unknownQr
                  setUnknownQr(null)
                  routeToTarget('qingning', val)
                }}
                style={[styles.qrChoiceRow, { backgroundColor: colors.surfaceAlt }]}
              >
                <View style={[styles.qrChoiceIcon, { backgroundColor: colors.indigoSoft }]}>
                  <Droplets size={16} color={colors.indigo} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.qrChoiceLabel, { color: colors.text }]}>
                    作为青柠饮水机码打开
                  </Text>
                  <Text style={[styles.qrChoiceSub, { color: colors.muted }]}>
                    前往饮水机页签解析并取水
                  </Text>
                </View>
                <ChevronRight size={15} color={colors.subtle} />
              </PressableScale>

              <PressableScale
                onPress={() => {
                  const val = unknownQr
                  setUnknownQr(null)
                  routeToTarget('jingxiang', val)
                }}
                style={[styles.qrChoiceRow, { backgroundColor: colors.surfaceAlt }]}
              >
                <View style={[styles.qrChoiceIcon, { backgroundColor: colors.skySoft }]}>
                  <WashingMachine size={16} color={colors.sky} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.qrChoiceLabel, { color: colors.text }]}>
                    作为净享洗衣机码打开
                  </Text>
                  <Text style={[styles.qrChoiceSub, { color: colors.muted }]}>
                    提取机号并前往净享洗衣页
                  </Text>
                </View>
                <ChevronRight size={15} color={colors.subtle} />
              </PressableScale>

              <PressableScale
                onPress={() => {
                  setUnknownQr(null)
                  openYixiaoyuanHotWater()
                }}
                style={[styles.qrChoiceRow, { backgroundColor: colors.surfaceAlt }]}
              >
                <View style={[styles.qrChoiceIcon, { backgroundColor: 'rgba(217, 119, 6, 0.14)' }]}>
                  <Flame size={16} color={colors.amber} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.qrChoiceLabel, { color: colors.text }]}>
                    打开易校园热水 App
                  </Text>
                  <Text style={[styles.qrChoiceSub, { color: colors.muted }]}>
                    拉起易校园客户端使用宿舍热水
                  </Text>
                </View>
                <ChevronRight size={15} color={colors.subtle} />
              </PressableScale>

              <PressableScale
                onPress={() => {
                  const val = unknownQr
                  setUnknownQr(null)
                  routeToTarget('gudong', val)
                }}
                style={[styles.qrChoiceRow, { backgroundColor: colors.surfaceAlt }]}
              >
                <View style={[styles.qrChoiceIcon, { backgroundColor: colors.greenSoft }]}>
                  <LockKeyhole size={16} color={colors.green} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.qrChoiceLabel, { color: colors.text }]}>
                    作为咕咚门禁码开门
                  </Text>
                  <Text style={[styles.qrChoiceSub, { color: colors.muted }]}>
                    前往门禁页签尝试扫码开锁
                  </Text>
                </View>
                <ChevronRight size={15} color={colors.subtle} />
              </PressableScale>

              <PressableScale
                onPress={async () => {
                  await Clipboard.setStringAsync(unknownQr)
                  setUnknownQr(null)
                  showToast('已复制扫码内容')
                }}
                style={[styles.qrChoiceRow, { backgroundColor: colors.surfaceAlt }]}
              >
                <View style={[styles.qrChoiceIcon, { backgroundColor: colors.surface }]}>
                  <Copy size={16} color={colors.muted} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.qrChoiceLabel, { color: colors.text }]}>
                    复制二维码内容
                  </Text>
                  <Text style={[styles.qrChoiceSub, { color: colors.muted }]}>
                    保存到剪贴板以便在其他应用使用
                  </Text>
                </View>
                <ChevronRight size={15} color={colors.subtle} />
              </PressableScale>
            </View>
          </View>
        ) : null}
      </Sheet>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: PAPER_SPACE.lg },
  aiCardTouch: { marginTop: 14 },
  aiCard: { borderRadius: 22 },
  aiCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  aiCardAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FAF4EC',
  },
  aiCardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  aiCardTitle: {
    fontSize: 15,
    fontFamily: PAPER_SERIF_FONT,
    fontWeight: '800',
  },
  aiCardBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  aiCardBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  aiCardSub: {
    marginTop: 2,
    fontSize: 11.5,
    fontFamily: PAPER_BODY_FONT,
  },
  headerRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerScanTouch: {
    marginTop: 2,
  },
  headerScanPill: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  headerScanContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrPreviewBox: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  qrPreviewText: {
    fontSize: 12,
    fontFamily: 'monospace',
    lineHeight: 17,
  },
  qrChoiceList: {
    gap: 8,
  },
  qrChoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 16,
  },
  qrChoiceIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrChoiceLabel: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  qrChoiceSub: {
    marginTop: 1,
    fontSize: 11.5,
  },
  weatherPill: { marginTop: 2, borderRadius: 20 },
  weatherPillContent: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 72,
  },
  weatherCopy: { alignItems: 'flex-end' },
  weatherTemp: {
    fontFamily: PAPER_FONT.numeric,
    fontSize: 20,
    lineHeight: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  weatherDesc: {
    marginTop: 1,
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 10,
    fontWeight: '600',
  },
  noticeStrip: { marginTop: 12, marginHorizontal: 0, marginBottom: 0 },
  classCardTouch: { marginTop: 14 },
  classCard: { borderRadius: 24 },
  classCardContent: { padding: 16 },
  ticketTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  ticketKickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ticketKicker: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: PAPER_TYPE.caption,
    fontWeight: '700',
    letterSpacing: 0.45,
  },
  ticketPeriod: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: PAPER_TYPE.caption,
    fontWeight: '600',
  },
  ticketCourse: {
    marginTop: 8,
    fontFamily: PAPER_SERIF_FONT,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
  },
  ticketPlaceRow: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 5 },
  ticketPlace: {
    flex: 1,
    fontFamily: PAPER_BODY_FONT,
    fontSize: PAPER_TYPE.label,
    fontWeight: '500',
  },
  ticketBottom: {
    marginTop: 13,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  ticketCount: { flex: 1, fontFamily: PAPER_BODY_FONT, fontSize: 12, fontWeight: '500' },
  ticketCountStrong: {
    fontFamily: PAPER_SERIF_FONT,
    fontSize: 17,
    fontWeight: '700',
  },
  ticketLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  ticketLinkText: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 11,
    fontWeight: '700',
  },
  emptyClassRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emptyClassTitle: {
    fontFamily: PAPER_SERIF_FONT,
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '700',
  },
  emptyClassSub: {
    marginTop: 5,
    fontFamily: PAPER_BODY_FONT,
    fontSize: 12,
    lineHeight: 17,
  },
  emptyClassLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  weekStrip: { marginTop: 12, flexDirection: 'row' },
  weekItem: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 2 },
  weekLabel: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 11,
    fontWeight: '600',
  },
  weekLabelCurrent: { fontWeight: '700' },
  weekDate: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekDateText: {
    fontFamily: PAPER_FONT.numeric,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  weekDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: 'transparent' },
  statusGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  statusCell: { width: '50%', minHeight: 70, paddingHorizontal: 12, paddingVertical: 10 },
  statusLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusLabel: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 11.5,
    fontWeight: '600',
  },
  statusValue: {
    marginTop: 4,
    fontFamily: PAPER_FONT.numeric,
    fontSize: 16.5,
    lineHeight: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statusSub: {
    marginTop: 3,
    fontFamily: PAPER_BODY_FONT,
    fontSize: 10.5,
    lineHeight: 14,
  },
  quickRow: { flexDirection: 'row', gap: 6 },
  quickItem: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 2 },
  quickIcon: {
    width: 45,
    height: 45,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontFamily: PAPER_LABEL_FONT,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
})

export default function TodayScreen() {
  return (
    <TabBlurTarget name="today">
      <TodayScreenBody />
    </TabBlurTarget>
  )
}

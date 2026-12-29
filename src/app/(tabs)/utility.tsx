import { useCallback, useMemo, useState } from 'react'
import { router, useFocusEffect } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { LinearGradient } from 'expo-linear-gradient'
import {
  AlertTriangle,
  Building2,
  ChevronRight,
  CreditCard,
  Droplets,
  ExternalLink,
  Info,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wallet,
  Zap,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from '../../components/AppDialog'
import { GlassSurface, PaperSectionHeader } from '../../components/PaperUI'
import { PressableScale } from '../../components/PressableScale'
import { Sheet } from '../../components/ui'
import * as H from '../../services/hbeu'
import { useTheme } from '../../state/ThemeProvider'
import { useUtility, type ElecRoom } from '../../state/UtilityProvider'
import type { ThemeColors } from '../../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../../theme/paper'
import { friendlyError } from '../../utils/errors'

function openWeb(url: string, title: string, extra?: Record<string, string>) {
  router.push({ pathname: '/webview', params: { url, title, ...extra } })
}

function formatTurnoverAmount(item: Record<string, unknown>): string {
  const raw =
    item.tranamt ?? item.amount ?? item.money ?? item.transAmt ?? item.txamt ?? 0
  const num = Number(raw)
  if (!Number.isFinite(num)) return '--'
  // 新中新流水字段通常以分为单位（或已为元），这里兼容两种格式
  const yuan = Math.abs(num) >= 100 && Number.isInteger(num) ? num / 100 : num
  return `${yuan >= 0 ? '' : '-'}¥${Math.abs(yuan).toFixed(2)}`
}

export function UtilityScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const {
    hbeu,
    card,
    cardLoading,
    cardError,
    refreshCard,
    elec,
    elecLoading,
    elecError,
    elecMeters,
    activeElecId,
    elecDataById,
    selectElecMeter,
    addElecMeter,
    removeElecMeter,
    refreshElec,
    room,
    setRoom,
    logoutHbeu,
  } = useUtility()
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()

  const [refreshing, setRefreshing] = useState(false)
  const [turnoverOpen, setTurnoverOpen] = useState(false)
  const [turnoverLoading, setTurnoverLoading] = useState(false)
  const [turnoverList, setTurnoverList] = useState<Record<string, unknown>[]>([])
  const [turnoverError, setTurnoverError] = useState<string | null>(null)

  const [roomSheetOpen, setRoomSheetOpen] = useState(false)
  const [roomStep, setRoomStep] = useState<'area' | 'building' | 'room'>('area')
  const [roomLoading, setRoomLoading] = useState(false)
  const [roomError, setRoomError] = useState<string | null>(null)
  const [areas, setAreas] = useState<H.ChargeOption[]>([])
  const [buildings, setBuildings] = useState<H.ChargeOption[]>([])
  const [rooms, setRooms] = useState<H.ChargeOption[]>([])
  const [pickedArea, setPickedArea] = useState<H.ChargeOption | null>(null)
  const [pickedBuilding, setPickedBuilding] = useState<H.ChargeOption | null>(null)

  const refreshAll = useCallback(async () => {
    if (!hbeu || refreshing) return
    setRefreshing(true)
    try {
      await Promise.allSettled([refreshCard(), refreshElec()])
    } finally {
      setRefreshing(false)
    }
  }, [hbeu, refreshCard, refreshElec, refreshing])

  useFocusEffect(
    useCallback(() => {
      if (!hbeu) return undefined
      const timer = setTimeout(() => {
        void refreshCard()
        if (elecMeters.length > 0 || room.room) void refreshElec()
      }, 280)
      return () => clearTimeout(timer)
    }, [elecMeters.length, hbeu, refreshCard, refreshElec, room.room]),
  )

  const openOneCardLogin = () => {
    openWeb(H.ONECARD_SSO_URL, '登录常德学院一卡通', { closeOnToken: '1' })
  }

  const openOneCardPortal = (path = '/plat/', title = '常德学院一卡通') => {
    const token = hbeu?.access_token
    const base = `${H.HBEU_BASE}${path}`
    const sep = base.includes('?') ? '&' : '?'
    const target = token
      ? `${base}${sep}synjones-auth=${encodeURIComponent(token)}&loginFrom=h5&synAccessSource=h5`
      : base
    openWeb(target, title)
  }

  const openElecWeb = () => {
    openWeb(H.getCachedChargePageUrl(hbeu?.access_token), '电费冷水')
  }

  const openTurnover = async () => {
    if (!hbeu) {
      openOneCardLogin()
      return
    }
    setTurnoverOpen(true)
    setTurnoverLoading(true)
    setTurnoverError(null)
    try {
      const res = await H.fetchHbeuTurnover(hbeu, 1, 30)
      setTurnoverList(res.list)
    } catch (err) {
      setTurnoverError(friendlyError(err, '暂时无法加载账单，请稍后重试。'))
    } finally {
      setTurnoverLoading(false)
    }
  }

  const startPickRoom = async () => {
    if (!hbeu) {
      openOneCardLogin()
      return
    }
    setRoomSheetOpen(true)
    setRoomStep('area')
    setRoomError(null)
    setRoomLoading(true)
    setPickedArea(null)
    setPickedBuilding(null)
    setBuildings([])
    setRooms([])
    try {
      const list = await H.fetchChargeAreas(hbeu)
      setAreas(list)
      if (!list.length) {
        setRoomError('暂未拉取到校区列表，请点击下方“打开一卡通电费冷水页”直接查询。')
      }
    } catch (err) {
      setRoomError(friendlyError(err, '无法加载宿舍区列表，请改用官方一卡通电费冷水页查询。'))
    } finally {
      setRoomLoading(false)
    }
  }

  const pickArea = async (item: H.ChargeOption) => {
    if (!hbeu) return
    setPickedArea(item)
    setRoomStep('building')
    setRoomLoading(true)
    setRoomError(null)
    try {
      const list = await H.fetchChargeBuildings(hbeu, item.value)
      setBuildings(list)
    } catch (err) {
      setRoomError(friendlyError(err, '无法加载楼栋列表。'))
    } finally {
      setRoomLoading(false)
    }
  }

  const pickBuilding = async (item: H.ChargeOption) => {
    if (!hbeu || !pickedArea) return
    setPickedBuilding(item)
    setRoomStep('room')
    setRoomLoading(true)
    setRoomError(null)
    try {
      const list = await H.fetchChargeRooms(hbeu, pickedArea.value, item.value)
      setRooms(list)
    } catch (err) {
      setRoomError(friendlyError(err, '无法加载房间列表。'))
    } finally {
      setRoomLoading(false)
    }
  }

  const pickRoom = async (item: H.ChargeOption) => {
    if (!pickedArea || !pickedBuilding) return
    const nextRoom: ElecRoom = {
      xiaoqu: pickedArea.value,
      xiaoquName: pickedArea.label,
      loudong: pickedBuilding.value,
      loudongName: pickedBuilding.label,
      room: item.value,
      roomName: item.label,
    }
    await addElecMeter(nextRoom, `${pickedBuilding.label} ${item.label}`)
    await setRoom(nextRoom)
    setRoomSheetOpen(false)
    void refreshElec()
  }

  const activeMeter = elecMeters.find((m) => m.id === activeElecId) ?? elecMeters[0] ?? null
  const activeElec = (activeMeter && elecDataById[activeMeter.id]) || elec
  const roomText = activeMeter
    ? [activeMeter.xiaoquName, activeMeter.loudongName, activeMeter.roomName]
        .filter(Boolean)
        .join(' · ')
    : [room.xiaoquName, room.loudongName, room.roomName].filter(Boolean).join(' · ')

  return (
    <View style={[styles.root, !embedded && { paddingTop: insets.top + 8 }]}>
      {!embedded ? <StatusBar style={mode === 'dark' ? 'light' : 'dark'} /> : null}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: Math.max(insets.bottom, 12) + 104 },
        ]}
      >
        <LinearGradient colors={colors.hero} style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View>
              <Text style={styles.heroKicker}>常德学院 · 新中新校园一卡通</Text>
              <Text style={styles.heroTitle}>
                {hbeu ? `${hbeu.name || '同学'}（${hbeu.sno || '--'}）` : '尚未登录一卡通'}
              </Text>
            </View>
            {hbeu ? (
              <PressableScale onPress={() => void refreshAll()} style={styles.heroRefresh}>
                {refreshing || cardLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <RefreshCw size={16} color="#FFFFFF" />
                )}
              </PressableScale>
            ) : null}
          </View>

          <View style={styles.heroBalanceRow}>
            <View>
              <Text style={styles.heroBalanceLabel}>校园卡余额</Text>
              <Text style={styles.heroBalanceValue}>
                {hbeu ? (card ? `¥${card.balance.toFixed(2)}` : '--') : '未登录'}
              </Text>
            </View>
            {card?.lost ? (
              <View style={styles.lostBadge}>
                <AlertTriangle size={13} color="#FEF08A" />
                <Text style={styles.lostBadgeText}>已挂失</Text>
              </View>
            ) : null}
          </View>

          {!hbeu ? (
            <PressableScale onPress={openOneCardLogin} style={styles.heroLoginBtn}>
              <ShieldCheck size={15} color={colors.indigo} />
              <Text style={styles.heroLoginText}>登录常德学院一卡通</Text>
            </PressableScale>
          ) : (
            <View style={styles.heroQuickRow}>
              <PressableScale
                onPress={() => openOneCardPortal('/plat/', '常德学院一卡通')}
                style={styles.heroChip}
              >
                <CreditCard size={13} color="#FFFFFF" />
                <Text style={styles.heroChipText}>一卡通首页</Text>
              </PressableScale>
              <PressableScale onPress={() => void openTurnover()} style={styles.heroChip}>
                <ReceiptText size={13} color="#FFFFFF" />
                <Text style={styles.heroChipText}>消费账单</Text>
              </PressableScale>
              <PressableScale
                onPress={() => openOneCardPortal('/campus-card/?name=cardOperation', '挂失·解挂')}
                style={styles.heroChip}
              >
                <Wallet size={13} color="#FFFFFF" />
                <Text style={styles.heroChipText}>挂失·解挂</Text>
              </PressableScale>
            </View>
          )}
        </LinearGradient>

        {cardError ? (
          <View style={styles.errorBox}>
            <AlertTriangle size={14} color={colors.red} />
            <Text style={styles.errorText}>{cardError}</Text>
          </View>
        ) : null}

        <View style={styles.noticePill}>
          <Info size={14} color={colors.indigo} />
          <Text style={styles.noticeText}>
            一卡通在 App 内支持登录查询余额、消费账单与电费冷水；在线充值受微信渠道限制，充值请前往微信校园卡服务号。
          </Text>
        </View>

        <PaperSectionHeader
          title="宿舍电费与冷水"
          style={{ marginTop: 14 }}
          note={hbeu ? (elecMeters.length ? '添加表计' : '绑定房间') : undefined}
          onPress={hbeu ? () => void startPickRoom() : undefined}
        />

        <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
          {elecMeters.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.meterTabs}
            >
              {elecMeters.map((meter) => {
                const selected = meter.id === activeMeter?.id
                return (
                  <PressableScale
                    key={meter.id}
                    onPress={() => void selectElecMeter(meter.id)}
                    style={[
                      styles.meterTab,
                      selected && { backgroundColor: colors.indigo },
                    ]}
                  >
                    <Text
                      style={[
                        styles.meterTabText,
                        selected && { color: colors.onAccent },
                      ]}
                    >
                      {meter.label}
                    </Text>
                  </PressableScale>
                )
              })}
            </ScrollView>
          ) : null}

          <View style={styles.elecHeader}>
            <View style={[styles.iconBox, { backgroundColor: colors.amber + '22' }]}>
              <Zap size={20} color={colors.amber} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>
                {roomText || '宿舍电费 / 冷水余量'}
              </Text>
              <Text style={styles.cardSub}>
                {activeElec
                  ? `已用 ${activeElec.usedAmp.toFixed(1)} · 累计 ${activeElec.totalAmp.toFixed(1)}`
                  : hbeu
                    ? '绑定房间即可同屏查看余量，或直接打开官方页'
                    : '登录一卡通后可查询电费与冷水'}
              </Text>
            </View>
            {activeElec ? (
              <Text style={styles.elecValue}>{activeElec.surplus.toFixed(2)}</Text>
            ) : null}
          </View>

          {elecError ? (
            <Text style={styles.inlineError}>{elecError}</Text>
          ) : null}

          <View style={styles.btnRow}>
            <PressableScale onPress={openElecWeb} style={[styles.primaryBtn, { flex: 1 }]}>
              <Droplets size={15} color={colors.onAccent} />
              <Text style={styles.primaryBtnText}>打开电费冷水网页</Text>
              <ExternalLink size={13} color={colors.onAccent} />
            </PressableScale>
            {hbeu && (activeMeter || room.room) ? (
              <PressableScale
                onPress={() => void refreshElec()}
                disabled={elecLoading}
                style={styles.iconSquareBtn}
              >
                {elecLoading ? (
                  <ActivityIndicator size="small" color={colors.indigo} />
                ) : (
                  <RefreshCw size={16} color={colors.indigo} />
                )}
              </PressableScale>
            ) : null}
            {activeMeter ? (
              <PressableScale
                onPress={() => {
                  appAlert('移除该房间表计？', `将从本机移除「${activeMeter.label}」。`, [
                    { text: '取消', style: 'cancel' },
                    {
                      text: '移除',
                      style: 'destructive',
                      onPress: () => void removeElecMeter(activeMeter.id),
                    },
                  ])
                }}
                style={[styles.iconSquareBtn, { backgroundColor: colors.redSoft }]}
              >
                <Trash2 size={16} color={colors.red} />
              </PressableScale>
            ) : null}
          </View>
        </GlassSurface>

        {hbeu ? (
          <PressableScale
            onPress={() => {
              appAlert('退出一卡通登录？', '将清除本机保存的一卡通登录令牌，可随时重新登录。', [
                { text: '取消', style: 'cancel' },
                {
                  text: '退出登录',
                  style: 'destructive',
                  onPress: () => void logoutHbeu(),
                },
              ])
            }}
            style={styles.logoutRow}
          >
            <Text style={styles.logoutText}>切换 / 退出当前一卡通账号</Text>
          </PressableScale>
        ) : null}
      </ScrollView>

      <Sheet
        visible={turnoverOpen}
        onClose={() => setTurnoverOpen(false)}
        title="近 30 天校园卡账单"
      >
        {turnoverLoading ? (
          <View style={styles.sheetCenter}>
            <ActivityIndicator size="small" color={colors.indigo} />
            <Text style={styles.sheetMuted}>正在加载流水…</Text>
          </View>
        ) : turnoverError ? (
          <Text style={styles.inlineError}>{turnoverError}</Text>
        ) : turnoverList.length === 0 ? (
          <View style={styles.sheetCenter}>
            <Text style={styles.sheetMuted}>近 30 天暂无消费记录</Text>
          </View>
        ) : (
          <ScrollView style={{ maxHeight: 380 }}>
            {turnoverList.map((item, idx) => {
              const title = String(
                item.mercname ?? item.resume ?? item.tranname ?? item.abstracts ?? '校园卡消费',
              )
              const time = String(item.occtime ?? item.effectdateStr ?? item.jndatetime ?? '')
              return (
                <View key={idx} style={styles.billRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.billTitle} numberOfLines={1}>
                      {title}
                    </Text>
                    <Text style={styles.billTime}>{time || '--'}</Text>
                  </View>
                  <Text style={styles.billAmt}>{formatTurnoverAmount(item)}</Text>
                </View>
              )
            })}
          </ScrollView>
        )}
      </Sheet>

      <Sheet
        visible={roomSheetOpen}
        onClose={() => setRoomSheetOpen(false)}
        title={
          roomStep === 'area'
            ? '选择校区 / 区域'
            : roomStep === 'building'
              ? `选择楼栋（${pickedArea?.label ?? ''}）`
              : `选择宿舍（${pickedBuilding?.label ?? ''}）`
        }
      >
        {roomLoading ? (
          <View style={styles.sheetCenter}>
            <ActivityIndicator size="small" color={colors.indigo} />
            <Text style={styles.sheetMuted}>正在加载列表…</Text>
          </View>
        ) : roomError ? (
          <View style={{ paddingBottom: 12 }}>
            <Text style={styles.inlineError}>{roomError}</Text>
            <PressableScale
              onPress={() => {
                setRoomSheetOpen(false)
                openElecWeb()
              }}
              style={[styles.primaryBtn, { marginTop: 12 }]}
            >
              <Text style={styles.primaryBtnText}>直接打开电费冷水网页</Text>
            </PressableScale>
          </View>
        ) : (
          <ScrollView style={{ maxHeight: 360 }}>
            {(roomStep === 'area' ? areas : roomStep === 'building' ? buildings : rooms).map(
              (item) => (
                <PressableScale
                  key={item.value}
                  onPress={() => {
                    if (roomStep === 'area') void pickArea(item)
                    else if (roomStep === 'building') void pickBuilding(item)
                    else void pickRoom(item)
                  }}
                  style={styles.optionRow}
                >
                  <Building2 size={15} color={colors.indigo} />
                  <Text style={styles.optionText}>{item.label}</Text>
                  <ChevronRight size={15} color={colors.subtle} />
                </PressableScale>
              ),
            )}
          </ScrollView>
        )}
      </Sheet>
    </View>
  )
}

export default UtilityScreen

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    scroll: { paddingHorizontal: 16, paddingTop: 12 },
    heroCard: {
      borderRadius: 22,
      padding: 18,
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    heroKicker: {
      color: 'rgba(255,255,255,0.78)',
      fontSize: 11,
      fontWeight: '600',
    },
    heroTitle: {
      marginTop: 3,
      color: '#FFFFFF',
      fontSize: 16,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '700',
    },
    heroRefresh: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: 'rgba(255,255,255,0.16)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroBalanceRow: {
      marginTop: 16,
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
    },
    heroBalanceLabel: {
      color: 'rgba(255,255,255,0.76)',
      fontSize: 11,
    },
    heroBalanceValue: {
      marginTop: 2,
      color: '#FFFFFF',
      fontSize: 30,
      fontWeight: '800',
    },
    lostBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: 'rgba(185,28,28,0.45)',
    },
    lostBadgeText: {
      color: '#FEF08A',
      fontSize: 11,
      fontWeight: '700',
    },
    heroLoginBtn: {
      marginTop: 16,
      height: 42,
      borderRadius: 12,
      backgroundColor: '#FFFFFF',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    heroLoginText: {
      color: colors.indigo,
      fontSize: 13,
      fontWeight: '700',
    },
    heroQuickRow: {
      marginTop: 16,
      flexDirection: 'row',
      gap: 8,
    },
    heroChip: {
      flex: 1,
      height: 36,
      borderRadius: 11,
      backgroundColor: 'rgba(255,255,255,0.16)',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },
    heroChipText: {
      color: '#FFFFFF',
      fontSize: 11.5,
      fontWeight: '600',
    },
    errorBox: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      padding: 11,
      borderRadius: 13,
      backgroundColor: colors.redSoft,
    },
    errorText: {
      flex: 1,
      color: colors.red,
      fontSize: 11.5,
      lineHeight: 17,
    },
    noticePill: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      padding: 11,
      borderRadius: 13,
      backgroundColor: colors.indigoSoft,
    },
    noticeText: {
      flex: 1,
      color: colors.indigo,
      fontSize: 11,
      lineHeight: 16.5,
    },
    actionChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: colors.indigoSoft,
    },
    actionChipText: {
      color: colors.indigo,
      fontSize: 11,
      fontWeight: '700',
    },
    card: {
      borderRadius: 20,
      marginBottom: 12,
    },
    cardInner: {
      padding: 16,
    },
    meterTabs: {
      gap: 8,
      paddingBottom: 12,
    },
    meterTab: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
    },
    meterTabText: {
      color: colors.text,
      fontSize: 11.5,
      fontWeight: '600',
    },
    elecHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    iconBox: {
      width: 42,
      height: 42,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: {
      color: colors.text,
      fontSize: 14.5,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '700',
    },
    cardSub: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 11,
      fontFamily: PAPER_BODY_FONT,
    },
    elecValue: {
      color: colors.indigo,
      fontSize: 22,
      fontWeight: '800',
    },
    inlineError: {
      marginTop: 10,
      color: colors.red,
      fontSize: 11.5,
      lineHeight: 17,
    },
    btnRow: {
      marginTop: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
    },
    primaryBtn: {
      height: 43,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: colors.indigo,
    },
    primaryBtnText: {
      color: colors.onAccent,
      fontSize: 12.5,
      fontWeight: '700',
    },
    iconSquareBtn: {
      width: 43,
      height: 43,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    logoutRow: {
      marginTop: 6,
      alignItems: 'center',
      paddingVertical: 10,
    },
    logoutText: {
      color: colors.subtle,
      fontSize: 11.5,
    },
    sheetCenter: {
      paddingVertical: 28,
      alignItems: 'center',
      gap: 8,
    },
    sheetMuted: {
      color: colors.muted,
      fontSize: 12,
    },
    billRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 11,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    billTitle: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
    },
    billTime: {
      marginTop: 2,
      color: colors.subtle,
      fontSize: 10.5,
    },
    billAmt: {
      color: colors.indigo,
      fontSize: 14,
      fontWeight: '700',
    },
    optionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 13,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    optionText: {
      flex: 1,
      color: colors.text,
      fontSize: 13.5,
      fontWeight: '600',
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

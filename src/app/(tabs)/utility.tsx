import { useCallback, useEffect, useMemo, useState } from 'react'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { LinearGradient } from 'expo-linear-gradient'
import {
  AlertTriangle,
  Building2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Droplets,
  ExternalLink,
  History,
  Info,
  Lock,
  QrCode,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wallet,
  Zap,
} from 'lucide-react-native'
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from '../../components/AppDialog'
import {
  CardChangePwdSheet,
  CardLossSheet,
  ChargeOrdersSheet,
  PayCodeSheet,
} from '../../components/CardNativeSheets'
import { HotWaterPanel } from '../../components/HotWaterPanel'
import { GlassSurface, PaperSectionHeader } from '../../components/PaperUI'
import { PressableScale } from '../../components/PressableScale'
import { showToast } from '../../components/Toast'
import { Sheet } from '../../components/ui'
import * as H from '../../services/hbeu'
import { useTheme } from '../../state/ThemeProvider'
import { useUtility, type ElecRoom } from '../../state/UtilityProvider'
import type { ThemeColors } from '../../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../../theme/paper'
import { friendlyError } from '../../utils/errors'

const RECHARGE_PRESETS = [10, 20, 30, 50, 100]

function openWeb(url: string, title: string, extra?: Record<string, string>) {
  router.push({ pathname: '/webview', params: { url, title, ...extra } })
}

function parseTurnoverYuan(item: Record<string, unknown>): number | null {
  const hasTranamt = item.tranamt !== undefined && item.tranamt !== null && item.tranamt !== ''
  const raw = hasTranamt
    ? item.tranamt
    : (item.amount ?? item.money ?? item.transAmt ?? item.txamt)
  const num = Number(raw)
  if (!Number.isFinite(num)) return null
  const absYuan = hasTranamt
    ? Math.abs(num) / 100
    : Math.abs(num) >= 100 && Number.isInteger(num)
      ? Math.abs(num) / 100
      : Math.abs(num)

  // 新中新账单接口 tranamt 恒为正数（单位：分），收支方向由 typeFrom 决定：'1' 为收入/充值，'2' 为支出
  const typeFrom = item.typeFrom ?? item.type_from
  if (typeFrom !== undefined && typeFrom !== null && String(typeFrom).trim() !== '') {
    const isIncome = String(typeFrom).trim() === '1'
    return isIncome ? absYuan : -absYuan
  }
  if (num < 0) return -absYuan
  const desc = String(item.resume ?? item.tranname ?? item.mercname ?? '')
  const looksIncome = /充值|退款|补贴|补助|转入|冲正|圈存/.test(desc) && !/代扣|缴费|消费/.test(desc)
  return looksIncome ? absYuan : -absYuan
}

function formatTurnoverAmount(item: Record<string, unknown>): string {
  const yuan = parseTurnoverYuan(item)
  if (yuan === null) return '--'
  return `${yuan > 0 ? '+' : yuan < 0 ? '-' : ''}¥${Math.abs(yuan).toFixed(2)}`
}

function getMonthRange(offset: number): { label: string; timeFrom: string; timeTo: string } {
  const now = new Date()
  const target = new Date(now.getFullYear(), now.getMonth() + offset, 1)
  const y = target.getFullYear()
  const m = target.getMonth()
  const lastDay = new Date(y, m + 1, 0).getDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    label: `${y}年${m + 1}月`,
    timeFrom: `${y}-${pad(m + 1)}-01`,
    timeTo: `${y}-${pad(m + 1)}-${pad(lastDay)}`,
  }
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

  const params = useLocalSearchParams<{ action?: string }>()
  const [refreshing, setRefreshing] = useState(false)
  const [payCodeOpen, setPayCodeOpen] = useState(false)
  const [lossSheetOpen, setLossSheetOpen] = useState(false)
  const [ordersSheetOpen, setOrdersSheetOpen] = useState(false)
  const [changePwdOpen, setChangePwdOpen] = useState(false)

  const [turnoverOpen, setTurnoverOpen] = useState(false)
  const [turnoverLoading, setTurnoverLoading] = useState(false)
  const [turnoverList, setTurnoverList] = useState<Record<string, unknown>[]>([])
  const [turnoverError, setTurnoverError] = useState<string | null>(null)
  const [billMonthOffset, setBillMonthOffset] = useState(0)
  const [billFilter, setBillFilter] = useState<'all' | 'expense' | 'income'>('all')

  const [roomSheetOpen, setRoomSheetOpen] = useState(false)
  const [roomLoading, setRoomLoading] = useState(false)
  const [roomError, setRoomError] = useState<string | null>(null)
  const [feeItems, setFeeItems] = useState<H.ChargeFeeItem[]>([])
  const [pickedFeeItem, setPickedFeeItem] = useState<H.ChargeFeeItem | null>(null)
  const [levelMetas, setLevelMetas] = useState<H.ChargeLevelMeta[]>([])
  const [currentLevel, setCurrentLevel] = useState(0)
  const [levelOptions, setLevelOptions] = useState<H.ChargeOption[]>([])
  const [pickedParams, setPickedParams] = useState<Record<string, string>>({})
  const [pickedTrail, setPickedTrail] = useState<{ code: string; label: string; value: string }[]>([])

  const [rechargeOpen, setRechargeOpen] = useState(false)
  const [rechargeStep, setRechargeStep] = useState<'amount' | 'method' | 'password'>('amount')
  const [rechargeAmount, setRechargeAmount] = useState('20')
  const [rechargeLoading, setRechargeLoading] = useState(false)
  const [rechargeError, setRechargeError] = useState<string | null>(null)
  const [rechargeOrderId, setRechargeOrderId] = useState('')
  const [payMethods, setPayMethods] = useState<H.ChargePayMethod[]>([])
  const [selectedPayMethod, setSelectedPayMethod] = useState<H.ChargePayMethod | null>(null)
  const [cardPayPrep, setCardPayPrep] = useState<H.ChargeCardPayPrep | null>(null)
  const [cardPassword, setCardPassword] = useState('')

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

  const activeMeter = elecMeters.find((m) => m.id === activeElecId) ?? elecMeters[0] ?? null
  const activeElec = (activeMeter && elecDataById[activeMeter.id]) || elec
  const roomText = activeMeter
    ? [activeMeter.feeItemName, activeMeter.xiaoquName, activeMeter.loudongName, activeMeter.roomName]
        .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
        .join(' · ')
    : [room.feeItemName, room.xiaoquName, room.loudongName, room.roomName]
        .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
        .join(' · ')

  const openElecWeb = () => {
    const meter = activeMeter
    const targetUrl = H.getChargePayPageUrl(meter?.feeItemId, hbeu?.access_token)
    const extra: Record<string, string> = {}
    if (meter?.queryParams && Object.keys(meter.queryParams).length > 0) {
      extra.chargePrefill = JSON.stringify({
        feeItemId: meter.feeItemId || '',
        queryLevel: meter.queryLevel || Object.keys(meter.queryParams).length,
        params: meter.queryParams,
        trail: meter.roomTrail ?? [],
      })
    }
    openWeb(targetUrl, meter?.feeItemName || '电费冷水', extra)
  }

  const openRechargeSheet = () => {
    if (!hbeu) {
      openOneCardLogin()
      return
    }
    if (!activeMeter) {
      void startPickRoom()
      return
    }
    setRechargeOpen(true)
    setRechargeStep('amount')
    setRechargeError(null)
    setRechargeOrderId('')
    setPayMethods([])
    setSelectedPayMethod(null)
    setCardPayPrep(null)
    setCardPassword('')
  }

  const createRechargeOrderStep = async () => {
    if (!hbeu || !activeMeter) return
    const amt = Number.parseFloat(rechargeAmount.trim())
    if (!Number.isFinite(amt) || amt <= 0) {
      setRechargeError('请输入正确的充值金额（例如 20 或 50）。')
      return
    }
    setRechargeLoading(true)
    setRechargeError(null)
    try {
      const feeItemId = activeMeter.feeItemId || (await H.resolveChargeFeeItemId(hbeu))
      // 确保拿到最新的房间 third_party 数据
      let rawData = activeElec?.rawData
      if (!rawData) {
        const latest = await H.queryElectricity(hbeu, {
          xiaoqu: activeMeter.xiaoqu,
          loudong: activeMeter.loudong,
          room: activeMeter.room,
          feeItemId,
          queryParams: activeMeter.queryParams,
          queryLevel: activeMeter.queryLevel,
        })
        rawData = latest.rawData
      }
      await H.cancelPendingChargeOrders(hbeu)
      const { orderid } = await H.createChargeOrder(hbeu, {
        feeItemId,
        amountYuan: amt,
        roomSummary: roomText,
        rawData,
      })
      const { payList } = await H.fetchChargePayInfo(hbeu, orderid)
      if (!payList.length) {
        throw new Error('未获取到可用的支付方式，请尝试使用网页缴费。')
      }
      setRechargeOrderId(orderid)
      setPayMethods(payList)
      setRechargeStep('method')
    } catch (err) {
      setRechargeError(friendlyError(err, '创建充值订单失败，请稍后重试。'))
    } finally {
      setRechargeLoading(false)
    }
  }

  const executePaySubmission = async (
    method: H.ChargePayMethod,
    prep: H.ChargeCardPayPrep | null,
    rawPassword?: string,
  ) => {
    if (!hbeu || !rechargeOrderId) return
    setRechargeLoading(true)
    setRechargeError(null)
    try {
      const res = await H.submitChargePay(hbeu, {
        orderid: rechargeOrderId,
        paytype: method.code,
        paytypeid: method.payid,
        accountno: prep?.accountno,
        ccctype: prep?.ccctype,
        rawPassword,
        passwordUuid: prep?.uuid,
        passwordKeys: prep?.keys,
      })
      if (res.done) {
        setRechargeOpen(false)
        showToast('水电充值成功！正在刷新余额…')
        setTimeout(() => {
          void refreshAll()
        }, 900)
        return
      }
      if (res.webUrl) {
        setRechargeOpen(false)
        if (/^(alipays|weixin|upwrp):/i.test(res.webUrl)) {
          await Linking.openURL(res.webUrl)
        } else {
          openWeb(res.webUrl, `${method.name} · 水电充值`, { autoPay: '1' })
        }
        return
      }
      if (res.payHtml) {
        setRechargeOpen(false)
        router.push({
          pathname: '/webview',
          params: {
            html: res.payHtml,
            baseUrl: H.HBEU_BASE,
            title: `${method.name} · 水电充值`,
            autoPay: '1',
          },
        })
        return
      }
      setRechargeError(res.message || '未收到支付结果，请刷新余额确认。')
    } catch (err) {
      setRechargeError(friendlyError(err, '支付提交失败，请检查余额或密码后重试。'))
    } finally {
      setRechargeLoading(false)
    }
  }

  const pickPayMethod = async (method: H.ChargePayMethod) => {
    if (!hbeu || !rechargeOrderId) return
    setSelectedPayMethod(method)
    setRechargeError(null)
    const isCardOrAccount =
      method.code === 'CARD' ||
      method.code === 'CARDTSM' ||
      method.code === 'ACCOUNT' ||
      method.code === 'ACCOUNTTSM'
    if (isCardOrAccount) {
      setRechargeLoading(true)
      try {
        const prep = await H.prepareChargeCardPay(hbeu, {
          orderid: rechargeOrderId,
          paytype: method.code,
          paytypeid: method.payid,
        })
        setCardPayPrep(prep)
        if (method.nopassword === 1) {
          await executePaySubmission(method, prep)
        } else {
          setCardPassword('')
          setRechargeStep('password')
        }
      } catch (err) {
        setRechargeError(friendlyError(err, '获取一卡通支付信息失败，请重试。'))
      } finally {
        setRechargeLoading(false)
      }
      return
    }
    await executePaySubmission(method, null)
  }

  const loadTurnoverForMonth = useCallback(
    async (offset: number) => {
      if (!hbeu) return
      setTurnoverLoading(true)
      setTurnoverError(null)
      try {
        const range = getMonthRange(offset)
        const res = await H.fetchHbeuTurnover(hbeu, 1, 80, {
          timeFrom: range.timeFrom,
          timeTo: range.timeTo,
        })
        setTurnoverList(res.list)
      } catch (err) {
        setTurnoverError(friendlyError(err, '暂时无法加载账单，请稍后重试。'))
      } finally {
        setTurnoverLoading(false)
      }
    },
    [hbeu],
  )

  const openTurnover = useCallback(async () => {
    if (!hbeu) {
      openOneCardLogin()
      return
    }
    setBillMonthOffset(0)
    setBillFilter('all')
    setTurnoverOpen(true)
    await loadTurnoverForMonth(0)
  }, [hbeu, loadTurnoverForMonth])

  const changeBillMonth = (delta: number) => {
    const next = Math.min(0, billMonthOffset + delta)
    if (next === billMonthOffset) return
    setBillMonthOffset(next)
    void loadTurnoverForMonth(next)
  }

  const billMonthInfo = useMemo(() => getMonthRange(billMonthOffset), [billMonthOffset])
  const billStats = useMemo(() => {
    let expense = 0
    let income = 0
    const filtered: Record<string, unknown>[] = []
    for (const item of turnoverList) {
      const yuan = parseTurnoverYuan(item)
      if (yuan !== null) {
        if (yuan < 0) expense += Math.abs(yuan)
        else if (yuan > 0) income += yuan
      }
      if (billFilter === 'expense' && (yuan === null || yuan >= 0)) continue
      if (billFilter === 'income' && (yuan === null || yuan <= 0)) continue
      filtered.push(item)
    }
    return { expense, income, filtered }
  }, [billFilter, turnoverList])

  useEffect(() => {
    const action = params.action
    if (!action || !hbeu) return
    const timer = setTimeout(() => {
      if (action === 'paycode') setPayCodeOpen(true)
      else if (action === 'bill') void openTurnover()
      else if (action === 'loss') setLossSheetOpen(true)
      else if (action === 'orders') setOrdersSheetOpen(true)
      else if (action === 'changepwd') setChangePwdOpen(true)
    }, 120)
    return () => clearTimeout(timer)
  }, [hbeu, openTurnover, params.action])

  const loadSelectLevel = async (
    feeItem: H.ChargeFeeItem,
    level: number,
    params: Record<string, string>,
    trail: { code: string; label: string; value: string }[],
  ) => {
    if (!hbeu) return
    setRoomLoading(true)
    setRoomError(null)
    try {
      const res = await H.fetchChargeSelectLevel(hbeu, {
        feeItemId: feeItem.feeitemid,
        level,
        params,
      })
      if (res.levels.length > 0) setLevelMetas(res.levels)
      if (!res.options.length) {
        if (trail.length > 0) {
          await finalizePickedRoom(feeItem, params, trail, level)
          return
        }
        setRoomError('暂未拉取到宿舍列表，请点击下方“打开电费冷水网页”直接查询。')
        setLevelOptions([])
        return
      }
      setCurrentLevel(level)
      setLevelOptions(res.options)
    } catch (err) {
      setRoomError(friendlyError(err, '无法加载宿舍列表，请改用官方电费冷水网页查询。'))
    } finally {
      setRoomLoading(false)
    }
  }

  const finalizePickedRoom = async (
    feeItem: H.ChargeFeeItem,
    params: Record<string, string>,
    trail: { code: string; label: string; value: string }[],
    queryLevel: number,
  ) => {
    const first = trail[0]
    const last = trail[trail.length - 1]
    const middle = trail.length >= 3 ? trail.slice(1, -1) : trail.length === 2 ? [trail[0]] : []
    const loudongLabel = middle.map((t) => t.label).join(' ') || first?.label || ''
    const loudongVal = middle[middle.length - 1]?.value || first?.value || '0'
    const nextRoom: ElecRoom = {
      xiaoqu: first?.value || '0',
      xiaoquName: first?.label || feeItem.name,
      loudong: loudongVal,
      loudongName: loudongLabel,
      room: last?.value || '0',
      roomName: last?.label || '',
      feeItemId: feeItem.feeitemid,
      feeItemName: feeItem.name,
      queryParams: params,
      queryLevel,
      roomTrail: trail,
    }
    const shortLabel = `${feeItem.name.length <= 4 ? `${feeItem.name}·` : ''}${last?.label || loudongLabel || '宿舍'}`
    if (hbeu) {
      void H.bindChargeScene(hbeu, feeItem.feeitemid, trail)
    }
    await addElecMeter(nextRoom, shortLabel)
    await setRoom(nextRoom)
    setRoomSheetOpen(false)
    void refreshElec()
  }

  const startPickRoom = async () => {
    if (!hbeu) {
      openOneCardLogin()
      return
    }
    setRoomSheetOpen(true)
    setRoomError(null)
    setRoomLoading(true)
    setFeeItems([])
    setPickedFeeItem(null)
    setLevelMetas([])
    setCurrentLevel(0)
    setLevelOptions([])
    setPickedParams({})
    setPickedTrail([])
    try {
      const items = await H.fetchChargeFeeItems(hbeu)
      if (!items.length) {
        setRoomError('未能自动识别常德学院「电费冷水」项目，请点击下方“打开电费冷水网页”直接查询。')
        return
      }
      setFeeItems(items)
      if (items.length === 1) {
        setPickedFeeItem(items[0])
        await loadSelectLevel(items[0], 0, {}, [])
      }
    } catch (err) {
      setRoomError(friendlyError(err, '无法加载缴费项目，请改用官方一卡通电费冷水页查询。'))
    } finally {
      setRoomLoading(false)
    }
  }

  const pickFeeItem = async (item: H.ChargeFeeItem) => {
    setPickedFeeItem(item)
    setPickedParams({})
    setPickedTrail([])
    await loadSelectLevel(item, 0, {}, [])
  }

  const pickLevelOption = async (opt: H.ChargeOption) => {
    if (!pickedFeeItem) return
    const meta =
      levelMetas.find((m) => m.level === currentLevel + 1) ??
      levelMetas[currentLevel] ?? {
        level: currentLevel + 1,
        code: currentLevel === 0 ? 'xiaoqu_id' : currentLevel === 1 ? 'loudong_id' : 'room_id',
        name: '房间',
      }
    const nextParams = { ...pickedParams, [meta.code]: opt.value }
    const nextTrail = [...pickedTrail, { code: meta.code, label: opt.label, value: opt.value }]
    setPickedParams(nextParams)
    setPickedTrail(nextTrail)

    const maxLevel = levelMetas.length > 0 ? levelMetas[levelMetas.length - 1].level : 3
    if (meta.level >= maxLevel) {
      await finalizePickedRoom(pickedFeeItem, nextParams, nextTrail, meta.level)
    } else {
      await loadSelectLevel(pickedFeeItem, meta.level, nextParams, nextTrail)
    }
  }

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
                onPress={() => setPayCodeOpen(true)}
                style={styles.heroChip}
              >
                <QrCode size={13} color="#FFFFFF" />
                <Text style={styles.heroChipText}>付款码</Text>
              </PressableScale>
              <PressableScale onPress={() => void openTurnover()} style={styles.heroChip}>
                <ReceiptText size={13} color="#FFFFFF" />
                <Text style={styles.heroChipText}>账单统计</Text>
              </PressableScale>
              <PressableScale
                onPress={() => setLossSheetOpen(true)}
                style={styles.heroChip}
              >
                <Wallet size={13} color="#FFFFFF" />
                <Text style={styles.heroChipText}>
                  {card?.lost ? '立即解挂' : '挂失·解挂'}
                </Text>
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
            付款码、月度账单统计、校园卡挂失/解挂及宿舍水电缴费均已在 App 内原生完成；一卡通卡片充值受微信渠道限制仍需在微信校园卡服务号操作。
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
                  ? activeElec.usedAmp > 0 || activeElec.totalAmp > 0
                    ? `已用 ${activeElec.usedAmp.toFixed(1)} · 累计 ${activeElec.totalAmp.toFixed(1)}`
                    : activeElec.tipInfo || '已同步最新水电表余额'
                  : hbeu
                    ? '绑定宿舍房间后可在此直接刷新余额'
                    : '登录一卡通后可查询电费与冷水'}
              </Text>
            </View>
            {activeElec ? (
              <Text style={styles.elecValue}>
                {activeElec.surplus.toFixed(2)}
                {activeElec.unit ? ` ${activeElec.unit}` : ''}
              </Text>
            ) : null}
          </View>

          {activeElec?.showData && Object.keys(activeElec.showData).length > 0 ? (
            <View style={styles.showDataBox}>
              {Object.entries(activeElec.showData).map(([k, v], idx, arr) => (
                <View
                  key={k}
                  style={[
                    styles.showDataRow,
                    idx === arr.length - 1 && { borderBottomWidth: 0 },
                  ]}
                >
                  <Text style={styles.showDataKey}>{k}</Text>
                  <Text style={styles.showDataVal}>{v}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {elecError ? (
            <Text style={styles.inlineError}>{elecError}</Text>
          ) : null}

          <View style={styles.btnRow}>
            {hbeu && !activeMeter ? (
              <PressableScale
                onPress={() => void startPickRoom()}
                style={[styles.primaryBtn, { flex: 1 }]}
              >
                <Building2 size={15} color={colors.onAccent} />
                <Text style={styles.primaryBtnText}>绑定宿舍查余额</Text>
              </PressableScale>
            ) : hbeu && activeMeter ? (
              <PressableScale
                onPress={openRechargeSheet}
                style={[styles.primaryBtn, { flex: 1 }]}
              >
                <Zap size={15} color={colors.onAccent} />
                <Text style={styles.primaryBtnText}>立即充值</Text>
              </PressableScale>
            ) : (
              <PressableScale onPress={openElecWeb} style={[styles.primaryBtn, { flex: 1 }]}>
                <Droplets size={15} color={colors.onAccent} />
                <Text style={styles.primaryBtnText}>打开电费冷水网页</Text>
                <ExternalLink size={13} color={colors.onAccent} />
              </PressableScale>
            )}
            {hbeu ? (
              <PressableScale
                onPress={() => setOrdersSheetOpen(true)}
                style={styles.iconSquareBtn}
                accessibilityLabel="水电缴费记录"
              >
                <History size={16} color={colors.indigo} />
              </PressableScale>
            ) : null}
            {hbeu ? (
              <PressableScale
                onPress={openElecWeb}
                style={styles.iconSquareBtn}
                accessibilityLabel="打开预填网页缴费"
              >
                <ExternalLink size={16} color={colors.indigo} />
              </PressableScale>
            ) : null}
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

        <HotWaterPanel embedded />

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
        visible={rechargeOpen}
        onClose={() => setRechargeOpen(false)}
        title={
          rechargeStep === 'amount'
            ? '宿舍水电充值'
            : rechargeStep === 'method'
              ? '选择支付方式'
              : '输入一卡通支付密码'
        }
        subtitle={roomText || undefined}
      >
        <View style={{ paddingBottom: 14 }}>
          {rechargeStep === 'amount' ? (
            <>
              <Text style={styles.sheetSectionLabel}>选择充值金额（元）</Text>
              <View style={styles.presetGrid}>
                {RECHARGE_PRESETS.map((amt) => {
                  const selected = Number(rechargeAmount) === amt
                  return (
                    <PressableScale
                      key={amt}
                      onPress={() => {
                        setRechargeAmount(String(amt))
                        setRechargeError(null)
                      }}
                      style={[
                        styles.presetChip,
                        selected && { backgroundColor: colors.indigo },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          selected && { color: colors.onAccent },
                        ]}
                      >
                        ¥{amt}
                      </Text>
                    </PressableScale>
                  )
                })}
              </View>
              <Text style={styles.sheetSectionLabel}>或输入自定义金额</Text>
              <TextInput
                value={rechargeAmount}
                onChangeText={(text) => {
                  setRechargeAmount(text.replace(/[^0-9.]/g, ''))
                  setRechargeError(null)
                }}
                keyboardType="decimal-pad"
                placeholder="例如 20"
                placeholderTextColor={colors.subtle}
                style={styles.rechargeInput}
              />
              {rechargeError ? <Text style={styles.inlineError}>{rechargeError}</Text> : null}
              <PressableScale
                onPress={() => void createRechargeOrderStep()}
                disabled={rechargeLoading}
                style={[styles.primaryBtn, { marginTop: 14 }, rechargeLoading && { opacity: 0.6 }]}
              >
                {rechargeLoading ? (
                  <ActivityIndicator size="small" color={colors.onAccent} />
                ) : (
                  <Zap size={15} color={colors.onAccent} />
                )}
                <Text style={styles.primaryBtnText}>
                  {rechargeLoading ? '正在创建订单…' : `确认金额 ¥${rechargeAmount || '0'}`}
                </Text>
              </PressableScale>
            </>
          ) : rechargeStep === 'method' ? (
            <>
              <Text style={styles.sheetSectionLabel}>
                充值金额：¥{Number(rechargeAmount || 0).toFixed(2)}（订单号 {rechargeOrderId}）
              </Text>
              {rechargeLoading ? (
                <View style={styles.sheetCenter}>
                  <ActivityIndicator size="small" color={colors.indigo} />
                  <Text style={styles.sheetMuted}>正在发起支付…</Text>
                </View>
              ) : (
                payMethods.map((method) => (
                  <PressableScale
                    key={`${method.payid}-${method.code}`}
                    onPress={() => void pickPayMethod(method)}
                    style={styles.optionRow}
                  >
                    <CreditCard size={16} color={colors.indigo} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.optionText}>{method.name}</Text>
                      {method.nopassword === 1 ? (
                        <Text style={styles.billTime}>支持免密直接扣款</Text>
                      ) : null}
                    </View>
                    <ChevronRight size={15} color={colors.subtle} />
                  </PressableScale>
                ))
              )}
              {rechargeError ? <Text style={styles.inlineError}>{rechargeError}</Text> : null}
              <PressableScale
                onPress={() => {
                  setRechargeOpen(false)
                  openElecWeb()
                }}
                style={[styles.logoutRow, { marginTop: 8 }]}
              >
                <Text style={styles.logoutText}>改用已预填寝室的网页端支付 →</Text>
              </PressableScale>
            </>
          ) : (
            <>
              <Text style={styles.sheetSectionLabel}>
                {selectedPayMethod?.name || '一卡通'}扣款 ¥{Number(rechargeAmount || 0).toFixed(2)}
                {cardPayPrep?.balance != null ? ` · 当前余额 ¥${cardPayPrep.balance.toFixed(2)}` : ''}
              </Text>
              <TextInput
                value={cardPassword}
                onChangeText={(text) => {
                  setCardPassword(text.replace(/\D/g, '').slice(0, 6))
                  setRechargeError(null)
                }}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                placeholder="请输入 6 位校园卡查询/消费密码"
                placeholderTextColor={colors.subtle}
                style={styles.rechargeInput}
                autoFocus
              />
              {rechargeError ? <Text style={styles.inlineError}>{rechargeError}</Text> : null}
              <PressableScale
                onPress={() => {
                  if (cardPassword.length < 6) {
                    setRechargeError('请输入完整的 6 位密码。')
                    return
                  }
                  if (selectedPayMethod) {
                    void executePaySubmission(selectedPayMethod, cardPayPrep, cardPassword)
                  }
                }}
                disabled={rechargeLoading}
                style={[styles.primaryBtn, { marginTop: 14 }, rechargeLoading && { opacity: 0.6 }]}
              >
                {rechargeLoading ? (
                  <ActivityIndicator size="small" color={colors.onAccent} />
                ) : (
                  <Lock size={15} color={colors.onAccent} />
                )}
                <Text style={styles.primaryBtnText}>
                  {rechargeLoading ? '正在扣款…' : '确认支付'}
                </Text>
              </PressableScale>
            </>
          )}
        </View>
      </Sheet>

      <Sheet
        visible={turnoverOpen}
        onClose={() => setTurnoverOpen(false)}
        title="校园卡账单与统计"
      >
        <View style={styles.billMonthRow}>
          <PressableScale
            onPress={() => changeBillMonth(-1)}
            style={styles.monthArrowBtn}
            accessibilityLabel="上一个月"
          >
            <ChevronLeft size={16} color={colors.indigo} />
          </PressableScale>
          <Text style={styles.billMonthLabel}>{billMonthInfo.label}</Text>
          <PressableScale
            onPress={() => changeBillMonth(1)}
            disabled={billMonthOffset >= 0}
            style={[
              styles.monthArrowBtn,
              billMonthOffset >= 0 && { opacity: 0.35 },
            ]}
            accessibilityLabel="下一个月"
          >
            <ChevronRight size={16} color={colors.indigo} />
          </PressableScale>
        </View>

        <View style={styles.billSummaryStrip}>
          <View style={styles.billStatItem}>
            <Text style={styles.billStatLabel}>本月支出</Text>
            <Text style={[styles.billStatVal, { color: colors.red }]}>
              ¥{billStats.expense.toFixed(2)}
            </Text>
          </View>
          <View style={styles.billStatDivider} />
          <View style={styles.billStatItem}>
            <Text style={styles.billStatLabel}>收入 / 充值</Text>
            <Text style={[styles.billStatVal, { color: colors.green }]}>
              ¥{billStats.income.toFixed(2)}
            </Text>
          </View>
          <View style={styles.billStatDivider} />
          <View style={styles.billStatItem}>
            <Text style={styles.billStatLabel}>账单笔数</Text>
            <Text style={styles.billStatVal}>{turnoverList.length}</Text>
          </View>
        </View>

        <View style={styles.billFilterRow}>
          {(
            [
              { key: 'all', label: '全部' },
              { key: 'expense', label: '仅支出' },
              { key: 'income', label: '仅收入' },
            ] as const
          ).map((f) => {
            const active = billFilter === f.key
            return (
              <PressableScale
                key={f.key}
                onPress={() => setBillFilter(f.key)}
                style={[
                  styles.billFilterChip,
                  active && { backgroundColor: colors.indigo },
                ]}
              >
                <Text
                  style={[
                    styles.billFilterText,
                    active && { color: colors.onAccent },
                  ]}
                >
                  {f.label}
                </Text>
              </PressableScale>
            )
          })}
        </View>

        {turnoverLoading ? (
          <View style={styles.sheetCenter}>
            <ActivityIndicator size="small" color={colors.indigo} />
            <Text style={styles.sheetMuted}>正在加载本月流水…</Text>
          </View>
        ) : turnoverError ? (
          <Text style={styles.inlineError}>{turnoverError}</Text>
        ) : billStats.filtered.length === 0 ? (
          <View style={styles.sheetCenter}>
            <Text style={styles.sheetMuted}>本月暂无符合条件的账单记录</Text>
          </View>
        ) : (
          <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
            {billStats.filtered.map((item, idx) => {
              const title = String(
                item.mercname ?? item.resume ?? item.tranname ?? item.abstracts ?? '校园卡消费',
              )
              const time = String(item.occtime ?? item.effectdateStr ?? item.jndatetime ?? '')
              const yuan = parseTurnoverYuan(item)
              return (
                <View key={idx} style={styles.billRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.billTitle} numberOfLines={1}>
                      {title}
                    </Text>
                    <Text style={styles.billTime}>{time || '--'}</Text>
                  </View>
                  <Text
                    style={[
                      styles.billAmt,
                      yuan !== null && yuan > 0 && { color: colors.green },
                    ]}
                  >
                    {formatTurnoverAmount(item)}
                  </Text>
                </View>
              )
            })}
          </ScrollView>
        )}
      </Sheet>

      <PayCodeSheet
        open={payCodeOpen}
        onClose={() => setPayCodeOpen(false)}
        session={hbeu}
        fallbackAccount={card?.account}
      />

      <CardLossSheet
        open={lossSheetOpen}
        onClose={() => setLossSheetOpen(false)}
        session={hbeu}
        account={card?.account || ''}
        balance={card?.balance}
        lost={Boolean(card?.lost)}
        onSuccess={refreshCard}
      />

      <ChargeOrdersSheet
        open={ordersSheetOpen}
        onClose={() => setOrdersSheetOpen(false)}
        session={hbeu}
      />

      <CardChangePwdSheet
        open={changePwdOpen}
        onClose={() => setChangePwdOpen(false)}
        session={hbeu}
        account={card?.account || ''}
      />

      <Sheet
        visible={roomSheetOpen}
        onClose={() => setRoomSheetOpen(false)}
        title={
          !pickedFeeItem
            ? '选择缴费项目'
            : `选择${levelMetas.find((m) => m.level === currentLevel + 1)?.name ?? levelMetas[currentLevel]?.name ?? '宿舍'}${pickedTrail.length ? `（${pickedTrail[pickedTrail.length - 1].label}）` : ''}`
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
        ) : !pickedFeeItem ? (
          <ScrollView style={{ maxHeight: 360 }}>
            {feeItems.map((item) => (
              <PressableScale
                key={item.feeitemid}
                onPress={() => void pickFeeItem(item)}
                style={styles.optionRow}
              >
                <Zap size={15} color={colors.indigo} />
                <Text style={styles.optionText}>{item.name}</Text>
                <ChevronRight size={15} color={colors.subtle} />
              </PressableScale>
            ))}
          </ScrollView>
        ) : (
          <ScrollView style={{ maxHeight: 360 }}>
            {levelOptions.map((item) => (
              <PressableScale
                key={item.value}
                onPress={() => void pickLevelOption(item)}
                style={styles.optionRow}
              >
                <Building2 size={15} color={colors.indigo} />
                <Text style={styles.optionText}>{item.label}</Text>
                <ChevronRight size={15} color={colors.subtle} />
              </PressableScale>
            ))}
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
    showDataBox: {
      marginTop: 12,
      paddingHorizontal: 13,
      paddingVertical: 4,
      borderRadius: 16,
      backgroundColor: colors.surfaceAlt,
    },
    showDataRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    showDataKey: {
      color: colors.muted,
      fontSize: 12,
    },
    showDataVal: {
      color: colors.text,
      fontSize: 12.5,
      fontWeight: '700',
      flexShrink: 1,
      textAlign: 'right',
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
    sheetSectionLabel: {
      marginTop: 6,
      marginBottom: 8,
      color: colors.muted,
      fontSize: 12,
      fontWeight: '600',
    },
    presetGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 10,
    },
    presetChip: {
      minWidth: 62,
      height: 38,
      paddingHorizontal: 14,
      borderRadius: 999,
      backgroundColor: colors.indigoSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    presetChipText: {
      color: colors.indigo,
      fontSize: 13.5,
      fontWeight: '700',
    },
    rechargeInput: {
      height: 46,
      borderRadius: 16,
      paddingHorizontal: 14,
      backgroundColor: colors.surfaceAlt,
      color: colors.text,
      fontSize: 15,
      fontWeight: '700',
    },
    billMonthRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    monthArrowBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.indigoSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    billMonthLabel: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
      fontFamily: PAPER_SERIF_FONT,
    },
    billSummaryStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 18,
      backgroundColor: colors.surfaceAlt,
      paddingVertical: 11,
      paddingHorizontal: 8,
      marginBottom: 10,
    },
    billStatItem: {
      flex: 1,
      alignItems: 'center',
    },
    billStatDivider: {
      width: StyleSheet.hairlineWidth,
      height: 26,
      backgroundColor: colors.line,
    },
    billStatLabel: {
      fontSize: 11,
      color: colors.muted,
      fontFamily: PAPER_BODY_FONT,
    },
    billStatVal: {
      marginTop: 3,
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
    billFilterRow: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 10,
    },
    billFilterChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
    },
    billFilterText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.muted,
      fontFamily: PAPER_BODY_FONT,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

import * as Clipboard from 'expo-clipboard'
import * as IntentLauncher from 'expo-intent-launcher'
import { router } from 'expo-router'
import {
  AlertTriangle,
  ClipboardPaste,
  Droplets,
  ExternalLink,
  GlassWater,
  KeyRound,
  LogOut,
  Play,
  ReceiptText,
  RefreshCw,
  ScanLine,
  Sparkles,
  Square,
  Star,
  Wallet,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from './AppDialog'
import { GlassSurface, PaperSectionHeader } from './PaperUI'
import { PressableScale } from './PressableScale'
import { showToast } from './Toast'
import { Sheet } from './ui'
import { QINGNING_ALIPAY_APP_ID, QINGNING_ALIPAY_SCHEME, QINGNING_FALLBACK_URL } from '../config'
import {
  QingningAuthError,
  clearQingningSession,
  endQingningWater,
  fetchQingningAccount,
  fetchQingningBalance,
  fetchQingningDeviceDetail,
  fetchQingningMainDevices,
  loginQingningWithTicket,
  parseQingningPaste,
  readQingningCredentials,
  resolveQingningQrCode,
  sanitizeHex16,
  startQingningWater,
  type QingningAccount,
  type QingningBalance,
  type QingningCredentials,
  type QingningDeviceItem,
} from '../services/qingning'
import { recordCachedBalance } from '../services/lowBalanceAlert'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'
import { setScanHandler } from '../utils/scanEvents'

async function openQingningAlipay() {
  try {
    const supported = await Linking.canOpenURL(QINGNING_ALIPAY_SCHEME)
    if (supported) {
      await Linking.openURL(QINGNING_ALIPAY_SCHEME)
      return
    }
  } catch {
    /* 尝试支付宝包名或兜底网页 */
  }
  if (Platform.OS === 'android') {
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: QINGNING_ALIPAY_SCHEME,
      })
      return
    } catch {
      /* 回退到兜底地址 */
    }
  }
  try {
    await Linking.openURL(QINGNING_FALLBACK_URL)
  } catch {
    router.push({
      pathname: '/webview',
      params: { url: QINGNING_FALLBACK_URL, title: '青柠生活 · 饮水机' },
    })
  }
}

export function WaterDispenserPanel({
  incomingScan,
  incomingScanTs,
}: {
  incomingScan?: string
  incomingScanTs?: string
} = {}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()

  const [hydrating, setHydrating] = useState(true)
  const [creds, setCreds] = useState<QingningCredentials | null>(null)
  const [account, setAccount] = useState<QingningAccount | null>(null)
  const [devices, setDevices] = useState<QingningDeviceItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Login inputs
  const [uidInput, setUidInput] = useState('')
  const [secInput, setSecInput] = useState('')
  const [loggingIn, setLoggingIn] = useState(false)
  const [loginError, setLoginError] = useState<string | null>(null)

  // Active device control sheet
  const [activeDev, setActiveDev] = useState<QingningDeviceItem | null>(null)
  const [activeBalance, setActiveBalance] = useState<QingningBalance | null>(null)
  const [sheetLoading, setSheetLoading] = useState(false)
  const [sheetError, setSheetError] = useState<string | null>(null)
  const [dispensing, setDispensing] = useState(false)
  const [actionBusy, setActionBusy] = useState<'start' | 'end' | null>(null)
  const [actionHint, setActionHint] = useState<string | null>(null)

  const awaitingScanRef = useRef(false)
  const handledScanKeyRef = useRef<string>('')

  const handleAuthExpired = useCallback((err: unknown): boolean => {
    if (err instanceof QingningAuthError) {
      setCreds(null)
      setAccount(null)
      setDevices([])
      setActiveDev(null)
      setActiveBalance(null)
      setLoginError(err.message)
      showToast(err.message)
      return true
    }
    return false
  }, [])

  const refreshWorkspace = useCallback(
    async (c: QingningCredentials) => {
      setLoading(true)
      setError(null)
      try {
        const [acc, list] = await Promise.all([
          fetchQingningAccount(c),
          fetchQingningMainDevices(c),
        ])
        setAccount(acc)
        setDevices(list)
      } catch (err) {
        if (!handleAuthExpired(err)) {
          setError(err instanceof Error ? err.message : '加载青柠饮水机列表失败，请重试')
        }
      } finally {
        setLoading(false)
      }
    },
    [handleAuthExpired],
  )

  useEffect(() => {
    let active = true
    void readQingningCredentials()
      .then(async (saved) => {
        if (!active) return
        if (saved) {
          setUidInput(saved.uid)
          setSecInput(saved.security)
          setCreds(saved)
          await refreshWorkspace(saved)
        }
      })
      .finally(() => {
        if (active) setHydrating(false)
      })
    return () => {
      active = false
    }
  }, [refreshWorkspace])

  useEffect(() => {
    return () => {
      if (awaitingScanRef.current) {
        awaitingScanRef.current = false
        setScanHandler(null)
      }
    }
  }, [])

  const openDeviceSheet = useCallback(
    async (itemOrDid: QingningDeviceItem | string) => {
      if (!creds) return
      const did = typeof itemOrDid === 'string' ? itemOrDid.trim() : itemOrDid.did
      if (!did) {
        showToast('未获取到有效的设备 ID')
        return
      }
      const initialDev: QingningDeviceItem =
        typeof itemOrDid === 'string'
          ? {
              did,
              name: `饮水机 ${did}`,
              type: 0,
              model: '',
              platform: '',
              bleMac: '',
              bleType: '',
              nwkStatus: 1,
              epId: '',
              epName: '',
              isPreCharge: false,
              collect: false,
              raw: {},
            }
          : itemOrDid

      setActiveDev(initialDev)
      setActiveBalance(initialDev.balance ?? null)
      setSheetError(null)
      setActionHint(null)
      setDispensing(false)
      setSheetLoading(true)
      try {
        const [detail, bal] = await Promise.all([
          fetchQingningDeviceDetail(creds, did).catch(() => null),
          fetchQingningBalance(creds, did, true),
        ])
        if (detail) {
          setActiveDev(detail)
        }
        setActiveBalance(bal)
        if (Number.isFinite(bal.balance)) {
          void recordCachedBalance('qingning', bal.balance, '元')
        }
      } catch (err) {
        if (!handleAuthExpired(err)) {
          setSheetError(err instanceof Error ? err.message : '拉取设备详情与余额失败')
        }
      } finally {
        setSheetLoading(false)
      }
    },
    [creds, handleAuthExpired],
  )

  const handleQrRaw = useCallback(
    async (raw: string) => {
      if (!creds) {
        showToast('请先登录青柠生活后再扫码取水')
        return
      }
      showToast('正在解析青柠饮水机二维码…')
      try {
        const resolved = await resolveQingningQrCode(creds, raw)
        await openDeviceSheet(resolved.device ?? resolved.did)
      } catch (err) {
        if (!handleAuthExpired(err)) {
          appAlert(
            '二维码解析失败',
            err instanceof Error ? err.message : '请确认扫描的是青柠饮水机二维码。',
          )
        }
      }
    },
    [creds, handleAuthExpired, openDeviceSheet],
  )

  useEffect(() => {
    if (hydrating || !incomingScan?.trim()) return
    const key = `${incomingScanTs ?? ''}:${incomingScan}`
    if (handledScanKeyRef.current === key) return
    handledScanKeyRef.current = key
    void handleQrRaw(incomingScan)
  }, [handleQrRaw, hydrating, incomingScan, incomingScanTs])

  const startQrScan = useCallback(() => {
    if (!creds) {
      showToast('请先登录青柠生活')
      return
    }
    awaitingScanRef.current = true
    setScanHandler((raw: string) => {
      awaitingScanRef.current = false
      void handleQrRaw(raw)
    })
    router.push({
      pathname: '/scan',
      params: {
        title: '扫码青柠饮水机',
        hint: '支持青柠二维码、h0.ink 短链、15/16 位码及 KLCXKJ 凯路码',
      },
    })
  }, [creds, handleQrRaw])

  const smartPaste = async () => {
    const raw = await Clipboard.getStringAsync()
    if (!raw.trim()) {
      showToast('剪贴板为空')
      return
    }
    const parsed = parseQingningPaste(raw)
    if (parsed.uid && parsed.security) {
      setUidInput(parsed.uid)
      setSecInput(parsed.security)
      setLoginError(null)
      showToast('已自动识别并填入 uid 与 security')
      return
    }
    const single = sanitizeHex16(raw)
    if (!uidInput.trim()) {
      setUidInput(single)
      showToast('已粘贴到 uid，请继续粘贴 security')
    } else {
      setSecInput(single)
      showToast('已粘贴到 security')
    }
    setLoginError(null)
  }

  const submitLogin = async () => {
    setLoggingIn(true)
    setLoginError(null)
    try {
      const res = await loginQingningWithTicket(uidInput, secInput)
      setCreds(res.creds)
      setAccount(res.account)
      showToast('青柠生活登录成功')
      await refreshWorkspace(res.creds)
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : '票据校验失败，请核对 uid 与 security')
    } finally {
      setLoggingIn(false)
    }
  }

  const confirmStartWater = () => {
    if (!creds || !activeDev) return
    const balText =
      activeBalance !== null ? `当前余额 ¥${activeBalance.balance.toFixed(2)}` : '余额未知'
    appAlert(
      '确认开始出水？',
      `设备：${activeDev.name}${activeDev.epName ? `（${activeDev.epName}）` : ''}\n${balText}\n\n请先放好水杯并确认出水口安全。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '开始出水',
          onPress: () => {
            void (async () => {
              setActionBusy('start')
              setSheetError(null)
              setActionHint(null)
              try {
                const res = await startQingningWater(creds, activeDev.did)
                if (res.code === 0) {
                  setDispensing(true)
                  setActionHint(res.msg || '已下发开始出水指令，取水完成后请点击「结束出水」。')
                  showToast('已开始出水')
                } else {
                  setActionHint(res.msg || `设备返回状态码 ${res.code}，请留意设备提示。`)
                }
              } catch (err) {
                if (!handleAuthExpired(err)) {
                  setSheetError(err instanceof Error ? err.message : '开始出水失败，请重试')
                }
              } finally {
                setActionBusy(null)
              }
            })()
          },
        },
      ],
    )
  }

  const triggerEndWater = async () => {
    if (!creds || !activeDev) return
    setActionBusy('end')
    setSheetError(null)
    try {
      const res = await endQingningWater(creds, activeDev.did)
      setDispensing(false)
      setActionHint(res.msg || (res.code === 0 ? '已发送结束出水指令。' : `状态码 ${res.code}`))
      showToast('已结束出水')
      const freshBal = await fetchQingningBalance(creds, activeDev.did, true).catch(() => null)
      if (freshBal) setActiveBalance(freshBal)
    } catch (err) {
      if (!handleAuthExpired(err)) {
        setSheetError(err instanceof Error ? err.message : '结束出水失败，请重试')
      }
    } finally {
      setActionBusy(null)
    }
  }

  const logout = () => {
    appAlert('退出青柠生活？', '将清除本机加密保存的 uid 与 security，可随时重新填入。', [
      { text: '取消', style: 'cancel' },
      {
        text: '退出登录',
        style: 'destructive',
        onPress: () => {
          void clearQingningSession().then(() => {
            setCreds(null)
            setAccount(null)
            setDevices([])
            setActiveDev(null)
            setActiveBalance(null)
            showToast('已退出青柠生活')
          })
        },
      },
    ])
  }

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: Math.max(insets.bottom, 12) + 104 },
      ]}
    >
      <PaperSectionHeader
        title="青柠生活 · 原生饮水机"
        note={creds ? '刷新' : '抓取引导'}
        onPress={() => {
          if (creds) void refreshWorkspace(creds)
          else router.push('/qingning-guide')
        }}
      />

      {hydrating ? (
        <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
          <View style={styles.inlineLoading}>
            <ActivityIndicator size="small" color={colors.indigo} />
            <Text style={styles.mutedText}>正在读取青柠登录态…</Text>
          </View>
        </GlassSurface>
      ) : !creds ? (
        <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
          <View style={styles.cardHeader}>
            <View style={[styles.iconBox, { backgroundColor: colors.skySoft }]}>
              <GlassWater size={22} color={colors.sky} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>填入 uid + security 登录</Text>
              <Text style={styles.cardSub}>脱离支付宝原生取水 · 仅加密存于本机 SecureStore</Text>
            </View>
          </View>

          <View style={styles.noticeBox}>
            <AlertTriangle size={13} color={colors.amber} />
            <Text style={styles.noticeText}>
              票据有效期未知，失效（业务码 -99）后按引导重新抓取即可；余额充值请前往支付宝「青柠生活」小程序。
            </Text>
          </View>

          <Text style={styles.fieldLabel}>uid（16 位小写十六进制）</Text>
          <View style={styles.inputRow}>
            <TextInput
              value={uidInput}
              onChangeText={(t) => {
                setUidInput(t)
                setLoginError(null)
              }}
              placeholder="16 位小写 hex，如 a1b2c3d4e5f60708"
              placeholderTextColor={colors.subtle}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, { flex: 1 }]}
            />
            <PressableScale onPress={() => void smartPaste()} style={styles.pasteBtn}>
              <ClipboardPaste size={16} color={colors.indigo} />
            </PressableScale>
          </View>

          <Text style={styles.fieldLabel}>security（16 位小写十六进制）</Text>
          <TextInput
            value={secInput}
            onChangeText={(t) => {
              setSecInput(t)
              setLoginError(null)
            }}
            placeholder="16 位小写 hex（点上方粘贴键可一次识别两行）"
            placeholderTextColor={colors.subtle}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />

          <PressableScale
            onPress={() => router.push('/qingning-guide')}
            style={styles.guideLink}
          >
            <KeyRound size={14} color={colors.indigo} />
            <Text style={styles.guideLinkText}>
              如何通过 MuMu 模拟器获取 uid + security？（含 AI 指令）
            </Text>
          </PressableScale>

          {loginError ? <Text style={styles.errorText}>{loginError}</Text> : null}

          <PressableScale
            onPress={() => void submitLogin()}
            disabled={loggingIn}
            style={[styles.primaryBtn, { marginTop: 12 }, loggingIn && { opacity: 0.6 }]}
          >
            {loggingIn ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <GlassWater size={16} color={colors.onAccent} />
            )}
            <Text style={styles.primaryBtnText}>
              {loggingIn ? '正在验证票据…' : '验证并登录青柠生活'}
            </Text>
          </PressableScale>
        </GlassSurface>
      ) : (
        <>
          <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
            <View style={styles.cardHeader}>
              <View style={[styles.iconBox, { backgroundColor: colors.skySoft }]}>
                <GlassWater size={22} color={colors.sky} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {account?.name || '青柠用户'}
                  {account?.pn ? ` · ${account.pn}` : ''}
                </Text>
                <Text style={styles.cardSub} numberOfLines={1}>
                  已原生连接 smartmgr.hentre.com
                </Text>
              </View>
              <PressableScale onPress={logout} style={styles.logoutChip}>
                <LogOut size={13} color={colors.red} />
                <Text style={styles.logoutChipText}>退出</Text>
              </PressableScale>
            </View>

            <View style={styles.noticeBox}>
              <AlertTriangle size={13} color={colors.amber} />
              <Text style={styles.noticeText}>
                票据有效期未知，若提示失效（-99）请按引导重新抓取；充值请点下方按钮去支付宝青柠生活完成。
              </Text>
            </View>

            <View style={styles.btnRow}>
              <PressableScale
                onPress={startQrScan}
                style={[styles.primaryBtn, { flex: 1 }]}
              >
                <ScanLine size={15} color={colors.onAccent} />
                <Text style={styles.primaryBtnText}>扫码取水</Text>
              </PressableScale>
              <PressableScale
                onPress={() => void openQingningAlipay()}
                style={styles.rechargeBtn}
              >
                <Wallet size={14} color={colors.indigo} />
                <Text style={styles.rechargeBtnText}>支付宝充值</Text>
              </PressableScale>
            </View>
          </GlassSurface>

          <PaperSectionHeader
            title={`常用饮水机（${devices.length}）`}
            note="刷新"
            onPress={() => void refreshWorkspace(creds)}
          />

          {loading ? (
            <View style={styles.inlineLoading}>
              <ActivityIndicator size="small" color={colors.indigo} />
              <Text style={styles.mutedText}>正在加载常用饮水机…</Text>
            </View>
          ) : error ? (
            <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
              <Text style={styles.errorText}>{error}</Text>
            </GlassSurface>
          ) : devices.length === 0 ? (
            <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
              <Text style={styles.mutedText}>
                暂无常用饮水机记录，点击上方「扫码取水」扫描饮水机二维码即可直接连接。
              </Text>
            </GlassSurface>
          ) : (
            devices.map((item) => {
              const online = item.nwkStatus !== 0
              return (
                <PressableScale
                  key={item.did}
                  onPress={() => void openDeviceSheet(item)}
                  style={{ marginBottom: 10 }}
                >
                  <GlassSurface style={styles.devCard} contentStyle={styles.devInner}>
                    <View
                      style={[
                        styles.devIcon,
                        { backgroundColor: online ? colors.skySoft : colors.surfaceAlt },
                      ]}
                    >
                      <GlassWater size={18} color={online ? colors.sky : colors.muted} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.devTitleRow}>
                        <Text style={styles.devTitle} numberOfLines={1}>
                          {item.name}
                        </Text>
                        {item.collect ? <Star size={12} color={colors.amber} fill={colors.amber} /> : null}
                      </View>
                      <Text style={styles.devSub} numberOfLines={1}>
                        {item.epName ? `${item.epName} · ` : ''}ID {item.did}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: online ? colors.greenSoft : colors.surfaceAlt },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          { color: online ? colors.green : colors.muted },
                        ]}
                      >
                        {online ? '在线' : '离线'}
                      </Text>
                    </View>
                  </GlassSurface>
                </PressableScale>
              )
            })
          )}
        </>
      )}

      <PaperSectionHeader title="支付宝青柠 · 充值与备用" style={{ marginTop: 8 }} />

      <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconBox, { backgroundColor: colors.amber + '22' }]}>
            <Sparkles size={20} color={colors.amber} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>青柠生活 · 支付宝小程序</Text>
            <Text style={styles.cardSub}>AppID {QINGNING_ALIPAY_APP_ID} · 充值与兜底</Text>
          </View>
        </View>
        <Text style={styles.cardDesc}>
          余额充值请直接唤起支付宝进入「青柠生活」小程序完成；未安装支付宝时自动打开兜底网页。
        </Text>
        <View style={styles.btnRow}>
          <PressableScale
            onPress={() => void openQingningAlipay()}
            style={[styles.outlineBtn, { flex: 1 }]}
          >
            <Sparkles size={15} color={colors.indigo} />
            <Text style={styles.outlineBtnText}>支付宝打开青柠生活</Text>
          </PressableScale>
          <PressableScale
            onPress={() =>
              router.push({
                pathname: '/webview',
                params: { url: QINGNING_FALLBACK_URL, title: '青柠生活 · 饮水机' },
              })
            }
            style={styles.secondaryBtn}
            accessibilityLabel="在应用内网页打开青柠生活"
          >
            <ExternalLink size={15} color={colors.indigo} />
          </PressableScale>
        </View>
      </GlassSurface>

      <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
            <Droplets size={20} color={colors.indigo} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>校园卡直饮水快捷操作</Text>
            <Text style={styles.cardSub}>扫码付款 · 查直饮水代扣账单</Text>
          </View>
        </View>
        <View style={styles.btnRow}>
          <PressableScale
            onPress={() => router.push('/(tabs)/life?segment=water&action=paycode' as never)}
            style={[styles.outlineBtn, { flex: 1 }]}
          >
            <ScanLine size={15} color={colors.indigo} />
            <Text style={styles.outlineBtnText}>校园卡付款码</Text>
          </PressableScale>
          <PressableScale
            onPress={() => router.push('/(tabs)/life?segment=water&action=bill' as never)}
            style={[styles.outlineBtn, { flex: 1 }]}
          >
            <ReceiptText size={15} color={colors.indigo} />
            <Text style={styles.outlineBtnText}>直饮水账单</Text>
          </PressableScale>
        </View>
      </GlassSurface>

      {/* 设备详情与启停出水控制 Sheet */}
      <Sheet
        visible={Boolean(activeDev)}
        onClose={() => {
          if (actionBusy) return
          setActiveDev(null)
        }}
        title={activeDev?.name || '饮水机控制'}
        subtitle={
          activeDev
            ? `${activeDev.epName ? `${activeDev.epName} · ` : ''}设备 ID ${activeDev.did}`
            : undefined
        }
      >
        <View style={{ paddingBottom: 18 }}>
          {sheetLoading ? (
            <View style={styles.inlineLoading}>
              <ActivityIndicator size="small" color={colors.indigo} />
              <Text style={styles.mutedText}>正在同步设备状态与实时余额…</Text>
            </View>
          ) : (
            <>
              <View style={styles.balCard}>
                <View>
                  <Text style={styles.balLabel}>青柠可用余额</Text>
                  <Text style={styles.balVal}>
                    {activeBalance ? `¥${activeBalance.balance.toFixed(2)}` : '--'}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  {activeBalance && activeBalance.packbalance > 0 ? (
                    <Text style={styles.balExtra}>
                      套餐余量 ¥{activeBalance.packbalance.toFixed(2)}
                    </Text>
                  ) : null}
                  {activeBalance?.usedLimit !== undefined ? (
                    <Text style={styles.balExtra}>
                      单次限额 ¥{activeBalance.usedLimit.toFixed(2)}
                    </Text>
                  ) : null}
                  <PressableScale
                    onPress={() => {
                      if (creds && activeDev) {
                        void openDeviceSheet(activeDev)
                      }
                    }}
                    style={styles.miniRefresh}
                  >
                    <RefreshCw size={12} color={colors.indigo} />
                    <Text style={styles.miniRefreshText}>刷新余额</Text>
                  </PressableScale>
                </View>
              </View>

              {sheetError ? <Text style={styles.errorText}>{sheetError}</Text> : null}
              {actionHint ? <Text style={styles.hintText}>{actionHint}</Text> : null}

              <View style={styles.btnRow}>
                <PressableScale
                  onPress={confirmStartWater}
                  disabled={Boolean(actionBusy)}
                  style={[
                    styles.primaryBtn,
                    { flex: 1 },
                    Boolean(actionBusy) && { opacity: 0.55 },
                  ]}
                >
                  {actionBusy === 'start' ? (
                    <ActivityIndicator size="small" color={colors.onAccent} />
                  ) : (
                    <Play size={15} color={colors.onAccent} />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {actionBusy === 'start' ? '正在启动…' : dispensing ? '重新开始' : '开始出水'}
                  </Text>
                </PressableScale>

                <PressableScale
                  onPress={() => void triggerEndWater()}
                  disabled={Boolean(actionBusy)}
                  style={[
                    styles.stopBtn,
                    { flex: 1 },
                    Boolean(actionBusy) && { opacity: 0.55 },
                  ]}
                >
                  {actionBusy === 'end' ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Square size={14} color="#fff" />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {actionBusy === 'end' ? '正在停止…' : '结束出水'}
                  </Text>
                </PressableScale>
              </View>

              <PressableScale
                onPress={() => void openQingningAlipay()}
                style={[styles.outlineBtn, { marginTop: 10 }]}
              >
                <Wallet size={14} color={colors.indigo} />
                <Text style={styles.outlineBtnText}>余额不足？去支付宝青柠充值</Text>
              </PressableScale>
            </>
          )}
        </View>
      </Sheet>
    </ScrollView>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: { paddingHorizontal: 16, paddingTop: 12 },
    card: { borderRadius: 20, marginBottom: 12 },
    cardInner: { padding: 16 },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconBox: {
      width: 44,
      height: 44,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: {
      color: colors.text,
      fontSize: 15.5,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '700',
    },
    cardSub: { marginTop: 2, color: colors.muted, fontSize: 11, fontFamily: PAPER_BODY_FONT },
    cardDesc: {
      marginTop: 10,
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 18,
      fontFamily: PAPER_BODY_FONT,
    },
    noticeBox: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      padding: 10,
      borderRadius: 12,
      backgroundColor: colors.amber + '1D',
    },
    noticeText: {
      flex: 1,
      color: colors.amber,
      fontSize: 11,
      lineHeight: 16.5,
      fontWeight: '600',
    },
    fieldLabel: {
      marginTop: 12,
      marginBottom: 6,
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '700',
    },
    inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    input: {
      height: 44,
      borderRadius: 12,
      paddingHorizontal: 12,
      backgroundColor: colors.surfaceAlt,
      color: colors.text,
      fontSize: 13,
    },
    pasteBtn: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    guideLink: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingVertical: 4,
    },
    guideLinkText: { color: colors.indigo, fontSize: 12, fontWeight: '600' },
    errorText: { marginTop: 10, color: colors.red, fontSize: 12, lineHeight: 18 },
    hintText: { marginTop: 10, color: colors.green, fontSize: 12, lineHeight: 18, fontWeight: '600' },
    btnRow: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
    primaryBtn: {
      height: 44,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: colors.indigo,
    },
    stopBtn: {
      height: 44,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: colors.red,
    },
    primaryBtnText: { color: colors.onAccent, fontSize: 13, fontWeight: '700' },
    rechargeBtn: {
      height: 44,
      paddingHorizontal: 14,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigoSoft,
    },
    rechargeBtnText: { color: colors.indigo, fontSize: 12.5, fontWeight: '700' },
    outlineBtn: {
      height: 42,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigoSoft,
    },
    outlineBtnText: { color: colors.indigo, fontSize: 12.5, fontWeight: '700' },
    secondaryBtn: {
      width: 42,
      height: 42,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    logoutChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.redSoft,
    },
    logoutChipText: { color: colors.red, fontSize: 11.5, fontWeight: '700' },
    inlineLoading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 18,
    },
    mutedText: { color: colors.muted, fontSize: 12, fontFamily: PAPER_BODY_FONT },
    devCard: { borderRadius: 18 },
    devInner: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
    devIcon: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    devTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    devTitle: { color: colors.text, fontSize: 14, fontWeight: '700', flexShrink: 1 },
    devSub: { marginTop: 2, color: colors.muted, fontSize: 11 },
    statusPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
    statusPillText: { fontSize: 11, fontWeight: '700' },
    balCard: {
      padding: 14,
      borderRadius: 16,
      backgroundColor: colors.surfaceAlt,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    balLabel: { color: colors.muted, fontSize: 11 },
    balVal: { marginTop: 2, color: colors.text, fontSize: 26, fontWeight: '800' },
    balExtra: { color: colors.muted, fontSize: 11, fontWeight: '600' },
    miniRefresh: {
      marginTop: 2,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: colors.indigoSoft,
    },
    miniRefreshText: { color: colors.indigo, fontSize: 10.5, fontWeight: '700' },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

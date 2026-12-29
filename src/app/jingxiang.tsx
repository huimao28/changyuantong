import * as Clipboard from 'expo-clipboard'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  AlertTriangle,
  ArrowLeft,
  Bluetooth,
  Building2,
  ClipboardPaste,
  CreditCard,
  HelpCircle,
  History,
  KeyRound,
  LogOut,
  RefreshCw,
  ScanLine,
  Smartphone,
  Wallet,
  WashingMachine,
  Zap,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from '../components/AppDialog'
import { GlassSegmented, GlassSurface, PaperSectionHeader } from '../components/PaperUI'
import { PressableScale } from '../components/PressableScale'
import { showToast } from '../components/Toast'
import { Sheet } from '../components/ui'
import {
  JingxiangAuthError,
  clearJingxiangSession,
  extractWasherNoFromQr,
  fetchJingxiangBuildings,
  fetchJingxiangHouses,
  fetchJingxiangOrders,
  fetchJingxiangParameters,
  fetchJingxiangUserInfo,
  fetchJingxiangWasherOnline,
  fetchJingxiangWashers,
  initJingxiangAnonContext,
  loginJingxiangMobile,
  loginJingxiangWithOpenId,
  payJingxiangBalance,
  readJingxiangCredentials,
  sendJingxiangSms,
  type JingxiangBuilding,
  type JingxiangHouse,
  type JingxiangModeOption,
  type JingxiangOrder,
  type JingxiangUserInfo,
  type JingxiangWasher,
} from '../services/jingxiang'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'
import { setScanHandler } from '../utils/scanEvents'

type LoginTab = 'openid' | 'mobile'
type MainTab = 'washers' | 'orders'

export default function JingxiangScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams<{ action?: string }>()

  const [hydrating, setHydrating] = useState(true)
  const [sessionCode, setSessionCode] = useState<string | null>(null)
  const [user, setUser] = useState<JingxiangUserInfo | null>(null)

  // Login states
  const [loginTab, setLoginTab] = useState<LoginTab>('openid')
  const [openIdInput, setOpenIdInput] = useState('')
  const [mobileInput, setMobileInput] = useState('')
  const [smsInput, setSmsInput] = useState('')
  const [anonCode, setAnonCode] = useState('')
  const [csrfToken, setCsrfToken] = useState('')
  const [smsSending, setSmsSending] = useState(false)
  const [smsCooldown, setSmsCooldown] = useState(0)
  const [loggingIn, setLoggingIn] = useState(false)
  const [loginError, setLoginError] = useState<string | null>(null)

  // Main states
  const [mainTab, setMainTab] = useState<MainTab>('washers')
  const [loadingData, setLoadingData] = useState(false)
  const [dataError, setDataError] = useState<string | null>(null)
  const [buildings, setBuildings] = useState<JingxiangBuilding[]>([])
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('')
  const [houses, setHouses] = useState<JingxiangHouse[]>([])
  const [selectedHouseId, setSelectedHouseId] = useState<string>('')
  const [washers, setWashers] = useState<JingxiangWasher[]>([])
  const [orders, setOrders] = useState<JingxiangOrder[]>([])
  const [ordersLoading, setOrdersLoading] = useState(false)

  // Washer action sheet
  const [activeWasher, setActiveWasher] = useState<JingxiangWasher | null>(null)
  const [washerModes, setWasherModes] = useState<JingxiangModeOption[]>([])
  const [selectedMode, setSelectedMode] = useState<JingxiangModeOption | null>(null)
  const [payWay, setPayWay] = useState<0 | 2>(0)
  const [sheetLoading, setSheetLoading] = useState(false)
  const [sheetError, setSheetError] = useState<string | null>(null)
  const [paying, setPaying] = useState(false)

  // Manual washer_no sheet
  const [manualOpen, setManualOpen] = useState(false)
  const [manualWasherNo, setManualWasherNo] = useState('')

  const awaitingScanRef = useRef(false)
  const autoActionHandledRef = useRef(false)

  useEffect(() => {
    if (smsCooldown <= 0) return
    const timer = setTimeout(() => setSmsCooldown((n) => Math.max(0, n - 1)), 1000)
    return () => clearTimeout(timer)
  }, [smsCooldown])

  const handleAuthExpired = useCallback((err: unknown): boolean => {
    if (err instanceof JingxiangAuthError) {
      setSessionCode(null)
      setUser(null)
      setBuildings([])
      setHouses([])
      setWashers([])
      setOrders([])
      setActiveWasher(null)
      setLoginError(err.message)
      showToast(err.message)
      return true
    }
    return false
  }, [])

  const loadWashersForHouse = useCallback(
    async (code: string, buildingId?: string, houseId?: string) => {
      setLoadingData(true)
      setDataError(null)
      try {
        const list = await fetchJingxiangWashers(code, { buildingId, houseId })
        setWashers(list)
      } catch (err) {
        if (!handleAuthExpired(err)) {
          setDataError(err instanceof Error ? err.message : '加载洗衣机列表失败')
        }
      } finally {
        setLoadingData(false)
      }
    },
    [handleAuthExpired],
  )

  const loadHousesForBuilding = useCallback(
    async (code: string, buildingId?: string) => {
      setLoadingData(true)
      setDataError(null)
      try {
        const houseList = await fetchJingxiangHouses(code, buildingId)
        setHouses(houseList)
        const nextHouseId = houseList[0]?.id ?? ''
        setSelectedHouseId(nextHouseId)
        const washerList = await fetchJingxiangWashers(code, {
          buildingId,
          houseId: nextHouseId || undefined,
        })
        setWashers(washerList)
      } catch (err) {
        if (!handleAuthExpired(err)) {
          setDataError(err instanceof Error ? err.message : '加载房间与设备列表失败')
        }
      } finally {
        setLoadingData(false)
      }
    },
    [handleAuthExpired],
  )

  const refreshWorkspace = useCallback(
    async (code: string) => {
      setLoadingData(true)
      setDataError(null)
      try {
        const [u, bList] = await Promise.all([
          fetchJingxiangUserInfo(code),
          fetchJingxiangBuildings(code),
        ])
        setUser(u)
        setBuildings(bList)
        const nextBuildingId = bList[0]?.id ?? ''
        setSelectedBuildingId(nextBuildingId)
        await loadHousesForBuilding(code, nextBuildingId || undefined)
      } catch (err) {
        if (!handleAuthExpired(err)) {
          setDataError(err instanceof Error ? err.message : '加载净享数据失败，请重试')
        }
      } finally {
        setLoadingData(false)
      }
    },
    [handleAuthExpired, loadHousesForBuilding],
  )

  const loadOrders = useCallback(
    async (code: string) => {
      setOrdersLoading(true)
      try {
        const list = await fetchJingxiangOrders(code)
        setOrders(list)
      } catch (err) {
        if (!handleAuthExpired(err)) {
          showToast(err instanceof Error ? err.message : '加载订单失败')
        }
      } finally {
        setOrdersLoading(false)
      }
    },
    [handleAuthExpired],
  )

  useEffect(() => {
    let active = true
    void readJingxiangCredentials()
      .then(async (creds) => {
        if (!active) return
        if (creds?.openId) setOpenIdInput(creds.openId)
        if (creds?.mobile) setMobileInput(creds.mobile)
        if (creds?.code) {
          setSessionCode(creds.code)
          await refreshWorkspace(creds.code)
        }
      })
      .finally(() => {
        if (active) setHydrating(false)
      })
    return () => {
      active = false
    }
  }, [refreshWorkspace])

  const openWasherDetail = useCallback(
    async (washerOrNo: JingxiangWasher | string) => {
      if (!sessionCode) return
      const initialNo = typeof washerOrNo === 'string' ? washerOrNo.trim() : washerOrNo.washerNo
      if (!initialNo) {
        showToast('未识别到有效的洗衣机编号')
        return
      }
      const initialWasher: JingxiangWasher =
        typeof washerOrNo === 'string'
          ? {
              washerNo: initialNo,
              id: initialNo,
              name: `洗衣机 ${initialNo}`,
              status: 0,
              statusText: '查询中…',
              blecode: '',
              isBle: false,
              online: true,
              location: '',
              raw: {},
            }
          : washerOrNo

      setActiveWasher(initialWasher)
      setWasherModes([])
      setSelectedMode(null)
      setSheetError(null)
      setSheetLoading(true)
      try {
        const [onlineInfo, modes] = await Promise.all([
          fetchJingxiangWasherOnline(sessionCode, initialNo).catch(() => initialWasher),
          fetchJingxiangParameters(sessionCode, initialNo),
        ])
        const merged: JingxiangWasher = {
          ...initialWasher,
          ...onlineInfo,
          name: onlineInfo.name || initialWasher.name,
          blecode: onlineInfo.blecode || initialWasher.blecode,
          isBle: Boolean(onlineInfo.blecode || initialWasher.blecode),
        }
        setActiveWasher(merged)
        setWasherModes(modes)
        setSelectedMode(modes[0] ?? null)
        if (merged.isBle) {
          setSheetError('该设备为蓝牙洗衣机（blecode 有值），当前版本暂不支持原生蓝牙启动。')
        } else if (merged.status >= 1 && merged.status <= 3) {
          setSheetError('该洗衣机当前正在运行中，请选择其他空闲设备。')
        } else if (modes.length === 0) {
          setSheetError('未拉取到该设备的洗涤档位与价格，请稍后重试。')
        }
      } catch (err) {
        if (!handleAuthExpired(err)) {
          setSheetError(err instanceof Error ? err.message : '获取洗衣机状态与模式失败')
        }
      } finally {
        setSheetLoading(false)
      }
    },
    [handleAuthExpired, sessionCode],
  )

  useEffect(() => {
    return () => {
      if (awaitingScanRef.current) {
        awaitingScanRef.current = false
        setScanHandler(null)
      }
    }
  }, [])

  const startQrScan = useCallback(() => {
    if (!sessionCode) {
      showToast('请先登录净享智能洗衣')
      return
    }
    awaitingScanRef.current = true
    setScanHandler((raw: string) => {
      awaitingScanRef.current = false
      const washerNo = extractWasherNoFromQr(raw)
      if (!washerNo) {
        showToast('未能从二维码中解析出洗衣机编号')
        return
      }
      showToast(`已识别洗衣机：${washerNo}`)
      void openWasherDetail(washerNo)
    })
    router.push({
      pathname: '/scan',
      params: {
        title: '扫码净享洗衣机',
        hint: '扫描机身二维码（自动提取 URL 末段 washer_no）',
      },
    })
  }, [openWasherDetail, sessionCode])

  useEffect(() => {
    if (
      !hydrating &&
      sessionCode &&
      params.action === 'scan' &&
      !autoActionHandledRef.current
    ) {
      autoActionHandledRef.current = true
      startQrScan()
    }
  }, [hydrating, params.action, sessionCode, startQrScan])

  const pasteOpenId = async () => {
    const text = (await Clipboard.getStringAsync()).trim()
    if (!text) {
      showToast('剪贴板为空')
      return
    }
    setOpenIdInput(text)
    setLoginError(null)
    showToast('已粘贴 openId / 会话码')
  }

  const submitOpenIdLogin = async () => {
    setLoggingIn(true)
    setLoginError(null)
    try {
      const { sessionCode: code, user: u } = await loginJingxiangWithOpenId(openIdInput)
      setSessionCode(code)
      setUser(u)
      showToast('净享智能洗衣登录成功')
      await refreshWorkspace(code)
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : '登录失败，请检查 openId / 会话码是否有效')
    } finally {
      setLoggingIn(false)
    }
  }

  const requestSmsCode = async () => {
    const mobile = mobileInput.trim()
    if (!/^1\d{10}$/.test(mobile)) {
      setLoginError('请输入正确的 11 位手机号。')
      return
    }
    setSmsSending(true)
    setLoginError(null)
    try {
      const ctx = await initJingxiangAnonContext()
      setAnonCode(ctx.anonCode)
      setCsrfToken(ctx.csrfToken)
      await sendJingxiangSms({
        mobile,
        anonCode: ctx.anonCode,
        csrfToken: ctx.csrfToken,
      })
      setSmsCooldown(60)
      showToast('短信验证码已发送')
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : '发送验证码失败，可改用 openId 会话登录')
    } finally {
      setSmsSending(false)
    }
  }

  const submitMobileLogin = async () => {
    const mobile = mobileInput.trim()
    const sms = smsInput.trim()
    if (!/^1\d{10}$/.test(mobile)) {
      setLoginError('请输入正确的 11 位手机号。')
      return
    }
    if (!sms) {
      setLoginError('请输入短信验证码。')
      return
    }
    if (!anonCode || !csrfToken) {
      setLoginError('请先点击「获取验证码」以初始化安全会话。')
      return
    }
    setLoggingIn(true)
    setLoginError(null)
    try {
      const { sessionCode: code, user: u } = await loginJingxiangMobile({
        mobile,
        smsCode: sms,
        anonCode,
        csrfToken,
        openId: openIdInput.trim() || undefined,
      })
      setSessionCode(code)
      setUser(u)
      showToast('手机号登录成功')
      await refreshWorkspace(code)
    } catch (err) {
      setLoginError(
        `${err instanceof Error ? err.message : '手机号登录失败'}（若提示微信绑定限制，请切回「openId 会话」登录）`,
      )
    } finally {
      setLoggingIn(false)
    }
  }

  const confirmAndStartWash = () => {
    if (!sessionCode || !activeWasher || !selectedMode) return
    if (activeWasher.isBle) {
      showToast('蓝牙机暂不支持原生启动')
      return
    }
    const payLabel = payWay === 0 ? '净享余额' : '校园卡刷卡'
    appAlert(
      '确认支付并启动洗衣机',
      `设备：${activeWasher.name}（${activeWasher.washerNo}）\n模式：${selectedMode.name}（¥${selectedMode.price.toFixed(2)}）\n支付方式：${payLabel}\n\n请确认衣物已放入且舱门已关紧。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '确认启动',
          onPress: () => {
            void (async () => {
              setPaying(true)
              setSheetError(null)
              try {
                await payJingxiangBalance(sessionCode, {
                  washer: activeWasher.washerNo,
                  mode: selectedMode.mode,
                  direction: selectedMode.direction || 0,
                  washingliquid: 0,
                  disinfectant: 0,
                  coupon: 0,
                  pay_way: payWay,
                })
                showToast('支付成功，洗衣机已启动')
                setActiveWasher(null)
                void refreshWorkspace(sessionCode)
              } catch (err) {
                if (!handleAuthExpired(err)) {
                  setSheetError(err instanceof Error ? err.message : '支付启动失败，请重试')
                }
              } finally {
                setPaying(false)
              }
            })()
          },
        },
      ],
    )
  }

  const logout = () => {
    appAlert('退出净享智能洗衣？', '将清除本机加密保存的净享会话，可随时重新登录。', [
      { text: '取消', style: 'cancel' },
      {
        text: '退出登录',
        style: 'destructive',
        onPress: () => {
          void clearJingxiangSession().then(() => {
            setSessionCode(null)
            setUser(null)
            setBuildings([])
            setHouses([])
            setWashers([])
            setOrders([])
            showToast('已退出净享登录')
          })
        },
      },
    ])
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />

      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <PressableScale
          onPress={() => {
            if (router.canGoBack()) router.back()
            else router.replace('/(tabs)/life')
          }}
          hitSlop={10}
          style={styles.iconBtn}
        >
          <ArrowLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.headerTitle}>净享智能洗衣</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            原生直调 · server.ricemiso.com
          </Text>
        </View>
        {sessionCode ? (
          <PressableScale
            onPress={() => void refreshWorkspace(sessionCode)}
            disabled={loadingData}
            hitSlop={8}
            style={styles.iconBtn}
          >
            <RefreshCw size={17} color={colors.indigo} />
          </PressableScale>
        ) : (
          <PressableScale
            onPress={() => router.push('/jingxiang-guide')}
            hitSlop={8}
            style={styles.iconBtn}
          >
            <HelpCircle size={18} color={colors.indigo} />
          </PressableScale>
        )}
      </View>

      {hydrating ? (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={colors.indigo} />
          <Text style={styles.mutedText}>正在读取净享登录态…</Text>
        </View>
      ) : !sessionCode ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: Math.max(insets.bottom, 16) + 28 },
          ]}
        >
          <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
            <View style={styles.cardHeader}>
              <View style={[styles.iconBox, { backgroundColor: colors.skySoft }]}>
                <WashingMachine size={22} color={colors.sky} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>登录净享智能洗衣</Text>
                <Text style={styles.cardSub}>无需跳转微信小程序 · 凭据仅存本机 SecureStore</Text>
              </View>
            </View>

            <GlassSegmented
              options={[
                { value: 'openid', label: 'openId 会话' },
                { value: 'mobile', label: '手机号验证码' },
              ]}
              value={loginTab}
              onChange={(v) => {
                setLoginTab(v)
                setLoginError(null)
              }}
              style={{ marginTop: 14 }}
            />

            {loginTab === 'openid' ? (
              <View style={{ marginTop: 12 }}>
                <Text style={styles.fieldLabel}>净享 openId / PHPSESSID（code）</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    value={openIdInput}
                    onChangeText={(t) => {
                      setOpenIdInput(t)
                      setLoginError(null)
                    }}
                    placeholder="粘贴抓包拿到的 code / openId"
                    placeholderTextColor={colors.subtle}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[styles.input, { flex: 1 }]}
                  />
                  <PressableScale onPress={() => void pasteOpenId()} style={styles.pasteBtn}>
                    <ClipboardPaste size={16} color={colors.indigo} />
                  </PressableScale>
                </View>

                <PressableScale
                  onPress={() => router.push('/jingxiang-guide')}
                  style={styles.guideLink}
                >
                  <KeyRound size={14} color={colors.indigo} />
                  <Text style={styles.guideLinkText}>如何获取净享 openId / 会话码？（含 AI 抓包指令）</Text>
                </PressableScale>

                {loginError ? <Text style={styles.errorText}>{loginError}</Text> : null}

                <PressableScale
                  onPress={() => void submitOpenIdLogin()}
                  disabled={loggingIn}
                  style={[styles.primaryBtn, loggingIn && { opacity: 0.6 }]}
                >
                  {loggingIn ? (
                    <ActivityIndicator size="small" color={colors.onAccent} />
                  ) : (
                    <WashingMachine size={16} color={colors.onAccent} />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {loggingIn ? '正在验证会话…' : '验证并登录净享洗衣'}
                  </Text>
                </PressableScale>
              </View>
            ) : (
              <View style={{ marginTop: 12 }}>
                <Text style={styles.fieldLabel}>手机号</Text>
                <TextInput
                  value={mobileInput}
                  onChangeText={(t) => {
                    setMobileInput(t.replace(/\D/g, '').slice(0, 11))
                    setLoginError(null)
                  }}
                  keyboardType="phone-pad"
                  placeholder="请输入 11 位手机号"
                  placeholderTextColor={colors.subtle}
                  style={styles.input}
                />

                <Text style={styles.fieldLabel}>openId（可选，自动作为 wx_code 提交）</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    value={openIdInput}
                    onChangeText={(t) => setOpenIdInput(t)}
                    placeholder="已抓取的 openId（可选）"
                    placeholderTextColor={colors.subtle}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[styles.input, { flex: 1 }]}
                  />
                  <PressableScale onPress={() => void pasteOpenId()} style={styles.pasteBtn}>
                    <ClipboardPaste size={16} color={colors.indigo} />
                  </PressableScale>
                </View>

                <Text style={styles.fieldLabel}>短信验证码</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    value={smsInput}
                    onChangeText={(t) => {
                      setSmsInput(t.replace(/\D/g, '').slice(0, 8))
                      setLoginError(null)
                    }}
                    keyboardType="number-pad"
                    placeholder="输入短信验证码"
                    placeholderTextColor={colors.subtle}
                    style={[styles.input, { flex: 1 }]}
                  />
                  <PressableScale
                    onPress={() => void requestSmsCode()}
                    disabled={smsSending || smsCooldown > 0}
                    style={[
                      styles.smsBtn,
                      (smsSending || smsCooldown > 0) && { opacity: 0.55 },
                    ]}
                  >
                    <Text style={styles.smsBtnText}>
                      {smsSending ? '发送中' : smsCooldown > 0 ? `${smsCooldown}s` : '获取验证码'}
                    </Text>
                  </PressableScale>
                </View>

                {loginError ? <Text style={styles.errorText}>{loginError}</Text> : null}

                <PressableScale
                  onPress={() => void submitMobileLogin()}
                  disabled={loggingIn}
                  style={[styles.primaryBtn, loggingIn && { opacity: 0.6 }]}
                >
                  {loggingIn ? (
                    <ActivityIndicator size="small" color={colors.onAccent} />
                  ) : (
                    <Smartphone size={16} color={colors.onAccent} />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {loggingIn ? '正在登录…' : '手机号登录'}
                  </Text>
                </PressableScale>
              </View>
            )}
          </GlassSurface>
        </ScrollView>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: Math.max(insets.bottom, 16) + 28 },
          ]}
        >
          {/* 用户信息卡 */}
          <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
            <View style={styles.userTop}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.userName} numberOfLines={1}>
                  {user?.nickname || '净享用户'}
                  {user?.mobile ? ` · ${user.mobile}` : ''}
                </Text>
                <Text style={styles.userSub} numberOfLines={1}>
                  {user?.schoolName || '常德学院 · 净享智能洗衣'}
                </Text>
              </View>
              <PressableScale onPress={logout} style={styles.logoutChip}>
                <LogOut size={13} color={colors.red} />
                <Text style={styles.logoutChipText}>退出</Text>
              </PressableScale>
            </View>

            <View style={styles.balanceRow}>
              <View>
                <Text style={styles.balanceLabel}>净享账户余额</Text>
                <Text style={styles.balanceVal}>
                  ¥{(user?.balance ?? 0).toFixed(2)}
                </Text>
              </View>
              {user?.cardBalance !== undefined ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.balanceLabel}>校园卡余额</Text>
                  <Text style={styles.balanceSubVal}>¥{user.cardBalance.toFixed(2)}</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.rechargeNotice}>
              <AlertTriangle size={13} color={colors.amber} />
              <Text style={styles.rechargeNoticeText}>
                微信支付与在线充值受微信渠道限制无法原生调用；余额不足请先前往「净享智能洗衣」微信小程序充值，再回常院通使用余额或校园卡启动。
              </Text>
            </View>

            <View style={styles.quickActionRow}>
              <PressableScale onPress={startQrScan} style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]}>
                <ScanLine size={15} color={colors.onAccent} />
                <Text style={styles.primaryBtnText}>扫码启动洗衣</Text>
              </PressableScale>
              <PressableScale
                onPress={() => {
                  setManualWasherNo('')
                  setManualOpen(true)
                }}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>输机号</Text>
              </PressableScale>
            </View>
          </GlassSurface>

          <GlassSegmented
            options={[
              { value: 'washers', label: '洗衣机列表' },
              { value: 'orders', label: '洗衣订单' },
            ]}
            value={mainTab}
            onChange={(v) => {
              setMainTab(v)
              if (v === 'orders' && sessionCode) {
                void loadOrders(sessionCode)
              }
            }}
            style={{ marginBottom: 12 }}
          />

          {mainTab === 'washers' ? (
            <>
              {buildings.length > 0 ? (
                <>
                  <PaperSectionHeader title="选择楼栋" />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipRow}
                  >
                    {buildings.map((b) => {
                      const active = b.id === selectedBuildingId
                      return (
                        <PressableScale
                          key={b.id}
                          onPress={() => {
                            setSelectedBuildingId(b.id)
                            void loadHousesForBuilding(sessionCode, b.id)
                          }}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Building2
                            size={13}
                            color={active ? colors.onAccent : colors.muted}
                          />
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {b.name}
                          </Text>
                        </PressableScale>
                      )
                    })}
                  </ScrollView>
                </>
              ) : null}

              {houses.length > 0 ? (
                <>
                  <PaperSectionHeader title="洗衣房 / 区域" />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipRow}
                  >
                    {houses.map((h) => {
                      const active = h.id === selectedHouseId
                      return (
                        <PressableScale
                          key={h.id}
                          onPress={() => {
                            setSelectedHouseId(h.id)
                            void loadWashersForHouse(
                              sessionCode,
                              selectedBuildingId || undefined,
                              h.id,
                            )
                          }}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {h.name}
                          </Text>
                        </PressableScale>
                      )
                    })}
                  </ScrollView>
                </>
              ) : null}

              <PaperSectionHeader
                title={`设备状态（${washers.length}）`}
                note="刷新"
                onPress={() =>
                  void loadWashersForHouse(
                    sessionCode,
                    selectedBuildingId || undefined,
                    selectedHouseId || undefined,
                  )
                }
              />

              {loadingData ? (
                <View style={styles.inlineLoading}>
                  <ActivityIndicator size="small" color={colors.indigo} />
                  <Text style={styles.mutedText}>正在加载洗衣机状态…</Text>
                </View>
              ) : dataError ? (
                <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
                  <Text style={styles.errorText}>{dataError}</Text>
                </GlassSurface>
              ) : washers.length === 0 ? (
                <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
                  <Text style={styles.mutedText}>当前区域暂无洗衣机记录，可直接点击上方「扫码启动洗衣」。</Text>
                </GlassSurface>
              ) : (
                washers.map((w) => {
                  const isFree = !w.isBle && w.status === 0
                  const badgeBg = w.isBle
                    ? colors.surfaceAlt
                    : isFree
                      ? colors.greenSoft
                      : colors.amber + '22'
                  const badgeColor = w.isBle
                    ? colors.muted
                    : isFree
                      ? colors.green
                      : colors.amber
                  return (
                    <PressableScale
                      key={`${w.id}-${w.washerNo}`}
                      onPress={() => void openWasherDetail(w)}
                      style={{ marginBottom: 10 }}
                    >
                      <GlassSurface style={styles.washerCard} contentStyle={styles.washerInner}>
                        <View style={[styles.washerIcon, { backgroundColor: badgeBg }]}>
                          {w.isBle ? (
                            <Bluetooth size={18} color={badgeColor} />
                          ) : (
                            <WashingMachine size={18} color={badgeColor} />
                          )}
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.washerTitle} numberOfLines={1}>
                            {w.name}
                          </Text>
                          <Text style={styles.washerSub} numberOfLines={1}>
                            编号 {w.washerNo}
                            {w.location ? ` · ${w.location}` : ''}
                            {w.remainMinutes && !isFree ? ` · 剩余约 ${w.remainMinutes} 分钟` : ''}
                          </Text>
                        </View>
                        <View style={[styles.statusPill, { backgroundColor: badgeBg }]}>
                          <Text style={[styles.statusPillText, { color: badgeColor }]}>
                            {w.statusText}
                          </Text>
                        </View>
                      </GlassSurface>
                    </PressableScale>
                  )
                })
              )}
            </>
          ) : (
            <>
              <PaperSectionHeader
                title="近期洗衣订单"
                note="刷新"
                onPress={() => void loadOrders(sessionCode)}
              />
              {ordersLoading ? (
                <View style={styles.inlineLoading}>
                  <ActivityIndicator size="small" color={colors.indigo} />
                  <Text style={styles.mutedText}>正在加载订单…</Text>
                </View>
              ) : orders.length === 0 ? (
                <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
                  <View style={styles.emptyRow}>
                    <History size={16} color={colors.muted} />
                    <Text style={styles.mutedText}>暂无洗衣订单记录</Text>
                  </View>
                </GlassSurface>
              ) : (
                orders.map((o) => (
                  <GlassSurface
                    key={o.id}
                    style={[styles.card, { marginBottom: 10 }]}
                    contentStyle={styles.cardInner}
                  >
                    <View style={styles.orderRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.washerTitle} numberOfLines={1}>
                          {o.washerName}
                          {o.washerNo ? `（${o.washerNo}）` : ''}
                        </Text>
                        <Text style={styles.washerSub} numberOfLines={1}>
                          {o.modeName} · {o.createdAt || '--'}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.orderAmt}>{o.amount}</Text>
                        <Text style={styles.washerSub}>{o.statusText}</Text>
                      </View>
                    </View>
                  </GlassSurface>
                ))
              )}
            </>
          )}
        </ScrollView>
      )}

      {/* 启动洗衣 Sheet */}
      <Sheet
        visible={Boolean(activeWasher)}
        onClose={() => {
          if (!paying) setActiveWasher(null)
        }}
        title={activeWasher?.name || '洗衣机详情'}
        subtitle={activeWasher ? `编号 ${activeWasher.washerNo} · ${activeWasher.statusText}` : undefined}
      >
        <View style={{ paddingBottom: 16 }}>
          {sheetLoading ? (
            <View style={styles.inlineLoading}>
              <ActivityIndicator size="small" color={colors.indigo} />
              <Text style={styles.mutedText}>正在核验设备在线状态与价格…</Text>
            </View>
          ) : (
            <>
              {sheetError ? <Text style={styles.errorText}>{sheetError}</Text> : null}

              {washerModes.length > 0 ? (
                <>
                  <Text style={styles.fieldLabel}>选择洗涤模式</Text>
                  <View style={styles.modeGrid}>
                    {washerModes.map((m) => {
                      const active = selectedMode?.mode === m.mode
                      return (
                        <PressableScale
                          key={m.mode}
                          onPress={() => setSelectedMode(m)}
                          style={[styles.modeCard, active && styles.modeCardActive]}
                        >
                          <Text
                            style={[styles.modeName, active && { color: colors.onAccent }]}
                            numberOfLines={1}
                          >
                            {m.name}
                          </Text>
                          <Text
                            style={[styles.modePrice, active && { color: colors.onAccent }]}
                          >
                            ¥{m.price.toFixed(2)}
                            {m.duration ? ` · ${m.duration}分钟` : ''}
                          </Text>
                        </PressableScale>
                      )
                    })}
                  </View>

                  <Text style={styles.fieldLabel}>支付方式（不支持微信直付）</Text>
                  <View style={styles.payRow}>
                    <PressableScale
                      onPress={() => setPayWay(0)}
                      style={[styles.payChip, payWay === 0 && styles.payChipActive]}
                    >
                      <Wallet
                        size={14}
                        color={payWay === 0 ? colors.onAccent : colors.indigo}
                      />
                      <Text
                        style={[
                          styles.payChipText,
                          payWay === 0 && { color: colors.onAccent },
                        ]}
                      >
                        净享余额（¥{(user?.balance ?? 0).toFixed(2)}）
                      </Text>
                    </PressableScale>
                    <PressableScale
                      onPress={() => setPayWay(2)}
                      style={[styles.payChip, payWay === 2 && styles.payChipActive]}
                    >
                      <CreditCard
                        size={14}
                        color={payWay === 2 ? colors.onAccent : colors.indigo}
                      />
                      <Text
                        style={[
                          styles.payChipText,
                          payWay === 2 && { color: colors.onAccent },
                        ]}
                      >
                        校园卡刷卡
                      </Text>
                    </PressableScale>
                  </View>

                  <PressableScale
                    onPress={confirmAndStartWash}
                    disabled={
                      paying ||
                      !selectedMode ||
                      Boolean(activeWasher?.isBle) ||
                      (activeWasher ? activeWasher.status >= 1 && activeWasher.status <= 3 : false)
                    }
                    style={[
                      styles.primaryBtn,
                      (paying ||
                        !selectedMode ||
                        activeWasher?.isBle ||
                        (activeWasher && activeWasher.status >= 1 && activeWasher.status <= 3)) && {
                        opacity: 0.45,
                      },
                    ]}
                  >
                    {paying ? (
                      <ActivityIndicator size="small" color={colors.onAccent} />
                    ) : (
                      <Zap size={15} color={colors.onAccent} />
                    )}
                    <Text style={styles.primaryBtnText}>
                      {paying
                        ? '正在支付并启动…'
                        : activeWasher?.isBle
                          ? '蓝牙机暂不支持启动'
                          : `支付 ¥${(selectedMode?.price ?? 0).toFixed(2)} 并启动`}
                    </Text>
                  </PressableScale>
                </>
              ) : null}
            </>
          )}
        </View>
      </Sheet>

      {/* 手动输入机号 Sheet */}
      <Sheet
        visible={manualOpen}
        onClose={() => setManualOpen(false)}
        title="输入洗衣机编号或二维码链接"
      >
        <View style={{ paddingBottom: 16 }}>
          <TextInput
            value={manualWasherNo}
            onChangeText={setManualWasherNo}
            placeholder="输入 washer_no 或粘贴机身二维码 URL"
            placeholderTextColor={colors.subtle}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <PressableScale
            onPress={() => {
              const no = extractWasherNoFromQr(manualWasherNo)
              if (!no) {
                showToast('请输入有效的洗衣机编号')
                return
              }
              setManualOpen(false)
              void openWasherDetail(no)
            }}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryBtnText}>查询并选择模式</Text>
          </PressableScale>
        </View>
      </Sheet>
    </View>
  )
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingBottom: 10,
    },
    iconBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
    },
    headerTitle: {
      color: c.text,
      fontSize: 17.5,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '800',
    },
    headerSub: {
      marginTop: 2,
      color: c.muted,
      fontSize: 10.5,
      fontFamily: PAPER_BODY_FONT,
    },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
    inlineLoading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 20,
    },
    mutedText: { color: c.muted, fontSize: 12, fontFamily: PAPER_BODY_FONT },
    scroll: { paddingHorizontal: 16, paddingTop: 6 },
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
      color: c.text,
      fontSize: 15.5,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '700',
    },
    cardSub: { marginTop: 2, color: c.muted, fontSize: 11, fontFamily: PAPER_BODY_FONT },
    fieldLabel: {
      marginTop: 12,
      marginBottom: 6,
      color: c.muted,
      fontSize: 11.5,
      fontWeight: '700',
    },
    inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    input: {
      height: 44,
      borderRadius: 12,
      paddingHorizontal: 12,
      backgroundColor: c.surfaceAlt,
      color: c.text,
      fontSize: 13,
    },
    pasteBtn: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.indigoSoft,
    },
    smsBtn: {
      height: 44,
      paddingHorizontal: 14,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.indigoSoft,
    },
    smsBtnText: { color: c.indigo, fontSize: 12, fontWeight: '700' },
    guideLink: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingVertical: 6,
    },
    guideLinkText: { color: c.indigo, fontSize: 12, fontWeight: '600' },
    errorText: {
      marginTop: 10,
      color: c.red,
      fontSize: 12,
      lineHeight: 18,
    },
    primaryBtn: {
      marginTop: 14,
      height: 44,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: c.indigo,
    },
    primaryBtnText: { color: c.onAccent, fontSize: 13, fontWeight: '700' },
    secondaryBtn: {
      height: 44,
      paddingHorizontal: 16,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.indigoSoft,
    },
    secondaryBtnText: { color: c.indigo, fontSize: 12.5, fontWeight: '700' },
    userTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    userName: {
      color: c.text,
      fontSize: 15.5,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '700',
    },
    userSub: { marginTop: 2, color: c.muted, fontSize: 11 },
    logoutChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: c.redSoft,
    },
    logoutChipText: { color: c.red, fontSize: 11.5, fontWeight: '700' },
    balanceRow: {
      marginTop: 14,
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
    },
    balanceLabel: { color: c.muted, fontSize: 11 },
    balanceVal: { marginTop: 2, color: c.text, fontSize: 26, fontWeight: '800' },
    balanceSubVal: { marginTop: 2, color: c.indigo, fontSize: 18, fontWeight: '800' },
    rechargeNotice: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      padding: 10,
      borderRadius: 12,
      backgroundColor: c.amber + '1D',
    },
    rechargeNoticeText: {
      flex: 1,
      color: c.amber,
      fontSize: 11,
      lineHeight: 16.5,
      fontWeight: '600',
    },
    quickActionRow: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    chipRow: { gap: 8, paddingBottom: 10 },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: c.surface,
    },
    chipActive: { backgroundColor: c.indigo },
    chipText: { color: c.text, fontSize: 12, fontWeight: '600' },
    chipTextActive: { color: c.onAccent },
    washerCard: { borderRadius: 18 },
    washerInner: {
      padding: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    washerIcon: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    washerTitle: { color: c.text, fontSize: 14, fontWeight: '700' },
    washerSub: { marginTop: 2, color: c.muted, fontSize: 11 },
    statusPill: {
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
    },
    statusPillText: { fontSize: 11, fontWeight: '700' },
    emptyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    orderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    orderAmt: { color: c.indigo, fontSize: 15, fontWeight: '800' },
    modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    modeCard: {
      width: '48%',
      padding: 12,
      borderRadius: 14,
      backgroundColor: c.surfaceAlt,
    },
    modeCardActive: { backgroundColor: c.indigo },
    modeName: { color: c.text, fontSize: 13, fontWeight: '700' },
    modePrice: { marginTop: 4, color: c.muted, fontSize: 11.5, fontWeight: '600' },
    payRow: { flexDirection: 'row', gap: 8 },
    payChip: {
      flex: 1,
      height: 42,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: c.indigoSoft,
    },
    payChipActive: { backgroundColor: c.indigo },
    payChipText: { color: c.indigo, fontSize: 12, fontWeight: '700' },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

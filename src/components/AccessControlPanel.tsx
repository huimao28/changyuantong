import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker'
import * as Clipboard from 'expo-clipboard'
import { router } from 'expo-router'
import {
  Bluetooth,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  DoorOpen,
  HelpCircle,
  KeyRound,
  LogOut,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  ShieldCheck,
  Unlock,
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
import { appAlert } from './AppDialog'
import { GudongQrSheet } from './GudongQrSheet'
import { GlassSurface, PaperSectionHeader } from './PaperUI'
import { PressableScale } from './PressableScale'
import { showToast } from './Toast'
import { Sheet } from './ui'
import {
  clearGudongSession,
  fetchGudongLocks,
  fetchGudongSchools,
  formatGudongDateTime,
  GUDONG_DEFAULT_SCHOOL_ID,
  GUDONG_DEFAULT_SCHOOL_NAME,
  issueGudongTempPassword,
  loadGudongSession,
  loginGudong,
  openGudongDoor,
  unlockGudongByQrScan,
  type GudongLockItem,
  type GudongSchoolItem,
  type GudongSession,
  type GudongTempPasswordResult,
  type GudongUnlockKind,
} from '../services/gudong'
import { unlockGudongByBle } from '../services/gudongBle'
import { useTheme } from '../state/ThemeProvider'
import { useUtility } from '../state/UtilityProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'
import { friendlyError } from '../utils/errors'
import { setScanHandler } from '../utils/scanEvents'

export function AccessControlPanel({
  incomingScan,
  incomingScanTs,
}: {
  incomingScan?: string
  incomingScanTs?: string
} = {}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { hbeu } = useUtility()

  const [session, setSession] = useState<GudongSession | null>(null)
  const [locks, setLocks] = useState<GudongLockItem[]>([])
  const [locksLoading, setLocksLoading] = useState(false)
  const [locksError, setLocksError] = useState<string | null>(null)
  const [unlockingId, setUnlockingId] = useState<string | null>(null)
  const [bleUnlockingId, setBleUnlockingId] = useState<string | null>(null)
  const [bleStage, setBleStage] = useState<string | null>(null)
  const [qrSheetOpen, setQrSheetOpen] = useState(false)
  const [scanUnlocking, setScanUnlocking] = useState(false)

  // 临时密码下发（/wxapps/order/issuedPassword：服务端强制生成随机 8 位，支持任意到期日期时间）
  const [tempPwdLock, setTempPwdLock] = useState<GudongLockItem | null>(null)
  const [tempPwdEndDate, setTempPwdEndDate] = useState<Date>(
    () => new Date(Date.now() + 2 * 60 * 60 * 1000),
  )
  const [tempPwdPickerMode, setTempPwdPickerMode] = useState<'date' | 'time' | null>(null)
  const [tempPwdBusy, setTempPwdBusy] = useState(false)
  const [tempPwdError, setTempPwdError] = useState<string | null>(null)
  const [tempPwdResult, setTempPwdResult] = useState<GudongTempPasswordResult | null>(null)

  const handledScanKeyRef = useRef<string>('')

  const [loginOpen, setLoginOpen] = useState(false)
  const [peopleId, setPeopleId] = useState('')
  const [peopleName, setPeopleName] = useState('')
  const [openId, setOpenId] = useState('')
  const [selectedSchool, setSelectedSchool] = useState<GudongSchoolItem>({
    schoolId: GUDONG_DEFAULT_SCHOOL_ID,
    schoolName: GUDONG_DEFAULT_SCHOOL_NAME,
  })
  const [schools, setSchools] = useState<GudongSchoolItem[]>([
    { schoolId: GUDONG_DEFAULT_SCHOOL_ID, schoolName: GUDONG_DEFAULT_SCHOOL_NAME },
  ])
  const [schoolsLoaded, setSchoolsLoaded] = useState(false)
  const [schoolsLoading, setSchoolsLoading] = useState(false)
  const [schoolsError, setSchoolsError] = useState<string | null>(null)
  const [schoolPickerOpen, setSchoolPickerOpen] = useState(false)
  const [schoolQuery, setSchoolQuery] = useState('')
  const [password, setPassword] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)
  const [loginError, setLoginError] = useState<string | null>(null)

  const loadSchools = useCallback(async (force = false) => {
    if (schoolsLoading || (schoolsLoaded && !force)) return
    setSchoolsLoading(true)
    setSchoolsError(null)
    try {
      const list = await fetchGudongSchools()
      setSchools(list)
      setSchoolsLoaded(true)
      setSelectedSchool((cur) => {
        const matched = list.find((item) => item.schoolId === cur.schoolId)
        return matched ?? cur
      })
    } catch (e) {
      setSchoolsError(friendlyError(e, '拉取学校列表失败，请重试'))
    } finally {
      setSchoolsLoading(false)
    }
  }, [schoolsLoaded, schoolsLoading])

  const filteredSchools = useMemo(() => {
    const q = schoolQuery.trim().toLowerCase()
    const base = !q
      ? schools
      : schools.filter(
          (item) =>
            item.schoolName.toLowerCase().includes(q) ||
            item.schoolId.toLowerCase().includes(q),
        )
    // 将默认学校（常德学院 13039）与当前选中项置顶，方便查找
    return [...base].sort((a, b) => {
      if (a.schoolId === selectedSchool.schoolId) return -1
      if (b.schoolId === selectedSchool.schoolId) return 1
      if (a.schoolId === GUDONG_DEFAULT_SCHOOL_ID) return -1
      if (b.schoolId === GUDONG_DEFAULT_SCHOOL_ID) return 1
      return 0
    })
  }, [schoolQuery, schools, selectedSchool.schoolId])

  const refreshLocks = useCallback(async (target: GudongSession) => {
    setLocksLoading(true)
    setLocksError(null)
    try {
      const res = await fetchGudongLocks(target)
      setSession(res.session)
      setLocks(res.locks)
    } catch (e) {
      setLocksError(friendlyError(e, '获取宿舍门锁列表失败，请稍后重试'))
    } finally {
      setLocksLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void loadGudongSession().then((saved) => {
      if (!active || !saved) return
      setSession(saved)
      void refreshLocks(saved)
    })
    return () => {
      active = false
    }
  }, [refreshLocks])

  const openLoginSheet = () => {
    setPeopleId((prev) => prev || session?.peopleId || hbeu?.sno || '')
    setPeopleName((prev) => prev || session?.peopleName || hbeu?.name || '')
    setOpenId((prev) => prev || session?.openId || '')
    if (session?.schoolId) {
      const found = schools.find((s) => s.schoolId === session.schoolId)
      setSelectedSchool(
        found ?? {
          schoolId: session.schoolId,
          schoolName:
            session.schoolId === GUDONG_DEFAULT_SCHOOL_ID
              ? GUDONG_DEFAULT_SCHOOL_NAME
              : `学校 ${session.schoolId}`,
        },
      )
    }
    setPassword('')
    setLoginError(null)
    setLoginOpen(true)
    void loadSchools(false)
  }

  const handleLogin = async () => {
    if (!peopleId.trim() || !peopleName.trim() || !password || !openId.trim()) {
      setLoginError('请完整填写学号、姓名、咕咚密码与 openId')
      return
    }
    if (!selectedSchool.schoolId) {
      setLoginError('请先选择所在学校')
      return
    }
    setLoginLoading(true)
    setLoginError(null)
    try {
      const nextSession = await loginGudong({
        peopleId,
        peopleName,
        openId,
        schoolId: selectedSchool.schoolId,
        password,
      })
      setSession(nextSession)
      setPassword('')
      setLoginOpen(false)
      showToast('咕咚登录成功，正在加载门禁列表…')
      await refreshLocks(nextSession)
    } catch (e) {
      setLoginError(friendlyError(e, '咕咚登录失败，请核对学号、姓名、密码、学校与 openId'))
    } finally {
      setLoginLoading(false)
    }
  }

  const handleLogout = () => {
    appAlert('退出咕咚账号？', '将立即清除本机 SecureStore 中保存的咕咚密码、openId 与登录令牌。', [
      { text: '取消', style: 'cancel' },
      {
        text: '退出登录',
        style: 'destructive',
        onPress: async () => {
          await clearGudongSession()
          setSession(null)
          setLocks([])
          setLocksError(null)
          showToast('已清除本机咕咚登录凭证')
        },
      },
    ])
  }

  const handleUnlock = async (lock: GudongLockItem, overrideKind?: GudongUnlockKind) => {
    if (!session || unlockingId || bleUnlockingId) return
    const targetKind = overrideKind ?? lock.kind
    setUnlockingId(lock.id)
    try {
      const res = await openGudongDoor(session, {
        locationID: lock.locationID,
        peopleID: lock.peopleID,
        kind: targetKind,
      })
      setSession(res.session)
      showToast(res.message || '开门指令已发送')
    } catch (e) {
      appAlert(
        '远程开门失败',
        `${friendlyError(e, '无法发送远程开锁指令')}\n\n可尝试同一行的「蓝牙开锁」，或使用上方「出示动态码 / 扫码开门」。`,
      )
    } finally {
      setUnlockingId(null)
    }
  }

  const handleBleUnlock = async (lock: GudongLockItem) => {
    if (!session || unlockingId || bleUnlockingId) return
    setBleUnlockingId(lock.id)
    setBleStage('准备蓝牙开锁…')
    try {
      const res = await unlockGudongByBle(session, lock, (stage) => {
        setBleStage(stage)
      })
      setSession(res.session)
      if (res.success) {
        showToast(res.message || '蓝牙开锁成功')
      } else {
        appAlert('蓝牙开锁未成功', res.message || '门锁应答失败，请靠近门锁重试。')
      }
    } catch (e) {
      appAlert(
        '蓝牙开锁失败',
        `${friendlyError(e, '无法完成蓝牙开锁')}\n\n请确认已开启手机蓝牙并授予附近设备权限，也可改用远程开门或二维码开门。`,
      )
    } finally {
      setBleUnlockingId(null)
      setBleStage(null)
    }
  }

  const handleScannedUnlock = useCallback(
    async (raw: string) => {
      if (!session || scanUnlocking) return
      setScanUnlocking(true)
      try {
        const res = await unlockGudongByQrScan(session, raw)
        setSession(res.session)
        showToast(res.message || '扫码开门指令已发送')
      } catch (e) {
        appAlert('扫码开门失败', friendlyError(e, '未能识别或开锁失败，请核对门锁二维码后重试'))
      } finally {
        setScanUnlocking(false)
      }
    },
    [scanUnlocking, session],
  )

  useEffect(() => {
    if (!session || !incomingScan?.trim()) return
    const key = `${incomingScanTs ?? ''}:${incomingScan}`
    if (handledScanKeyRef.current === key) return
    handledScanKeyRef.current = key
    void handleScannedUnlock(incomingScan)
  }, [handleScannedUnlock, incomingScan, incomingScanTs, session])

  const startQrScanUnlock = () => {
    if (!session || scanUnlocking) return
    setScanHandler((raw) => {
      void handleScannedUnlock(raw)
    })
    router.push({
      pathname: '/scan',
      params: {
        title: '咕咚扫码开门',
        hint: '对准门锁或门禁上的咕咚二维码即可自动开锁',
      },
    })
  }

  const openTempPwdSheet = (lock: GudongLockItem) => {
    setTempPwdLock(lock)
    const defaultEnd = new Date(Date.now() + 2 * 60 * 60 * 1000)
    defaultEnd.setSeconds(0, 0)
    setTempPwdEndDate(defaultEnd)
    setTempPwdPickerMode(null)
    setTempPwdError(null)
    setTempPwdResult(null)
  }

  const onTempPwdPickerChange = (event: DateTimePickerEvent, selected?: Date) => {
    const mode = tempPwdPickerMode
    setTempPwdPickerMode(null)
    if (event.type !== 'set' || !selected || !mode) return
    setTempPwdEndDate((prev) => {
      const next = new Date(prev.getTime())
      if (mode === 'date') {
        next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate())
      } else {
        next.setHours(selected.getHours(), selected.getMinutes(), 0, 0)
      }
      return next
    })
    setTempPwdError(null)
  }

  const submitTempPwd = async () => {
    if (!session || !tempPwdLock || tempPwdBusy) return
    if (tempPwdEndDate.getTime() <= Date.now() + 60 * 1000) {
      setTempPwdError('到期时间需要晚于当前时间，请重新选择')
      return
    }
    setTempPwdBusy(true)
    setTempPwdError(null)
    setTempPwdResult(null)
    try {
      const res = await issueGudongTempPassword(session, {
        locationID: tempPwdLock.locationID,
        endTime: tempPwdEndDate,
      })
      setSession(res.session)
      setTempPwdResult(res)
      showToast('临时密码已生成')
    } catch (e) {
      // 服务端报错 msg 原样显示
      setTempPwdError(e instanceof Error && e.message ? e.message : '下发临时密码失败')
    } finally {
      setTempPwdBusy(false)
    }
  }

  const toggleLockKind = (lockId: string) => {
    setLocks((prev) =>
      prev.map((item) => {
        if (item.id !== lockId) return item
        const nextKind: GudongUnlockKind = item.kind === 'lock' ? 'access' : 'lock'
        return {
          ...item,
          kind: nextKind,
          subtitle: [
            nextKind === 'access' ? '公共门禁' : '宿舍门锁',
            item.lockMacID ? '支持蓝牙' : '',
            `ID ${item.locationID}`,
          ]
            .filter(Boolean)
            .join(' · '),
        }
      }),
    )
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
        title="咕咚一键开门"
        note={session ? '刷新门锁' : '账号登录'}
        onPress={() => (session ? void refreshLocks(session) : openLoginSheet())}
      />

      <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
            <DoorOpen size={22} color={colors.indigo} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>
              {session ? `${session.peopleName}（${session.peopleId}）` : '咕咚智能 · 原生直连开门'}
            </Text>
            <Text style={styles.cardSub}>
              {session
                ? `已登录 · ${locks.length} 个可用门锁 / 门禁`
                : '无需打开微信 · 密码仅加密存本机 SecureStore'}
            </Text>
          </View>
          {session ? (
            <View style={styles.headerActions}>
              <PressableScale
                onPress={() => void refreshLocks(session)}
                style={styles.miniIconBtn}
                accessibilityLabel="刷新门锁列表"
              >
                {locksLoading ? (
                  <ActivityIndicator size="small" color={colors.indigo} />
                ) : (
                  <RefreshCw size={15} color={colors.indigo} />
                )}
              </PressableScale>
              <PressableScale
                onPress={handleLogout}
                style={[styles.miniIconBtn, { backgroundColor: colors.redSoft }]}
                accessibilityLabel="退出咕咚登录"
              >
                <LogOut size={15} color={colors.red} />
              </PressableScale>
            </View>
          ) : null}
        </View>

        {!session ? (
          <>
            <Text style={styles.cardDesc}>
              登录咕咚智能账号后，可在常院通内直接使用远程开门、出示动态门禁二维码、扫码开门及蓝牙近场开锁。账号密码与 openId 仅保存在本机硬件级加密存储（SecureStore），不会上传到第三方服务器。
            </Text>
            <PressableScale onPress={openLoginSheet} style={styles.primaryBtn}>
              <Unlock size={16} color={colors.onAccent} />
              <Text style={styles.primaryBtnText}>登录咕咚账号并绑定门锁</Text>
            </PressableScale>
          </>
        ) : (
          <>
            <View style={styles.qrQuickRow}>
              <PressableScale
                onPress={() => setQrSheetOpen(true)}
                style={[styles.qrQuickBtn, { flex: 1 }]}
              >
                <QrCode size={15} color={colors.indigo} />
                <Text style={styles.qrQuickBtnText}>出示动态码</Text>
              </PressableScale>
              <PressableScale
                onPress={startQrScanUnlock}
                disabled={scanUnlocking}
                style={[styles.qrQuickBtn, { flex: 1 }, scanUnlocking && { opacity: 0.65 }]}
              >
                {scanUnlocking ? (
                  <ActivityIndicator size="small" color={colors.indigo} />
                ) : (
                  <ScanLine size={15} color={colors.indigo} />
                )}
                <Text style={styles.qrQuickBtnText}>
                  {scanUnlocking ? '开锁中…' : '扫码开门'}
                </Text>
              </PressableScale>
            </View>

            {bleStage ? (
              <View style={styles.bleStagePill}>
                <ActivityIndicator size="small" color={colors.indigo} />
                <Text style={styles.bleStageText}>{bleStage}</Text>
              </View>
            ) : null}

            {locksLoading && locks.length === 0 ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="small" color={colors.indigo} />
                <Text style={styles.mutedText}>正在拉取名下房间与门禁…</Text>
              </View>
            ) : locksError ? (
              <View style={styles.errorWrap}>
                <Text style={styles.errorText}>{locksError}</Text>
                <View style={styles.btnRow}>
                  <PressableScale
                    onPress={() => void refreshLocks(session)}
                    style={[styles.outlineBtn, { flex: 1 }]}
                  >
                    <RefreshCw size={14} color={colors.indigo} />
                    <Text style={styles.outlineBtnText}>重试拉取</Text>
                  </PressableScale>
                  <PressableScale
                    onPress={openLoginSheet}
                    style={[styles.outlineBtn, { flex: 1 }]}
                  >
                    <KeyRound size={14} color={colors.indigo} />
                    <Text style={styles.outlineBtnText}>重新登录</Text>
                  </PressableScale>
                </View>
              </View>
            ) : locks.length === 0 ? (
              <View style={styles.centerBox}>
                <Text style={styles.mutedText}>暂未查询到绑定的宿舍门锁或门禁设备</Text>
                <PressableScale
                  onPress={() => void refreshLocks(session)}
                  style={[styles.outlineBtn, { paddingHorizontal: 18 }]}
                >
                  <RefreshCw size={14} color={colors.indigo} />
                  <Text style={styles.outlineBtnText}>重新查询</Text>
                </PressableScale>
              </View>
            ) : (
              <View style={styles.lockList}>
                {locks.map((lock) => {
                  const remoteBusy = unlockingId === lock.id
                  const bleBusy = bleUnlockingId === lock.id
                  const anyBusy = Boolean(unlockingId || bleUnlockingId)
                  return (
                    <View key={lock.id} style={styles.lockCard}>
                      <View style={styles.lockTopRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.lockName} numberOfLines={1}>
                            {lock.name}
                          </Text>
                          <Text style={styles.lockMeta} numberOfLines={1}>
                            {lock.subtitle}
                          </Text>
                        </View>
                        <PressableScale
                          onPress={() => toggleLockKind(lock.id)}
                          style={styles.kindChip}
                          accessibilityLabel="切换门锁或公共门禁模式"
                        >
                          <Text style={styles.kindChipText}>
                            {lock.kind === 'access' ? '切门锁' : '切门禁'}
                          </Text>
                        </PressableScale>
                      </View>
                      <View style={styles.lockActionRow}>
                        {lock.lockMacID ? (
                          <PressableScale
                            onPress={() => void handleBleUnlock(lock)}
                            disabled={anyBusy}
                            style={[
                              styles.bleBtn,
                              { flex: 1 },
                              anyBusy && !bleBusy && { opacity: 0.55 },
                            ]}
                          >
                            {bleBusy ? (
                              <ActivityIndicator size="small" color={colors.indigo} />
                            ) : (
                              <Bluetooth size={14} color={colors.indigo} />
                            )}
                            <Text style={styles.bleBtnText}>
                              {bleBusy ? '蓝牙开锁中…' : '蓝牙开锁'}
                            </Text>
                          </PressableScale>
                        ) : null}
                        <PressableScale
                          onPress={() => void handleUnlock(lock)}
                          disabled={anyBusy}
                          style={[
                            styles.unlockBtn,
                            { flex: 1 },
                            anyBusy && !remoteBusy && { opacity: 0.55 },
                          ]}
                        >
                          {remoteBusy ? (
                            <ActivityIndicator size="small" color={colors.onAccent} />
                          ) : (
                            <Unlock size={14} color={colors.onAccent} />
                          )}
                          <Text style={styles.unlockBtnText}>
                            {remoteBusy ? '开门中…' : '远程开门'}
                          </Text>
                        </PressableScale>
                      </View>
                      {lock.kind === 'lock' ? (
                        <PressableScale
                          onPress={() => openTempPwdSheet(lock)}
                          style={styles.tempPwdEntryBtn}
                        >
                          <KeyRound size={13} color={colors.indigo} />
                          <Text style={styles.tempPwdEntryText}>下发临时密码</Text>
                          <ChevronRight size={13} color={colors.subtle} />
                        </PressableScale>
                      ) : null}
                    </View>
                  )
                })}
              </View>
            )}
          </>
        )}
      </GlassSurface>

      <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
        <Text style={styles.tipsTitle}>门禁使用提示</Text>
        <View style={styles.tipRow}>
          <ShieldCheck size={15} color={colors.amber} />
          <Text style={styles.tipText}>
            咕咚登录密码、openId 与 auth_token 仅保存在本机 SecureStore 加密存储中，退出登录即刻销毁；密码传输前在本地做 MD5 摘要。
          </Text>
        </View>
        <View style={styles.tipRow}>
          <Bluetooth size={15} color={colors.indigo} />
          <Text style={styles.tipText}>
            使用蓝牙开锁时请保持手机蓝牙开启并靠近门锁，Android 12+ 需授予「附近设备」权限。
          </Text>
        </View>
        <View style={styles.tipRow}>
          <QrCode size={15} color={colors.green} />
          <Text style={styles.tipText}>
            动态门禁二维码每 30 秒自动刷新且不落盘缓存，切后台立即清空；请勿截屏或分享给他人代开。
          </Text>
        </View>
      </GlassSurface>

      <Sheet visible={loginOpen} onClose={() => setLoginOpen(false)} title="登录咕咚智能账号">
        <ScrollView
          style={{ maxHeight: 470 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.sheetBody}>
            <PressableScale
              onPress={() => {
                setLoginOpen(false)
                router.push('/gudong-openid-guide')
              }}
              style={styles.guideLinkBtn}
            >
              <HelpCircle size={15} color={colors.indigo} />
              <Text style={styles.guideLinkText}>
                如何获取 openId？（含 Reqable 教程与一键复制 AI 抓包指令）
              </Text>
            </PressableScale>

            <Text style={styles.fieldLabel}>微信 openId（必填，抓一次永久存本机）</Text>
            <View style={styles.openIdRow}>
              <TextInput
                value={openId}
                onChangeText={(t) => {
                  setOpenId(t)
                  setLoginError(null)
                }}
                placeholder="粘贴 getAppletOpenID 返回的 openid"
                placeholderTextColor={colors.subtle}
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
              />
              <PressableScale
                onPress={async () => {
                  const text = (await Clipboard.getStringAsync()).trim()
                  if (!text) {
                    showToast('剪贴板为空')
                    return
                  }
                  setOpenId(text)
                  setLoginError(null)
                  showToast('已粘贴 openId')
                }}
                style={styles.pasteChip}
              >
                <Text style={styles.pasteChipText}>粘贴</Text>
              </PressableScale>
            </View>

            <Text style={styles.fieldLabel}>学号（peopleId）</Text>
            <TextInput
              value={peopleId}
              onChangeText={(t) => {
                setPeopleId(t)
                setLoginError(null)
              }}
              placeholder="请输入你的学号"
              placeholderTextColor={colors.subtle}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
            <Text style={styles.fieldLabel}>姓名（peopleName）</Text>
            <TextInput
              value={peopleName}
              onChangeText={(t) => {
                setPeopleName(t)
                setLoginError(null)
              }}
              placeholder="请输入你的真实姓名"
              placeholderTextColor={colors.subtle}
              style={styles.input}
            />
            <Text style={styles.fieldLabel}>所在学校（点击选择）</Text>
            <PressableScale
              onPress={() => {
                setSchoolQuery('')
                setSchoolPickerOpen(true)
                void loadSchools(false)
              }}
              style={styles.schoolSelectBtn}
            >
              <Building2 size={15} color={colors.indigo} />
              <Text style={styles.schoolSelectName} numberOfLines={1}>
                {selectedSchool.schoolName}
              </Text>
              <Text style={styles.schoolSelectCode}>{selectedSchool.schoolId}</Text>
              <ChevronRight size={15} color={colors.subtle} />
            </PressableScale>
            <Text style={styles.fieldLabel}>咕咚登录密码（仅存本机 SecureStore）</Text>
            <TextInput
              value={password}
              onChangeText={(t) => {
                setPassword(t)
                setLoginError(null)
              }}
              placeholder="请输入咕咚登录密码"
              placeholderTextColor={colors.subtle}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
            {loginError ? <Text style={styles.errorText}>{loginError}</Text> : null}
            <PressableScale
              onPress={() => void handleLogin()}
              disabled={loginLoading}
              style={[styles.primaryBtn, loginLoading && { opacity: 0.65 }]}
            >
              {loginLoading ? (
                <ActivityIndicator size="small" color={colors.onAccent} />
              ) : (
                <Unlock size={15} color={colors.onAccent} />
              )}
              <Text style={styles.primaryBtnText}>
                {loginLoading ? '正在登录…' : '登录并拉取门锁'}
              </Text>
            </PressableScale>
          </View>
        </ScrollView>
      </Sheet>

      <Sheet
        visible={schoolPickerOpen}
        onClose={() => setSchoolPickerOpen(false)}
        title="选择学校"
        subtitle="数据来自咕咚智能学校列表（前为学校名，后为学校码）"
      >
        <View style={styles.schoolSearchBox}>
          <Search size={15} color={colors.subtle} />
          <TextInput
            value={schoolQuery}
            onChangeText={setSchoolQuery}
            placeholder="搜索学校名或学校码（如 常德 / 13039）"
            placeholderTextColor={colors.subtle}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.schoolSearchInput}
          />
        </View>
        {schoolsLoading && schools.length <= 1 ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={colors.indigo} />
            <Text style={styles.mutedText}>正在拉取学校列表…</Text>
          </View>
        ) : schoolsError && schools.length <= 1 ? (
          <View style={styles.centerBox}>
            <Text style={styles.errorText}>{schoolsError}</Text>
            <PressableScale
              onPress={() => void loadSchools(true)}
              style={[styles.outlineBtn, { paddingHorizontal: 18 }]}
            >
              <RefreshCw size={14} color={colors.indigo} />
              <Text style={styles.outlineBtnText}>重试拉取</Text>
            </PressableScale>
          </View>
        ) : (
          <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
            {filteredSchools.map((item) => {
              const active = item.schoolId === selectedSchool.schoolId
              return (
                <PressableScale
                  key={item.schoolId}
                  onPress={() => {
                    setSelectedSchool(item)
                    setLoginError(null)
                    setSchoolPickerOpen(false)
                  }}
                  style={[
                    styles.schoolOptionRow,
                    active && { backgroundColor: colors.indigoSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.schoolOptionName,
                      active && { color: colors.indigo },
                    ]}
                    numberOfLines={1}
                  >
                    {item.schoolName}
                  </Text>
                  <Text
                    style={[
                      styles.schoolOptionCode,
                      active && { color: colors.indigo },
                    ]}
                  >
                    {item.schoolId}
                  </Text>
                  {active ? <Check size={15} color={colors.indigo} /> : null}
                </PressableScale>
              )
            })}
          </ScrollView>
        )}
      </Sheet>

      <Sheet
        visible={Boolean(tempPwdLock)}
        onClose={() => {
          setTempPwdPickerMode(null)
          setTempPwdLock(null)
        }}
        title="下发临时密码"
        subtitle={
          tempPwdLock
            ? `${tempPwdLock.name} · 服务端生成随机 8 位数字密码`
            : undefined
        }
      >
        <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
          <Text style={styles.fieldLabel}>到期时间（endTime，可任意选择日期与时间）</Text>
          <View style={styles.endTimeDisplay}>
            <Text style={styles.endTimeText}>{formatGudongDateTime(tempPwdEndDate)}</Text>
          </View>

          <View style={styles.pickerBtnRow}>
            <PressableScale
              onPress={() => setTempPwdPickerMode('date')}
              style={[styles.outlineBtn, { flex: 1 }]}
            >
              <CalendarDays size={14} color={colors.indigo} />
              <Text style={styles.outlineBtnText}>选择到期日期</Text>
            </PressableScale>
            <PressableScale
              onPress={() => setTempPwdPickerMode('time')}
              style={[styles.outlineBtn, { flex: 1 }]}
            >
              <Clock3 size={14} color={colors.indigo} />
              <Text style={styles.outlineBtnText}>选择到期时间</Text>
            </PressableScale>
          </View>

          <Text style={styles.fieldLabel}>快捷设置到期时间</Text>
          <View style={styles.durationRow}>
            {[
              {
                label: '2 小时后',
                build: () => {
                  const d = new Date(Date.now() + 2 * 60 * 60 * 1000)
                  d.setSeconds(0, 0)
                  return d
                },
              },
              {
                label: '今晚 23:59',
                build: () => {
                  const d = new Date()
                  d.setHours(23, 59, 0, 0)
                  return d
                },
              },
              {
                label: '明天此时',
                build: () => {
                  const d = new Date(Date.now() + 24 * 60 * 60 * 1000)
                  d.setSeconds(0, 0)
                  return d
                },
              },
              {
                label: '7 天后',
                build: () => {
                  const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
                  d.setSeconds(0, 0)
                  return d
                },
              },
            ].map((opt) => (
              <PressableScale
                key={opt.label}
                onPress={() => {
                  setTempPwdEndDate(opt.build())
                  setTempPwdError(null)
                }}
                style={styles.durationChip}
              >
                <Text style={styles.durationText}>{opt.label}</Text>
              </PressableScale>
            ))}
          </View>

          {tempPwdPickerMode ? (
            <DateTimePicker
              value={tempPwdEndDate}
              mode={tempPwdPickerMode}
              is24Hour
              minimumDate={tempPwdPickerMode === 'date' ? new Date() : undefined}
              onChange={onTempPwdPickerChange}
            />
          ) : null}

          {tempPwdError ? <Text style={styles.errorText}>{tempPwdError}</Text> : null}

          {tempPwdResult ? (
            <View style={styles.tempPwdResultBox}>
              <Text style={styles.tempPwdResultTitle}>随机 8 位临时密码已生成</Text>
              <View style={styles.tempPwdCodeRow}>
                <Text style={styles.tempPwdCode}>{tempPwdResult.password}</Text>
                <PressableScale
                  onPress={async () => {
                    await Clipboard.setStringAsync(tempPwdResult.password)
                    showToast('已复制 8 位临时密码')
                  }}
                  style={styles.pasteChip}
                >
                  <Copy size={13} color={colors.indigo} />
                  <Text style={styles.pasteChipText}>复制</Text>
                </PressableScale>
              </View>
              <Text style={styles.tempPwdValidText}>
                有效期至：{tempPwdResult.endTime}
              </Text>
              <Text style={styles.tempPwdHintText}>
                触摸唤醒门锁后等待30秒左右，输入密码，确认按#号键
              </Text>
            </View>
          ) : null}

          <PressableScale
            onPress={() => void submitTempPwd()}
            disabled={tempPwdBusy}
            style={[styles.primaryBtn, { marginTop: 12 }, tempPwdBusy && { opacity: 0.65 }]}
          >
            {tempPwdBusy ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <KeyRound size={15} color={colors.onAccent} />
            )}
            <Text style={styles.primaryBtnText}>
              {tempPwdBusy ? '正在生成并下发…' : '生成随机 8 位临时密码'}
            </Text>
          </PressableScale>
        </ScrollView>
      </Sheet>

      <GudongQrSheet
        open={qrSheetOpen}
        onClose={() => setQrSheetOpen(false)}
        session={session}
        onSessionUpdate={setSession}
      />
    </ScrollView>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: { paddingHorizontal: 16, paddingTop: 12 },
    tempPwdEntryBtn: {
      marginTop: 8,
      height: 34,
      borderRadius: 12,
      paddingHorizontal: 10,
      backgroundColor: colors.surface,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    tempPwdEntryText: {
      flex: 1,
      color: colors.indigo,
      fontSize: 12,
      fontWeight: '700',
    },
    endTimeDisplay: {
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      marginBottom: 10,
    },
    endTimeText: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '800',
      fontFamily: 'monospace',
      letterSpacing: 0.5,
    },
    pickerBtnRow: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 12,
    },
    durationRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 10,
    },
    durationChip: {
      paddingHorizontal: 12,
      height: 32,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    durationText: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '700',
    },
    tempPwdResultBox: {
      marginTop: 8,
      padding: 14,
      borderRadius: 16,
      backgroundColor: colors.greenSoft,
    },
    tempPwdResultTitle: {
      color: colors.green,
      fontSize: 12.5,
      fontWeight: '700',
    },
    tempPwdCodeRow: {
      marginTop: 8,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    tempPwdCode: {
      color: colors.text,
      fontSize: 22,
      fontWeight: '800',
      letterSpacing: 2.5,
      fontFamily: 'monospace',
    },
    tempPwdValidText: {
      marginTop: 8,
      color: colors.text,
      fontSize: 12,
      fontWeight: '700',
    },
    tempPwdHintText: {
      marginTop: 5,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 18,
    },
    card: {
      borderRadius: 20,
      marginBottom: 12,
    },
    cardInner: {
      padding: 16,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    miniIconBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.indigoSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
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
    cardSub: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 11,
      fontFamily: PAPER_BODY_FONT,
    },
    centerBox: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      paddingVertical: 20,
    },
    mutedText: {
      fontSize: 12.5,
      color: colors.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    errorWrap: {
      marginTop: 10,
      gap: 8,
    },
    errorText: {
      marginTop: 6,
      color: colors.red,
      fontSize: 12,
      lineHeight: 18,
    },
    qrQuickRow: {
      marginTop: 12,
      flexDirection: 'row',
      gap: 10,
    },
    qrQuickBtn: {
      height: 42,
      borderRadius: 14,
      backgroundColor: colors.indigoSoft,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    qrQuickBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.indigo,
    },
    bleStagePill: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: colors.indigoSoft,
    },
    bleStageText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.indigo,
      fontFamily: PAPER_BODY_FONT,
    },
    lockList: {
      marginTop: 12,
      gap: 10,
    },
    lockCard: {
      padding: 12,
      borderRadius: 18,
      backgroundColor: colors.surfaceAlt,
      gap: 10,
    },
    lockTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    lockActionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    lockName: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
      fontFamily: PAPER_SERIF_FONT,
    },
    lockMeta: {
      marginTop: 2,
      fontSize: 11,
      color: colors.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    kindChip: {
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    kindChipText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.muted,
    },
    bleBtn: {
      height: 38,
      paddingHorizontal: 12,
      borderRadius: 999,
      backgroundColor: colors.indigoSoft,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },
    bleBtnText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.indigo,
    },
    unlockBtn: {
      height: 38,
      paddingHorizontal: 12,
      borderRadius: 999,
      backgroundColor: colors.indigo,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },
    unlockBtnText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.onAccent,
    },
    guideLinkBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 14,
      backgroundColor: colors.indigoSoft,
      marginBottom: 4,
    },
    guideLinkText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '700',
      color: colors.indigo,
      lineHeight: 17,
    },
    openIdRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 4,
    },
    pasteChip: {
      height: 42,
      paddingHorizontal: 14,
      borderRadius: 11,
      backgroundColor: colors.indigoSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pasteChipText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.indigo,
    },
    cardDesc: {
      marginTop: 10,
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 18,
      fontFamily: PAPER_BODY_FONT,
    },
    primaryBtn: {
      marginTop: 14,
      height: 44,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: colors.indigo,
    },
    primaryBtnText: {
      color: colors.onAccent,
      fontSize: 13,
      fontWeight: '700',
    },
    btnRow: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    outlineBtn: {
      height: 42,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigoSoft,
    },
    outlineBtnText: {
      color: colors.indigo,
      fontSize: 12.5,
      fontWeight: '700',
    },
    tipsTitle: {
      color: colors.text,
      fontSize: 13.5,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '700',
      marginBottom: 10,
    },
    tipRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginBottom: 9,
    },
    tipText: {
      flex: 1,
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 17.5,
    },
    sheetBody: {
      paddingBottom: 14,
    },
    fieldLabel: {
      marginTop: 10,
      marginBottom: 6,
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '600',
    },
    input: {
      height: 42,
      borderRadius: 11,
      paddingHorizontal: 12,
      backgroundColor: colors.surfaceAlt,
      color: colors.text,
      fontSize: 12.5,
      marginBottom: 4,
    },
    schoolSelectBtn: {
      height: 44,
      borderRadius: 11,
      paddingHorizontal: 12,
      backgroundColor: colors.surfaceAlt,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 4,
    },
    schoolSelectName: {
      flex: 1,
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.text,
      fontFamily: PAPER_SERIF_FONT,
    },
    schoolSelectCode: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.subtle,
      fontVariant: ['tabular-nums'],
    },
    schoolSearchBox: {
      height: 42,
      borderRadius: 12,
      paddingHorizontal: 12,
      backgroundColor: colors.surfaceAlt,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 10,
    },
    schoolSearchInput: {
      flex: 1,
      fontSize: 13,
      color: colors.text,
      fontFamily: PAPER_BODY_FONT,
    },
    schoolOptionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 12,
      borderRadius: 14,
      marginBottom: 4,
    },
    schoolOptionName: {
      flex: 1,
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      fontFamily: PAPER_BODY_FONT,
    },
    schoolOptionCode: {
      fontSize: 12.5,
      fontWeight: '600',
      color: colors.subtle,
      fontVariant: ['tabular-nums'],
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

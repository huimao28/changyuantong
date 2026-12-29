import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Clipboard from 'expo-clipboard'
import * as IntentLauncher from 'expo-intent-launcher'
import { router } from 'expo-router'
import {
  Bluetooth,
  Copy,
  DoorOpen,
  HelpCircle,
  KeyRound,
  LockKeyhole,
  LogOut,
  MessageCircle,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Unlock,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useState } from 'react'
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
import { GudongQrSheet } from './GudongQrSheet'
import { GlassSurface, PaperSectionHeader } from './PaperUI'
import { PressableScale } from './PressableScale'
import { showToast } from './Toast'
import { Sheet } from './ui'
import {
  buildGudongWechatScheme,
  GUDONG_DEFAULT_NAME,
  GUDONG_DEFAULT_PACKAGE,
  GUDONG_WECHAT_APP_ID,
  GUDONG_WECHAT_DEFAULT_PATH,
  GUDONG_WECHAT_ORIGINAL_ID,
  GUDONG_WECHAT_SHORT_LINK,
} from '../config'
import {
  clearGudongSession,
  fetchGudongLocks,
  GUDONG_DEFAULT_SCHOOL_ID,
  loadGudongSession,
  loginGudong,
  openGudongDoor,
  unlockGudongByQrScan,
  type GudongLockItem,
  type GudongSession,
  type GudongUnlockKind,
} from '../services/gudong'
import { unlockGudongByBle } from '../services/gudongBle'
import { useTheme } from '../state/ThemeProvider'
import { useUtility } from '../state/UtilityProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'
import { friendlyError } from '../utils/errors'
import { setScanHandler } from '../utils/scanEvents'

const ACCESS_CONFIG_KEY = 'cyt.access.gudong.v1'

interface GudongConfig {
  wechatPath: string
  wechatShortLink: string
  packageName: string
  customUrl: string
  roomNote: string
}

const DEFAULT_GUDONG: GudongConfig = {
  wechatPath: GUDONG_WECHAT_DEFAULT_PATH,
  wechatShortLink: GUDONG_WECHAT_SHORT_LINK,
  packageName: GUDONG_DEFAULT_PACKAGE,
  customUrl: '',
  roomNote: '',
}

async function openWeChat(): Promise<boolean> {
  try {
    const canOpen = await Linking.canOpenURL('weixin://')
    if (canOpen) {
      await Linking.openURL('weixin://')
      return true
    }
  } catch {
    /* 尝试 Android 包名拉起 */
  }
  if (Platform.OS === 'android') {
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.MAIN', {
        packageName: 'com.tencent.mm',
        category: 'android.intent.category.LAUNCHER',
      })
      return true
    } catch {
      try {
        await Linking.openURL('intent://#Intent;package=com.tencent.mm;end')
        return true
      } catch {
        return false
      }
    }
  }
  return false
}

export function AccessControlPanel() {
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { hbeu } = useUtility()

  const [config, setConfig] = useState<GudongConfig>(DEFAULT_GUDONG)
  const [editOpen, setEditOpen] = useState(false)
  const [draft, setDraft] = useState<GudongConfig>(DEFAULT_GUDONG)

  const [session, setSession] = useState<GudongSession | null>(null)
  const [locks, setLocks] = useState<GudongLockItem[]>([])
  const [locksLoading, setLocksLoading] = useState(false)
  const [locksError, setLocksError] = useState<string | null>(null)
  const [unlockingId, setUnlockingId] = useState<string | null>(null)
  const [bleUnlockingId, setBleUnlockingId] = useState<string | null>(null)
  const [bleStage, setBleStage] = useState<string | null>(null)
  const [qrSheetOpen, setQrSheetOpen] = useState(false)
  const [scanUnlocking, setScanUnlocking] = useState(false)

  const [loginOpen, setLoginOpen] = useState(false)
  const [peopleId, setPeopleId] = useState('')
  const [peopleName, setPeopleName] = useState('')
  const [openId, setOpenId] = useState('')
  const [schoolId, setSchoolId] = useState(GUDONG_DEFAULT_SCHOOL_ID)
  const [password, setPassword] = useState('')
  const [loginLoading, setLoginLoading] = useState(false)
  const [loginError, setLoginError] = useState<string | null>(null)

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
    void AsyncStorage.getItem(ACCESS_CONFIG_KEY).then((raw) => {
      if (!active || !raw) return
      try {
        const parsed = JSON.parse(raw) as Partial<GudongConfig>
        const next: GudongConfig = {
          wechatPath: parsed.wechatPath?.trim() || GUDONG_WECHAT_DEFAULT_PATH,
          wechatShortLink: parsed.wechatShortLink?.trim() || GUDONG_WECHAT_SHORT_LINK,
          packageName: parsed.packageName?.trim() || '',
          customUrl: parsed.customUrl?.trim() || '',
          roomNote: parsed.roomNote?.trim() || '',
        }
        setConfig(next)
        setDraft(next)
      } catch {
        /* 忽略损坏配置 */
      }
    })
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
    setSchoolId((prev) => prev || session?.schoolId || GUDONG_DEFAULT_SCHOOL_ID)
    setPassword('')
    setLoginError(null)
    setLoginOpen(true)
  }

  const handleLogin = async () => {
    if (!peopleId.trim() || !peopleName.trim() || !password || !openId.trim()) {
      setLoginError('请完整填写学号、姓名、咕咚密码与 openId')
      return
    }
    setLoginLoading(true)
    setLoginError(null)
    try {
      const nextSession = await loginGudong({
        peopleId,
        peopleName,
        openId,
        schoolId: schoolId.trim() || GUDONG_DEFAULT_SCHOOL_ID,
        password,
      })
      setSession(nextSession)
      setPassword('')
      setLoginOpen(false)
      showToast('咕咚登录成功，正在加载门禁列表…')
      await refreshLocks(nextSession)
    } catch (e) {
      setLoginError(friendlyError(e, '咕咚登录失败，请核对学号、姓名、密码与 openId'))
    } finally {
      setLoginLoading(false)
    }
  }

  const handleLogout = () => {
    appAlert('退出咕咚账号？', '将立即清除本机 SecureStore 中保存的咕咚密码与登录令牌。', [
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
        `${friendlyError(e, '无法发送远程开锁指令')}\n\n可尝试同一行的「蓝牙」开锁、上方「出示动态码 / 扫码开门」，或使用下方微信降级入口。`,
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
        `${friendlyError(e, '无法完成蓝牙开锁')}\n\n请确认已开启手机蓝牙并授予附近设备权限，也可改用远程开门、二维码开门或微信降级入口。`,
      )
    } finally {
      setBleUnlockingId(null)
      setBleStage(null)
    }
  }

  const startQrScanUnlock = () => {
    if (!session || scanUnlocking) return
    setScanHandler((raw) => {
      void (async () => {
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
      })()
    })
    router.push({
      pathname: '/scan',
      params: {
        title: '咕咚扫码开门',
        hint: '对准门锁或门禁上的咕咚二维码即可自动开锁',
      },
    })
  }

  const toggleLockKind = (lockId: string) => {
    setLocks((prev) =>
      prev.map((item) => {
        if (item.id !== lockId) return item
        const nextKind: GudongUnlockKind = item.kind === 'lock' ? 'access' : 'lock'
        return {
          ...item,
          kind: nextKind,
          subtitle: `${nextKind === 'access' ? '公共门禁' : '宿舍门锁'} · ID ${item.locationID}`,
        }
      }),
    )
  }

  const saveConfig = useCallback(() => {
    const next: GudongConfig = {
      wechatPath: draft.wechatPath.trim() || GUDONG_WECHAT_DEFAULT_PATH,
      wechatShortLink: draft.wechatShortLink.trim() || GUDONG_WECHAT_SHORT_LINK,
      packageName: draft.packageName.trim(),
      customUrl: draft.customUrl.trim(),
      roomNote: draft.roomNote.trim(),
    }
    setConfig(next)
    void AsyncStorage.setItem(ACCESS_CONFIG_KEY, JSON.stringify(next)).catch(() => undefined)
    setEditOpen(false)
  }, [draft])

  const openViaWeChatShortLink = useCallback(async () => {
    const shortLink = config.wechatShortLink.trim() || GUDONG_WECHAT_SHORT_LINK
    await Clipboard.setStringAsync(shortLink).catch(() => undefined)
    showToast('已复制咕咚智能小程序短链，正在打开微信…')
    const opened = await openWeChat()
    if (!opened) {
      appAlert(
        '已复制小程序链接',
        `未能自动拉起微信，已将「${shortLink}」复制到剪贴板，请手动打开微信粘贴即可进入咕咚智能门禁。`,
      )
    }
  }, [config.wechatShortLink])

  const copyShortLinkOnly = useCallback(async () => {
    const link = config.wechatShortLink.trim() || GUDONG_WECHAT_SHORT_LINK
    try {
      await Clipboard.setStringAsync(link)
      showToast('已复制咕咚智能小程序短链')
    } catch {
      appAlert('复制失败', '请稍后重试。')
    }
  }, [config.wechatShortLink])

  const openGudongDirect = useCallback(async () => {
    const custom = config.customUrl.trim()
    if (custom) {
      try {
        if (/^https?:\/\//i.test(custom)) {
          router.push({ pathname: '/webview', params: { url: custom, title: GUDONG_DEFAULT_NAME } })
          return
        }
        await Linking.openURL(custom)
        return
      } catch {
        /* 回退到微信短链方式 */
      }
    }
    await openViaWeChatShortLink()
  }, [config.customUrl, openViaWeChatShortLink])

  const tryWechatPlainScheme = useCallback(async () => {
    const shortLink = config.wechatShortLink.trim() || GUDONG_WECHAT_SHORT_LINK
    await Clipboard.setStringAsync(shortLink).catch(() => undefined)
    try {
      await Linking.openURL(buildGudongWechatScheme(config.wechatPath))
    } catch {
      await openViaWeChatShortLink()
    }
  }, [config.wechatPath, config.wechatShortLink, openViaWeChatShortLink])

  const shortLink = config.wechatShortLink.trim() || GUDONG_WECHAT_SHORT_LINK

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: Math.max(insets.bottom, 12) + 104 },
      ]}
    >
      <PaperSectionHeader
        title="咕咚一键开门（Beta）"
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
              登录咕咚智能账号后，可在常院通内直接使用远程开门、出示动态门禁二维码、扫码开门及蓝牙近场开锁。账号密码仅保存在本机硬件级加密存储（SecureStore），不会上传到第三方服务器。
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
                    </View>
                  )
                })}
              </View>
            )}
          </>
        )}
      </GlassSurface>

      <PaperSectionHeader
        title="微信快捷降级入口"
        note="配置入口"
        onPress={() => {
          setDraft(config)
          setEditOpen(true)
        }}
      />

      <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
            <LockKeyhole size={20} color={colors.indigo} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>咕咚智能 · 微信小程序兜底</Text>
            <Text style={styles.cardSub}>
              {config.roomNote
                ? `宿舍备注：${config.roomNote} · ${GUDONG_WECHAT_APP_ID}`
                : `直连不可用时可随时切回微信 · ${GUDONG_WECHAT_APP_ID}`}
            </Text>
          </View>
        </View>

        <View style={styles.linkBadge}>
          <MessageCircle size={13} color={colors.indigo} />
          <Text style={styles.linkBadgeText} numberOfLines={1}>
            {shortLink}
          </Text>
        </View>

        <Text style={styles.cardDesc}>
          若网络波动或需蓝牙近场开锁，可点击下方按钮复制小程序短链并拉起微信进入「咕咚智能」。
        </Text>

        <PressableScale onPress={() => void openGudongDirect()} style={styles.primaryBtn}>
          <MessageCircle size={16} color={colors.onAccent} />
          <Text style={styles.primaryBtnText}>复制短链并打开微信</Text>
        </PressableScale>

        <View style={styles.btnRow}>
          <PressableScale
            onPress={() => void tryWechatPlainScheme()}
            style={[styles.outlineBtn, { flex: 1 }]}
          >
            <KeyRound size={15} color={colors.indigo} />
            <Text style={styles.outlineBtnText}>尝试 Scheme 直跳</Text>
          </PressableScale>
          <PressableScale onPress={() => void copyShortLinkOnly()} style={styles.secondaryBtn}>
            <Copy size={16} color={colors.indigo} />
          </PressableScale>
        </View>
      </GlassSurface>

      <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
        <Text style={styles.tipsTitle}>门禁使用提示</Text>
        <View style={styles.tipRow}>
          <ShieldCheck size={15} color={colors.amber} />
          <Text style={styles.tipText}>
            咕咚登录密码与 auth_token 仅保存在本机 SecureStore 加密存储中，退出登录即刻销毁；密码传输前在本地做 MD5 摘要。
          </Text>
        </View>
        <View style={styles.tipRow}>
          <Bluetooth size={15} color={colors.indigo} />
          <Text style={styles.tipText}>
            如宿舍门锁仅支持蓝牙近场开锁或远程开锁暂不可用，请使用上方「复制短链并打开微信」降级入口。
          </Text>
        </View>
        <View style={styles.tipRow}>
          <QrCode size={15} color={colors.green} />
          <Text style={styles.tipText}>
            小程序原始 ID：{GUDONG_WECHAT_ORIGINAL_ID}。也可在小程序右上角「··· → 添加到桌面」创建桌面开锁快捷方式。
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
            <Text style={styles.fieldLabel}>学校 ID（常德学院默认 13039）</Text>
            <TextInput
              value={schoolId}
              onChangeText={(t) => {
                setSchoolId(t)
                setLoginError(null)
              }}
              placeholder={GUDONG_DEFAULT_SCHOOL_ID}
              placeholderTextColor={colors.subtle}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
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

      <GudongQrSheet
        open={qrSheetOpen}
        onClose={() => setQrSheetOpen(false)}
        session={session}
        onSessionUpdate={setSession}
      />

      <Sheet visible={editOpen} onClose={() => setEditOpen(false)} title="配置咕咚智能入口">
        <View style={styles.sheetBody}>
          <Text style={styles.fieldLabel}>小程序启动路径（明文 URL Scheme path）</Text>
          <TextInput
            value={draft.wechatPath}
            onChangeText={(text) => setDraft((prev) => ({ ...prev, wechatPath: text }))}
            placeholder={GUDONG_WECHAT_DEFAULT_PATH}
            placeholderTextColor={colors.subtle}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <Text style={styles.fieldLabel}>微信小程序短链（兜底备用）</Text>
          <TextInput
            value={draft.wechatShortLink}
            onChangeText={(text) => setDraft((prev) => ({ ...prev, wechatShortLink: text }))}
            placeholder={GUDONG_WECHAT_SHORT_LINK}
            placeholderTextColor={colors.subtle}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <Text style={styles.fieldLabel}>宿舍房间备注（仅本机显示，可选）</Text>
          <TextInput
            value={draft.roomNote}
            onChangeText={(text) => setDraft((prev) => ({ ...prev, roomNote: text }))}
            placeholder="例如 1号栋-3层-301"
            placeholderTextColor={colors.subtle}
            style={styles.input}
          />
          <Text style={styles.fieldLabel}>自定义直达链接（如支付宝版或完整 Scheme，可选）</Text>
          <TextInput
            value={draft.customUrl}
            onChangeText={(text) => setDraft((prev) => ({ ...prev, customUrl: text }))}
            placeholder="留空则默认使用微信短链方式"
            placeholderTextColor={colors.subtle}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <PressableScale onPress={saveConfig} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>保存门禁配置</Text>
          </PressableScale>
        </View>
      </Sheet>
    </ScrollView>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: { paddingHorizontal: 16, paddingTop: 12 },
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
    linkBadge: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: 11,
      backgroundColor: colors.indigoSoft,
    },
    linkBadgeText: {
      flex: 1,
      color: colors.indigo,
      fontSize: 11.5,
      fontWeight: '600',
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
    secondaryBtn: {
      width: 42,
      height: 42,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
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
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

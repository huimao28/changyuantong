import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Clipboard from 'expo-clipboard'
import * as IntentLauncher from 'expo-intent-launcher'
import { router } from 'expo-router'
import {
  Bluetooth,
  Copy,
  DoorOpen,
  KeyRound,
  LockKeyhole,
  LogOut,
  MessageCircle,
  QrCode,
  RefreshCw,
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
  loadGudongSession,
  loginGudong,
  openGudongDoor,
  type GudongLockItem,
  type GudongSession,
  type GudongUnlockKind,
} from '../services/gudong'
import { useTheme } from '../state/ThemeProvider'
import { useUtility } from '../state/UtilityProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'
import { friendlyError } from '../utils/errors'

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

  const [loginOpen, setLoginOpen] = useState(false)
  const [peopleId, setPeopleId] = useState('')
  const [peopleName, setPeopleName] = useState('')
  const [schoolId, setSchoolId] = useState('')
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
    setSchoolId((prev) => prev || session?.schoolId || '')
    setPassword('')
    setLoginError(null)
    setLoginOpen(true)
  }

  const handleLogin = async () => {
    if (!peopleId.trim() || !peopleName.trim() || !password) {
      setLoginError('请完整填写学号、姓名和咕咚登录密码')
      return
    }
    setLoginLoading(true)
    setLoginError(null)
    try {
      const nextSession = await loginGudong({
        peopleId,
        peopleName,
        schoolId,
        password,
      })
      setSession(nextSession)
      setPassword('')
      setLoginOpen(false)
      showToast('咕咚登录成功，正在加载门禁列表…')
      await refreshLocks(nextSession)
    } catch (e) {
      setLoginError(friendlyError(e, '咕咚登录失败，请核对学号、姓名、密码与学校 ID'))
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
    if (!session || unlockingId) return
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
        '一键开门失败',
        `${friendlyError(e, '无法发送开锁指令')}\n\n如设备类型识别有误，可点击右侧「切门禁/门锁」重试，或使用下方微信降级入口。`,
      )
    } finally {
      setUnlockingId(null)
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
              登录咕咚智能账号后，可直接拉取你名下的宿舍门锁与楼栋门禁，在常院通内一键发送开门指令。账号密码仅保存在本机硬件级加密存储（SecureStore），不会上传到第三方服务器。
            </Text>
            <PressableScale onPress={openLoginSheet} style={styles.primaryBtn}>
              <Unlock size={16} color={colors.onAccent} />
              <Text style={styles.primaryBtnText}>登录咕咚账号并绑定门锁</Text>
            </PressableScale>
          </>
        ) : locksLoading && locks.length === 0 ? (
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
              const busy = unlockingId === lock.id
              return (
                <View key={lock.id} style={styles.lockRow}>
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
                  <PressableScale
                    onPress={() => void handleUnlock(lock)}
                    disabled={Boolean(unlockingId)}
                    style={[styles.unlockBtn, busy && { opacity: 0.7 }]}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color={colors.onAccent} />
                    ) : (
                      <Unlock size={14} color={colors.onAccent} />
                    )}
                    <Text style={styles.unlockBtnText}>开门</Text>
                  </PressableScale>
                </View>
              )
            })}
          </View>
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
        <View style={styles.sheetBody}>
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
          <Text style={styles.fieldLabel}>学校 ID（schoolId，如已知请填写）</Text>
          <TextInput
            value={schoolId}
            onChangeText={(t) => {
              setSchoolId(t)
              setLoginError(null)
            }}
            placeholder="例如常德学院在咕咚对应的 schoolId"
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
      </Sheet>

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
    lockList: {
      marginTop: 14,
      gap: 8,
    },
    lockRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 12,
      borderRadius: 16,
      backgroundColor: colors.surfaceAlt,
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
    unlockBtn: {
      height: 36,
      paddingHorizontal: 14,
      borderRadius: 999,
      backgroundColor: colors.indigo,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    unlockBtnText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: colors.onAccent,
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

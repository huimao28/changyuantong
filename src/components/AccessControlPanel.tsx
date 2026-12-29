import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Clipboard from 'expo-clipboard'
import * as IntentLauncher from 'expo-intent-launcher'
import { router } from 'expo-router'
import {
  Bluetooth,
  Copy,
  KeyRound,
  LockKeyhole,
  MessageCircle,
  QrCode,
  ShieldCheck,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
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
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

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
  const [config, setConfig] = useState<GudongConfig>(DEFAULT_GUDONG)
  const [editOpen, setEditOpen] = useState(false)
  const [draft, setDraft] = useState<GudongConfig>(DEFAULT_GUDONG)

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
    return () => {
      active = false
    }
  }, [])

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
    // 1. 若用户额外配置了自定义直达链接（如支付宝版或独立 App Scheme），优先使用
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

    // 2. 咕咚智能未在微信后台开放免 SDK 明文 URL Scheme 白名单，直接复制短链并拉起微信最稳定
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
        title="公寓门禁"
        note="配置入口"
        onPress={() => {
          setDraft(config)
          setEditOpen(true)
        }}
      />

      <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
            <LockKeyhole size={22} color={colors.indigo} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>咕咚智能 · 公寓门禁</Text>
            <Text style={styles.cardSub}>
              {config.roomNote
                ? `宿舍备注：${config.roomNote} · ${GUDONG_WECHAT_APP_ID}`
                : `微信小程序 · ${GUDONG_WECHAT_APP_ID}`}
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
          点击下方主按钮会自动复制咕咚智能小程序短链并拉起微信（在任意聊天/文件传输助手粘贴即可进入）；日常也可在小程序右上角「··· → 添加到桌面」一键开锁。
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
          <Bluetooth size={15} color={colors.indigo} />
          <Text style={styles.tipText}>
            蓝牙开锁时请保持手机蓝牙开启；Android 部分机型需同时授予微信附近设备 / 定位权限。
          </Text>
        </View>
        <View style={styles.tipRow}>
          <QrCode size={15} color={colors.green} />
          <Text style={styles.tipText}>
            小程序原始 ID：{GUDONG_WECHAT_ORIGINAL_ID}。也可以在小程序右上角「··· → 添加到桌面」创建桌面开锁快捷方式。
          </Text>
        </View>
        <View style={styles.tipRow}>
          <ShieldCheck size={15} color={colors.amber} />
          <Text style={styles.tipText}>
            常院通不读取、不截获任何门禁密钥或开锁凭证，仅做本地快捷拉起。
          </Text>
        </View>
      </GlassSurface>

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
            placeholder="留空则默认使用微信明文 URL Scheme"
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

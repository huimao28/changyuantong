import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Clipboard from 'expo-clipboard'
import * as IntentLauncher from 'expo-intent-launcher'
import { router } from 'expo-router'
import {
  Droplets,
  ExternalLink,
  Flame,
  KeyRound,
  MessageCircle,
  Smartphone,
  Sparkles,
  WashingMachine,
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
  buildLaundryWechatScheme,
  LAUNDRY_WECHAT_APP_ID,
  LAUNDRY_WECHAT_NAME,
  LAUNDRY_WECHAT_ORIGINAL_ID,
  QINGNING_ALIPAY_APP_ID,
  QINGNING_ALIPAY_SCHEME,
  QINGNING_FALLBACK_URL,
} from '../config'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

const HOTWATER_CONFIG_KEY = 'cyt.hotwater.config.v1'

interface HotWaterConfig {
  yixiaoyuanPackage: string
  yixiaoyuanScheme: string
  laundryLabel: string
  laundryTarget: string
  laundryShortLink: string
}

const DEFAULT_CONFIG: HotWaterConfig = {
  yixiaoyuanPackage: 'cn.com.yunma.school.app',
  yixiaoyuanScheme: '',
  laundryLabel: LAUNDRY_WECHAT_NAME,
  laundryTarget: '',
  laundryShortLink: '',
}

async function launchExternalApp(options: {
  label: string
  scheme?: string
  packageName?: string
  fallbackUrl?: string
}) {
  const { label, scheme, packageName, fallbackUrl } = options
  if (scheme) {
    try {
      const supported = await Linking.canOpenURL(scheme)
      if (supported) {
        await Linking.openURL(scheme)
        return
      }
    } catch {
      /* 尝试其他方式 */
    }
  }
  if (Platform.OS === 'android' && packageName) {
    const intentUris = [
      `intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${packageName};end`,
      `intent://#Intent;package=${packageName};end`,
    ]
    for (const uri of intentUris) {
      try {
        await Linking.openURL(uri)
        return
      } catch {
        /* 尝试下一个拉起方式 */
      }
    }
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.MAIN', {
        packageName,
        category: 'android.intent.category.LAUNCHER',
      })
      return
    } catch {
      /* 尝试兜底地址 */
    }
  }
  if (fallbackUrl) {
    try {
      await Linking.openURL(fallbackUrl)
      return
    } catch {
      router.push({ pathname: '/webview', params: { url: fallbackUrl, title: label } })
      return
    }
  }
  appAlert(
    `未检测到「${label}」`,
    packageName
      ? `未能直接拉起 ${label}（包名：${packageName}）。请确认手机已安装该应用，或在「启动配置」中核对包名 / 跳转链接。`
      : `请先在「启动配置」中设置「${label}」的应用包名或跳转链接。`,
  )
}

export function HotWaterPanel({ embedded = false }: { embedded?: boolean } = {}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [config, setConfig] = useState<HotWaterConfig>(DEFAULT_CONFIG)
  const [editOpen, setEditOpen] = useState(false)
  const [draft, setDraft] = useState<HotWaterConfig>(DEFAULT_CONFIG)

  useEffect(() => {
    let active = true
    void AsyncStorage.getItem(HOTWATER_CONFIG_KEY).then((raw) => {
      if (!active || !raw) return
      try {
        const parsed = JSON.parse(raw) as Partial<HotWaterConfig>
        const savedPkg = parsed.yixiaoyuanPackage?.trim()
        const migratedPkg =
          !savedPkg || savedPkg === 'com.newcapec.mobile.ncp'
            ? DEFAULT_CONFIG.yixiaoyuanPackage
            : savedPkg
        const next: HotWaterConfig = {
          yixiaoyuanPackage: migratedPkg,
          yixiaoyuanScheme: parsed.yixiaoyuanScheme?.trim() || '',
          laundryLabel:
            parsed.laundryLabel?.trim() && parsed.laundryLabel.trim() !== '宿舍洗衣'
              ? parsed.laundryLabel.trim()
              : DEFAULT_CONFIG.laundryLabel,
          laundryTarget: parsed.laundryTarget?.trim() || '',
          laundryShortLink: parsed.laundryShortLink?.trim() || '',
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
    const next: HotWaterConfig = {
      yixiaoyuanPackage: draft.yixiaoyuanPackage.trim() || DEFAULT_CONFIG.yixiaoyuanPackage,
      yixiaoyuanScheme: draft.yixiaoyuanScheme.trim(),
      laundryLabel: draft.laundryLabel.trim() || DEFAULT_CONFIG.laundryLabel,
      laundryTarget: draft.laundryTarget.trim(),
      laundryShortLink: draft.laundryShortLink.trim(),
    }
    setConfig(next)
    void AsyncStorage.setItem(HOTWATER_CONFIG_KEY, JSON.stringify(next)).catch(() => undefined)
    setEditOpen(false)
  }, [draft])

  const openYixiaoyuan = () => {
    void launchExternalApp({
      label: '易校园',
      scheme: config.yixiaoyuanScheme || undefined,
      packageName: config.yixiaoyuanPackage,
    })
  }

  const openQingningAlipay = () => {
    void launchExternalApp({
      label: '青柠生活',
      scheme: QINGNING_ALIPAY_SCHEME,
      fallbackUrl: QINGNING_FALLBACK_URL,
    })
  }

  const openLaundryWechat = async () => {
    const target = config.laundryTarget.trim()
    if (target) {
      if (/^https?:\/\//i.test(target) || /^[a-z][a-z0-9+.-]*:\/\//i.test(target)) {
        void launchExternalApp({
          label: config.laundryLabel,
          scheme: target,
          fallbackUrl: /^https?:\/\//i.test(target) ? target : undefined,
        })
        return
      }
      void launchExternalApp({
        label: config.laundryLabel,
        packageName: target,
      })
      return
    }
    const copyText = config.laundryShortLink.trim() || LAUNDRY_WECHAT_NAME
    await Clipboard.setStringAsync(copyText).catch(() => undefined)
    showToast(
      config.laundryShortLink.trim()
        ? '已复制净享洗衣小程序短链，正在打开微信…'
        : '已复制「净享洗衣」，正在打开微信搜索进入…',
    )
    await launchExternalApp({
      label: '微信',
      scheme: 'weixin://',
      packageName: 'com.tencent.mm',
    })
  }

  const tryLaundryScheme = async () => {
    const copyText = config.laundryShortLink.trim() || LAUNDRY_WECHAT_NAME
    await Clipboard.setStringAsync(copyText).catch(() => undefined)
    try {
      await Linking.openURL(buildLaundryWechatScheme())
    } catch {
      await openLaundryWechat()
    }
  }

  const body = (
    <>
      <PaperSectionHeader
        title="宿舍热水"
        style={embedded ? { marginTop: 14 } : undefined}
        note="启动配置"
        onPress={() => {
          setDraft(config)
          setEditOpen(true)
        }}
      />

      <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
            <Flame size={22} color={colors.indigo} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>易校园 · 宿舍热水</Text>
            <Text style={styles.cardSub}>常德学院热水独立 App · 一键拉起</Text>
          </View>
        </View>
        <Text style={styles.cardDesc}>
          宿舍热水由「易校园」独立管理与扣费。点击下方按钮可直接从常院通唤起手机上的易校园 App，免去桌面翻找。
        </Text>
        <PressableScale onPress={openYixiaoyuan} style={styles.primaryBtn}>
          <Smartphone size={16} color={colors.onAccent} />
          <Text style={styles.primaryBtnText}>打开易校园 App</Text>
        </PressableScale>
      </GlassSurface>

      {!embedded ? (
        <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
          <View style={styles.cardHeader}>
            <View style={[styles.iconBox, { backgroundColor: colors.amber + '22' }]}>
              <Droplets size={22} color={colors.amber} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>青柠生活 · 支付宝小程序</Text>
              <Text style={styles.cardSub}>AppID {QINGNING_ALIPAY_APP_ID} · 支付宝直达</Text>
            </View>
          </View>
          <Text style={styles.cardDesc}>
            一键唤起支付宝直达「青柠生活」校园生活小程序，未安装支付宝时自动在浏览器打开兜底链接。
          </Text>
          <View style={styles.btnRow}>
            <PressableScale onPress={openQingningAlipay} style={[styles.primaryBtn, { flex: 1 }]}>
              <Sparkles size={15} color={colors.onAccent} />
              <Text style={styles.primaryBtnText}>支付宝打开青柠生活</Text>
            </PressableScale>
            <PressableScale
              onPress={() =>
                router.push({
                  pathname: '/webview',
                  params: { url: QINGNING_FALLBACK_URL, title: '青柠生活' },
                })
              }
              style={styles.secondaryBtn}
            >
              <ExternalLink size={15} color={colors.indigo} />
            </PressableScale>
          </View>
        </GlassSurface>
      ) : null}

      <PaperSectionHeader title="宿舍洗衣" style={{ marginTop: 14 }} />

      <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconBox, { backgroundColor: colors.skySoft }]}>
            <WashingMachine size={21} color={colors.sky} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{config.laundryLabel} · 微信小程序</Text>
            <Text style={styles.cardSub}>
              {LAUNDRY_WECHAT_APP_ID} · {LAUNDRY_WECHAT_ORIGINAL_ID}
            </Text>
          </View>
        </View>
        <Text style={styles.cardDesc}>
          常德学院宿舍洗衣机使用「净享智能洗衣」微信小程序。点击主按钮自动复制短链/名称并打开微信，或尝试 Scheme 直跳；也可在小程序右上角「··· → 添加到桌面」快捷使用。
        </Text>
        <View style={styles.btnRow}>
          <PressableScale
            onPress={() => void openLaundryWechat()}
            style={[styles.primaryBtn, { flex: 1 }]}
          >
            <MessageCircle size={15} color={colors.onAccent} />
            <Text style={styles.primaryBtnText}>
              {config.laundryTarget ? `打开${config.laundryLabel}` : '复制短链并打开微信'}
            </Text>
          </PressableScale>
          <PressableScale
            onPress={() => void tryLaundryScheme()}
            style={styles.secondaryBtn}
            accessibilityLabel="尝试 Scheme 直跳净享洗衣"
          >
            <KeyRound size={15} color={colors.indigo} />
          </PressableScale>
        </View>
      </GlassSurface>

      <Sheet visible={editOpen} onClose={() => setEditOpen(false)} title="快捷启动配置">
        <View style={styles.sheetBody}>
          <Text style={styles.fieldLabel}>易校园 Android 包名</Text>
          <TextInput
            value={draft.yixiaoyuanPackage}
            onChangeText={(text) => setDraft((prev) => ({ ...prev, yixiaoyuanPackage: text }))}
            placeholder="cn.com.yunma.school.app"
            placeholderTextColor={colors.subtle}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <Text style={styles.fieldLabel}>易校园自定义 URL Scheme（可选）</Text>
          <TextInput
            value={draft.yixiaoyuanScheme}
            onChangeText={(text) => setDraft((prev) => ({ ...prev, yixiaoyuanScheme: text }))}
            placeholder="留空则按 Android 包名启动"
            placeholderTextColor={colors.subtle}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <Text style={styles.fieldLabel}>净享洗衣小程序短链（可选）</Text>
          <TextInput
            value={draft.laundryShortLink}
            onChangeText={(text) => setDraft((prev) => ({ ...prev, laundryShortLink: text }))}
            placeholder="例如 #小程序://净享洗衣/..."
            placeholderTextColor={colors.subtle}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <Text style={styles.fieldLabel}>洗衣机自定义直达链接/包名（可选）</Text>
          <TextInput
            value={draft.laundryTarget}
            onChangeText={(text) => setDraft((prev) => ({ ...prev, laundryTarget: text }))}
            placeholder="例如 alipays://... 或 App 包名"
            placeholderTextColor={colors.subtle}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <PressableScale onPress={saveConfig} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>保存配置</Text>
          </PressableScale>
        </View>
      </Sheet>
    </>
  )

  if (embedded) {
    return <View>{body}</View>
  }

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: Math.max(insets.bottom, 12) + 104 },
      ]}
    >
      {body}
    </ScrollView>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    content: { paddingHorizontal: 16, paddingTop: 12 },
    configChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: colors.indigoSoft,
    },
    configChipText: {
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
    cardDesc: {
      marginTop: 11,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 18.5,
      fontFamily: PAPER_BODY_FONT,
    },
    btnRow: {
      marginTop: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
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
    secondaryBtn: {
      marginTop: 14,
      width: 44,
      height: 44,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigoSoft,
    },
    outlineBtn: {
      marginTop: 12,
      height: 42,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    outlineBtnText: {
      color: colors.text,
      fontSize: 12.5,
      fontWeight: '600',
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
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

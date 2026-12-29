import * as IntentLauncher from 'expo-intent-launcher'
import { router } from 'expo-router'
import {
  Droplets,
  ExternalLink,
  GlassWater,
  ReceiptText,
  ScanLine,
  Sparkles,
} from 'lucide-react-native'
import { useMemo } from 'react'
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GlassSurface, PaperSectionHeader } from './PaperUI'
import { PressableScale } from './PressableScale'
import { appAlert } from './AppDialog'
import { QINGNING_ALIPAY_APP_ID, QINGNING_ALIPAY_SCHEME, QINGNING_FALLBACK_URL } from '../config'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

async function openQingningDispenser() {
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

export function WaterDispenserPanel() {
  const { colors } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: Math.max(insets.bottom, 12) + 104 },
      ]}
    >
      <PaperSectionHeader title="校园饮水机" />

      <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconBox, { backgroundColor: colors.skySoft }]}>
            <GlassWater size={22} color={colors.sky} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>青柠生活 · 直饮水机</Text>
            <Text style={styles.cardSub}>
              支付宝小程序 · AppID {QINGNING_ALIPAY_APP_ID}
            </Text>
          </View>
        </View>
        <Text style={styles.cardDesc}>
          点击主按钮可直接拉起支付宝进入「青柠生活」饮水机小程序；未安装支付宝时自动打开兜底网页。
        </Text>
        <View style={styles.btnRow}>
          <PressableScale
            onPress={() => void openQingningDispenser()}
            style={[styles.primaryBtn, { flex: 1 }]}
          >
            <Sparkles size={15} color={colors.onAccent} />
            <Text style={styles.primaryBtnText}>支付宝打开饮水机</Text>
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
            <Droplets size={21} color={colors.indigo} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>校园卡直饮水快捷操作</Text>
            <Text style={styles.cardSub}>扫码付款 · 查直饮水代扣账单</Text>
          </View>
        </View>
        <Text style={styles.cardDesc}>
          支持校园卡付款码或微信代扣的直饮水机，可在此一键出示校园卡付款码或查看近期直饮水消费明细。
        </Text>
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

      <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
        <Text style={styles.tipsTitle}>饮水机使用说明</Text>
        <Text style={styles.tipText}>
          • 饮水机独立页签已预留原生直连扩展位，后续如需接入蓝牙/扫码直连取水可直接在此页升级。
        </Text>
        <Text
          style={[styles.tipText, { marginTop: 6 }]}
          onPress={() =>
            appAlert('饮水机提示', '宿舍洗澡热水（易校园）与宿舍洗衣（净享洗衣）已整合至「校园卡与水电」页签下方。')
          }
        >
          • 宿舍洗澡热水（易校园）与净享洗衣已整合至「校园卡与水电」页签，方便一站式管理。
        </Text>
      </GlassSurface>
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
    cardDesc: {
      marginTop: 10,
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 18,
      fontFamily: PAPER_BODY_FONT,
    },
    btnRow: {
      marginTop: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    primaryBtn: {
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
    outlineBtn: {
      height: 42,
      borderRadius: 13,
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
      width: 44,
      height: 44,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceAlt,
    },
    tipsTitle: {
      color: colors.text,
      fontSize: 13.5,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '700',
      marginBottom: 8,
    },
    tipText: {
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 18,
      fontFamily: PAPER_BODY_FONT,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

import * as Clipboard from 'expo-clipboard'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  Bot,
  ChevronLeft,
  Copy,
  KeyRound,
  ShieldCheck,
  Sparkles,
} from 'lucide-react-native'
import { useMemo } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GlassSurface } from '../components/PaperUI'
import { PressableScale } from '../components/PressableScale'
import { showToast } from '../components/Toast'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

const AI_CAPTURE_PROMPT = `请帮我从本机 Reqable（或系统代理抓包工具）里抓取微信小程序「咕咚智能」的 openid，严格遵守以下安全规则：
1. 只筛选并查看域名为 wxhttps.cootoo.com 的 HTTPS 请求，绝对不要查看、记录或输出任何其他域名或隐私数据。
2. 开启抓包代理后提醒我在电脑/手机微信里打开「咕咚智能」小程序，先注销当前登录并进入登录页。
3. 捕获路径包含 getAppletOpenID 的请求响应，仅提取其中 JSON 的 openid 字段值发给我。
4. 拿到 openid 后，立刻帮我关闭抓包代理并恢复系统正常网络代理设置。`

const STEPS = [
  {
    num: '1',
    title: '在电脑安装 Reqable 并开启 HTTPS 抓包',
    body: '下载并打开 Reqable，按向导安装并信任本机根证书（手机抓包则按 Reqable 提示配同一 Wi-Fi 代理并信任证书），开启系统代理 / 抓包开关。',
  },
  {
    num: '2',
    title: '微信打开「咕咚智能」并注销登录',
    body: '在微信中打开「咕咚智能」小程序；如果已经处于登录状态，先在小程序里点击「注销登录 / 退出登录」，回到登录页面以重新触发 openId 接口。',
  },
  {
    num: '3',
    title: '找到 getAppletOpenID 响应中的 openid',
    body: '在 Reqable 过滤域名 wxhttps.cootoo.com，找到包含 getAppletOpenID 的请求，查看响应 JSON 中的 openid 字符串并复制（该值对你的微信 + 咕咚小程序永久固定，只需抓一次）。',
  },
  {
    num: '4',
    title: '关闭代理并粘贴回常院通登录',
    body: '记得关闭 Reqable 系统代理恢复正常上网，然后返回常院通「生活 → 门禁 → 登录咕咚账号」，粘贴 openId（常德学院学校 ID 已默认填好 13039）即可登录并永久存本机。',
  },
]

export default function GudongOpenIdGuideScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()

  const copyPrompt = async () => {
    await Clipboard.setStringAsync(AI_CAPTURE_PROMPT)
    showToast('已复制 AI 抓包指令，粘贴给你的电脑 AI 助手即可')
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + 6 }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={styles.header}>
        <PressableScale onPress={() => router.back()} style={styles.backBtn}>
          <ChevronLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>获取咕咚 openId 引导</Text>
          <Text style={styles.subtitle}>只需抓取一次，加密保存在本机永久复用</Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
      >
        <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
          <View style={styles.rowHeader}>
            <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
              <KeyRound size={19} color={colors.indigo} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>为什么要填 openId？</Text>
              <Text style={styles.cardSub}>常德学院 schoolId 已默认内置：13039</Text>
            </View>
          </View>
          <Text style={styles.bodyText}>
            咕咚后端登录接口强制校验微信用户的 openId，仅凭学号密码无法单独登录。好消息是 openId 对「你的微信号 + 咕咚智能小程序」是固定不变的，抓一次粘贴进常院通（仅存本机 SecureStore），以后登录、续期、远程/二维码/蓝牙开门都无需再抓。
          </Text>
        </GlassSurface>

        <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
          <View style={styles.rowHeader}>
            <View style={[styles.iconBox, { backgroundColor: colors.greenSoft }]}>
              <Bot size={19} color={colors.green} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>给电脑 AI 助手的抓包指令（推荐）</Text>
              <Text style={styles.cardSub}>仅过滤 wxhttps.cootoo.com · 抓完自动恢复代理</Text>
            </View>
          </View>
          <View style={styles.promptBox}>
            <Text style={styles.promptText}>{AI_CAPTURE_PROMPT}</Text>
          </View>
          <PressableScale onPress={() => void copyPrompt()} style={styles.primaryBtn}>
            <Copy size={15} color={colors.onAccent} />
            <Text style={styles.primaryBtnText}>一键复制 AI 抓包指令</Text>
          </PressableScale>
        </GlassSurface>

        <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
          <View style={styles.rowHeader}>
            <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
              <Sparkles size={19} color={colors.indigo} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>手动使用 Reqable 获取步骤</Text>
              <Text style={styles.cardSub}>Windows / macOS 均适用</Text>
            </View>
          </View>
          <View style={styles.stepList}>
            {STEPS.map((s) => (
              <View key={s.num} style={styles.stepRow}>
                <View style={styles.stepBadge}>
                  <Text style={styles.stepNum}>{s.num}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepTitle}>{s.title}</Text>
                  <Text style={styles.stepBody}>{s.body}</Text>
                </View>
              </View>
            ))}
          </View>
        </GlassSurface>

        <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
          <View style={styles.tipRow}>
            <ShieldCheck size={16} color={colors.amber} />
            <Text style={styles.tipText}>
              安全提示：抓到的 openId、密码与登录 token 均只保存在你手机本地的硬件级加密存储（SecureStore）中，请勿把 openId 或抓包文件发给他人。
            </Text>
          </View>
        </GlassSurface>
      </ScrollView>
    </View>
  )
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingBottom: 10,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontSize: 18,
      fontWeight: '700',
      color: c.text,
      fontFamily: PAPER_SERIF_FONT,
    },
    subtitle: {
      marginTop: 2,
      fontSize: 12,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    scroll: {
      paddingHorizontal: 16,
      gap: 12,
    },
    card: { borderRadius: 22 },
    cardInner: { padding: 16, gap: 12 },
    rowHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    iconBox: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: c.text,
      fontFamily: PAPER_SERIF_FONT,
    },
    cardSub: {
      marginTop: 2,
      fontSize: 11.5,
      color: c.subtle,
      fontFamily: PAPER_BODY_FONT,
    },
    bodyText: {
      fontSize: 13,
      lineHeight: 20,
      color: c.muted,
      fontFamily: PAPER_BODY_FONT,
    },
    promptBox: {
      padding: 12,
      borderRadius: 16,
      backgroundColor: c.surfaceAlt,
      borderWidth: 1,
      borderColor: c.line,
    },
    promptText: {
      fontSize: 12.5,
      lineHeight: 19,
      color: c.text,
      fontFamily: PAPER_BODY_FONT,
    },
    primaryBtn: {
      height: 44,
      borderRadius: 999,
      backgroundColor: c.indigo,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
    },
    primaryBtnText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: c.onAccent,
    },
    stepList: { gap: 12 },
    stepRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    stepBadge: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: c.indigoSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    stepNum: {
      fontSize: 12,
      fontWeight: '800',
      color: c.indigo,
    },
    stepTitle: {
      fontSize: 13.5,
      fontWeight: '700',
      color: c.text,
      fontFamily: PAPER_SERIF_FONT,
    },
    stepBody: {
      marginTop: 3,
      fontSize: 12.5,
      lineHeight: 19,
      color: c.muted,
      fontFamily: PAPER_BODY_FONT,
    },
    tipRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
    },
    tipText: {
      flex: 1,
      fontSize: 12,
      lineHeight: 18,
      color: c.muted,
      fontFamily: PAPER_BODY_FONT,
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

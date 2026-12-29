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

const AI_CAPTURE_PROMPT = `请帮我从本机 Reqable（或系统代理抓包工具）里抓取微信小程序「净享智能洗衣」的会话标识（openId / PHPSESSID code），严格遵守以下安全规则：
1. 只筛选并查看域名为 server.ricemiso.com 的 HTTPS 请求，绝对不要查看、记录或输出任何其他域名或隐私数据。
2. 开启抓包代理后提醒我在电脑/手机微信里打开「净享智能洗衣」小程序并进入首页或我的页面。
3. 捕获路径包含 /index.php/small_program/ 的任意 POST 请求，提取请求体 JSON 里的 code 字段值（或请求头 Cookie 里的 PHPSESSID 值）发给我。
4. 拿到值后，立刻帮我关闭抓包代理并恢复系统正常网络代理设置。`

const STEPS = [
  {
    num: '1',
    title: '在电脑安装 Reqable 并开启 HTTPS 抓包',
    body: '下载并打开 Reqable，按向导安装并信任本机根证书（手机抓包则配置同一 Wi-Fi 代理并信任证书），开启抓包开关。',
  },
  {
    num: '2',
    title: '微信打开「净享智能洗衣」小程序',
    body: '在微信中打开「净享智能洗衣」小程序，进入首页或「我的」页面，触发一次用户信息或洗衣机列表请求。',
  },
  {
    num: '3',
    title: '提取 server.ricemiso.com 请求中的 code',
    body: '在 Reqable 中过滤域名 server.ricemiso.com，任选一条 /index.php/small_program/ 的 POST 请求，复制请求体里的 code 字段（与 Cookie: PHPSESSID= 后面的值一致）。',
  },
  {
    num: '4',
    title: '关闭代理并粘贴回常院通登录',
    body: '记得关闭 Reqable 系统代理恢复正常上网，然后返回常院通「净享智能洗衣」登录页粘贴即可。若后续失效（401），重新抓一次粘贴即可。',
  },
]

export default function JingxiangGuideScreen() {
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
          <Text style={styles.title}>获取净享 openId / 会话码引导</Text>
          <Text style={styles.subtitle}>加密保存在本机 SecureStore，无需跳转小程序</Text>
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
              <Text style={styles.cardTitle}>为什么要填 openId / 会话码？</Text>
              <Text style={styles.cardSub}>后端域名：server.ricemiso.com</Text>
            </View>
          </View>
          <Text style={styles.bodyText}>
            净享智能洗衣不支持独立绑定手机号登录，小程序内静默以微信身份建立会话（body 中的 code 字段与 Cookie 中的 PHPSESSID 一致）。抓取一次后粘贴到常院通，即可原生查询空闲洗衣机、扫码启停、余额/校园卡支付与查看订单；也可填入 openId 配合手机号验证码登录尝试。
          </Text>
        </GlassSurface>

        <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
          <View style={styles.rowHeader}>
            <View style={[styles.iconBox, { backgroundColor: colors.greenSoft }]}>
              <Bot size={19} color={colors.green} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>给电脑 AI 助手的抓包指令（推荐）</Text>
              <Text style={styles.cardSub}>仅过滤 server.ricemiso.com · 抓完自动恢复代理</Text>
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
              安全提示：抓到的 openId / 会话码仅保存在手机本地加密存储（SecureStore），不会上传任何第三方服务器；请勿将抓包文件或会话码发给他人。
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
      paddingBottom: 12,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
    },
    title: {
      color: c.text,
      fontSize: 17,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '700',
    },
    subtitle: {
      marginTop: 2,
      color: c.muted,
      fontSize: 11,
      fontFamily: PAPER_BODY_FONT,
    },
    scroll: { paddingHorizontal: 16, paddingTop: 4 },
    card: { borderRadius: 20, marginBottom: 12 },
    cardInner: { padding: 16 },
    rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconBox: {
      width: 40,
      height: 40,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: {
      color: c.text,
      fontSize: 15,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '700',
    },
    cardSub: { marginTop: 2, color: c.muted, fontSize: 11, fontFamily: PAPER_BODY_FONT },
    bodyText: {
      marginTop: 12,
      color: c.muted,
      fontSize: 12,
      lineHeight: 19,
      fontFamily: PAPER_BODY_FONT,
    },
    promptBox: {
      marginTop: 12,
      padding: 12,
      borderRadius: 13,
      backgroundColor: c.surfaceAlt,
    },
    promptText: {
      color: c.text,
      fontSize: 11.5,
      lineHeight: 18,
      fontFamily: PAPER_BODY_FONT,
    },
    primaryBtn: {
      marginTop: 12,
      height: 44,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: c.indigo,
    },
    primaryBtnText: { color: c.onAccent, fontSize: 13, fontWeight: '700' },
    stepList: { marginTop: 12, gap: 12 },
    stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    stepBadge: {
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: c.indigoSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    stepNum: { color: c.indigo, fontSize: 11.5, fontWeight: '800' },
    stepTitle: { color: c.text, fontSize: 13, fontWeight: '700' },
    stepBody: {
      marginTop: 3,
      color: c.muted,
      fontSize: 11.5,
      lineHeight: 18,
      fontFamily: PAPER_BODY_FONT,
    },
    tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    tipText: {
      flex: 1,
      color: c.muted,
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

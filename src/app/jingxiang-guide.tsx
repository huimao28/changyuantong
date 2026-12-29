import * as Clipboard from 'expo-clipboard'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  Bot,
  CheckCircle2,
  ChevronLeft,
  Copy,
  KeyRound,
  Laptop,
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

const AI_CAPTURE_PROMPT = `我完全不懂抓包、代理、证书和代码，请你用最通俗的大白话、一步一步带我拿到微信小程序「净享智能洗衣」的会话码（openId / PHPSESSID code）。每次只让我做一件事，等我回复「好了」再说下一步。

【严格安全规则】
- 全程只允许筛选和查看域名为 server.ricemiso.com 的请求，绝对不要查看、读取、记录或输出任何其他网站或聊天/隐私数据。

【请你按下面 6 步带我操作】
1. 环境准备：先让我确认已经在电脑上打开并登录了「电脑版微信」，并检查电脑是否已安装抓包工具 Reqable（https://reqable.com）；如果没装，直接帮我下载安装，并一步步带我完成「信任系统根证书」（我会按你的提示点「是/允许」）。
2. 开启抓包：帮我打开 Reqable 的「系统代理 / 开始调试」开关，并在顶部过滤栏只筛选域名 server.ricemiso.com。
3. 电脑微信触发请求：提醒我在「电脑版微信」里搜索并打开「净享智能洗衣」小程序，随便点一下首页的洗衣机列表或「我的」页面，触发一次网络请求。
4. 提取 code：从捕获到的 server.ricemiso.com 请求里，任选一条路径包含 /index.php/small_program/ 的 POST 请求（例如 user/info、house/list、washer/list），提取请求体 JSON 里的 code 字段值（或请求头 Cookie 里 PHPSESSID= 后面的值，两者相同；去掉引号和前后空格）。如果你能直接读取本机 Reqable/命令行日志请直接帮我提取；如果不能，请一步步告诉我在 Reqable 界面上点哪里复制请求体/请求头内容发给你，由你帮我挑出 code。
5. 恢复网络（非常重要）：拿到 code 后，立刻带我关闭 Reqable 的系统代理并退出 Reqable，顺便确认我的电脑网页还能正常打开，避免断网。
6. 最终交付：把那串 code 单独放在一行发给我，提醒我通过微信「文件传输助手」发到手机，复制粘贴进「常院通 → 生活 → 校园卡与水电 → 净享智能洗衣」的 openId / 会话码输入框即可。`

const PREP_ITEMS = [
  '一台 Windows 或 macOS 电脑（手机无需配置代理，全在电脑上操作）',
  '在电脑上提前打开并登录「电脑版微信」',
  '免费工具 Reqable（reqable.com），也可直接把下方提示词发给电脑 AI 助手带你安装',
]

const STEPS = [
  {
    num: '1',
    title: '在电脑上登录微信（必备）',
    body: '先在 Windows / macOS 电脑上打开并登录「电脑版微信」。后续小程序直接在电脑微信里打开，不需要给手机配代理。',
  },
  {
    num: '2',
    title: '安装 Reqable 并开启系统代理',
    body: '打开 reqable.com 下载安装 Reqable。首次打开按提示点击「安装根证书 → 信任证书」，然后点亮界面上的「系统代理 / 开始抓包」开关。',
  },
  {
    num: '3',
    title: '在电脑微信打开「净享智能洗衣」小程序',
    body: '在电脑微信里搜索并打开「净享智能洗衣」小程序，点一下首页或「我的」页面，让它自动向服务器发一次请求。',
  },
  {
    num: '4',
    title: '筛选 server.ricemiso.com 复制 code',
    body: '回到 Reqable，在顶部搜索框输入 server.ricemiso.com，任选一条含 /index.php/small_program/ 的 POST 记录，复制「请求体（Body）」里 code 引号中的那串字符（与请求头 Cookie: PHPSESSID= 后面一致）。',
  },
  {
    num: '5',
    title: '关闭 Reqable 代理，发到手机粘贴登录',
    body: '务必关闭 Reqable 的系统代理（或直接退出 Reqable）恢复正常上网。把复制的字符通过微信「文件传输助手」发到手机，粘贴回常院通净享洗衣登录页即可。',
  },
]

export default function JingxiangGuideScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()

  const copyPrompt = async () => {
    await Clipboard.setStringAsync(AI_CAPTURE_PROMPT)
    showToast('已复制傻瓜式 AI 抓包指令，直接粘贴发给电脑 AI 助手即可')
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
          <Text style={styles.subtitle}>电脑登录微信抓取，本机加密保存、无需跳小程序</Text>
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
            <View style={[styles.iconBox, { backgroundColor: colors.skySoft }]}>
              <Laptop size={19} color={colors.sky} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>开始前先准备这 3 样</Text>
              <Text style={styles.cardSub}>全程在电脑操作，零基础也能 2 分钟搞定</Text>
            </View>
          </View>
          <View style={styles.prepList}>
            {PREP_ITEMS.map((item) => (
              <View key={item} style={styles.prepRow}>
                <CheckCircle2 size={14} color={colors.green} style={{ marginTop: 2 }} />
                <Text style={styles.prepText}>{item}</Text>
              </View>
            ))}
          </View>
        </GlassSurface>

        <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
          <View style={styles.rowHeader}>
            <View style={[styles.iconBox, { backgroundColor: colors.greenSoft }]}>
              <Bot size={19} color={colors.green} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>最省心：复制指令发给电脑 AI 助手</Text>
              <Text style={styles.cardSub}>小白专用 · 一步步带操作 · 自动提醒关闭代理</Text>
            </View>
          </View>
          <Text style={styles.bodyText}>
            不懂抓包没关系！点击下方按钮复制指令，直接粘贴发给电脑上的 AI 助手（如豆包/ChatGPT/Claude/Cursor/Antigravity 等），AI 会用大白话一步步带你完成。
          </Text>
          <View style={styles.promptBox}>
            <Text style={styles.promptText}>{AI_CAPTURE_PROMPT}</Text>
          </View>
          <PressableScale onPress={() => void copyPrompt()} style={styles.primaryBtn}>
            <Copy size={15} color={colors.onAccent} />
            <Text style={styles.primaryBtnText}>一键复制傻瓜式 AI 抓包指令</Text>
          </PressableScale>
        </GlassSurface>

        <GlassSurface style={styles.card} contentStyle={styles.cardInner}>
          <View style={styles.rowHeader}>
            <View style={[styles.iconBox, { backgroundColor: colors.indigoSoft }]}>
              <Sparkles size={19} color={colors.indigo} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>手动操作步骤（保姆级）</Text>
              <Text style={styles.cardSub}>Windows / macOS 通用 · 全程在电脑微信内完成</Text>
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
            净享智能洗衣不支持独立绑定手机号登录，小程序内静默以微信身份建立会话（body 中的 code 字段与 Cookie 中的 PHPSESSID 一致）。抓取一次后粘贴到常院通，即可原生查询空闲洗衣机、扫码启停、余额/校园卡支付与查看订单；若后续失效（401），按同样步骤重抓一次即可。
          </Text>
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
    prepList: { marginTop: 12, gap: 8 },
    prepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    prepText: {
      flex: 1,
      color: c.text,
      fontSize: 12,
      lineHeight: 18,
      fontFamily: PAPER_BODY_FONT,
    },
    bodyText: {
      marginTop: 10,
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

import { useMemo, useState } from 'react'
import * as Clipboard from 'expo-clipboard'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  HelpCircle,
  KeyRound,
  Lightbulb,
  Monitor,
  ShieldCheck,
  Smartphone,
} from 'lucide-react-native'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { appAlert } from '../components/AppDialog'
import { GlassSurface } from '../components/PaperUI'
import { PressableScale } from '../components/PressableScale'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

export const JINGXIANG_AI_PROMPT = `请帮我获取「净享智能洗衣」微信小程序的登录凭证（code / PHPSESSID，约 7 天有效，用于常院通原生洗衣）。我在电脑上已经登录电脑微信，并在电脑微信里打开过「净享智能洗衣」小程序。

请务必在本地工作模式（已打开本地工作区/文件夹，可以执行本机命令）下完成；如果你当前是普通对话模式或无法执行本机命令，请先提醒我切换到本地工作模式，不要只给出文字步骤。

请按下面步骤操作：
1. 检查本机是否安装 Python 和 mitmproxy；如果没有，请帮我安装（pip 可使用阿里云镜像 https://mirrors.aliyun.com/pypi/simple/ ，加 --trusted-host mirrors.aliyun.com）。
2. 在本机启动 mitmproxy（监听 127.0.0.1:8080），并临时把 Windows 系统代理设置为 127.0.0.1:8080（macOS 请设置对应网络服务的 HTTP/HTTPS 代理）；如果需要安装或信任 mitmproxy 的 CA 证书，请引导我点“是/安装”。
3. 设置好后告诉我“已开始监听，请在电脑微信里打开或刷新净享智能洗衣小程序”。
4. 我会在电脑微信里打开或刷新「净享智能洗衣」小程序（进入首页或「我的」页面）。请只查看 server.ricemiso.com 的请求，找到任意一条路径包含 /index.php/small_program/ 的 POST 请求，从请求体 JSON 里提取 code 字段（与请求头 Cookie 里的 PHPSESSID 值一致）。
5. 把找到的 code 完整发给我（放在代码块里，只要纯字符串，不要带引号、PHPSESSID= 前缀或空格）。
6. 拿到后请立即：恢复系统代理为原来的设置、关闭 mitmproxy、删除临时安装的 CA 证书，并明确告诉我“已恢复代理”。

安全要求：只在本地处理，不要上传到任何地方，也不要在公开页面输出我的请求内容；除了 code 之外，不要展示我的其他 Cookie、账号信息或聊天数据。`

interface GuideStep {
  no: number
  title: string
  lead?: string
  details: string[]
  tip?: string
}

const STEPS: GuideStep[] = [
  {
    no: 1,
    title: '在电脑上登录微信，打开「净享智能洗衣」小程序',
    lead: '先准备一台电脑，打开并登录电脑微信。',
    details: [
      '在电脑微信里搜索「净享智能洗衣」并打开小程序。',
      '看到首页或「我的」页面能正常显示余额，就说明登录状态正常。把这个窗口留在桌面，先不要关闭。',
    ],
    tip: '全程只需要电脑微信保持登录，不用在手机上配置代理。',
  },
  {
    no: 2,
    title: '在手机上复制「给 AI 的指令」',
    lead: '在当前页面顶部或底部点一下「复制给 AI 的指令」。',
    details: [
      '点击「复制给 AI 的指令」，提示已复制后，通过微信「文件传输助手」把整段指令发到电脑。',
      '指令里已经写好了 Python / mitmproxy 自动安装、监听、提取 code 与结束后恢复代理的全部步骤和安全要求，不需要自己改字。',
    ],
  },
  {
    no: 3,
    title: '在电脑上打开 AI 助手，进入「本地工作模式」',
    lead: '推荐 Qoder 桌面版 / Cursor / Antigravity 等支持本机命令的 AI；必须使用本地工作模式，不要用普通「对话」。',
    details: [
      '在电脑上打开能执行本地命令的 AI 助手，选择「打开本地文件夹 / 工作区」，进入「本地工作模式」；不要点进普通网页聊天或纯对话入口。',
      '在本地工作模式的输入框里粘贴刚才复制的指令（Ctrl + V），然后点发送。',
      '发送后 AI 会自动检查电脑环境并开始操作，耐心等待，不要关闭 AI 窗口。',
    ],
    tip: '必须使用本地工作模式 / 工作区：普通对话模式无法执行本机命令，也不能安装 mitmproxy 或修改系统代理。',
  },
  {
    no: 4,
    title: '按 AI 提示允许安装和信任证书',
    lead: 'AI 可能会自动安装 Python、mitmproxy，或弹出证书/权限确认。',
    details: [
      '系统弹窗一律点「是」「允许」「安装」；如果 AI 询问“是否允许执行命令”，同样选「允许」或「同意」。',
      '当 AI 回复“已开始监听，请在电脑微信里打开或刷新净享智能洗衣小程序”时，进入下一步。',
    ],
  },
  {
    no: 5,
    title: '在电脑微信里刷新「净享智能洗衣」小程序',
    lead: '让小程序重新请求一次 server.ricemiso.com，AI 才能抓到 code。',
    details: [
      '切回电脑微信里的「净享智能洗衣」小程序，点一下「我的」或下拉刷新首页（也可关闭后重新打开小程序）。',
      '加载完成后，AI 会自动从 POST 请求的 JSON body（code 字段）和 Cookie（PHPSESSID）里提取凭证并回复你。',
    ],
  },
  {
    no: 6,
    title: '复制 code 发到手机并粘贴登录',
    lead: 'AI 会在代码块里发给你一整行纯字符串。',
    details: [
      '复制 AI 回复里的整行 code，通过电脑微信「文件传输助手」发到手机，在手机上长按消息点「复制」。',
      '回到常院通「净享智能洗衣」登录页，点输入框旁的粘贴按钮填入，点击「验证并登录」即可使用原生列表、扫码洗衣与订单查询。',
    ],
    tip: '服务端认可的 code 有效期约 7 天；到期提示失效后按本教程重新抓取粘贴即可。',
  },
  {
    no: 7,
    title: '确认 AI 已恢复电脑代理并清理证书',
    lead: '抓包用的代理和证书只是临时的，用完务必确认已恢复。',
    details: [
      '查看电脑上 AI 助手是否已回复“已恢复代理”；如果还没恢复，发送一句：“code 已拿到，请帮我恢复系统代理、关闭 mitmproxy，并删除临时证书。”',
      '如果电脑突然打不开网页：打开 Windows 设置 → 网络和 Internet → 代理，关闭「使用代理服务器」。',
    ],
  },
]

const FAQS = [
  {
    q: 'code 大概多久会过期？过期了怎么办？',
    a: '服务端对同一个 code / PHPSESSID 保持约 7 天有效。过期后常院通会自动清除登录态并提示重新抓取，按本教程重抓一次粘贴即可。',
  },
  {
    q: '为什么不能直接在常院通里用微信充值？',
    a: '微信支付强绑定微信小程序环境，第三方 App 无法代为拉起微信支付。余额不足时请先在「净享智能洗衣」微信小程序充值，再回常院通用余额或校园卡刷卡启动。',
  },
  {
    q: '列表里标着「蓝牙机 · 暂不支持」是什么意思？',
    a: '带有 blecode 的机型需要通过蓝牙近场下发指令启动，目前 Beta 版暂未适配净享蓝牙协议，已标注并禁用以防误扣费；非蓝牙联网机型可直接余额/校园卡启动。',
  },
]

export default function JingxiangGuideScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [copied, setCopied] = useState(false)
  const [showPromptPreview, setShowPromptPreview] = useState(false)

  const copyPrompt = async () => {
    try {
      await Clipboard.setStringAsync(JINGXIANG_AI_PROMPT)
      setCopied(true)
      appAlert(
        '已复制给 AI 的指令',
        '现在打开电脑上的 AI 助手（如 Qoder 桌面版），进入「本地工作模式 / 工作区」，粘贴并发送；不要使用普通对话模式。',
        [{ text: '知道了' }],
      )
    } catch {
      appAlert('复制失败', '请稍后重试复制。')
    }
  }

  const goBack = () => {
    if (router.canGoBack()) {
      router.back()
      return
    }
    router.replace('/jingxiang')
  }

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <PressableScale onPress={goBack} style={styles.backBtn} hitSlop={8}>
          <ArrowLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.topTitle}>获取净享 code 教程</Text>
          <Text style={styles.topSub}>电脑微信 + AI 本地工作模式 · 约 7 天有效</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 112 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <GlassSurface style={styles.heroCard} contentStyle={styles.heroInner}>
          <View style={styles.heroBadge}>
            <BookOpen size={14} color={colors.indigo} />
            <Text style={styles.heroBadgeText}>净享智能洗衣 · 小白教程</Text>
          </View>
          <Text style={styles.heroTitle}>
            用电脑微信 + AI 助手{'\n'}一步步拿到净享登录 code
          </Text>
          <Text style={styles.heroSub}>
            跟着下面 7 步操作，大约 3 分钟；AI 在本机自动完成抓包、提取与恢复代理。
          </Text>
          <View style={styles.heroPills}>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>7 步 · 约 3 分钟</Text>
            </View>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>服务端 7 天有效</Text>
            </View>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>仅加密存在本机</Text>
            </View>
          </View>
        </GlassSurface>

        <View style={styles.prepareCard}>
          <Text style={styles.cardTitle}>开始前准备</Text>
          <View style={styles.prepareRow}>
            <View style={[styles.prepareIcon, { backgroundColor: colors.indigoSoft }]}>
              <Monitor size={16} color={colors.indigo} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.prepareLabel}>一台电脑</Text>
              <Text style={styles.prepareText}>
                已登录电脑微信，用来打开「净享智能洗衣」小程序。
              </Text>
            </View>
          </View>
          <View style={styles.prepareRow}>
            <View style={[styles.prepareIcon, { backgroundColor: colors.skySoft }]}>
              <BookOpen size={16} color={colors.sky} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.prepareLabel}>电脑上的 AI 助手</Text>
              <Text style={styles.prepareText}>
                推荐 Qoder 桌面版等支持本地命令的 AI，并切换到「本地工作模式 / 工作区」，不要用普通对话。
              </Text>
            </View>
          </View>
          <View style={styles.prepareRow}>
            <View style={[styles.prepareIcon, { backgroundColor: colors.greenSoft }]}>
              <Smartphone size={16} color={colors.green} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.prepareLabel}>手机上的常院通</Text>
              <Text style={styles.prepareText}>
                用来复制指令、粘贴 code 并直接启动洗衣机。
              </Text>
            </View>
          </View>
          <View style={styles.safetyNote}>
            <ShieldCheck size={15} color={colors.green} />
            <Text style={styles.safetyNoteText}>
              全程只在你自己的电脑本地处理；拿到 code 后 AI 会恢复系统代理、关闭 mitmproxy 并删除临时证书，凭证仅保存在本机 SecureStore。
            </Text>
          </View>
        </View>

        <View style={styles.modeNote}>
          <AlertTriangle size={16} color={colors.red} />
          <View style={{ flex: 1 }}>
            <Text style={styles.modeNoteTitle}>
              必须使用 AI 的「本地工作模式」，不要使用普通「对话」
            </Text>
            <Text style={styles.modeNoteText}>
              普通对话模式无法执行本机命令，不能安装 mitmproxy 或修改系统代理。请使用支持本地工作区的 AI 助手（如 Qoder 桌面版），打开本地文件夹后发送指令。
            </Text>
          </View>
        </View>

        <View style={styles.quickCard}>
          <Text style={styles.quickTitle}>先复制给 AI 的完整指令</Text>
          <Text style={styles.quickText}>
            点一下按钮把完整指令复制到剪贴板；第 3 步在电脑 AI 的「本地工作模式 / 工作区」输入框里粘贴（Ctrl + V）并发送，AI 会自动帮你操作。
          </Text>
          <PressableScale
            onPress={() => void copyPrompt()}
            style={[styles.quickBtn, copied && styles.quickBtnDone]}
          >
            {copied ? <Check size={16} color="#fff" /> : <Copy size={16} color="#fff" />}
            <Text style={styles.quickBtnText}>
              {copied ? '已复制，去电脑上粘贴给 AI' : '复制给 AI 的指令'}
            </Text>
          </PressableScale>
          <PressableScale
            onPress={() => setShowPromptPreview((v) => !v)}
            style={styles.previewToggle}
          >
            <Text style={styles.previewToggleText}>
              {showPromptPreview ? '收起指令全文 ▲' : '查看指令全文 ▼'}
            </Text>
          </PressableScale>
          {showPromptPreview ? (
            <View style={styles.promptBox}>
              <Text style={styles.promptText} selectable>
                {JINGXIANG_AI_PROMPT}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.stepsHead}>
          <Text style={styles.stepsHeadTitle}>操作步骤（共 {STEPS.length} 步）</Text>
          <Text style={styles.stepsHeadSub}>AI 需用本地工作模式</Text>
        </View>

        {STEPS.map((step) => (
          <View key={step.no} style={styles.stepCard}>
            <View style={styles.stepHead}>
              <View style={styles.stepNo}>
                <Text style={styles.stepNoText}>{step.no}</Text>
              </View>
              <Text style={styles.stepTitle}>{step.title}</Text>
            </View>
            {step.lead ? <Text style={styles.stepLead}>{step.lead}</Text> : null}
            <View style={styles.detailList}>
              {step.details.map((line, index) => (
                <View key={index} style={styles.detailRow}>
                  <View style={styles.detailDot} />
                  <Text style={styles.detailText}>{line}</Text>
                </View>
              ))}
            </View>
            {step.tip ? (
              <View style={styles.stepTip}>
                <Lightbulb size={14} color={colors.amber} />
                <Text style={styles.stepTipText}>{step.tip}</Text>
              </View>
            ) : null}
          </View>
        ))}

        <View style={styles.faqCard}>
          <View style={styles.faqHead}>
            <HelpCircle size={17} color={colors.indigo} />
            <Text style={styles.cardTitle}>常见问题</Text>
          </View>
          {FAQS.map((item, index) => (
            <View
              key={item.q}
              style={[styles.faqItem, index === FAQS.length - 1 && { marginBottom: 0 }]}
            >
              <Text style={styles.faqQ}>问：{item.q}</Text>
              <Text style={styles.faqA}>答：{item.a}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 10) + 8 }]}>
        <PressableScale onPress={() => void copyPrompt()} style={styles.bottomCopy}>
          {copied ? (
            <Check size={15} color={colors.indigo} />
          ) : (
            <Copy size={15} color={colors.indigo} />
          )}
          <Text style={styles.bottomCopyText}>
            {copied ? '已复制指令' : '复制给 AI 的指令'}
          </Text>
        </PressableScale>
        <PressableScale onPress={goBack} style={styles.bottomGo}>
          <KeyRound size={15} color="#fff" />
          <Text style={styles.bottomGoText}>我已拿到 code，去登录</Text>
        </PressableScale>
      </View>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      paddingBottom: 10,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    topTitle: {
      color: colors.text,
      fontSize: 17,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '800',
    },
    topSub: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 10.5,
      fontFamily: PAPER_BODY_FONT,
    },
    scrollContent: { paddingHorizontal: 14, paddingTop: 4 },
    heroCard: {
      borderRadius: 28,
      marginBottom: 12,
      backgroundColor: colors.indigoSoft,
    },
    heroInner: { padding: 20 },
    heroBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      paddingHorizontal: 10,
      height: 26,
      borderRadius: 999,
      backgroundColor: colors.indigo + '1F',
    },
    heroBadgeText: { color: colors.indigo, fontSize: 11, fontWeight: '700' },
    heroTitle: {
      marginTop: 12,
      color: colors.text,
      fontSize: 21,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '800',
      lineHeight: 30,
    },
    heroSub: {
      marginTop: 8,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 19,
      fontFamily: PAPER_BODY_FONT,
    },
    heroPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
    heroPill: {
      paddingHorizontal: 10,
      height: 24,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    heroPillText: { color: colors.indigo, fontSize: 10.5, fontWeight: '700' },
    cardTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
    prepareCard: {
      padding: 15,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      gap: 11,
    },
    prepareRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    prepareIcon: {
      width: 34,
      height: 34,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    prepareLabel: { color: colors.text, fontSize: 13, fontWeight: '700' },
    prepareText: { marginTop: 2, color: colors.muted, fontSize: 11.5, lineHeight: 17.5 },
    safetyNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      padding: 10,
      borderRadius: 12,
      backgroundColor: colors.greenSoft,
    },
    safetyNoteText: {
      flex: 1,
      color: colors.green,
      fontSize: 11,
      lineHeight: 17,
      fontWeight: '600',
    },
    modeNote: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 9,
      padding: 13,
      borderRadius: 18,
      backgroundColor: colors.redSoft,
    },
    modeNoteTitle: { color: colors.red, fontSize: 12.5, fontWeight: '800', lineHeight: 18 },
    modeNoteText: { marginTop: 4, color: colors.red, fontSize: 11, lineHeight: 17 },
    quickCard: {
      marginTop: 10,
      padding: 15,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    quickTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
    quickText: { marginTop: 5, color: colors.muted, fontSize: 11.5, lineHeight: 18 },
    quickBtn: {
      marginTop: 12,
      height: 44,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: colors.indigo,
    },
    quickBtnDone: { backgroundColor: colors.green },
    quickBtnText: { color: '#fff', fontSize: 13, fontWeight: '800' },
    previewToggle: {
      marginTop: 8,
      alignItems: 'center',
      paddingVertical: 6,
    },
    previewToggleText: { color: colors.indigo, fontSize: 11.5, fontWeight: '700' },
    promptBox: {
      marginTop: 6,
      padding: 12,
      borderRadius: 13,
      backgroundColor: colors.surfaceAlt,
    },
    promptText: { color: colors.text, fontSize: 11, lineHeight: 18 },
    stepsHead: {
      marginTop: 18,
      marginBottom: 8,
      paddingHorizontal: 4,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    stepsHeadTitle: { color: colors.text, fontSize: 14.5, fontWeight: '800' },
    stepsHeadSub: { color: colors.muted, fontSize: 11, fontWeight: '600' },
    stepCard: {
      marginBottom: 10,
      padding: 15,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    stepHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
    stepNo: {
      width: 25,
      height: 25,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.indigo,
    },
    stepNoText: { color: '#fff', fontSize: 12, fontWeight: '800' },
    stepTitle: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '800', lineHeight: 20 },
    stepLead: {
      marginTop: 7,
      color: colors.text,
      fontSize: 12,
      fontWeight: '600',
      lineHeight: 18,
    },
    detailList: { marginTop: 8, gap: 6 },
    detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
    detailDot: {
      width: 5,
      height: 5,
      borderRadius: 2.5,
      backgroundColor: colors.indigo,
      marginTop: 7,
    },
    detailText: { flex: 1, color: colors.muted, fontSize: 11.5, lineHeight: 18.5 },
    stepTip: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 7,
      padding: 10,
      borderRadius: 12,
      backgroundColor: colors.amber + '1D',
    },
    stepTipText: {
      flex: 1,
      color: colors.amber,
      fontSize: 11,
      lineHeight: 17,
      fontWeight: '600',
    },
    faqCard: {
      marginTop: 8,
      padding: 15,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    faqHead: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 10 },
    faqItem: { marginBottom: 12 },
    faqQ: { color: colors.text, fontSize: 12.5, fontWeight: '800', lineHeight: 18.5 },
    faqA: { marginTop: 3, color: colors.muted, fontSize: 11.5, lineHeight: 18 },
    bottomBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      flexDirection: 'row',
      gap: 10,
      paddingHorizontal: 14,
      paddingTop: 10,
      backgroundColor: colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.line,
    },
    bottomCopy: {
      flex: 0.92,
      height: 44,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigoSoft,
    },
    bottomCopyText: { color: colors.indigo, fontSize: 12, fontWeight: '800' },
    bottomGo: {
      flex: 1.08,
      height: 44,
      borderRadius: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigo,
    },
    bottomGoText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

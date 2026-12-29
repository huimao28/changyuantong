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
import { GUDONG_WECHAT_SHORT_LINK } from '../config'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

export const GUDONG_AI_PROMPT = `请帮我获取「咕咚智能」微信小程序的 openId（用于常院通门禁登录）。我在电脑上已经登录电脑微信，并在电脑微信里打开过「咕咚智能」小程序。

请务必在本地工作模式（已打开本地工作区/文件夹，可以执行本机命令）下完成；如果你当前是普通对话模式或无法执行本机命令，请先提醒我切换到本地工作模式，不要只给出文字步骤。

请按下面步骤操作：
1. 检查本机是否安装 Python 和 mitmproxy；如果没有，请帮我安装（pip 可使用阿里云镜像 https://mirrors.aliyun.com/pypi/simple/ ，加 --trusted-host mirrors.aliyun.com）。
2. 在本机启动 mitmproxy（监听 127.0.0.1:8080），并临时把 Windows 系统代理设置为 127.0.0.1:8080（macOS 请设置对应网络服务的 HTTP/HTTPS 代理）；如果需要安装或信任 mitmproxy 的 CA 证书，请引导我点“是/安装”。
3. 设置好后告诉我“已开始监听，请在电脑微信里打开咕咚智能小程序并注销重新进入登录页”。
4. 我会在电脑微信里打开「咕咚智能」小程序，如果已登录会先点「退出/注销登录」回到登录页。请只查看 wxhttps.cootoo.com 的请求，找到路径包含 getAppletOpenID 的请求响应，从响应 JSON 里提取 openid 字段的值。
5. 把找到的 openid 完整发给我（放在代码块里，只要纯字符串，不要带引号和空格）。
6. 拿到后请立即：恢复系统代理为原来的设置、关闭 mitmproxy、删除临时安装的 CA 证书，并明确告诉我“已恢复代理”。

安全要求：只在本地处理，不要上传到任何地方，也不要在公开页面输出我的请求内容；除了 openid 之外，不要展示我的其他 Cookie、账号信息或聊天数据。`

interface GuideStep {
  no: number
  title: string
  lead?: string
  details: string[]
  tip?: string
  copySnippet?: {
    label: string
    value: string
    toastTitle: string
    toastBody: string
  }
}

const STEPS: GuideStep[] = [
  {
    no: 1,
    title: '在电脑上登录微信，打开「咕咚智能」小程序',
    lead: '先准备一台电脑，打开并登录电脑微信。',
    details: [
      '复制下方「咕咚智能」小程序短链发到电脑微信「文件传输助手」直接点开，或在电脑微信里搜索「咕咚智能」打开小程序。',
      '确认小程序能正常打开即可，把这个窗口留在桌面，先不要关闭。',
    ],
    tip: '全程只需要电脑微信保持登录，不用在手机上配置代理。',
    copySnippet: {
      label: '咕咚智能小程序短链（发到电脑微信文件传输助手点开）',
      value: GUDONG_WECHAT_SHORT_LINK,
      toastTitle: '已复制咕咚智能小程序短链',
      toastBody: '发到电脑微信「文件传输助手」并点击即可打开「咕咚智能」小程序。',
    },
  },
  {
    no: 2,
    title: '在手机上复制「给 AI 的指令」',
    lead: '在当前页面顶部或底部点一下「复制给 AI 的指令」。',
    details: [
      '点击「复制给 AI 的指令」，提示已复制后，通过微信「文件传输助手」把整段指令发到电脑（或在电脑上直接输入）。',
      '指令里已经写好了 Python / mitmproxy 自动安装、监听、提取 openid 与结束后恢复代理的全部步骤和安全要求，不需要自己改字。',
    ],
  },
  {
    no: 3,
    title: '在电脑上打开 AI 助手，进入「本地工作模式」',
    lead: '推荐 Qoder 桌面版 / Cursor / Antigravity 等支持本机命令的 AI；必须使用本地工作模式，不要用普通「对话」。',
    details: [
      '在电脑上打开能执行本地命令的 AI 助手，选择「打开本地文件夹 / 工作区」，进入「本地工作模式」；不要点进普通网页聊天或纯对话入口。',
      '在本地工作模式的输入框里粘贴刚才复制的指令（Ctrl + V），确认开头是“请帮我获取「咕咚智能」微信小程序的 openId…”，然后点发送。',
      '发送后 AI 会自动检查电脑环境并开始操作，耐心等待，不要关闭 AI 窗口。',
    ],
    tip: '必须使用本地工作模式 / 工作区：普通对话模式不能执行本机命令，也无法安装 mitmproxy 或设置系统代理。',
  },
  {
    no: 4,
    title: '按 AI 提示允许安装和信任证书',
    lead: 'AI 可能会自动安装 Python、mitmproxy，或弹出证书/权限确认。',
    details: [
      '系统弹窗一律点「是」「允许」「安装」；如果 AI 询问“是否允许执行命令”，同样选「允许」或「同意」。',
      '安装过程可能需要 1～2 分钟，耐心等待，不要中途关闭窗口。',
      '当 AI 回复“已开始监听，请在电脑微信里打开咕咚智能小程序并注销重新进入登录页”时，进入下一步。',
    ],
    tip: '所有操作只在你的电脑本地完成，拿到 openId 后会立刻恢复代理并删除临时证书。',
  },
  {
    no: 5,
    title: '在电脑微信的「咕咚智能」里注销并回到登录页',
    lead: '让小程序重新请求一次 getAppletOpenID 接口，AI 才能抓到 openId。',
    details: [
      '切回电脑微信里的「咕咚智能」小程序；如果已经自动登录了，点进「我的 → 退出登录 / 注销登录」，退回到登录页面。',
      '如果原本就在登录页面，可以关闭小程序窗口再重新打开一次。',
      '不需要在小程序里重新输密码登录；AI 会自动从 wxhttps.cootoo.com 的 getAppletOpenID 响应里提取 openid 并回复你。',
    ],
  },
  {
    no: 6,
    title: '从 AI 的回复里复制 openId',
    lead: 'AI 会在深色代码块里发给你一串不含空格的字符，这就是你的专属 openId。',
    details: [
      '点代码块右上角的复制按钮，或鼠标选中整段字符串按 Ctrl + C 复制。',
      '确认复制的是完整的一整行纯字符串，没有引号、空格或换行。',
    ],
    tip: 'openId 对「你的微信号 + 咕咚智能小程序」永久固定，只需抓取这一次。请勿把 openId 发给他人。',
  },
  {
    no: 7,
    title: '把 openId 发到手机并粘贴登录',
    lead: '把 openId 粘贴进常院通，加密保存在本机永久复用。',
    details: [
      '在电脑微信里打开「文件传输助手」，把刚复制的 openId 粘贴进去并发送；在手机微信长按这条消息点「复制」。',
      '回到常院通「生活 → 门禁 → 登录咕咚账号」，点 openId 输入框旁的粘贴按钮填入。',
      '学校已默认选中「常德学院（13039）」，填好学号、姓名与密码后点击登录即可使用动态码、扫码、远程与蓝牙开门。',
    ],
  },
  {
    no: 8,
    title: '确认 AI 已恢复电脑代理并清理证书',
    lead: '抓包用的代理和证书只是临时的，用完务必确认已恢复。',
    details: [
      '查看电脑上 AI 助手是否已回复“已恢复代理”；如果还没恢复，发送一句：“openId 已拿到，请帮我恢复系统代理、关闭 mitmproxy，并删除临时证书。”',
      '如果电脑突然打不开网页：先给 AI 发“请恢复代理”；或者打开 Windows 设置 → 网络和 Internet → 代理，关闭「使用代理服务器」。',
    ],
  },
]

const FAQS = [
  {
    q: 'AI 说电脑上没有 Python / mitmproxy，安装失败怎么办？',
    a: '把 AI 的报错原文直接发给它让它重试；也可以提醒它使用阿里云 pip 镜像（https://mirrors.aliyun.com/pypi/simple/）。确认电脑网络正常后再试一次。',
  },
  {
    q: '打开了「咕咚智能」小程序，但 AI 说没抓到 getAppletOpenID？',
    a: '请确认操作是在 AI 回复“已开始监听”之后进行的，并且如果小程序已经自动登录，一定要点「退出/注销登录」退回到登录页（或关闭小程序重开），才会重新请求 getAppletOpenID。',
  },
  {
    q: 'AI 只有普通「对话」，找不到本地工作模式怎么办？',
    a: '普通对话模式无法执行本机命令，也不能安装 mitmproxy 或修改系统代理。请使用支持本地执行的 AI 助手（推荐 Qoder 桌面版、Cursor、Antigravity 等），打开本地文件夹/工作区后再发送指令。',
  },
  {
    q: 'openId 会过期吗？以后每次都要抓吗？',
    a: '不会过期。openId 对「你的微信号 + 咕咚智能小程序」是永久固定的，粘贴进常院通后会加密保存在本机 SecureStore，以后自动续期登录都不再需要重新抓包。',
  },
  {
    q: '这样做安全吗？会不会泄露我的微信聊天记录？',
    a: '全程只在你自己的电脑本地完成，指令中要求 AI 只查看 wxhttps.cootoo.com 的请求，不展示其他 Cookie 或聊天内容；拿到 openId 后立即恢复代理、关闭 mitmproxy 并删除临时证书。',
  },
]

export default function GudongOpenIdGuideScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [copied, setCopied] = useState(false)
  const [copiedShortLink, setCopiedShortLink] = useState(false)
  const [showPromptPreview, setShowPromptPreview] = useState(false)

  const copyPrompt = async () => {
    try {
      await Clipboard.setStringAsync(GUDONG_AI_PROMPT)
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

  const copySnippet = async (
    value: string,
    toastTitle: string,
    toastBody: string,
  ) => {
    try {
      await Clipboard.setStringAsync(value)
      setCopiedShortLink(true)
      appAlert(toastTitle, toastBody, [{ text: '知道了' }])
    } catch {
      appAlert('复制失败', '请长按上方文本手动复制。')
    }
  }

  const goBackToAccess = () => {
    if (router.canGoBack()) {
      router.back()
      return
    }
    router.replace({ pathname: '/(tabs)/life', params: { segment: 'access' } })
  }

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <PressableScale onPress={goBackToAccess} style={styles.backBtn} hitSlop={8}>
          <ArrowLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.topTitle}>获取咕咚 openId 教程</Text>
          <Text style={styles.topSub}>电脑微信 + AI 本地工作模式 · 抓一次永久复用</Text>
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
            <Text style={styles.heroBadgeText}>咕咚智能门禁 · 小白教程</Text>
          </View>
          <Text style={styles.heroTitle}>
            用电脑微信 + AI 助手{'\n'}一步步拿到咕咚 openId
          </Text>
          <Text style={styles.heroSub}>
            跟着下面 8 步操作，大约 3 分钟；AI 在本机自动完成抓包、提取与恢复代理。
          </Text>
          <View style={styles.heroPills}>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>8 步 · 约 3 分钟</Text>
            </View>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>抓一次永久复用</Text>
            </View>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>仅加密存在本机</Text>
            </View>
          </View>
        </GlassSurface>

        <View style={styles.body}>
          <View style={styles.prepareCard}>
            <Text style={styles.cardTitle}>开始前准备</Text>
            <View style={styles.prepareRow}>
              <View style={[styles.prepareIcon, { backgroundColor: colors.indigoSoft }]}>
                <Monitor size={16} color={colors.indigo} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.prepareLabel}>一台电脑</Text>
                <Text style={styles.prepareText}>
                  已登录电脑微信，用来打开「咕咚智能」小程序。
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
                  用来复制指令、粘贴 openId 并完成门禁登录。
                </Text>
              </View>
            </View>
            <View style={styles.safetyNote}>
              <ShieldCheck size={15} color={colors.green} />
              <Text style={styles.safetyNoteText}>
                全程只在你自己的电脑本地处理；拿到 openId 后 AI 会恢复系统代理、关闭 mitmproxy 并删除临时证书，openId 仅保存在本机 SecureStore。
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
                普通对话模式无法执行你电脑上的本地命令，不能安装 mitmproxy 或修改系统代理。请使用支持本地工作区的 AI 助手（如 Qoder 桌面版），打开本地文件夹后发送指令。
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
                  {GUDONG_AI_PROMPT}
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
              {step.copySnippet ? (
                <View style={styles.urlCard}>
                  <Text style={styles.urlLabel}>{step.copySnippet.label}</Text>
                  <Text style={styles.urlText} selectable>
                    {step.copySnippet.value}
                  </Text>
                  <PressableScale
                    onPress={() =>
                      void copySnippet(
                        step.copySnippet!.value,
                        step.copySnippet!.toastTitle,
                        step.copySnippet!.toastBody,
                      )
                    }
                    style={[styles.urlCopyBtn, copiedShortLink && styles.quickBtnDone]}
                  >
                    {copiedShortLink ? (
                      <Check size={14} color="#fff" />
                    ) : (
                      <Copy size={14} color="#fff" />
                    )}
                    <Text style={styles.urlCopyText}>
                      {copiedShortLink ? '已复制短链' : '复制小程序短链'}
                    </Text>
                  </PressableScale>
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

          <View style={styles.warnCard}>
            <AlertTriangle size={15} color={colors.amber} />
            <Text style={styles.warnText}>
              openId 与密码均仅保存在手机本地加密存储（SecureStore）中。请勿把 openId 发给陌生人或粘贴到公开群聊，也不要使用在线“代抓”服务。
            </Text>
          </View>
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
        <PressableScale onPress={goBackToAccess} style={styles.bottomGo}>
          <KeyRound size={15} color="#fff" />
          <Text style={styles.bottomGoText}>我已拿到 openId，去登录</Text>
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
    heroInner: {
      padding: 20,
    },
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
    body: {},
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
    urlCard: {
      marginTop: 10,
      padding: 11,
      borderRadius: 14,
      backgroundColor: colors.surfaceAlt,
    },
    urlLabel: { color: colors.muted, fontSize: 10.5, fontWeight: '700' },
    urlText: { marginTop: 4, color: colors.text, fontSize: 11.5, fontWeight: '600' },
    urlCopyBtn: {
      marginTop: 9,
      height: 36,
      borderRadius: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigo,
    },
    urlCopyText: { color: '#fff', fontSize: 12, fontWeight: '700' },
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
    warnCard: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      padding: 12,
      borderRadius: 16,
      backgroundColor: colors.amber + '1D',
    },
    warnText: {
      flex: 1,
      color: colors.amber,
      fontSize: 11,
      lineHeight: 17,
      fontWeight: '600',
    },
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

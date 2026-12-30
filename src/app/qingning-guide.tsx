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
import { QINGNING_ALIPAY_APP_ID } from '../config'
import { useTheme } from '../state/ThemeProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'

export const QINGNING_AI_PROMPT = `帮我拿青柠生活支付宝小程序（appId 2021004164633040）的登录票据 uid 和 security，只做这一件事。

我已在电脑 MuMu 模拟器开启 Root、登录支付宝并打开「青柠生活」确认已登录。
通过模拟器 adb（Root）在支付宝私有目录 /data/user/0/com.eg.android.AlipayGphone/files/antkv/<支付宝用户ID>/kv/ 下，搜索包含 ta_ext_pla_security 的 .antkv 文件，提取键 ta_ext_pla_uid 和 ta_ext_pla_security 的值（各 16 位小写十六进制）。
只提取青柠生活的 uid 和 security，不看其他小程序、聊天或支付数据。
只读验证：GET https://smartmgr.hentre.com/acc/view，请求头 Authorization: Basic <uid><security>（uid 与 security 直接相连，共 32 位小写 hex，无冒号、无 Base64）。判断响应 JSON 中的 code 字段：code=0 才交付，code=-99 不要交付。
严禁调用出水（start/end）、支付或下单接口。
交付时只发 uid 和 security 两行纯文本，供我填入常院通饮水机页；不要输出其他账号信息，也不要把票据发到公开渠道。票据有效期未知，失效后按引导重取。`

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
    title: '电脑安装 MuMu 模拟器并开启 Root 权限',
    lead: '在 Windows / macOS 电脑安装 MuMu 模拟器，无需在自己手机上 Root。',
    details: [
      '下载安装并启动 MuMu 模拟器。',
      '打开模拟器右上角「设备设置 → 其他 / 权限设置」，开启「手机 Root 权限」并按提示重启模拟器。',
    ],
  },
  {
    no: 2,
    title: '在模拟器内安装支付宝并登录账号',
    lead: '在 MuMu 模拟器中安装官方支付宝 App 并登录你的本人账号。',
    details: [
      '通过模拟器应用中心或官网安装支付宝，扫码/密码登录你的支付宝账号。',
    ],
  },
  {
    no: 3,
    title: '在支付宝打开「青柠生活」小程序并确认已登录',
    lead: `小程序 AppID：${QINGNING_ALIPAY_APP_ID}。`,
    details: [
      '在模拟器支付宝首页搜索并打开「青柠生活」小程序。',
      '进入首页/「我的」页面确认已自动登录并能看到饮水机或余额，确保本地 antkv 存储已写入 ta_ext_pla_uid 与 ta_ext_pla_security。',
    ],
  },
  {
    no: 4,
    title: '复制下方「给 AI 的指令」发给本地工作模式 AI 助手',
    lead: '点本页顶部或底部的「复制给 AI 的指令」，在支持本机命令的 AI 助手中粘贴发送。',
    details: [
      'AI 会通过模拟器 adb（Root）定位 /data/user/0/com.eg.android.AlipayGphone/files/antkv/ 下含 ta_ext_pla_security 的 .antkv 文件，读取 ta_ext_pla_uid 和 ta_ext_pla_security（各 16 位小写十六进制）。',
      'AI 会仅用只读接口 GET /acc/view 验证响应 JSON 业务码 code=0（-99 不交付），绝不触发出水、支付或下单，验证通过后只交付 uid 与 security 两行纯文本。',
    ],
    tip: '必须使用支持本机命令的 AI 本地工作模式（如 Qoder 桌面版 / Cursor / Antigravity），普通网页对话无法连接模拟器 adb。',
  },
  {
    no: 5,
    title: '把 uid 与 security 填回常院通饮水机页',
    lead: '把两行票据发到手机并粘贴填入即可脱离支付宝使用原生饮水机。',
    details: [
      '通过微信「文件传输助手」把 AI 交付的两行文本发到手机并复制。',
      '回到常院通「生活 → 饮水机」，点「智能粘贴」自动拆填 uid 与 security，点击「验证并登录青柠生活」即可查常用设备、看实时余额、扫码及启停出水。',
    ],
    tip: '票据有效期未知；若后续提示登录失效（业务码 -99），按本引导重新抓取一次即可。余额充值请前往支付宝「青柠生活」小程序。',
  },
]

const FAQS = [
  {
    q: '青柠票据能保存多久？失效了怎么办？',
    a: '青柠票据本地无到期字段，实际有效期未知；已实测可脱离支付宝复用。当接口返回业务码 -99 时，常院通会自动清除本机登录态并提示失效，按本教程重新抓取一次即可。',
  },
  {
    q: '余额不足怎么充值？',
    a: '支付宝充值强绑定支付宝小程序环境，无法在常院通内直接充值。请点击饮水机页上的「支付宝充值」跳转至支付宝「青柠生活」小程序充值后再回来取水。',
  },
  {
    q: '这样做安全吗？票据会上传吗？',
    a: '提取全程在你自己的电脑 MuMu 模拟器与本地 AI 助手内完成，只读取青柠的 uid 与 security 并走只读接口验证；填回常院通后仅加密保存在本机 SecureStore，不上报、不写日志，请勿将票据发到任何公开渠道。',
  },
]

export default function QingningGuideScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const [copied, setCopied] = useState(false)
  const [showPromptPreview, setShowPromptPreview] = useState(false)

  const copyPrompt = async () => {
    try {
      await Clipboard.setStringAsync(QINGNING_AI_PROMPT)
      setCopied(true)
      appAlert(
        '已复制给 AI 的指令',
        '在电脑上打开支持本机命令的 AI 助手（本地工作模式），确认 MuMu 模拟器已开 Root 并打开过青柠生活后，粘贴发送即可。',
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
    router.replace({ pathname: '/(tabs)/life', params: { segment: 'hotwater' } })
  }

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <PressableScale onPress={goBack} style={styles.backBtn} hitSlop={8}>
          <ArrowLeft size={20} color={colors.text} />
        </PressableScale>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.topTitle}>获取青柠 uid + security 教程</Text>
          <Text style={styles.topSub}>MuMu 模拟器 Root + AI 助手 · 脱离支付宝复用</Text>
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
            <Text style={styles.heroBadgeText}>青柠生活饮水机 · 票据抓取引导</Text>
          </View>
          <Text style={styles.heroTitle}>
            用 MuMu 模拟器 + AI 助手{'\n'}提取青柠 uid 与 security
          </Text>
          <Text style={styles.heroSub}>
            免 Root 手机！按下面 5 步在电脑模拟器登录一次支付宝青柠生活，AI 自动提取并只读校验 code=0 后交付。
          </Text>
          <View style={styles.heroPills}>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>5 步完成</Text>
            </View>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>有效期未知 · -99 重抓</Text>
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
              <Text style={styles.prepareLabel}>电脑 + MuMu 模拟器（已开 Root）</Text>
              <Text style={styles.prepareText}>
                在模拟器内装好支付宝并打开「青柠生活」（{QINGNING_ALIPAY_APP_ID}）确认已登录。
              </Text>
            </View>
          </View>
          <View style={styles.prepareRow}>
            <View style={[styles.prepareIcon, { backgroundColor: colors.skySoft }]}>
              <BookOpen size={16} color={colors.sky} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.prepareLabel}>电脑上的 AI 助手（本地工作模式）</Text>
              <Text style={styles.prepareText}>
                支持执行本机 adb 命令的 AI 助手（如 Qoder 桌面版 / Cursor / Antigravity）。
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
                粘贴 uid 与 security 后即可原生查余额、扫码及启停出水；充值仍跳转支付宝青柠。
              </Text>
            </View>
          </View>
          <View style={styles.safetyNote}>
            <ShieldCheck size={15} color={colors.green} />
            <Text style={styles.safetyNoteText}>
              仅提取青柠的 uid 与 security 并走只读接口 /acc/view 验证，严禁触发出水/支付/下单；票据仅存本机 SecureStore，切勿发到公开渠道。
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
              普通网页对话无法连接 MuMu 模拟器 adb 读取 antkv 目录，也无法替你校验 /acc/view 是否返回 code=0。
            </Text>
          </View>
        </View>

        <View style={styles.quickCard}>
          <Text style={styles.quickTitle}>先复制给 AI 的完整指令</Text>
          <Text style={styles.quickText}>
            点击按钮复制完整提示词，粘贴到电脑 AI 助手的本地工作模式输入框发送即可。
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
                {QINGNING_AI_PROMPT}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.stepsHead}>
          <Text style={styles.stepsHeadTitle}>操作步骤（共 {STEPS.length} 步）</Text>
          <Text style={styles.stepsHeadSub}>MuMu 模拟器 + Root</Text>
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
          <Text style={styles.bottomGoText}>我已拿到票据，去登录</Text>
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

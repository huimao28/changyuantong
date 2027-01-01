import * as Clipboard from 'expo-clipboard'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Copy,
  History,
  KeyRound,
  MessageSquare,
  Plus,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AiMarkdown } from '../components/AiMarkdown'
import { AnimatedSwitch } from '../components/AnimatedSwitch'
import { appAlert } from '../components/AppDialog'
import { GlassSegmented } from '../components/PaperUI'
import { PressableScale } from '../components/PressableScale'
import { showToast } from '../components/Toast'
import { Sheet } from '../components/ui'
import {
  AI_MASCOT_NAME,
  AI_MASCOT_TAGLINE,
  OFFICIAL_AI_PROXY_URL,
  OFFICIAL_FREE_MODELS,
  hasOfficialAiProxy,
} from '../config/ai'
import {
  AI_BYOK_PRESETS,
  buildCampusSystemPrompt,
  createNewConversation,
  DEFAULT_AI_CONFIG,
  EMPTY_AI_SECRETS,
  loadAiConversations,
  readAiConfig,
  readAiSecrets,
  resolveActiveEndpoint,
  saveAiConfig,
  saveAiConversations,
  saveAiSecrets,
  streamAiChat,
  type AiByokPresetId,
  type AiConfig,
  type AiConversation,
  type AiMessage,
  type AiSecrets,
} from '../services/aiAssistant'
import { useApp } from '../state/AppProvider'
import { useTheme } from '../state/ThemeProvider'
import { useUtility } from '../state/UtilityProvider'
import type { ThemeColors } from '../theme'
import { PAPER_BODY_FONT, PAPER_SERIF_FONT } from '../theme/paper'
import { isoDate } from '../utils/date'

const MASCOT_FULL = require('../../assets/ai-mascot.jpg')
const MASCOT_AVATAR = require('../../assets/ai-mascot-avatar.jpg')

const STARTER_PROMPTS = [
  '今天还有什么课？',
  '今天常德学院出门要带伞吗？',
  '帮我看看校园卡和电费余额',
  '推荐今天在常德吃点什么特色美食',
  '帮我整理一下明天的课程和学习计划',
]

function formatShortTime(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  if (isoDate(d) === isoDate(now)) {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
  return `${d.getMonth() + 1}/${d.getDate()}`
}

export default function AiAssistantScreen() {
  const { colors, mode } = useTheme()
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const { student, courses, schedule, semesterStart, weather } = useApp()
  const { card, elec } = useUtility()

  const [config, setConfig] = useState<AiConfig>(DEFAULT_AI_CONFIG)
  const [secrets, setSecrets] = useState<AiSecrets>(EMPTY_AI_SECRETS)
  const [conversations, setConversations] = useState<AiConversation[]>([])
  const [activeId, setActiveId] = useState<string>('')

  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [expandedReasoning, setExpandedReasoning] = useState<Record<string, boolean>>({})
  const [historyOpen, setHistoryOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  // Settings draft
  const [draftConfig, setDraftConfig] = useState<AiConfig>(DEFAULT_AI_CONFIG)
  const [draftProxyKey, setDraftProxyKey] = useState('')
  const [draftByokKey, setDraftByokKey] = useState('')
  const [savingSettings, setSavingSettings] = useState(false)

  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null)

  useEffect(() => {
    let active = true
    void Promise.all([readAiConfig(), readAiSecrets(), loadAiConversations()]).then(
      ([cfg, sec, convs]) => {
        if (!active) return
        setConfig(cfg)
        setSecrets(sec)
        setDraftConfig(cfg)
        setDraftProxyKey(sec.proxyKey)
        setDraftByokKey(sec.byokKey)
        if (convs.length > 0) {
          setConversations(convs)
          setActiveId(convs[0].id)
        } else {
          const fresh = createNewConversation()
          setConversations([fresh])
          setActiveId(fresh.id)
        }
      },
    )
    return () => {
      active = false
      abortRef.current?.abort()
    }
  }, [])

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? conversations[0] ?? null,
    [activeId, conversations],
  )

  const endpoint = useMemo(
    () => resolveActiveEndpoint(config, secrets),
    [config, secrets],
  )

  const persistConversations = useCallback((next: AiConversation[]) => {
    setConversations(next)
    void saveAiConversations(next).catch(() => undefined)
  }, [])

  const startNewChat = useCallback(() => {
    if (streaming) {
      abortRef.current?.abort()
      setStreaming(false)
    }
    if (activeConv && activeConv.messages.length === 0) {
      setHistoryOpen(false)
      return
    }
    const fresh = createNewConversation()
    const next = [fresh, ...conversations]
    persistConversations(next)
    setActiveId(fresh.id)
    setHistoryOpen(false)
  }, [activeConv, conversations, persistConversations, streaming])

  const deleteConversation = useCallback(
    (id: string) => {
      const filtered = conversations.filter((c) => c.id !== id)
      if (filtered.length === 0) {
        const fresh = createNewConversation()
        persistConversations([fresh])
        setActiveId(fresh.id)
      } else {
        persistConversations(filtered)
        if (activeId === id) {
          setActiveId(filtered[0].id)
        }
      }
    },
    [activeId, conversations, persistConversations],
  )

  const openSettings = useCallback(() => {
    setDraftConfig(config)
    setDraftProxyKey(secrets.proxyKey)
    setDraftByokKey(secrets.byokKey)
    setSettingsOpen(true)
  }, [config, secrets.byokKey, secrets.proxyKey])

  const applyPreset = (presetId: AiByokPresetId) => {
    const preset = AI_BYOK_PRESETS.find((p) => p.id === presetId)
    if (!preset) return
    setDraftConfig((prev) => ({
      ...prev,
      byokPreset: presetId,
      byokBaseUrl: preset.baseUrl || prev.byokBaseUrl,
      byokModel: preset.defaultModel || prev.byokModel,
    }))
  }

  const handleSaveSettings = async () => {
    if (savingSettings) return
    setSavingSettings(true)
    try {
      await saveAiConfig(draftConfig)
      const savedSec = await saveAiSecrets({
        proxyKey: draftProxyKey,
        byokKey: draftByokKey,
      })
      setConfig(draftConfig)
      setSecrets(savedSec)
      setSettingsOpen(false)
      showToast('常小桃 AI 配置已保存')
    } finally {
      setSavingSettings(false)
    }
  }

  const stopStreaming = () => {
    abortRef.current?.abort()
    setStreaming(false)
  }

  const sendMessage = useCallback(
    async (rawText?: string) => {
      const text = (rawText ?? input).trim()
      if (!text || streaming) return

      if (!endpoint.ready) {
        showToast(endpoint.reason || '请先配置 AI 中转或 API Key')
        openSettings()
        return
      }

      const targetConv = activeConv ?? createNewConversation()
      const now = Date.now()
      const userMsg: AiMessage = {
        id: `u_${now}`,
        role: 'user',
        content: text,
        createdAt: now,
      }
      const assistantId = `a_${now + 1}`
      const placeholderMsg: AiMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        reasoning: '',
        createdAt: now + 1,
      }

      const isFirst = targetConv.messages.length === 0
      const updatedConv: AiConversation = {
        ...targetConv,
        title: isFirst ? text.slice(0, 18) : targetConv.title,
        messages: [...targetConv.messages, userMsg, placeholderMsg],
        updatedAt: now,
      }

      const baseList = conversations.some((c) => c.id === updatedConv.id)
        ? conversations.map((c) => (c.id === updatedConv.id ? updatedConv : c))
        : [updatedConv, ...conversations]

      setActiveId(updatedConv.id)
      setConversations(baseList)
      setInput('')
      setStreaming(true)

      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60)

      const controller = new AbortController()
      abortRef.current = controller

      const today = new Date()
      const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)

      try {
        const systemPrompt = await buildCampusSystemPrompt({
          includeCampusContext: config.includeCampusContext,
          customInstruction: config.customInstruction,
          studentName: student?.name,
          courses,
          schedule,
          semesterStart,
          currentWeather: weather.current,
          todayWeather: weather.getDay(today),
          tomorrowWeather: weather.getDay(tomorrow),
          cardBalance: card?.balance ?? null,
          elecSurplus: elec?.surplus ?? null,
          elecUnit: elec?.unit,
        })

        const history = [...targetConv.messages, userMsg].map((m) => ({
          role: m.role,
          content: m.content,
        }))

        let accContent = ''
        let accReasoning = ''

        await streamAiChat({
          baseUrl: endpoint.baseUrl,
          apiKey: endpoint.apiKey,
          model: endpoint.model,
          systemPrompt,
          history,
          signal: controller.signal,
          onDelta: ({ content, reasoning }) => {
            if (content) accContent += content
            if (reasoning) accReasoning += reasoning
            setConversations((prev) =>
              prev.map((conv) => {
                if (conv.id !== updatedConv.id) return conv
                return {
                  ...conv,
                  updatedAt: Date.now(),
                  messages: conv.messages.map((m) =>
                    m.id === assistantId
                      ? { ...m, content: accContent, reasoning: accReasoning }
                      : m,
                  ),
                }
              }),
            )
          },
        })

        const finalContent = accContent.trim() || '（未收到回复内容，请重试）'
        const finalList = baseList.map((conv) => {
          if (conv.id !== updatedConv.id) return conv
          return {
            ...conv,
            updatedAt: Date.now(),
            messages: conv.messages.map((m) =>
              m.id === assistantId
                ? { ...m, content: finalContent, reasoning: accReasoning }
                : m,
            ),
          }
        })
        persistConversations(finalList)
      } catch (err) {
        if (controller.signal.aborted) {
          setConversations((prev) => {
            void saveAiConversations(prev).catch(() => undefined)
            return prev
          })
          return
        }
        const msg = err instanceof Error ? err.message : '请求失败，请检查网络或配置'
        const errList = baseList.map((conv) => {
          if (conv.id !== updatedConv.id) return conv
          return {
            ...conv,
            updatedAt: Date.now(),
            messages: conv.messages.map((m) =>
              m.id === assistantId
                ? { ...m, content: `请求失败：${msg}` }
                : m,
            ),
          }
        })
        persistConversations(errList)
      } finally {
        setStreaming(false)
        abortRef.current = null
      }
    },
    [
      activeConv,
      card,
      config,
      conversations,
      courses,
      elec,
      endpoint,
      input,
      openSettings,
      persistConversations,
      schedule,
      semesterStart,
      streaming,
      student,
      weather,
    ],
  )

  const messages = activeConv?.messages ?? []
  const isEmpty = messages.length === 0

  return (
    <View style={styles.root}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* 顶部栏 */}
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <PressableScale onPress={() => router.back()} style={styles.circleBtn} hitSlop={8}>
            <ArrowLeft size={20} color={colors.text} />
          </PressableScale>

          <PressableScale onPress={openSettings} style={styles.titleCenter}>
            <Text style={styles.topTitle}>{AI_MASCOT_NAME}</Text>
            <View style={styles.endpointPill}>
              <View
                style={[
                  styles.endpointDot,
                  { backgroundColor: endpoint.ready ? colors.green : colors.amber },
                ]}
              />
              <Text style={styles.endpointText} numberOfLines={1}>
                {endpoint.label}
              </Text>
            </View>
          </PressableScale>

          <View style={styles.topActions}>
            <PressableScale
              onPress={() => setHistoryOpen(true)}
              style={styles.circleBtn}
              hitSlop={6}
              accessibilityLabel="历史对话"
            >
              <History size={18} color={colors.text} />
            </PressableScale>
            <PressableScale
              onPress={startNewChat}
              style={styles.circleBtn}
              hitSlop={6}
              accessibilityLabel="新建对话"
            >
              <Plus size={19} color={colors.text} />
            </PressableScale>
            <PressableScale
              onPress={openSettings}
              style={styles.circleBtn}
              hitSlop={6}
              accessibilityLabel="AI 接口设置"
            >
              <SlidersHorizontal size={17} color={colors.text} />
            </PressableScale>
          </View>
        </View>

        {/* 主内容区：欢迎页或消息流 */}
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.scrollBody,
            isEmpty && styles.scrollBodyEmpty,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {isEmpty ? (
            <View style={styles.welcomeWrap}>
              <View style={styles.mascotFrame}>
                <Image source={MASCOT_FULL} style={styles.mascotHero} resizeMode="cover" />
              </View>
              <Text style={styles.welcomeTitle}>{AI_MASCOT_NAME}</Text>
              <Text style={styles.welcomeSub}>{AI_MASCOT_TAGLINE}</Text>

              {!endpoint.ready ? (
                <PressableScale onPress={openSettings} style={styles.setupBanner}>
                  <KeyRound size={15} color={colors.indigo} />
                  <Text style={styles.setupBannerText}>
                    尚未配置 AI 中转或 API Key，点此快速配置即可开聊
                  </Text>
                </PressableScale>
              ) : (
                <View style={styles.contextChip}>
                  <Sparkles size={12} color={colors.indigo} />
                  <Text style={styles.contextChipText}>
                    {config.includeCampusContext
                      ? '已接入本机课表、天气与余额上下文'
                      : '纯对话模式（未附带校园上下文）'}
                  </Text>
                </View>
              )}

              <View style={styles.starterGrid}>
                {STARTER_PROMPTS.map((prompt) => (
                  <PressableScale
                    key={prompt}
                    onPress={() => void sendMessage(prompt)}
                    style={styles.starterPill}
                  >
                    <Text style={styles.starterText}>{prompt}</Text>
                  </PressableScale>
                ))}
              </View>
            </View>
          ) : (
            <View style={styles.msgList}>
              {messages.map((msg, idx) => {
                const isUser = msg.role === 'user'
                const isLastStreaming = streaming && idx === messages.length - 1 && !isUser
                const reasoningOpen = Boolean(expandedReasoning[msg.id])

                if (isUser) {
                  return (
                    <View key={msg.id} style={styles.userRow}>
                      <View style={styles.userBubble}>
                        <Text style={styles.userBubbleText} selectable>
                          {msg.content}
                        </Text>
                      </View>
                    </View>
                  )
                }

                return (
                  <View key={msg.id} style={styles.aiRow}>
                    <Image source={MASCOT_AVATAR} style={styles.aiAvatar} />
                    <View style={styles.aiCol}>
                      <Text style={styles.aiName}>{AI_MASCOT_NAME}</Text>
                      <View style={styles.aiBubble}>
                        {msg.reasoning ? (
                          <View style={styles.reasoningBox}>
                            <PressableScale
                              onPress={() =>
                                setExpandedReasoning((prev) => ({
                                  ...prev,
                                  [msg.id]: !prev[msg.id],
                                }))
                              }
                              style={styles.reasoningHead}
                            >
                              <Text style={styles.reasoningLabel}>深度思考过程</Text>
                              {reasoningOpen ? (
                                <ChevronUp size={14} color={colors.muted} />
                              ) : (
                                <ChevronDown size={14} color={colors.muted} />
                              )}
                            </PressableScale>
                            {reasoningOpen ? (
                              <Text style={styles.reasoningText}>{msg.reasoning}</Text>
                            ) : null}
                          </View>
                        ) : null}

                        {msg.content ? (
                          <AiMarkdown content={msg.content} />
                        ) : isLastStreaming ? (
                          <View style={styles.thinkingRow}>
                            <ActivityIndicator size="small" color={colors.indigo} />
                            <Text style={styles.thinkingText}>常小桃正在思考…</Text>
                          </View>
                        ) : null}
                      </View>

                      {!isLastStreaming && msg.content ? (
                        <View style={styles.msgActions}>
                          <PressableScale
                            onPress={async () => {
                              await Clipboard.setStringAsync(msg.content)
                              showToast('已复制回复内容')
                            }}
                            style={styles.msgActionBtn}
                          >
                            <Copy size={12} color={colors.muted} />
                            <Text style={styles.msgActionText}>复制</Text>
                          </PressableScale>
                        </View>
                      ) : null}
                    </View>
                  </View>
                )
              })}
            </View>
          )}
        </ScrollView>

        {/* 底部输入栏 */}
        <View style={[styles.composerWrap, { paddingBottom: Math.max(insets.bottom, 10) + 6 }]}>
          <View style={styles.composerBox}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder={`问问${AI_MASCOT_NAME}：课表、天气、余额或任何问题…`}
              placeholderTextColor={colors.subtle}
              multiline
              maxLength={4000}
              style={styles.composerInput}
            />
            {streaming ? (
              <PressableScale
                onPress={stopStreaming}
                style={[styles.sendBtn, { backgroundColor: colors.red }]}
                accessibilityLabel="停止生成"
              >
                <Square size={14} color="#fff" fill="#fff" />
              </PressableScale>
            ) : (
              <PressableScale
                onPress={() => void sendMessage()}
                disabled={!input.trim()}
                style={[
                  styles.sendBtn,
                  !input.trim() && { opacity: 0.4 },
                ]}
                accessibilityLabel="发送消息"
              >
                <Send size={15} color={colors.onAccent} />
              </PressableScale>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* 历史会话抽屉 */}
      <Sheet
        visible={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="历史对话"
        subtitle={`已本地保存 ${conversations.length} 条会话`}
      >
        <PressableScale onPress={startNewChat} style={styles.newChatBtn}>
          <Plus size={15} color={colors.onAccent} />
          <Text style={styles.newChatBtnText}>开启新对话</Text>
        </PressableScale>

        <ScrollView style={{ maxHeight: 380, marginTop: 10 }} showsVerticalScrollIndicator={false}>
          <View style={styles.historyList}>
            {conversations.map((conv) => {
              const active = conv.id === activeId
              return (
                <View
                  key={conv.id}
                  style={[
                    styles.historyRow,
                    active && { backgroundColor: colors.indigoSoft },
                  ]}
                >
                  <PressableScale
                    onPress={() => {
                      setActiveId(conv.id)
                      setHistoryOpen(false)
                    }}
                    style={styles.historyMain}
                  >
                    <MessageSquare
                      size={15}
                      color={active ? colors.indigo : colors.muted}
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={[
                          styles.historyTitle,
                          active && { color: colors.indigo },
                        ]}
                        numberOfLines={1}
                      >
                        {conv.title || '新对话'}
                      </Text>
                      <Text style={styles.historyMeta}>
                        {conv.messages.length} 条消息 · {formatShortTime(conv.updatedAt)}
                      </Text>
                    </View>
                  </PressableScale>
                  <PressableScale
                    onPress={() => {
                      appAlert('删除对话', `确定删除「${conv.title || '新对话'}」吗？`, [
                        { text: '取消', style: 'cancel' },
                        {
                          text: '删除',
                          style: 'destructive',
                          onPress: () => deleteConversation(conv.id),
                        },
                      ])
                    }}
                    style={styles.historyDelBtn}
                    hitSlop={6}
                  >
                    <Trash2 size={14} color={colors.muted} />
                  </PressableScale>
                </View>
              )
            })}
          </View>
        </ScrollView>
      </Sheet>

      {/* AI 配置抽屉（官方中转 + BYOK 通用 OpenAI 兼容接口） */}
      <Sheet
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title={`${AI_MASCOT_NAME} AI 接口配置`}
        subtitle="支持官方中转与自备 OpenAI 兼容 Key（密钥仅存本机 SecureStore）"
      >
        <ScrollView style={{ maxHeight: 490 }} showsVerticalScrollIndicator={false}>
          <GlassSegmented
            options={[
              { value: 'proxy', label: '官方 / 自建中转' },
              { value: 'byok', label: '自备 Key (BYOK)' },
            ]}
            value={draftConfig.mode}
            onChange={(value) =>
              setDraftConfig((prev) => ({ ...prev, mode: value }))
            }
          />

          {draftConfig.mode === 'proxy' ? (
            <View style={styles.formSection}>
              <Text style={styles.formHint}>
                {hasOfficialAiProxy
                  ? '已内置官方中转（仅开放硅基流动免费模型），直接选择模型即可开聊，也可覆盖为自建中转。'
                  : '当前安装包尚未内置官方中转地址；你可以填入自建中转 URL / 模型，或切到右侧「自备 Key」。'}
              </Text>
              <Text style={styles.fieldLabel}>官方免费模型（硅基流动）</Text>
              <View style={styles.presetWrap}>
                {OFFICIAL_FREE_MODELS.map((m) => {
                  const active = draftConfig.proxyModel === m.id
                  return (
                    <PressableScale
                      key={m.id}
                      onPress={() =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          proxyUrl: prev.proxyUrl.trim() || OFFICIAL_AI_PROXY_URL,
                          proxyModel: m.id,
                        }))
                      }
                      style={[
                        styles.presetChip,
                        active && { backgroundColor: colors.indigo },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetText,
                          active && { color: colors.onAccent },
                        ]}
                      >
                        {m.label} · {m.tag}
                      </Text>
                    </PressableScale>
                  )
                })}
              </View>
              <Text style={styles.fieldLabel}>中转 Base URL（OpenAI 兼容 /v1）</Text>
              <TextInput
                value={draftConfig.proxyUrl}
                onChangeText={(t) =>
                  setDraftConfig((prev) => ({ ...prev, proxyUrl: t }))
                }
                placeholder={OFFICIAL_AI_PROXY_URL}
                placeholderTextColor={colors.subtle}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              <Text style={styles.fieldLabel}>中转令牌 / Key（官方中转留空即可）</Text>
              <TextInput
                value={draftProxyKey}
                onChangeText={setDraftProxyKey}
                placeholder="官方中转免填，自建中转可填令牌"
                placeholderTextColor={colors.subtle}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                style={styles.input}
              />
              <Text style={styles.fieldLabel}>模型名称</Text>
              <TextInput
                value={draftConfig.proxyModel}
                onChangeText={(t) =>
                  setDraftConfig((prev) => ({ ...prev, proxyModel: t }))
                }
                placeholder="Qwen/Qwen3-8B"
                placeholderTextColor={colors.subtle}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
            </View>
          ) : (
            <View style={styles.formSection}>
              <Text style={styles.fieldLabel}>快捷平台预设</Text>
              <View style={styles.presetWrap}>
                {AI_BYOK_PRESETS.map((p) => {
                  const active = draftConfig.byokPreset === p.id
                  return (
                    <PressableScale
                      key={p.id}
                      onPress={() => applyPreset(p.id)}
                      style={[
                        styles.presetChip,
                        active && { backgroundColor: colors.indigo },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetText,
                          active && { color: colors.onAccent },
                        ]}
                      >
                        {p.name}
                      </Text>
                    </PressableScale>
                  )
                })}
              </View>
              <Text style={styles.formHint}>
                {AI_BYOK_PRESETS.find((p) => p.id === draftConfig.byokPreset)?.hint}
              </Text>

              <Text style={styles.fieldLabel}>API Base URL</Text>
              <TextInput
                value={draftConfig.byokBaseUrl}
                onChangeText={(t) =>
                  setDraftConfig((prev) => ({ ...prev, byokBaseUrl: t }))
                }
                placeholder="https://api.deepseek.com/v1"
                placeholderTextColor={colors.subtle}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              <Text style={styles.fieldLabel}>API Key（仅加密存于本机 SecureStore）</Text>
              <TextInput
                value={draftByokKey}
                onChangeText={setDraftByokKey}
                placeholder="sk-..."
                placeholderTextColor={colors.subtle}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                style={styles.input}
              />
              <Text style={styles.fieldLabel}>模型名称（Model）</Text>
              <TextInput
                value={draftConfig.byokModel}
                onChangeText={(t) =>
                  setDraftConfig((prev) => ({ ...prev, byokModel: t }))
                }
                placeholder="deepseek-chat"
                placeholderTextColor={colors.subtle}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
            </View>
          )}

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchTitle}>携带校园本地上下文</Text>
              <Text style={styles.switchSub}>
                提问时自动附带今日/明日课表、常德学院天气与已缓存余额（绝不附带任何密码与凭证）
              </Text>
            </View>
            <AnimatedSwitch
              value={draftConfig.includeCampusContext}
              onValueChange={(v) =>
                setDraftConfig((prev) => ({ ...prev, includeCampusContext: v }))
              }
              accessibilityLabel="携带校园本地上下文"
            />
          </View>

          <PressableScale
            onPress={() => void handleSaveSettings()}
            disabled={savingSettings}
            style={[styles.saveBtn, savingSettings && { opacity: 0.65 }]}
          >
            <Text style={styles.saveBtnText}>
              {savingSettings ? '保存中…' : '保存配置'}
            </Text>
          </PressableScale>
        </ScrollView>
      </Sheet>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingBottom: 10,
      gap: 8,
    },
    circleBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    titleCenter: {
      flex: 1,
      minWidth: 0,
      alignItems: 'flex-start',
      paddingLeft: 4,
    },
    topTitle: {
      color: colors.text,
      fontSize: 17,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '800',
    },
    endpointPill: {
      marginTop: 2,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    endpointDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    endpointText: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: '600',
    },
    topActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    scrollBody: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 20,
    },
    scrollBodyEmpty: {
      flexGrow: 1,
      justifyContent: 'center',
    },
    welcomeWrap: {
      alignItems: 'center',
      paddingVertical: 16,
    },
    mascotFrame: {
      width: 148,
      height: 148,
      borderRadius: 74,
      overflow: 'hidden',
      backgroundColor: '#FAF4EC',
      borderWidth: 3,
      borderColor: colors.indigoSoft,
      boxShadow: '0px 10px 26px rgba(156, 37, 43, 0.14)',
    },
    mascotHero: {
      width: '100%',
      height: '100%',
    },
    welcomeTitle: {
      marginTop: 16,
      color: colors.text,
      fontSize: 24,
      fontFamily: PAPER_SERIF_FONT,
      fontWeight: '800',
    },
    welcomeSub: {
      marginTop: 6,
      color: colors.muted,
      fontSize: 13,
      fontFamily: PAPER_BODY_FONT,
      textAlign: 'center',
    },
    setupBanner: {
      marginTop: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 16,
      backgroundColor: colors.indigoSoft,
    },
    setupBannerText: {
      color: colors.indigo,
      fontSize: 12,
      fontWeight: '700',
    },
    contextChip: {
      marginTop: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    contextChipText: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '600',
    },
    starterGrid: {
      marginTop: 22,
      width: '100%',
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 8,
    },
    starterPill: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    starterText: {
      color: colors.text,
      fontSize: 12.5,
      fontWeight: '600',
    },
    msgList: {
      gap: 16,
    },
    userRow: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
    },
    userBubble: {
      maxWidth: '82%',
      borderRadius: 20,
      borderBottomRightRadius: 6,
      backgroundColor: colors.indigo,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    userBubbleText: {
      color: colors.onAccent,
      fontSize: 14,
      lineHeight: 21,
    },
    aiRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    aiAvatar: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: '#FAF4EC',
      marginTop: 2,
    },
    aiCol: {
      flex: 1,
      minWidth: 0,
    },
    aiName: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '700',
      marginBottom: 4,
    },
    aiBubble: {
      borderRadius: 20,
      borderTopLeftRadius: 6,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      paddingHorizontal: 14,
      paddingVertical: 11,
    },
    reasoningBox: {
      marginBottom: 8,
      borderRadius: 12,
      backgroundColor: colors.surfaceAlt,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    reasoningHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    reasoningLabel: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '700',
    },
    reasoningText: {
      marginTop: 6,
      color: colors.muted,
      fontSize: 12,
      lineHeight: 18,
    },
    thinkingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 4,
    },
    thinkingText: {
      color: colors.muted,
      fontSize: 12.5,
    },
    msgActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 6,
      paddingLeft: 4,
    },
    msgActionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingVertical: 3,
      paddingHorizontal: 6,
    },
    msgActionText: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: '600',
    },
    composerWrap: {
      paddingHorizontal: 14,
      paddingTop: 8,
      backgroundColor: colors.background,
    },
    composerBox: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
      borderRadius: 24,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
      paddingLeft: 16,
      paddingRight: 8,
      paddingVertical: 7,
    },
    composerInput: {
      flex: 1,
      maxHeight: 110,
      minHeight: 34,
      color: colors.text,
      fontSize: 14,
      lineHeight: 20,
      paddingTop: 6,
      paddingBottom: 6,
    },
    sendBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.indigo,
      alignItems: 'center',
      justifyContent: 'center',
    },
    newChatBtn: {
      height: 42,
      borderRadius: 999,
      backgroundColor: colors.indigo,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    newChatBtnText: {
      color: colors.onAccent,
      fontSize: 13.5,
      fontWeight: '700',
    },
    historyList: {
      gap: 8,
    },
    historyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 16,
      backgroundColor: colors.surfaceAlt,
      paddingHorizontal: 12,
      paddingVertical: 10,
      gap: 8,
    },
    historyMain: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minWidth: 0,
    },
    historyTitle: {
      color: colors.text,
      fontSize: 13.5,
      fontWeight: '700',
    },
    historyMeta: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 11,
    },
    historyDelBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    formSection: {
      marginTop: 14,
    },
    formHint: {
      color: colors.muted,
      fontSize: 11.5,
      lineHeight: 17,
      marginBottom: 10,
    },
    fieldLabel: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '700',
      marginBottom: 6,
    },
    input: {
      height: 42,
      borderRadius: 14,
      paddingHorizontal: 12,
      backgroundColor: colors.surfaceAlt,
      color: colors.text,
      fontSize: 13,
      marginBottom: 12,
    },
    presetWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 7,
      marginBottom: 8,
    },
    presetChip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
    },
    presetText: {
      color: colors.muted,
      fontSize: 11.5,
      fontWeight: '700',
    },
    switchRow: {
      marginTop: 4,
      marginBottom: 14,
      padding: 12,
      borderRadius: 16,
      backgroundColor: colors.surfaceAlt,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    switchTitle: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '700',
    },
    switchSub: {
      marginTop: 2,
      color: colors.muted,
      fontSize: 11,
      lineHeight: 16,
    },
    saveBtn: {
      height: 46,
      borderRadius: 999,
      backgroundColor: colors.indigo,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 8,
    },
    saveBtnText: {
      color: colors.onAccent,
      fontSize: 14,
      fontWeight: '700',
    },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

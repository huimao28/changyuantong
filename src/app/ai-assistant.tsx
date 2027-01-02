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
  Check,
  ChevronRight,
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
import { ChangXiaotaoStatus, classifyXiaotaoActivity, type XiaotaoActivity } from '../components/ChangXiaotaoStatus'
import { AnimatedSwitch } from '../components/AnimatedSwitch'
import { appAlert } from '../components/AppDialog'
import { PressableScale } from '../components/PressableScale'
import { showToast } from '../components/Toast'
import { Sheet } from '../components/ui'
import { AI_MASCOT_NAME, AI_MASCOT_TAGLINE, OFFICIAL_FREE_MODELS } from '../config/ai'
import {
  AI_BYOK_PRESETS,
  buildCampusSystemPrompt,
  createNewConversation,
  DEFAULT_AI_CONFIG,
  EMPTY_AI_SECRETS,
  fetchProviderModels,
  loadAiConversations,
  OFFICIAL_PROVIDER_ID,
  readAiConfig,
  readAiSecrets,
  resolveActiveEndpoint,
  saveAiConfig,
  saveAiConversations,
  saveAiSecrets,
  streamAiChat,
  type AiApiMode,
  type AiByokPresetId,
  type AiConfig,
  type AiConversation,
  type AiMessage,
  type AiProvider,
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
  const [activity, setActivity] = useState<XiaotaoActivity | null>(null)
  const [expandedReasoning, setExpandedReasoning] = useState<Record<string, boolean>>({})
  const [historyOpen, setHistoryOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const [modelOpen, setModelOpen] = useState(false)
  const [settingsView, setSettingsView] = useState<'list' | 'add' | 'edit'>('list')
  const [editingId, setEditingId] = useState<string>('')
  const [draftName, setDraftName] = useState('')
  const [draftPreset, setDraftPreset] = useState<AiByokPresetId>('deepseek')
  const [draftBaseUrl, setDraftBaseUrl] = useState('')
  const [draftKey, setDraftKey] = useState('')
  const [draftAppendV1, setDraftAppendV1] = useState(false)
  const [draftApiMode, setDraftApiMode] = useState<AiApiMode>('chat')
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
    setSettingsView('list')
    setSettingsOpen(true)
  }, [])

  const persistConfig = useCallback(async (next: AiConfig, nextSecrets?: AiSecrets) => {
    const saved = await saveAiConfig(next)
    setConfig(saved)
    if (nextSecrets) setSecrets(await saveAiSecrets(nextSecrets))
    return saved
  }, [])

  const setDefaultProvider = useCallback(
    (id: string) => void persistConfig({ ...config, defaultProviderId: id }),
    [config, persistConfig],
  )

  const selectModel = useCallback(
    (model: string) => {
      const providers = config.providers.map((p) =>
        p.id === config.defaultProviderId ? { ...p, selectedModel: model } : p,
      )
      void persistConfig({ ...config, providers })
      setModelOpen(false)
    },
    [config, persistConfig],
  )

  const openAdd = () => {
    const preset = AI_BYOK_PRESETS[0]
    setEditingId('')
    setDraftPreset(preset.id)
    setDraftName(preset.name)
    setDraftBaseUrl(preset.baseUrl)
    setDraftKey('')
    setDraftAppendV1(false)
    setDraftApiMode('chat')
    setSettingsView('add')
  }

  const openEdit = (provider: AiProvider) => {
    setEditingId(provider.id)
    setDraftPreset(provider.preset)
    setDraftName(provider.name)
    setDraftBaseUrl(provider.baseUrl)
    setDraftKey('')
    setDraftAppendV1(provider.appendV1)
    setDraftApiMode(provider.apiMode)
    setSettingsView('edit')
  }

  const applyPreset = (presetId: AiByokPresetId) => {
    const preset = AI_BYOK_PRESETS.find((p) => p.id === presetId)
    if (!preset) return
    setDraftPreset(presetId)
    if (preset.baseUrl) setDraftBaseUrl(preset.baseUrl)
    if (!draftName.trim() || AI_BYOK_PRESETS.some((p) => p.name === draftName.trim())) setDraftName(preset.name)
  }

  const handleSaveProvider = async () => {
    if (savingSettings) return
    const editing = config.providers.find((p) => p.id === editingId)
    if (editing?.kind === 'official') return
    if (!draftBaseUrl.trim()) { showToast('请填写 API Base URL'); return }
    setSavingSettings(true)
    try {
      const id = editing?.id ?? `provider_${Date.now()}`
      const key = draftKey.trim() || secrets[id] || ''
      let models = editing?.models ?? []
      try {
        models = await fetchProviderModels({ baseUrl: draftBaseUrl.trim(), appendV1: draftAppendV1 }, key)
      } catch (e) {
        if (!models.length) {
          const presetModel = AI_BYOK_PRESETS.find((p) => p.id === draftPreset)?.defaultModel
          if (presetModel && !presetModel.includes('请填写')) models = [presetModel]
        }
        showToast(e instanceof Error ? e.message : '获取模型失败，可稍后重试')
      }
      const provider: AiProvider = {
        id, kind: 'byok', name: draftName.trim() || '自定义 Provider', preset: draftPreset,
        baseUrl: draftBaseUrl.trim().replace(/\/+$/, ''), appendV1: draftAppendV1, apiMode: draftApiMode,
        models, selectedModel: editing?.selectedModel && models.includes(editing.selectedModel) ? editing.selectedModel : models[0] ?? '',
      }
      const providers = editing ? config.providers.map((p) => (p.id === id ? provider : p)) : [...config.providers, provider]
      await persistConfig({ ...config, providers, defaultProviderId: id }, { ...secrets, [id]: key })
      setSettingsView('list')
      showToast('Provider 已保存并设为默认')
    } finally { setSavingSettings(false) }
  }

  const deleteProvider = (provider: AiProvider) => {
    if (provider.kind === 'official') return
    appAlert('删除 Provider', `确定删除「${provider.name}」吗？`, [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => {
        const providers = config.providers.filter((p) => p.id !== provider.id)
        const nextSecrets = { ...secrets }; delete nextSecrets[provider.id]
        void persistConfig({ ...config, providers, defaultProviderId: config.defaultProviderId === provider.id ? OFFICIAL_PROVIDER_ID : config.defaultProviderId }, nextSecrets)
        setSettingsView('list')
      } },
    ])
  }

  const stopStreaming = () => {
    abortRef.current?.abort()
    setStreaming(false)
    setActivity(null)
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
      setActivity(config.includeCampusContext ? 'preparing' : classifyXiaotaoActivity(text))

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

        setActivity(classifyXiaotaoActivity(text))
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
          apiMode: endpoint.apiMode,
          systemPrompt,
          history,
          signal: controller.signal,
          onDelta: ({ content, reasoning }) => {
            if (content) { accContent += content; setActivity(classifyXiaotaoActivity(text) === 'coding' ? 'coding' : 'writing') }
            if (reasoning) { accReasoning += reasoning; if (!accContent) setActivity('thinking') }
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
        setActivity('done')
        setTimeout(() => setActivity((a) => (a === 'done' ? null : a)), 1600)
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
        setActivity((a) => (a === 'done' ? a : null))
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

          <PressableScale onPress={() => setModelOpen(true)} style={styles.titleCenter}>
            <Text style={styles.topTitle}>{AI_MASCOT_NAME}</Text>
            <View style={styles.endpointPill}>
              <View
                style={[
                  styles.endpointDot,
                  { backgroundColor: endpoint.ready ? colors.green : colors.amber },
                ]}
              />
              <Text style={styles.endpointText} numberOfLines={1}>
                {endpoint.model || endpoint.label} ▾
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

        {activity ? <ChangXiaotaoStatus activity={activity} top={insets.top + 62} /> : null}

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

      {/* 模型选择（主界面） */}
      <Sheet visible={modelOpen} onClose={() => setModelOpen(false)} title="选择模型" subtitle={endpoint.provider.name}>
        <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
          <View style={styles.historyList}>
            {(endpoint.provider.models.length ? endpoint.provider.models : [endpoint.model].filter(Boolean)).map((model) => {
              const active = model === endpoint.model
              const meta = OFFICIAL_FREE_MODELS.find((m) => m.id === model)
              return (
                <PressableScale key={model} onPress={() => selectModel(model)} style={[styles.providerRow, active && { backgroundColor: colors.indigoSoft }]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.historyTitle}>{meta ? `${meta.label} · ${meta.tag}` : model}</Text>
                    {meta ? <Text style={styles.historyMeta}>{model}</Text> : null}
                  </View>
                  {active ? <Check size={18} color={colors.indigo} /> : null}
                </PressableScale>
              )
            })}
          </View>
        </ScrollView>
      </Sheet>

      {/* AI 接口配置：Provider 列表 / 新增 / 编辑 */}
      <Sheet
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title={settingsView === 'list' ? 'AI 接口配置' : settingsView === 'add' ? '新增 Provider' : '编辑 Provider'}
        subtitle={settingsView === 'list' ? '点左侧设置，点右侧设默认；模型在主界面选择。' : '密钥仅加密存于本机 SecureStore'}
      >
        <ScrollView style={{ maxHeight: 540 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {settingsView === 'list' ? (
            <View>
              <View style={styles.providerHead}>
                <Text style={styles.providerHeadTitle}>Provider 列表</Text>
                <PressableScale onPress={openAdd} style={styles.addBtn}><Text style={styles.addBtnText}>+ 新增 Provider</Text></PressableScale>
              </View>
              <View style={styles.historyList}>
                {config.providers.map((provider) => {
                  const isDefault = provider.id === config.defaultProviderId
                  const host = provider.baseUrl.replace(/^https?:\/\//, '')
                  return (
                    <View key={provider.id} style={styles.providerCard}>
                      <PressableScale onPress={() => openEdit(provider)} style={styles.providerMain}>
                        <Text style={styles.providerName} numberOfLines={2}>{provider.name}</Text>
                        <Text style={styles.historyMeta} numberOfLines={1}>{host}</Text>
                        <Text style={styles.historyMeta}>{provider.kind === 'official' ? `官方免费中转 · 免 Key · ${provider.models.length} 个模型` : `${secrets[provider.id] ? 'Key 已配置' : '未配置 Key'} · ${provider.models.length} 个模型`}</Text>
                      </PressableScale>
                      <View style={styles.providerDivider} />
                      <PressableScale onPress={() => setDefaultProvider(provider.id)} style={styles.providerDefault}>
                        {isDefault ? <Check size={20} color={colors.indigo} /> : <ChevronRight size={20} color={colors.muted} />}
                        <Text style={[styles.historyMeta, isDefault && { color: colors.indigo, fontWeight: '700' }]}>{isDefault ? '默认' : '设默认'}</Text>
                      </PressableScale>
                    </View>
                  )
                })}
              </View>
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>携带校园本地上下文</Text>
                  <Text style={styles.switchSub}>附带课表、天气与已缓存余额，绝不附带密码与凭证。</Text>
                </View>
                <AnimatedSwitch value={config.includeCampusContext} onValueChange={(v) => void persistConfig({ ...config, includeCampusContext: v })} accessibilityLabel="携带校园本地上下文" />
              </View>
            </View>
          ) : (() => {
            const editing = config.providers.find((p) => p.id === editingId)
            const locked = editing?.kind === 'official'
            return (
              <View>
                <PressableScale onPress={() => setSettingsView('list')} style={styles.backLink}><Text style={styles.addBtnText}>‹ 返回 Provider 列表</Text></PressableScale>
                {locked ? <Text style={styles.formHint}>官方免费中转已内置，固定在列表第一位，无法删除或修改；免填 Key 即可直接使用。设为默认请在列表右侧操作。</Text> : null}
                {!locked ? (
                  <>
                    <Text style={styles.fieldLabel}>快捷平台预设</Text>
                    <View style={styles.presetWrap}>
                      {AI_BYOK_PRESETS.map((preset) => {
                        const active = draftPreset === preset.id
                        return <PressableScale key={preset.id} onPress={() => applyPreset(preset.id)} style={[styles.presetChip, active && { backgroundColor: colors.indigo }]}><Text style={[styles.presetText, active && { color: colors.onAccent }]}>{preset.name}</Text></PressableScale>
                      })}
                    </View>
                    <Text style={styles.formHint}>{AI_BYOK_PRESETS.find((p) => p.id === draftPreset)?.hint}</Text>
                  </>
                ) : null}
                <Text style={styles.fieldLabel}>名称</Text>
                <TextInput value={locked ? editing.name : draftName} editable={!locked} onChangeText={setDraftName} style={[styles.input, locked && styles.inputLocked]} />
                <Text style={styles.fieldLabel}>{locked ? '中转 Base URL' : 'API Base URL'}</Text>
                <TextInput value={locked ? editing.baseUrl : draftBaseUrl} editable={!locked} onChangeText={setDraftBaseUrl} placeholder="https://api.deepseek.com/v1" placeholderTextColor={colors.subtle} autoCapitalize="none" autoCorrect={false} style={[styles.input, locked && styles.inputLocked]} />
                <View style={styles.switchRow}>
                  <Text style={[styles.switchTitle, { flex: 1 }]}>自动追加 /v1</Text>
                  <AnimatedSwitch value={locked ? editing.appendV1 : draftAppendV1} disabled={locked} onValueChange={setDraftAppendV1} accessibilityLabel="自动追加 /v1" />
                </View>
                <Text style={styles.fieldLabel}>API 模式</Text>
                <View style={styles.presetWrap}>
                  {(['chat', 'responses'] as AiApiMode[]).map((modeValue) => {
                    const active = (locked ? editing.apiMode : draftApiMode) === modeValue
                    return <PressableScale key={modeValue} disabled={locked} onPress={() => setDraftApiMode(modeValue)} style={[styles.presetChip, active && { backgroundColor: colors.indigo }]}><Text style={[styles.presetText, active && { color: colors.onAccent }]}>{modeValue === 'chat' ? 'Chat API' : 'Responses API'}</Text></PressableScale>
                  })}
                </View>
                <Text style={styles.fieldLabel}>{locked ? '中转令牌' : 'API Key（仅加密存于本机）'}</Text>
                <TextInput value={locked ? '免填，无需令牌' : draftKey} editable={!locked} onChangeText={setDraftKey} placeholder={editing && secrets[editing.id] ? '已配置，留空保留' : 'sk-...'} placeholderTextColor={colors.subtle} autoCapitalize="none" autoCorrect={false} secureTextEntry={!locked} style={[styles.input, locked && styles.inputLocked]} />
                {!locked ? (
                  <>
                    <Text style={styles.formHint}>保存后将自动获取可用模型并设为默认 Provider，模型在主界面选择。</Text>
                    <PressableScale onPress={() => void handleSaveProvider()} disabled={savingSettings} style={[styles.saveBtn, savingSettings && { opacity: 0.65 }]}><Text style={styles.saveBtnText}>{savingSettings ? '保存中…' : '保存配置'}</Text></PressableScale>
                    {editing ? <PressableScale onPress={() => deleteProvider(editing)} style={styles.deleteBtn}><Text style={styles.deleteBtnText}>删除 Provider</Text></PressableScale> : null}
                  </>
                ) : null}
              </View>
            )
          })()}
        </ScrollView>
      </Sheet>
    </View>
  )
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: 'transparent' },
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
      borderRadius: 28,
      borderBottomRightRadius: 8,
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
      borderRadius: 28,
      borderTopLeftRadius: 8,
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
      backgroundColor: 'transparent',
    },
    composerBox: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
      borderRadius: 28,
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
      borderRadius: 28,
      backgroundColor: colors.surfaceAlt,
      paddingHorizontal: 14,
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
    providerHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
    providerHeadTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
    addBtn: { paddingHorizontal: 10, paddingVertical: 6 },
    addBtnText: { color: colors.indigo, fontSize: 13, fontWeight: '700' },
    providerCard: { flexDirection: 'row', alignItems: 'stretch', borderRadius: 28, backgroundColor: colors.surfaceAlt, padding: 14, gap: 12 },
    providerMain: { flex: 1, minWidth: 0, gap: 3 },
    providerName: { color: colors.text, fontSize: 14.5, fontWeight: '800' },
    providerDivider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.line },
    providerDefault: { width: 58, alignItems: 'center', justifyContent: 'center', gap: 4 },
    providerRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 28, backgroundColor: colors.surfaceAlt, paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
    backLink: { alignSelf: 'flex-start', paddingVertical: 6, marginBottom: 8 },
    inputLocked: { opacity: 0.55 },
    deleteBtn: { height: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
    deleteBtnText: { color: colors.red, fontSize: 13.5, fontWeight: '700' },
  })
}

function useStyles() {
  const { colors } = useTheme()
  return useMemo(() => createStyles(colors), [colors])
}

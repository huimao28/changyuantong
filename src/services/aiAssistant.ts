import AsyncStorage from '@react-native-async-storage/async-storage'
import { fetch as expoFetch } from 'expo/fetch'
import * as SecureStore from 'expo-secure-store'
import {
  AI_MASCOT_NAME,
  OFFICIAL_AI_PROXY_KEY,
  OFFICIAL_AI_PROXY_MODEL,
  OFFICIAL_AI_PROXY_URL,
  hasOfficialAiProxy,
} from '../config/ai'
import type { Course, CurrentWeather, ScheduleSettings, WeatherDay } from '../types'
import { isoDate, weekdayCN, weekNumberFor } from '../utils/date'
import { buildPeriodTimes } from '../utils/schedule'
import { readCachedBalances } from './lowBalanceAlert'
import { WEATHER_TEXT } from './weather'

export type AiProviderMode = 'proxy' | 'byok'

export type AiByokPresetId =
  | 'deepseek'
  | 'siliconflow'
  | 'zhipu'
  | 'doubao'
  | 'openai'
  | 'custom'

export interface AiPresetMeta {
  id: AiByokPresetId
  name: string
  baseUrl: string
  defaultModel: string
  hint: string
}

export const AI_BYOK_PRESETS: AiPresetMeta[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    hint: '也支持 deepseek-reasoner（深度思考）',
  },
  {
    id: 'siliconflow',
    name: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-7B-Instruct',
    hint: '新用户有免费额度，支持 Qwen / DeepSeek 等模型',
  },
  {
    id: 'zhipu',
    name: '智谱 BigModel',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
    hint: 'glm-4-flash 免费可用',
  },
  {
    id: 'doubao',
    name: '豆包火山方舟',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    defaultModel: 'ep-请填写你的接入点ID',
    hint: 'Model 填火山方舟推理接入点 ID',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    hint: '标准 OpenAI 接口',
  },
  {
    id: 'custom',
    name: '自定义兼容接口',
    baseUrl: '',
    defaultModel: '',
    hint: '任意兼容 /chat/completions 的中转或本地服务',
  },
]

export interface AiConfig {
  mode: AiProviderMode
  /** 官方中转或自建中转覆盖配置（留空则使用构建期注入的环境变量） */
  proxyUrl: string
  proxyModel: string
  /** BYOK 通用 OpenAI 兼容配置 */
  byokPreset: AiByokPresetId
  byokBaseUrl: string
  byokModel: string
  /** 是否自动附带本地课表 / 天气 / 余额上下文 */
  includeCampusContext: boolean
  /** 可选附加人设提示词 */
  customInstruction: string
}

export interface AiSecrets {
  proxyKey: string
  byokKey: string
}

export interface AiMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  reasoning?: string
  createdAt: number
}

export interface AiConversation {
  id: string
  title: string
  messages: AiMessage[]
  createdAt: number
  updatedAt: number
}

const CONFIG_KEY = 'cyt.ai.config.v1'
const SECRETS_KEY = 'cyt.ai.secrets.v1'
const CONV_KEY = 'cyt.ai.conversations.v1'
const MAX_CONVERSATIONS = 40

export const DEFAULT_AI_CONFIG: AiConfig = {
  mode: hasOfficialAiProxy ? 'proxy' : 'byok',
  proxyUrl: OFFICIAL_AI_PROXY_URL,
  proxyModel: OFFICIAL_AI_PROXY_MODEL,
  byokPreset: 'deepseek',
  byokBaseUrl: AI_BYOK_PRESETS[0].baseUrl,
  byokModel: AI_BYOK_PRESETS[0].defaultModel,
  includeCampusContext: true,
  customInstruction: '',
}

export const EMPTY_AI_SECRETS: AiSecrets = {
  proxyKey: OFFICIAL_AI_PROXY_KEY,
  byokKey: '',
}

export async function readAiConfig(): Promise<AiConfig> {
  try {
    const raw = await AsyncStorage.getItem(CONFIG_KEY)
    if (!raw) return DEFAULT_AI_CONFIG
    const parsed = JSON.parse(raw) as Partial<AiConfig>
    return {
      mode: parsed.mode === 'proxy' || parsed.mode === 'byok' ? parsed.mode : DEFAULT_AI_CONFIG.mode,
      proxyUrl: (parsed.proxyUrl ?? '').trim() || OFFICIAL_AI_PROXY_URL,
      proxyModel: (parsed.proxyModel ?? '').trim() || OFFICIAL_AI_PROXY_MODEL,
      byokPreset: AI_BYOK_PRESETS.some((p) => p.id === parsed.byokPreset)
        ? (parsed.byokPreset as AiByokPresetId)
        : 'deepseek',
      byokBaseUrl: (parsed.byokBaseUrl ?? '').trim() || AI_BYOK_PRESETS[0].baseUrl,
      byokModel: (parsed.byokModel ?? '').trim() || AI_BYOK_PRESETS[0].defaultModel,
      includeCampusContext:
        typeof parsed.includeCampusContext === 'boolean' ? parsed.includeCampusContext : true,
      customInstruction: typeof parsed.customInstruction === 'string' ? parsed.customInstruction : '',
    }
  } catch {
    return DEFAULT_AI_CONFIG
  }
}

export async function saveAiConfig(config: AiConfig): Promise<void> {
  await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(config))
}

export async function readAiSecrets(): Promise<AiSecrets> {
  try {
    const raw = await SecureStore.getItemAsync(SECRETS_KEY)
    if (!raw) return EMPTY_AI_SECRETS
    const parsed = JSON.parse(raw) as Partial<AiSecrets>
    return {
      proxyKey: (parsed.proxyKey ?? '').trim() || OFFICIAL_AI_PROXY_KEY,
      byokKey: (parsed.byokKey ?? '').trim(),
    }
  } catch {
    return EMPTY_AI_SECRETS
  }
}

export async function saveAiSecrets(patch: Partial<AiSecrets>): Promise<AiSecrets> {
  const cur = await readAiSecrets()
  const next: AiSecrets = {
    proxyKey: (patch.proxyKey ?? cur.proxyKey).trim(),
    byokKey: (patch.byokKey ?? cur.byokKey).trim(),
  }
  await SecureStore.setItemAsync(SECRETS_KEY, JSON.stringify(next))
  return next
}

export function resolveActiveEndpoint(
  config: AiConfig,
  secrets: AiSecrets,
): { ready: boolean; label: string; baseUrl: string; apiKey: string; model: string; reason?: string } {
  if (config.mode === 'proxy') {
    const baseUrl = (config.proxyUrl || OFFICIAL_AI_PROXY_URL).trim().replace(/\/+$/, '')
    const apiKey = (secrets.proxyKey || OFFICIAL_AI_PROXY_KEY).trim()
    const model = (config.proxyModel || OFFICIAL_AI_PROXY_MODEL).trim() || 'deepseek-chat'
    if (!baseUrl) {
      return {
        ready: false,
        label: '官方中转（未配置）',
        baseUrl: '',
        apiKey: '',
        model,
        reason: '官方中转地址尚未配置，可在设置中填入自建中转地址，或切换到自备 Key（BYOK）模式。',
      }
    }
    return {
      ready: true,
      label: `中转 · ${model}`,
      baseUrl,
      apiKey,
      model,
    }
  }

  const baseUrl = config.byokBaseUrl.trim().replace(/\/+$/, '')
  const apiKey = secrets.byokKey.trim()
  const model = config.byokModel.trim()
  const presetName = AI_BYOK_PRESETS.find((p) => p.id === config.byokPreset)?.name ?? '自定义'
  if (!baseUrl || !apiKey || !model) {
    return {
      ready: false,
      label: `${presetName}（未配置）`,
      baseUrl,
      apiKey,
      model,
      reason: '请先在右上角设置中填写 API Base URL、API Key 与模型名称。',
    }
  }
  return {
    ready: true,
    label: `${presetName} · ${model}`,
    baseUrl,
    apiKey,
    model,
  }
}

export async function loadAiConversations(): Promise<AiConversation[]> {
  try {
    const raw = await AsyncStorage.getItem(CONV_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as AiConversation[]
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((c) => c && typeof c.id === 'string' && Array.isArray(c.messages))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_CONVERSATIONS)
  } catch {
    return []
  }
}

export async function saveAiConversations(list: AiConversation[]): Promise<void> {
  const trimmed = [...list]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_CONVERSATIONS)
  await AsyncStorage.setItem(CONV_KEY, JSON.stringify(trimmed))
}

export function createNewConversation(): AiConversation {
  const now = Date.now()
  return {
    id: `conv_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title: '新对话',
    messages: [],
    createdAt: now,
    updatedAt: now,
  }
}

// ---------------------------------------------------------------------------
// 校园本地上下文组装（绝不包含任何密码、Token、openId、code 或票据）
// ---------------------------------------------------------------------------

function formatDayCourses(
  courses: Course[],
  date: Date,
  semesterStart: string,
  schedule: ScheduleSettings,
): string {
  const week = Math.max(1, weekNumberFor(date, semesterStart, schedule.weekStart))
  const day = ((date.getDay() + 6) % 7) + 1
  const periods = buildPeriodTimes(schedule)

  const items: { start: number; text: string }[] = []
  for (const course of courses) {
    for (const s of course.sessions) {
      if (s.day !== day) continue
      if (week < s.weeks.from || week > s.weeks.to) continue
      if (s.weeks.parity === 'odd' && week % 2 === 0) continue
      if (s.weeks.parity === 'even' && week % 2 === 1) continue
      const startTime = periods[s.start - 1]?.start ?? ''
      const endTime = periods[s.end - 1]?.end ?? ''
      const timeRange = startTime && endTime ? `${startTime}-${endTime}` : `第${s.start}-${s.end}节`
      items.push({
        start: s.start,
        text: `第${s.start}-${s.end}节(${timeRange}) ${course.name}${
          course.location ? ` @${course.location}` : ''
        }${course.teacher ? ` (${course.teacher})` : ''}`,
      })
    }
  }
  items.sort((a, b) => a.start - b.start)
  return items.length ? items.map((i) => i.text).join('；') : '无课程安排'
}

export async function buildCampusSystemPrompt(params: {
  includeCampusContext: boolean
  customInstruction?: string
  studentName?: string
  courses: Course[]
  schedule: ScheduleSettings
  semesterStart: string
  currentWeather: CurrentWeather | null
  todayWeather: WeatherDay | null
  tomorrowWeather: WeatherDay | null
  cardBalance?: number | null
  elecSurplus?: number | null
  elecUnit?: string
}): Promise<string> {
  const basePrompt = [
    `你是「${AI_MASCOT_NAME}」，常德学院专属校园 App「常院通」里的 Q 版 3D 校园 AI 助手。`,
    '你熟悉常德学院校园生活与常德本地风物（如常德牛肉米粉、钵子菜、擂茶、桃花源、柳叶湖），语气温暖亲切、自然简洁、乐于助人，不啰嗦、不编造未提供的数据。',
    '回答请优先使用清晰易读的中文和适度的 Markdown 列表排版。',
  ]

  if (params.customInstruction?.trim()) {
    basePrompt.push(`用户附加偏好：${params.customInstruction.trim()}`)
  }

  if (!params.includeCampusContext) {
    return basePrompt.join('\n')
  }

  const now = new Date()
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const week = Math.max(1, weekNumberFor(now, params.semesterStart, params.schedule.weekStart))
  const cachedBalances = await readCachedBalances()

  const lines: string[] = [
    '\n【以下为本机实时校园上下文（仅用于回答当前问题，若某项为“未同步”请如实告知用户先去对应页面刷新）】',
    `- 当前时间：${isoDate(now)} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes(),
    ).padStart(2, '0')}，${weekdayCN(now)}，第 ${week} 教学周`,
  ]

  if (params.studentName?.trim()) {
    lines.push(`- 同学称呼：${params.studentName.trim()}`)
  }

  lines.push(
    `- 今日课表：${formatDayCourses(params.courses, now, params.semesterStart, params.schedule)}`,
  )
  lines.push(
    `- 明日课表：${formatDayCourses(
      params.courses,
      tomorrow,
      params.semesterStart,
      params.schedule,
    )}`,
  )

  if (params.currentWeather) {
    const cw = params.currentWeather
    const todayStr = params.todayWeather
      ? `，今日 ${params.todayWeather.low}°~${params.todayWeather.high}°，降水概率 ${params.todayWeather.pop}%`
      : ''
    const tomorrowStr = params.tomorrowWeather
      ? `；明日 ${params.tomorrowWeather.text} ${params.tomorrowWeather.low}°~${params.tomorrowWeather.high}°，降水概率 ${params.tomorrowWeather.pop}%`
      : ''
    lines.push(
      `- 常德学院天气：当前 ${WEATHER_TEXT[cw.kind]} ${Math.round(cw.temp)}°（体感 ${
        cw.feels ?? Math.round(cw.temp)
      }°，湿度 ${cw.humidity}%，${cw.windDir ? `${cw.windDir} ` : ''}${cw.wind}）${todayStr}${tomorrowStr}`,
    )
  }

  const balParts: string[] = []
  const cardVal =
    typeof params.cardBalance === 'number' ? params.cardBalance : cachedBalances.card?.value
  if (typeof cardVal === 'number') balParts.push(`校园卡 ¥${cardVal.toFixed(2)}`)
  const elecVal =
    typeof params.elecSurplus === 'number' ? params.elecSurplus : cachedBalances.elec?.value
  const elecUnit = params.elecUnit || cachedBalances.elec?.unit || '度'
  if (typeof elecVal === 'number') {
    balParts.push(`宿舍电费 ${elecVal.toFixed(elecUnit === '元' ? 2 : 1)}${elecUnit}`)
  }
  if (typeof cachedBalances.qingning?.value === 'number') {
    balParts.push(`青柠饮水机 ¥${cachedBalances.qingning.value.toFixed(2)}`)
  }
  if (typeof cachedBalances.jingxiang?.value === 'number') {
    balParts.push(`净享洗衣 ¥${cachedBalances.jingxiang.value.toFixed(2)}`)
  }
  lines.push(`- 校园余额：${balParts.length ? balParts.join('，') : '暂未同步'}`)

  return `${basePrompt.join('\n')}\n${lines.join('\n')}`
}

// ---------------------------------------------------------------------------
// OpenAI 兼容流式对话（支持 SSE 流式 + reasoning_content + 非流式 JSON 兜底）
// ---------------------------------------------------------------------------

export async function streamAiChat(params: {
  baseUrl: string
  apiKey: string
  model: string
  systemPrompt: string
  history: { role: 'user' | 'assistant'; content: string }[]
  signal?: AbortSignal
  onDelta: (delta: { content?: string; reasoning?: string }) => void
}): Promise<{ content: string; reasoning: string }> {
  const endpoint = params.baseUrl.endsWith('/chat/completions')
    ? params.baseUrl
    : `${params.baseUrl.replace(/\/+$/, '')}/chat/completions`

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream, application/json',
  }
  if (params.apiKey.trim()) {
    headers.Authorization = `Bearer ${params.apiKey.trim()}`
  }

  const messages = [
    { role: 'system', content: params.systemPrompt },
    ...params.history.slice(-20),
  ]

  const res = await expoFetch(endpoint, {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify({
      model: params.model,
      messages,
      stream: true,
      temperature: 0.7,
    }),
  })

  if (!res.ok) {
    let errDetail = `AI 接口返回 HTTP ${res.status}`
    try {
      const txt = await res.text()
      const parsed = JSON.parse(txt) as { error?: { message?: string }; message?: string }
      const msg = parsed?.error?.message || parsed?.message
      if (msg) errDetail = msg
    } catch {
      /* 忽略非 JSON 错误体 */
    }
    throw new Error(errDetail)
  }

  const contentType = res.headers.get('content-type') ?? ''
  if (contentType.includes('application/json') && !contentType.includes('text/event-stream')) {
    const json = (await res.json()) as {
      choices?: { message?: { content?: string; reasoning_content?: string } }[]
    }
    const msg = json.choices?.[0]?.message
    const content = msg?.content ?? ''
    const reasoning = msg?.reasoning_content ?? ''
    if (content || reasoning) {
      params.onDelta({ content: content || undefined, reasoning: reasoning || undefined })
    }
    return { content, reasoning }
  }

  const reader = res.body?.getReader()
  if (!reader) {
    const text = await res.text()
    const trimmed = text.trim()
    if (trimmed) params.onDelta({ content: trimmed })
    return { content: trimmed, reasoning: '' }
  }

  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let fullContent = ''
  let fullReasoning = ''

  const processLine = (rawLine: string) => {
    const line = rawLine.trim()
    if (!line.startsWith('data:')) return
    const dataStr = line.slice(5).trim()
    if (!dataStr || dataStr === '[DONE]') return
    try {
      const parsed = JSON.parse(dataStr) as {
        choices?: {
          delta?: { content?: string; reasoning_content?: string; reasoning?: string }
          message?: { content?: string; reasoning_content?: string }
        }[]
      }
      const choice = parsed.choices?.[0]
      const delta = choice?.delta ?? choice?.message
      if (!delta) return
      const c = typeof delta.content === 'string' ? delta.content : ''
      const r =
        typeof delta.reasoning_content === 'string'
          ? delta.reasoning_content
          : typeof (delta as { reasoning?: string }).reasoning === 'string'
            ? (delta as { reasoning?: string }).reasoning ?? ''
            : ''
      if (c) fullContent += c
      if (r) fullReasoning += r
      if (c || r) {
        params.onDelta({ content: c || undefined, reasoning: r || undefined })
      }
    } catch {
      /* 忽略不完整 JSON 片段 */
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      processLine(line)
    }
  }
  if (buffer.trim()) {
    processLine(buffer)
  }

  return { content: fullContent, reasoning: fullReasoning }
}

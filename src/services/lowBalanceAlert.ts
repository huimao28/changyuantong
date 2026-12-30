import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { showToast } from '../components/Toast'
import { fetchJingxiangUserInfo, readJingxiangCredentials } from './jingxiang'
import {
  fetchQingningBalance,
  fetchQingningMainDevices,
  readQingningCredentials,
} from './qingning'

export type BalanceSourceId = 'card' | 'elec' | 'qingning' | 'jingxiang'

export interface BalanceRuleConfig {
  enabled: boolean
  threshold: number
}

export interface LowBalanceConfig {
  enabled: boolean
  rules: Record<BalanceSourceId, BalanceRuleConfig>
}

export interface CachedBalanceEntry {
  value: number
  unit: string
  updatedAt: number
}

export type CachedBalanceMap = Partial<Record<BalanceSourceId, CachedBalanceEntry>>

const CONFIG_KEY = 'cyt.lowbalance.config.v1'
const CACHE_KEY = 'cyt.balances.cache.v1'
const NOTIFIED_KEY = 'cyt.lowbalance.notified.v1'
const LAST_CHECK_KEY = 'cyt.lowbalance.lastCheck.v1'

const CHECK_INTERVAL_MS = 30 * 60 * 1000 // 前台自动检查最小间隔 30 分钟
const NOTIFY_COOLDOWN_MS = 12 * 60 * 60 * 1000 // 单项提醒冷却 12 小时，避免重复打扰
const CHANNEL_ID = 'low-balance-alerts'

export const BALANCE_SOURCE_META: Record<
  BalanceSourceId,
  { label: string; defaultUnit: string; presets: number[] }
> = {
  card: { label: '校园卡', defaultUnit: '元', presets: [10, 20, 30, 50] },
  elec: { label: '宿舍电费', defaultUnit: '度', presets: [10, 15, 20, 30] },
  qingning: { label: '青柠饮水机', defaultUnit: '元', presets: [2, 5, 10, 20] },
  jingxiang: { label: '净享洗衣', defaultUnit: '元', presets: [5, 10, 15, 20] },
}

export const DEFAULT_LOW_BALANCE_CONFIG: LowBalanceConfig = {
  enabled: true,
  rules: {
    card: { enabled: true, threshold: 20 },
    elec: { enabled: true, threshold: 15 },
    qingning: { enabled: true, threshold: 5 },
    jingxiang: { enabled: true, threshold: 10 },
  },
}

let handlerConfigured = false

export function ensureNotificationHandler(): void {
  if (handlerConfigured) return
  handlerConfigured = true
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    })
  } catch {
    /* 忽略不支持的环境 */
  }
}

export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: '低余额提醒',
      importance: 3, // AndroidImportance.DEFAULT
      enableVibrate: false,
      sound: null,
    })
  } catch {
    /* 忽略频道创建失败 */
  }
}

export async function getNotificationPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  try {
    const res = await Notifications.getPermissionsAsync()
    if (res.granted) return 'granted'
    return res.canAskAgain ? 'undetermined' : 'denied'
  } catch {
    return 'denied'
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    ensureNotificationHandler()
    await ensureAndroidNotificationChannel()
    const current = await Notifications.getPermissionsAsync()
    if (current.granted) return true
    const asked = await Notifications.requestPermissionsAsync()
    return asked.granted
  } catch {
    return false
  }
}

export async function readLowBalanceConfig(): Promise<LowBalanceConfig> {
  try {
    const raw = await AsyncStorage.getItem(CONFIG_KEY)
    if (!raw) return DEFAULT_LOW_BALANCE_CONFIG
    const parsed = JSON.parse(raw) as Partial<LowBalanceConfig>
    const rules = { ...DEFAULT_LOW_BALANCE_CONFIG.rules }
    for (const key of Object.keys(rules) as BalanceSourceId[]) {
      const incoming = parsed.rules?.[key]
      if (incoming && typeof incoming === 'object') {
        const threshold = Number(incoming.threshold)
        rules[key] = {
          enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : rules[key].enabled,
          threshold: Number.isFinite(threshold) && threshold >= 0 ? threshold : rules[key].threshold,
        }
      }
    }
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      rules,
    }
  } catch {
    return DEFAULT_LOW_BALANCE_CONFIG
  }
}

export async function saveLowBalanceConfig(config: LowBalanceConfig): Promise<void> {
  await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(config))
}

export async function readCachedBalances(): Promise<CachedBalanceMap> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as CachedBalanceMap
  } catch {
    return {}
  }
}

export async function recordCachedBalance(
  source: BalanceSourceId,
  value: number,
  unit?: string,
): Promise<void> {
  if (!Number.isFinite(value)) return
  try {
    const current = await readCachedBalances()
    current[source] = {
      value,
      unit: unit || BALANCE_SOURCE_META[source].defaultUnit,
      updatedAt: Date.now(),
    }
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(current))
  } catch {
    /* 忽略缓存写入异常 */
  }
}

async function readNotifiedMap(): Promise<Partial<Record<BalanceSourceId, number>>> {
  try {
    const raw = await AsyncStorage.getItem(NOTIFIED_KEY)
    return raw ? (JSON.parse(raw) as Partial<Record<BalanceSourceId, number>>) : {}
  } catch {
    return {}
  }
}

async function saveNotifiedMap(map: Partial<Record<BalanceSourceId, number>>): Promise<void> {
  try {
    await AsyncStorage.setItem(NOTIFIED_KEY, JSON.stringify(map))
  } catch {
    /* 忽略 */
  }
}

export interface LowBalanceHit {
  source: BalanceSourceId
  label: string
  value: number
  unit: string
  threshold: number
}

export interface LowBalanceCheckResult {
  checkedAt: number
  skippedByThrottle: boolean
  hits: LowBalanceHit[]
  notifiedCount: number
  usedFallbackToast: boolean
}

async function refreshThirdPartyBalancesSilently(): Promise<void> {
  // 净享余额轻量刷新
  try {
    const jxCred = await readJingxiangCredentials()
    if (jxCred) {
      const info = await fetchJingxiangUserInfo(jxCred.code)
      if (Number.isFinite(info.balance)) {
        await recordCachedBalance('jingxiang', info.balance, '元')
      }
    }
  } catch {
    /* 静默忽略未登录或过期 */
  }

  // 青柠余额轻量刷新（取第一台常用饮水机余额）
  try {
    const qnCred = await readQingningCredentials()
    if (qnCred) {
      const devices = await fetchQingningMainDevices(qnCred)
      const first = devices[0]
      if (first) {
        const bal = await fetchQingningBalance(qnCred, first.did, false)
        if (Number.isFinite(bal.balance)) {
          await recordCachedBalance('qingning', bal.balance, '元')
        }
      }
    }
  } catch {
    /* 静默忽略未登录或过期 */
  }
}

export async function runLowBalanceCheck(options: {
  cardBalance?: number | null
  elecSurplus?: number | null
  elecUnit?: string
  /** 是否忽略 30 分钟检查节流与 12 小时冷却（用于用户手动点击“立即检查”） */
  manual?: boolean
  /** 是否顺带刷新青柠/净享远端余额 */
  refreshRemote?: boolean
} = {}): Promise<LowBalanceCheckResult> {
  const now = Date.now()
  const config = await readLowBalanceConfig()
  if (!config.enabled && !options.manual) {
    return {
      checkedAt: now,
      skippedByThrottle: false,
      hits: [],
      notifiedCount: 0,
      usedFallbackToast: false,
    }
  }

  if (!options.manual) {
    try {
      const lastRaw = await AsyncStorage.getItem(LAST_CHECK_KEY)
      const lastCheck = lastRaw ? Number(lastRaw) : 0
      if (Number.isFinite(lastCheck) && now - lastCheck < CHECK_INTERVAL_MS) {
        return {
          checkedAt: now,
          skippedByThrottle: true,
          hits: [],
          notifiedCount: 0,
          usedFallbackToast: false,
        }
      }
    } catch {
      /* 忽略 */
    }
  }

  await AsyncStorage.setItem(LAST_CHECK_KEY, String(now)).catch(() => undefined)

  if (typeof options.cardBalance === 'number' && Number.isFinite(options.cardBalance)) {
    await recordCachedBalance('card', options.cardBalance, '元')
  }
  if (typeof options.elecSurplus === 'number' && Number.isFinite(options.elecSurplus)) {
    await recordCachedBalance('elec', options.elecSurplus, options.elecUnit || '度')
  }
  if (options.refreshRemote) {
    await refreshThirdPartyBalancesSilently()
  }

  const cached = await readCachedBalances()
  const notifiedMap = await readNotifiedMap()
  const hits: LowBalanceHit[] = []
  const toNotify: LowBalanceHit[] = []

  for (const source of Object.keys(BALANCE_SOURCE_META) as BalanceSourceId[]) {
    const rule = config.rules[source]
    const entry = cached[source]
    if (!rule?.enabled || !entry || !Number.isFinite(entry.value)) continue
    if (entry.value < rule.threshold) {
      const hit: LowBalanceHit = {
        source,
        label: BALANCE_SOURCE_META[source].label,
        value: entry.value,
        unit: entry.unit || BALANCE_SOURCE_META[source].defaultUnit,
        threshold: rule.threshold,
      }
      hits.push(hit)
      const lastNotified = notifiedMap[source] ?? 0
      if (options.manual || now - lastNotified >= NOTIFY_COOLDOWN_MS) {
        toNotify.push(hit)
      }
    }
  }

  if (toNotify.length === 0) {
    return {
      checkedAt: now,
      skippedByThrottle: false,
      hits,
      notifiedCount: 0,
      usedFallbackToast: false,
    }
  }

  const summaryBody = toNotify
    .map(
      (h) =>
        `${h.label}仅剩 ${h.value.toFixed(h.unit === '元' ? 2 : 1)}${h.unit}（低于 ${h.threshold}${h.unit}）`,
    )
    .join('；')

  ensureNotificationHandler()
  await ensureAndroidNotificationChannel()
  const perm = await getNotificationPermissionStatus()

  let usedFallbackToast = false
  if (perm === 'granted') {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: toNotify.length === 1 ? `${toNotify[0].label}余额偏低` : '校园余额偏低提醒',
          body: summaryBody,
          ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}),
        },
        trigger: null,
      })
    } catch {
      usedFallbackToast = true
      showToast(`低余额提醒：${summaryBody}`)
    }
  } else {
    usedFallbackToast = true
    showToast(`低余额提醒：${summaryBody}`)
  }

  for (const hit of toNotify) {
    notifiedMap[hit.source] = now
  }
  await saveNotifiedMap(notifiedMap)

  return {
    checkedAt: now,
    skippedByThrottle: false,
    hits,
    notifiedCount: toNotify.length,
    usedFallbackToast,
  }
}

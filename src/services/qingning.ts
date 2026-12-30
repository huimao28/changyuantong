import * as SecureStore from 'expo-secure-store'

const BASE_URL = 'https://smartmgr.hentre.com'
const CRED_KEY = 'cyt.qingning.cred.v1'

export interface QingningCredentials {
  uid: string
  security: string
  savedAt: number
}

export interface QingningAccount {
  id: string
  name: string
  pn: string
  eid: string
  aliId: string
  createTime: string
  loginTime: string
  activeTime: string
  raw: Record<string, unknown>
}

export interface QingningBalance {
  balance: number
  packbalance: number
  ipassbalance: number
  usedLimit?: number
  promotionFlag?: unknown
  updateTime?: string
  raw: Record<string, unknown>
}

export interface QingningDeviceItem {
  did: string
  name: string
  type: number
  model: string
  platform: string
  bleMac: string
  bleType: string
  nwkStatus: number
  epId: string
  epName: string
  isPreCharge: boolean
  collect: boolean
  balance?: QingningBalance
  raw: Record<string, unknown>
}

export interface QingningPutResult {
  code: number
  msg: string
  data: unknown
}

export class QingningAuthError extends Error {
  constructor(
    message = '青柠票据已失效（业务码 -99），票据有效期未知，请按引导重新抓取 uid 与 security 后登录。',
  ) {
    super(message)
    this.name = 'QingningAuthError'
  }
}

export function sanitizeHex16(raw: string): string {
  return raw
    .trim()
    .replace(/^ta_ext_pla_(?:uid|security)\s*[:=]\s*/i, '')
    .replace(/^(?:uid|security)\s*[:=]\s*/i, '')
    .replace(/^["'`]+|["'`;,]+$/g, '')
    .replace(/\s+/g, '')
    .toLowerCase()
}

export function isValidHex16(val: string): boolean {
  return /^[0-9a-f]{16}$/.test(val)
}

export function parseQingningPaste(raw: string): { uid?: string; security?: string } {
  const uidLabel = raw.match(/(?:ta_ext_pla_)?uid\s*[:=]\s*["']?([0-9a-fA-F]{16})["']?/i)
  const secLabel = raw.match(/(?:ta_ext_pla_)?security\s*[:=]\s*["']?([0-9a-fA-F]{16})["']?/i)
  if (uidLabel || secLabel) {
    return {
      uid: uidLabel?.[1]?.toLowerCase(),
      security: secLabel?.[1]?.toLowerCase(),
    }
  }
  const hexes = raw.match(/[0-9a-fA-F]{16}/g)
  if (hexes && hexes.length >= 2) {
    return { uid: hexes[0].toLowerCase(), security: hexes[1].toLowerCase() }
  }
  if (hexes && hexes.length === 1) {
    return { uid: hexes[0].toLowerCase() }
  }
  return {}
}

/**
 * 解析青柠饮水机二维码：
 * - 支持 URL 中的 qrid / wd / id 参数
 * - 支持 h0.ink 短链
 * - 支持 #+15位数字
 * - 支持 KLCXKJ 凯路码
 * - 支持 15 位数字（16 位且末位为 0 时裁掉末位 0）
 */
export function parseQingningQrCode(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''

  // URL 格式：qrid / wd / id 或 h0.ink 短链
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      for (const key of ['qrid', 'wd', 'id']) {
        const val = parsed.searchParams.get(key)?.trim()
        if (val) return normalizeQrCandidate(val)
      }
      if (/h0\.ink$/i.test(parsed.hostname)) {
        const seg = parsed.pathname.split('/').filter(Boolean).pop()
        if (seg) return seg.trim()
        return trimmed
      }
      const lastSeg = parsed.pathname.split('/').filter(Boolean).pop()
      if (lastSeg) return normalizeQrCandidate(lastSeg)
    } catch {
      /* 非标准 URL 继续走正则兜底 */
    }
  }

  const queryMatch = trimmed.match(/[?&](?:qrid|wd|id)=([^&#\s]+)/i)
  if (queryMatch?.[1]) {
    return normalizeQrCandidate(decodeURIComponent(queryMatch[1]))
  }

  return normalizeQrCandidate(trimmed)
}

function normalizeQrCandidate(val: string): string {
  const clean = val.trim()
  // #+15位（或 #+16位末位0）
  const hashDigits = clean.match(/^#(\d{15,16})$/)
  if (hashDigits?.[1]) {
    const d = hashDigits[1]
    return d.length === 16 && d.endsWith('0') ? d.slice(0, 15) : d
  }
  // KLCXKJ 凯路码
  if (/^KLCXKJ/i.test(clean)) {
    return clean
  }
  // 16 位数字且末位为 0 → 裁掉末位 0 成 15 位
  if (/^\d{16}$/.test(clean) && clean.endsWith('0')) {
    return clean.slice(0, 15)
  }
  // 纯 15 位数字
  if (/^\d{15}$/.test(clean)) {
    return clean
  }
  return clean
}

export async function readQingningCredentials(): Promise<QingningCredentials | null> {
  try {
    const raw = await SecureStore.getItemAsync(CRED_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<QingningCredentials>
    const uid = sanitizeHex16(parsed.uid ?? '')
    const security = sanitizeHex16(parsed.security ?? '')
    if (!isValidHex16(uid) || !isValidHex16(security)) return null
    return {
      uid,
      security,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    }
  } catch {
    return null
  }
}

export async function saveQingningCredentials(uid: string, security: string): Promise<void> {
  const cleanUid = sanitizeHex16(uid)
  const cleanSec = sanitizeHex16(security)
  await SecureStore.setItemAsync(
    CRED_KEY,
    JSON.stringify({
      uid: cleanUid,
      security: cleanSec,
      savedAt: Date.now(),
    }),
  )
}

export async function clearQingningSession(): Promise<void> {
  await SecureStore.deleteItemAsync(CRED_KEY).catch(() => undefined)
}

function buildAuthHeader(creds: Pick<QingningCredentials, 'uid' | 'security'>): string {
  // getAuthorization: uid + security 直接相连，无分隔符、无冒号、无 Base64
  return `Basic ${sanitizeHex16(creds.uid)}${sanitizeHex16(creds.security)}`
}

interface RawEnvelope<T = unknown> {
  code?: number | string
  msg?: string
  message?: string
  data?: T
}

async function requestQingning<T = unknown>(options: {
  method: 'GET' | 'PUT'
  path: string
  query?: Record<string, string | number | boolean | undefined>
  body?: Record<string, unknown>
  creds: Pick<QingningCredentials, 'uid' | 'security'>
  timeoutMs?: number
  allowCodes?: number[]
  clearOnInvalid?: boolean
}): Promise<{ code: number; msg: string; data: T }> {
  const {
    method,
    path,
    query,
    body,
    creds,
    timeoutMs = method === 'PUT' ? 28000 : 15000,
    allowCodes = [0],
    clearOnInvalid = true,
  } = options

  const qs = new URLSearchParams()
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && String(v) !== '') {
        qs.set(k, String(v))
      }
    }
  }
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  const url = `${BASE_URL}${cleanPath}${qs.toString() ? `?${qs.toString()}` : ''}`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json, text/plain, */*',
      Authorization: buildAuthHeader(creds),
    }
    if (method === 'PUT') {
      headers['Content-Type'] = 'application/json'
    }
    const res = await fetch(url, {
      method,
      credentials: 'omit',
      headers,
      body: method === 'PUT' ? JSON.stringify(body ?? {}) : undefined,
      signal: controller.signal,
    })

    const text = await res.text()
    let json: RawEnvelope<T>
    try {
      json = JSON.parse(text) as RawEnvelope<T>
    } catch {
      throw new Error(`青柠接口返回异常（HTTP ${res.status}）`)
    }

    const code = Number(json.code ?? (res.ok ? 0 : res.status))
    const msg = String(json.msg ?? json.message ?? '').trim()

    if (code === -99 || res.status === 401) {
      if (clearOnInvalid) {
        await clearQingningSession()
      }
      throw new QingningAuthError(
        msg ? `${msg}（业务码 -99，请重新抓取 uid 与 security 后登录）` : undefined,
      )
    }

    if (!allowCodes.includes(code)) {
      throw new Error(msg || `青柠请求失败（业务码 ${code}）`)
    }

    return { code, msg, data: json.data as T }
  } catch (err) {
    if (err instanceof QingningAuthError) throw err
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('青柠服务器连接超时，请检查网络后重试。')
    }
    throw err instanceof Error ? err : new Error('青柠请求失败，请稍后重试。')
  } finally {
    clearTimeout(timer)
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function toNum(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  const parsed = Number(String(value ?? '').replace(/[^\d.-]/g, ''))
  return Number.isFinite(parsed) ? parsed : fallback
}

function pickStr(obj: Record<string, unknown>, keys: string[], fallback = ''): string {
  for (const k of keys) {
    const v = obj[k]
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      return String(v).trim()
    }
  }
  return fallback
}

function normalizeBalance(rawObj: Record<string, unknown>): QingningBalance {
  const usedLimitRaw = rawObj.usedLimit
  return {
    balance: toNum(rawObj.balance, 0),
    packbalance: toNum(rawObj.packbalance, 0),
    ipassbalance: toNum(rawObj.ipassbalance, 0),
    usedLimit:
      usedLimitRaw !== undefined && usedLimitRaw !== null && usedLimitRaw !== ''
        ? toNum(usedLimitRaw, 0)
        : undefined,
    promotionFlag: rawObj.promotionFlag,
    updateTime: pickStr(rawObj, ['updateTime']),
    raw: rawObj,
  }
}

function normalizeDeviceItem(entry: Record<string, unknown>): QingningDeviceItem {
  const dev = asRecord(entry.dev ?? entry)
  const ep = asRecord(entry.ep)
  const ab = entry.ab ? asRecord(entry.ab) : null
  const did = pickStr(dev, ['id', 'did'])
  return {
    did,
    name: pickStr(dev, ['name'], did ? `饮水机 ${did}` : '青柠饮水机'),
    type: toNum(dev.type, 0),
    model: pickStr(dev, ['model']),
    platform: pickStr(dev, ['platform']),
    bleMac: pickStr(dev, ['bleMac']),
    bleType: pickStr(dev, ['bleType']),
    nwkStatus: toNum(dev.nwkStatus, 1),
    epId: pickStr(ep, ['id']),
    epName: pickStr(ep, ['name']),
    isPreCharge: Boolean(ep.isPreCharge),
    collect: Boolean(entry.collect),
    balance: ab ? normalizeBalance(ab) : undefined,
    raw: entry,
  }
}

export async function fetchQingningAccount(
  creds: Pick<QingningCredentials, 'uid' | 'security'>,
  clearOnInvalid = true,
): Promise<QingningAccount> {
  const { data } = await requestQingning<Record<string, unknown>>({
    method: 'GET',
    path: '/acc/view',
    creds,
    clearOnInvalid,
  })
  const rec = asRecord(data)
  return {
    id: pickStr(rec, ['id']),
    name: pickStr(rec, ['name'], '青柠用户'),
    pn: pickStr(rec, ['pn']),
    eid: pickStr(rec, ['eid']),
    aliId: pickStr(rec, ['aliId']),
    createTime: pickStr(rec, ['createTime']),
    loginTime: pickStr(rec, ['loginTime']),
    activeTime: pickStr(rec, ['activeTime']),
    raw: rec,
  }
}

export async function loginQingningWithTicket(
  rawUid: string,
  rawSecurity: string,
): Promise<{ creds: QingningCredentials; account: QingningAccount }> {
  const uid = sanitizeHex16(rawUid)
  const security = sanitizeHex16(rawSecurity)
  if (!isValidHex16(uid)) {
    throw new Error('uid 应为 16 位小写十六进制字符，请核对后重试。')
  }
  if (!isValidHex16(security)) {
    throw new Error('security 应为 16 位小写十六进制字符，请核对后重试。')
  }
  const account = await fetchQingningAccount({ uid, security }, false)
  await saveQingningCredentials(uid, security)
  return {
    creds: { uid, security, savedAt: Date.now() },
    account,
  }
}

export async function fetchQingningMainDevices(
  creds: Pick<QingningCredentials, 'uid' | 'security'>,
): Promise<QingningDeviceItem[]> {
  const { data } = await requestQingning<unknown>({
    method: 'GET',
    path: '/dev/lst-ali/main',
    creds,
  })
  if (!Array.isArray(data)) return []
  return data
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((item) => normalizeDeviceItem(item))
}

export async function fetchQingningDeviceDetail(
  creds: Pick<QingningCredentials, 'uid' | 'security'>,
  did: string,
): Promise<QingningDeviceItem | null> {
  const { data } = await requestQingning<unknown>({
    method: 'GET',
    path: '/dev/lst-ali',
    query: { dids: did.trim() },
    creds,
  })
  if (Array.isArray(data) && data.length > 0 && typeof data[0] === 'object' && data[0]) {
    return normalizeDeviceItem(data[0] as Record<string, unknown>)
  }
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    return normalizeDeviceItem(data as Record<string, unknown>)
  }
  return null
}

export async function resolveQingningQrCode(
  creds: Pick<QingningCredentials, 'uid' | 'security'>,
  rawQr: string,
): Promise<{ did: string; device?: QingningDeviceItem; raw: unknown }> {
  const id = parseQingningQrCode(rawQr)
  if (!id) {
    throw new Error('未能识别有效的青柠饮水机二维码。')
  }
  const { data } = await requestQingning<unknown>({
    method: 'GET',
    path: '/dev/wp/qrcode',
    query: { id },
    creds,
  })
  if (typeof data === 'string' || typeof data === 'number') {
    return { did: String(data).trim(), raw: data }
  }
  const rec = asRecord(data)
  const devRec = asRecord(rec.dev)
  const did = pickStr(rec, ['did', 'id', 'devId']) || pickStr(devRec, ['id', 'did'])
  if (!did) {
    throw new Error('二维码解析成功但未返回设备 ID，请确认扫描的是青柠饮水机二维码。')
  }
  const device = rec.dev ? normalizeDeviceItem(rec) : undefined
  return { did, device, raw: data }
}

export async function fetchQingningBalance(
  creds: Pick<QingningCredentials, 'uid' | 'security'>,
  did: string,
  sync = true,
): Promise<QingningBalance> {
  const { data } = await requestQingning<Record<string, unknown>>({
    method: 'GET',
    path: '/dev/wp/billing/balance',
    query: { did: did.trim(), sync: sync ? 'true' : 'false' },
    creds,
  })
  return normalizeBalance(asRecord(data))
}

export async function startQingningWater(
  creds: Pick<QingningCredentials, 'uid' | 'security'>,
  did: string,
): Promise<QingningPutResult> {
  // 普通余额出水：PUT /dev/wp/billing/start?did=<did>，body 为 {}，不带 amount，超时 28s
  return requestQingning({
    method: 'PUT',
    path: '/dev/wp/billing/start',
    query: { did: did.trim() },
    body: {},
    creds,
    timeoutMs: 28000,
    allowCodes: [0, -11],
  })
}

export async function endQingningWater(
  creds: Pick<QingningCredentials, 'uid' | 'security'>,
  did: string,
): Promise<QingningPutResult> {
  // 结束出水：PUT /dev/wp/billing/end?did=<did>，body 为 {}，超时 28s
  return requestQingning({
    method: 'PUT',
    path: '/dev/wp/billing/end',
    query: { did: did.trim() },
    body: {},
    creds,
    timeoutMs: 28000,
    allowCodes: [0, -11],
  })
}

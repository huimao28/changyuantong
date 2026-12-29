import { toByteArray } from 'base64-js'

export const HBEU_BASE = 'http://ykt.changdecollege.cn'
const OAUTH_BASIC =
  'Basic bW9iaWxlX3NlcnZpY2VfcGxhdGZvcm06bW9iaWxlX3NlcnZpY2VfcGxhdGZvcm1fc2VjcmV0'
const UA =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36'

export interface HbeuSession {
  access_token: string
  refresh_token: string
  sno: string
  name: string
  id: number
  mobile: string
  savedAt: number
  expiresAt?: number
}

export class HbeuError extends Error {
  status: number

  constructor(message: string, status = 0) {
    super(message)
    this.name = 'HbeuError'
    this.status = status
  }
}

export const EHALL_HOME_URL = 'https://home.changdecollege.cn:4443/'
export const ONECARD_SSO_URL = 'http://ykt.changdecollege.cn/plat/'

export function casLoginUrl(): string {
  return EHALL_HOME_URL
}

interface OauthResponse {
  access_token: string
  refresh_token: string
  expires_in?: number
  sno?: string
  name?: string
  id?: number
  mobile?: string
  error?: string
  error_description?: string
}

async function tokenRequest(form: Record<string, string>): Promise<HbeuSession> {
  const res = await fetch(`${HBEU_BASE}/berserker-auth/oauth/token`, {
    method: 'POST',
    headers: {
      Authorization: OAUTH_BASIC,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      'User-Agent': UA,
    },
    body: new URLSearchParams(form).toString(),
  })
  const text = await res.text()
  let json: OauthResponse
  try {
    json = JSON.parse(text) as OauthResponse
  } catch {
    throw new HbeuError('统一认证返回异常，请稍后重试。', res.status)
  }
  if (!res.ok || !json.access_token) {
    throw new HbeuError(
      json.error_description || json.error || '无法换取一卡通校园服务登录令牌。',
      res.status,
    )
  }
  return {
    access_token: json.access_token,
    refresh_token: json.refresh_token || '',
    sno: json.sno || '',
    name: json.name || '',
    id: Number(json.id ?? 0),
    mobile: json.mobile || '',
    savedAt: Date.now(),
    expiresAt: Date.now() + Number(json.expires_in ?? 3600) * 1000,
  }
}

function asText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise<T | null>((resolve, reject) => {
    const timer = setTimeout(() => resolve(null), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    const part = token.split('.')[1]
    if (!part) return {}
    const normalized = part.replace(/-/g, '+').replace(/_/g, '/')
    const bytes = toByteArray(normalized)
    const hex = Array.from(bytes, (b) => `%${b.toString(16).padStart(2, '0')}`).join('')
    const text = decodeURIComponent(hex)
    const json = JSON.parse(text) as unknown
    return json && typeof json === 'object' ? (json as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

export async function sessionFromAccessToken(rawToken: string): Promise<HbeuSession> {
  let token = rawToken.trim()
  for (let i = 0; i < 3 && /%[0-9a-f]{2}/i.test(token); i += 1) {
    try {
      token = decodeURIComponent(token)
    } catch {
      break
    }
  }
  token = token.replace(/^bearer\s+/i, '').trim()
  if (!token) throw new HbeuError('登录成功，但没有拿到访问令牌，请重试。', 401)

  const payload = decodeJwtPayload(token)
  const session: HbeuSession = {
    access_token: token,
    refresh_token: '',
    sno: asText(payload.sno ?? payload.account ?? payload.studentNo ?? payload.userName ?? payload.username),
    name: asText(payload.name ?? payload.realName ?? payload.nickname),
    id: Number(payload.id ?? payload.userId ?? 0) || 0,
    mobile: asText(payload.mobile ?? payload.phone),
    savedAt: Date.now(),
    expiresAt:
      typeof payload.exp === 'number' && payload.exp > 0
        ? payload.exp * 1000
        : Date.now() + 2 * 3600 * 1000,
  }

  try {
    const [user, cards] = await Promise.all([
      withTimeout(fetchHbeuUser(session), 7000).catch((err) => {
        if (err instanceof HbeuError && err.status === 401) throw err
        return null
      }),
      withTimeout(fetchHbeuCards(session), 7000).catch((err) => {
        if (err instanceof HbeuError && err.status === 401) throw err
        return [] as HbeuCard[]
      }),
    ])
    if (user) {
      const sno = asText(user.sno ?? user.account ?? user.userName ?? user.username ?? user.studentNo)
      const name = asText(user.name ?? user.realName ?? user.userName ?? user.nickname)
      const mobile = asText(user.mobile ?? user.phone ?? user.tel)
      const id = Number(user.id ?? user.userId ?? 0)
      if (sno) session.sno = sno
      if (name) session.name = name
      if (mobile) session.mobile = mobile
      if (id) session.id = id
    }
    const first = cards?.[0]
    if (first) {
      if (!session.sno && first.sno) session.sno = first.sno
      if (!session.name && first.name) session.name = first.name
    }
  } catch (err) {
    if (err instanceof HbeuError && err.status === 401) {
      throw new HbeuError('登录凭证无效，请重新登录。', 401)
    }
  }

  return session
}

export async function refreshHbeuSession(
  session: HbeuSession,
): Promise<HbeuSession | null> {
  if (!session.refresh_token) return null
  try {
    const next = await tokenRequest({
      grant_type: 'refresh_token',
      refresh_token: session.refresh_token,
      scope: 'all',
      loginFrom: 'h5',
    })
    return {
      ...next,
      sno: next.sno || session.sno,
      name: next.name || session.name,
      id: next.id || session.id,
      mobile: next.mobile || session.mobile,
    }
  } catch {
    return null
  }
}

async function hbeuRaw(
  session: HbeuSession,
  path: string,
  options: {
    method?: 'GET' | 'POST'
    query?: Record<string, string | number | undefined>
    form?: Record<string, string>
    json?: unknown
  } = {},
): Promise<unknown> {
  const method = options.method ?? (options.form || options.json ? 'POST' : 'GET')
  let url = `${HBEU_BASE}${path}`
  if (options.query) {
    const qs = new URLSearchParams()
    for (const [key, value] of Object.entries(options.query)) {
      if (value !== undefined) qs.append(key, String(value))
    }
    const queryString = qs.toString()
    if (queryString) url += `${url.includes('?') ? '&' : '?'}${queryString}`
  }
  const headers: Record<string, string> = {
    Accept: 'application/json, text/plain, */*',
    'synjones-auth': `bearer ${session.access_token}`,
    Referer: `${HBEU_BASE}/plat/`,
    'User-Agent': UA,
  }
  if (path.startsWith('/charge/') || path.startsWith('/blade-pay/')) {
    headers.Authorization = 'Basic Y2hhcmdlOmNoYXJnZV9zZWNyZXQ='
    headers.Referer = `${HBEU_BASE}/charge-app/`
  }
  let body: string | undefined
  if (options.form) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8'
    body = new URLSearchParams(options.form).toString()
  } else if (options.json !== undefined) {
    headers['Content-Type'] = 'application/json;charset=UTF-8'
    body = JSON.stringify(options.json)
  }
  const res = await fetch(url, { method, headers, body })
  const text = await res.text()
  if (res.status === 401) {
    throw new HbeuError('一卡通校园服务登录已过期，请重新登录。', 401)
  }
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new HbeuError(`一卡通校园服务返回异常（${res.status}）。`, res.status)
  }
  if (!res.ok) {
    throw new HbeuError(`一卡通校园服务请求失败（${res.status}）。`, res.status)
  }
  const envelope = json as { code?: number; msg?: string; message?: string; success?: boolean }
  if (envelope && typeof envelope.code === 'number' && envelope.code !== 200 && envelope.code !== 0) {
    throw new HbeuError(envelope.msg || envelope.message || '请求失败。', envelope.code)
  }
  return json
}

export interface HbeuCard {
  account: string
  name: string
  card_name?: string
  cardtype?: string
  unsettle_amount?: number
  db_balance?: number
  elec_accamt?: number
  lostflag?: number
  freezeflag?: number
  phone?: string
  sno?: string
}

export async function fetchHbeuCards(session: HbeuSession): Promise<HbeuCard[]> {
  const json = (await hbeuRaw(session, '/berserker-app/ykt/tsm/queryCard')) as {
    data?: { card?: HbeuCard[] }
  }
  return json.data?.card ?? []
}

export function cardBalance(card: HbeuCard): number {
  return (
    (Number(card.unsettle_amount ?? 0) +
      Number(card.db_balance ?? 0) +
      Number(card.elec_accamt ?? 0)) /
    100
  )
}

export async function fetchHbeuUser(session: HbeuSession): Promise<Record<string, unknown>> {
  const json = (await hbeuRaw(session, '/berserker-base/user')) as {
    data?: Record<string, unknown>
  }
  return json.data ?? {}
}

export interface HbeuAppItem {
  appName: string
  appCode?: string
  appType?: number | string
  website?: string | null
  webAppWebsite?: string | null
  bh?: number
  flagIsLoginRequired?: number
  flagIsShow?: number | string
  appOrder?: number
  appDesc?: string | null
  route?: string | null
}

export async function fetchHbeuApps(session?: HbeuSession | null): Promise<HbeuAppItem[]> {
  const headers: Record<string, string> = {
    Accept: 'application/json, text/plain, */*',
    'synAccessSource': 'h5',
    Referer: `${HBEU_BASE}/plat/`,
    'User-Agent': UA,
  }
  if (session?.access_token) {
    headers['synjones-auth'] = `bearer ${session.access_token}`
  }
  const res = await fetch(
    `${HBEU_BASE}/berserker-app/app/getAllApps?userType=user&synAccessSource=h5&platType=h5`,
    { headers },
  )
  const text = await res.text()
  try {
    const json = JSON.parse(text) as { data?: HbeuAppItem[] }
    return Array.isArray(json.data) ? json.data : []
  } catch {
    return []
  }
}

export async function fetchChargeUser(
  session: HbeuSession,
): Promise<Record<string, unknown>> {
  const json = (await hbeuRaw(session, '/charge/user/caslogin_userxx')) as {
    user?: Record<string, unknown>
  }
  return json.user ?? {}
}

export interface ChargeOption {
  label: string
  value: string
}

export interface ChargeLevelMeta {
  level: number
  code: string
  name: string
}

export interface ChargeFeeItem {
  feeitemid: string
  name: string
}

export interface ChargeSelectResult {
  feeitemid: string
  levels: ChargeLevelMeta[]
  options: ChargeOption[]
  isLast: boolean
  nextLevel: number
}

export interface ChargeArea {
  xiaoqu: ChargeOption
  loudong: ChargeOption
  room: ChargeOption
}

let cachedChargeFeeItemId = ''
let cachedChargeFeeItems: ChargeFeeItem[] = []
let cachedChargePageUrl = ''

export function getChargePayPageUrl(feeItemId?: string | null, token?: string | null): string {
  const id = (feeItemId || cachedChargeFeeItemId || '').trim()
  if (id) {
    const qs = new URLSearchParams({ name: 'pays', id })
    if (token) qs.set('token', token)
    return `${HBEU_BASE}/charge-app/?${qs.toString()}`
  }
  return getCachedChargePageUrl(token)
}

export function getCachedChargePageUrl(token?: string | null): string {
  if (cachedChargePageUrl) {
    const isChargeApp = /\/charge-app\b/i.test(cachedChargePageUrl)
    const paramKey = isChargeApp ? 'token' : 'synjones-auth'
    if (token && !/synjones-auth=|token=/i.test(cachedChargePageUrl)) {
      const sep = cachedChargePageUrl.includes('?') ? '&' : '?'
      return `${cachedChargePageUrl}${sep}${paramKey}=${encodeURIComponent(token)}`
    }
    return cachedChargePageUrl
  }
  if (token) {
    return `${HBEU_BASE}/charge-app/?token=${encodeURIComponent(token)}`
  }
  return `${HBEU_BASE}/charge-app/`
}

/** 从 /charge/feeitem/showFeeitem 与一卡通应用列表动态发现电费/冷水缴费项目 */
export async function fetchChargeFeeItems(session: HbeuSession): Promise<ChargeFeeItem[]> {
  if (cachedChargeFeeItems.length > 0) return cachedChargeFeeItems
  const found: ChargeFeeItem[] = []
  const seen = new Set<string>()
  const push = (id: string, name: string) => {
    const cleanId = id.trim()
    if (!cleanId || seen.has(cleanId)) return
    seen.add(cleanId)
    found.push({ feeitemid: cleanId, name: name.trim() || `项目 ${cleanId}` })
  }

  try {
    const json = (await hbeuRaw(session, '/charge/feeitem/showFeeitem')) as {
      list?: { feeitemid?: number | string; id?: number | string; name?: string }[]
      data?: { feeitemid?: number | string; id?: number | string; name?: string }[]
    }
    const items = Array.isArray(json.list)
      ? json.list
      : Array.isArray(json.data)
        ? json.data
        : []
    for (const item of items) {
      const id = asText(item.feeitemid ?? item.id)
      const name = asText(item.name)
      if (id && /电|水|宿舍|房间|空调|照明/i.test(name)) {
        push(id, name)
      }
    }
    // 若名称不含关键字，仍保留全部项目供用户选择
    if (found.length === 0) {
      for (const item of items) {
        const id = asText(item.feeitemid ?? item.id)
        const name = asText(item.name)
        if (id) push(id, name)
      }
    }
  } catch {
    /* 继续尝试从应用列表发现 */
  }

  try {
    const apps = await fetchHbeuApps(session)
    for (const item of apps) {
      const name = (item.appName || '').trim()
      const raw = (item.website || '').trim()
      if (
        /电费|冷水|水电/i.test(name) ||
        /electricity|water|feeitemid|charge-app/i.test(`${item.appCode ?? ''} ${raw}`)
      ) {
        const m = /(?:feeitemid|id)=(\d+)/i.exec(raw)
        if (m?.[1]) push(m[1], name || '电费冷水')
        if (raw && !cachedChargePageUrl) {
          cachedChargePageUrl = raw.startsWith('http')
            ? raw
            : `${HBEU_BASE}${raw.startsWith('/') ? '' : '/'}${raw}`
        }
      }
    }
  } catch {
    /* 忽略应用列表探测异常 */
  }

  if (found.length > 0) {
    cachedChargeFeeItems = found
    if (!cachedChargeFeeItemId) cachedChargeFeeItemId = found[0].feeitemid
  }
  return found
}

/** 自动发现常德学院「电费冷水」对应的默认 feeitemid */
export async function resolveChargeFeeItemId(session: HbeuSession): Promise<string> {
  if (cachedChargeFeeItemId) return cachedChargeFeeItemId
  const items = await fetchChargeFeeItems(session)
  if (items.length > 0) {
    cachedChargeFeeItemId = items[0].feeitemid
    return cachedChargeFeeItemId
  }
  throw new HbeuError(
    '未能自动识别常德学院「电费冷水」项目编号，请先确认已登录一卡通，或点击“打开电费冷水网页”查看。',
    0,
  )
}

function normalizeThirdOptions(raw: unknown): ChargeOption[] {
  if (!Array.isArray(raw)) return []
  const out: ChargeOption[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const value = asText(rec.value ?? rec.id ?? rec.code ?? rec.room_id ?? rec.key)
    const label = asText(rec.name ?? rec.label ?? rec.title ?? rec.text ?? value)
    if (value) out.push({ label: label || value, value })
  }
  return out
}

function normalizeThirdLevels(raw: unknown): ChargeLevelMeta[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      level: Number(item.level ?? idx + 1) || idx + 1,
      code: asText(item.code ?? item.key) || `level_${idx + 1}`,
      name: asText(item.name ?? item.label) || `第 ${idx + 1} 级`,
    }))
    .sort((a, b) => a.level - b.level)
}

/**
 * 通用多级选房接口（兼容常德学院 /charge-app/ 动态层级：校区/楼栋/楼层/房间等）
 */
export async function fetchChargeSelectLevel(
  session: HbeuSession,
  options: {
    feeItemId?: string
    level: number
    params?: Record<string, string>
  },
): Promise<ChargeSelectResult> {
  const feeitemid = options.feeItemId || (await resolveChargeFeeItemId(session))
  const form: Record<string, string> = {
    feeitemid,
    type: 'select',
    level: String(options.level),
    ...(options.params ?? {}),
  }
  const json = (await hbeuRaw(session, '/charge/feeitem/getThirdData', {
    method: 'POST',
    form,
  })) as {
    map?: {
      total?: unknown
      data?: unknown
    }
  }
  const map = json.map ?? {}
  const levels = normalizeThirdLevels(map.total)
  const opts = normalizeThirdOptions(map.data)
  const maxLevel = levels.length > 0 ? levels[levels.length - 1].level : 3
  const nextLevel = options.level + 1
  return {
    feeitemid,
    levels,
    options: opts,
    isLast: nextLevel >= maxLevel,
    nextLevel,
  }
}

export async function fetchChargeAreas(
  session: HbeuSession,
  feeItemId?: string,
): Promise<ChargeOption[]> {
  const res = await fetchChargeSelectLevel(session, { feeItemId, level: 0 })
  return res.options
}

export async function fetchChargeBuildings(
  session: HbeuSession,
  xiaoqu: string,
  feeItemId?: string,
): Promise<ChargeOption[]> {
  const res = await fetchChargeSelectLevel(session, {
    feeItemId,
    level: 1,
    params: { xiaoqu_id: xiaoqu },
  })
  return res.options
}

export async function fetchChargeRooms(
  session: HbeuSession,
  xiaoqu: string,
  loudong: string,
  feeItemId?: string,
): Promise<ChargeOption[]> {
  const res = await fetchChargeSelectLevel(session, {
    feeItemId,
    level: 2,
    params: { xiaoqu_id: xiaoqu, loudong_id: loudong },
  })
  return res.options
}

export interface ElectricityInfo {
  surplus: number
  totalAmp: number
  usedAmp: number
  roomId?: string
  unit?: string
  showData?: Record<string, string>
  tipInfo?: string
  rawData?: Record<string, unknown>
}

function stripHtmlTags(text: string): string {
  return text.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
}

function flattenShowData(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = stripHtmlTags(String(k)).replace(/[:：]\s*$/, '')
    if (!key) continue
    if (typeof v === 'string' || typeof v === 'number') {
      const val = stripHtmlTags(String(v))
      if (val) out[key] = val
    } else if (Array.isArray(v)) {
      const joined = v.map((item) => stripHtmlTags(String(item ?? ''))).filter(Boolean).join(' / ')
      if (joined) out[key] = joined
    }
  }
  return out
}

function extractNumberAndUnit(text: string): { value: number; unit: string } | null {
  const m = /(-?\d+(?:\.\d+)?)\s*(元|度|kWh|吨|m³|方)?/i.exec(text)
  if (!m) return null
  const value = Number.parseFloat(m[1])
  if (!Number.isFinite(value)) return null
  return { value, unit: m[2] || '' }
}

export async function queryElectricity(
  session: HbeuSession,
  area: {
    xiaoqu: string
    loudong: string
    room: string
    feeItemId?: string
    queryParams?: Record<string, string>
    queryLevel?: number
  },
  feeItemId?: string,
): Promise<ElectricityInfo> {
  const resolvedFeeItemId = area.feeItemId || feeItemId || (await resolveChargeFeeItemId(session))
  const hasCustomParams = area.queryParams && Object.keys(area.queryParams).length > 0
  const form: Record<string, string> = hasCustomParams
    ? {
        feeitemid: resolvedFeeItemId,
        type: 'IEC',
        level: String(area.queryLevel ?? Object.keys(area.queryParams!).length),
        ...area.queryParams!,
      }
    : {
        feeitemid: resolvedFeeItemId,
        type: 'IEC',
        level: '3',
        xiaoqu_id: area.xiaoqu,
        loudong_id: area.loudong,
        room_id: area.room,
      }

  const json = (await hbeuRaw(session, '/charge/feeitem/getThirdData', {
    method: 'POST',
    form,
  })) as {
    map?: {
      surplusCharge?: string | number
      showData?: unknown
      data?: Record<string, unknown> & {
        allAmp?: string | number
        usedAmp?: string | number
        room_id?: string
        surplus?: string | number
        balance?: string | number
      }
      tipinfo?: string
    }
  }
  const map = json.map ?? {}
  const showData = flattenShowData(map.showData)
  const tipInfo = map.tipinfo ? stripHtmlTags(String(map.tipinfo)) : undefined

  let surplus = Number.parseFloat(String(map.surplusCharge ?? map.data?.surplus ?? map.data?.balance ?? ''))
  let unit = ''
  let totalAmp = Number.parseFloat(String(map.data?.allAmp ?? 0)) || 0
  let usedAmp = Number.parseFloat(String(map.data?.usedAmp ?? 0)) || 0

  // 从 Synjones v4 的 map.showData 提取余额、已用、累计（兼容“剩余金额/电费余额/冷水余额/剩余电量”等字段）
  for (const [k, v] of Object.entries(showData)) {
    const parsed = extractNumberAndUnit(v)
    if (!parsed) continue
    if (!Number.isFinite(surplus) && /剩余|余额|可用|余量/i.test(k)) {
      surplus = parsed.value
      unit = parsed.unit || (/元|费|金/.test(k) ? '元' : /度|电/.test(k) ? '度' : /水|吨/.test(k) ? '吨' : '')
    } else if (usedAmp === 0 && /已用|累计用电|本月/i.test(k)) {
      usedAmp = parsed.value
    } else if (totalAmp === 0 && /总购|累计购|总电/i.test(k)) {
      totalAmp = parsed.value
    }
  }

  // 若 showData 中未命中关键字，尝试取第一条带数字的条目
  if (!Number.isFinite(surplus)) {
    for (const [, v] of Object.entries(showData)) {
      const parsed = extractNumberAndUnit(v)
      if (parsed) {
        surplus = parsed.value
        unit = parsed.unit
        break
      }
    }
  }

  return {
    surplus: Number.isFinite(surplus) ? surplus : 0,
    totalAmp,
    usedAmp,
    roomId: map.data?.room_id,
    unit: unit || undefined,
    showData: Object.keys(showData).length > 0 ? showData : undefined,
    tipInfo,
    rawData: map.data && typeof map.data === 'object' ? { ...map.data } : undefined,
  }
}

/** 将绑定的宿舍房间同步绑定到新中新缴费平台，网页/微信端打开时也可自动预填 */
export async function bindChargeScene(
  session: HbeuSession,
  feeItemId: string,
  trail: { code: string; value: string; label: string }[],
): Promise<void> {
  if (!feeItemId || !trail.length) return
  const sceneinfo = trail.map((t) => `${t.code}:${t.value}#$#${t.label}`).join(';')
  try {
    await hbeuRaw(session, '/charge/sceneBind/add', {
      method: 'POST',
      json: { feeitemid: Number(feeItemId) || feeItemId, sceneinfo },
    })
  } catch {
    /* 部分缴费项目不支持服务端绑定时静默忽略 */
  }
}

export interface ChargePayMethod {
  payid: number
  code: string
  name: string
  nopassword: number
  remark?: string
}

export interface ChargeCardPayPrep {
  accountno: string
  ccctype?: string
  balance?: number
  uuid?: string
  keys?: string[]
}

export interface ChargePaySubmitResult {
  done: boolean
  webUrl?: string
  payHtml?: string
  message?: string
}

/** 取消未支付的旧缴费订单（新中新限制同一时间只能有一笔待支付订单） */
export async function cancelPendingChargeOrders(session: HbeuSession): Promise<void> {
  try {
    const json = (await hbeuRaw(session, '/charge/order/personal_data', {
      query: { status: 0 },
    })) as { orderList?: { orderid?: string }[] }
    const list = Array.isArray(json.orderList) ? json.orderList : []
    for (const item of list) {
      if (item.orderid) {
        await hbeuRaw(session, '/charge/order/deleteOrder', {
          method: 'POST',
          form: { orderid: item.orderid },
        }).catch(() => undefined)
      }
    }
  } catch {
    /* 忽略清理异常 */
  }
}

/** 原生创建水电充值订单（paystep = 0） */
export async function createChargeOrder(
  session: HbeuSession,
  options: {
    feeItemId: string
    amountYuan: number
    roomSummary?: string
    rawData?: Record<string, unknown>
  },
): Promise<{ orderid: string }> {
  const payloadData: Record<string, unknown> = { ...(options.rawData ?? {}) }
  if (options.roomSummary && !payloadData.myCustomInfo) {
    payloadData.myCustomInfo = `房间：${options.roomSummary}`
  }
  const form: Record<string, string> = {
    feeitemid: options.feeItemId,
    tranamt: String(options.amountYuan),
    flag: 'choose',
    source: 'app',
    paystep: '0',
    abstracts: '',
  }
  if (Object.keys(payloadData).length > 0) {
    form.third_party = JSON.stringify(payloadData)
  }
  const json = (await hbeuRaw(session, '/blade-pay/pay', {
    method: 'POST',
    form,
  })) as { data?: { orderid?: string }; msg?: string; message?: string }
  const orderid = asText(json.data?.orderid)
  if (!orderid) {
    throw new HbeuError(json.msg || json.message || '未能创建缴费订单，请稍后重试。')
  }
  return { orderid }
}

/** 查询订单可用的支付方式列表 */
export async function fetchChargePayInfo(
  session: HbeuSession,
  orderid: string,
): Promise<{ payList: ChargePayMethod[]; order?: Record<string, unknown> }> {
  const json = (await hbeuRaw(session, '/charge/pay/getpayinfo', {
    query: { orderid },
  })) as {
    order?: Record<string, unknown>
    payList?: {
      payid?: number | string
      code?: string
      name?: string
      payname?: string
      nopassword?: number | string
      remark?: string
    }[]
  }
  const payList: ChargePayMethod[] = (Array.isArray(json.payList) ? json.payList : [])
    .map((p) => ({
      payid: Number(p.payid ?? 0),
      code: asText(p.code).toUpperCase(),
      name: asText(p.name ?? p.payname ?? p.code) || '在线支付',
      nopassword: Number(p.nopassword ?? 0),
      remark: asText(p.remark) || undefined,
    }))
    .filter((p) => p.payid > 0 && Boolean(p.code))
  return { payList, order: json.order }
}

function extractPasswordMap(raw: unknown): { uuid?: string; keys?: string[] } {
  if (!raw || typeof raw !== 'object') return {}
  for (const [uuid, val] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(val) && val.length >= 10) {
      return { uuid, keys: val.map((item) => String(item)) }
    }
  }
  return {}
}

/** 预取校园卡/账户余额支付所需的账号与安全键盘映射表 */
export async function prepareChargeCardPay(
  session: HbeuSession,
  options: { orderid: string; paytype: string; paytypeid: number },
): Promise<ChargeCardPayPrep> {
  const baseForm: Record<string, string> = {
    orderid: options.orderid,
    paystep: '2',
    paytype: options.paytype,
    paytypeid: String(options.paytypeid),
  }
  const step1 = (await hbeuRaw(session, '/blade-pay/pay', {
    method: 'POST',
    form: baseForm,
  })) as { data?: unknown }

  let accountno = ''
  let ccctype: string | undefined
  let balance: number | undefined
  let pwdInfo = extractPasswordMap((step1.data as Record<string, unknown> | undefined)?.passwordMap)

  const rawData = step1.data
  if (Array.isArray(rawData) && rawData.length > 0) {
    const first = rawData[0] as string | { accountno?: string }
    accountno = typeof first === 'string' ? first : asText(first?.accountno)
  } else if (rawData && typeof rawData === 'object') {
    const obj = rawData as Record<string, unknown>
    if (Array.isArray(obj.accountno) && obj.accountno.length > 0) {
      const first = obj.accountno[0] as string | { accountno?: string }
      accountno = typeof first === 'string' ? first : asText(first?.accountno)
    } else if (typeof obj.accountno === 'string' || typeof obj.accountno === 'number') {
      accountno = asText(obj.accountno)
    }
  }

  if (accountno && (!pwdInfo.uuid || options.paytype.startsWith('ACCOUNT'))) {
    const step2 = (await hbeuRaw(session, '/blade-pay/pay', {
      method: 'POST',
      form: { ...baseForm, accountno },
    })) as {
      data?: {
        accountno?: string
        ccctype?: { ccctype?: string; balance?: number }[]
        passwordMap?: Record<string, unknown>
      }
    }
    if (step2.data?.accountno) accountno = asText(step2.data.accountno)
    if (Array.isArray(step2.data?.ccctype) && step2.data.ccctype.length > 0) {
      ccctype = asText(step2.data.ccctype[0].ccctype) || undefined
      const bal = Number(step2.data.ccctype[0].balance)
      if (Number.isFinite(bal)) balance = bal
    }
    const nextPwd = extractPasswordMap(step2.data?.passwordMap)
    if (nextPwd.uuid) pwdInfo = nextPwd
  }

  return {
    accountno,
    ccctype,
    balance,
    uuid: pwdInfo.uuid,
    keys: pwdInfo.keys,
  }
}

/** 原生提交支付（支持一卡通密码/免密直付，以及返回支付宝/第三方跳转链接） */
export async function submitChargePay(
  session: HbeuSession,
  options: {
    orderid: string
    paytype: string
    paytypeid: number
    accountno?: string
    ccctype?: string
    rawPassword?: string
    passwordUuid?: string
    passwordKeys?: string[]
  },
): Promise<ChargePaySubmitResult> {
  const form: Record<string, string> = {
    orderid: options.orderid,
    paystep: '2',
    paytype: options.paytype,
    paytypeid: String(options.paytypeid),
    isWX: '0',
  }
  if (options.accountno) form.accountno = options.accountno
  if (options.ccctype) form.ccctype = options.ccctype
  if (options.rawPassword) {
    const digits = options.rawPassword.trim()
    if (options.passwordKeys && options.passwordKeys.length >= 10) {
      const encoded = digits
        .split('')
        .map((ch) => {
          const idx = options.passwordKeys!.findIndex((k) => String(k) === ch)
          return idx >= 0 ? String(idx) : ch
        })
        .join('')
      form.password = encoded
    } else {
      form.password = digits
    }
    if (options.passwordUuid) form.uuid = options.passwordUuid
  }

  const json = (await hbeuRaw(session, '/blade-pay/pay', {
    method: 'POST',
    form,
  })) as {
    code?: number
    msg?: string
    message?: string
    data?: {
      webUrl?: string
      paysubmit?: string
      redirect_url?: string
      orderid?: string
      status?: number
    }
  }

  if (json.data?.webUrl) {
    return { done: false, webUrl: json.data.webUrl }
  }
  if (json.data?.paysubmit) {
    return { done: false, payHtml: json.data.paysubmit }
  }
  return {
    done: true,
    message: json.msg || json.message || '支付成功',
  }
}

export interface ChargeOrder {
  orderid: string
  tranamt?: number
  actulamt?: number
  status?: number
  commitdate?: string
  successdate?: string
  paycard?: string
  source?: string
  payid?: number
  abstracts?: string
}

export async function fetchChargeOrders(
  session: HbeuSession,
): Promise<ChargeOrder[]> {
  const json = (await hbeuRaw(session, '/charge/order/oldOrders_pc', {
    query: { onoff_line: 1 },
  })) as { data?: ChargeOrder[] }
  return Array.isArray(json.data) ? json.data : []
}

export async function fetchHbeuTurnover(
  session: HbeuSession,
  page = 1,
  size = 50,
  range?: { timeFrom?: string; timeTo?: string },
): Promise<{ total: number; list: Record<string, unknown>[] }> {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const defaultTo = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const from = new Date(now.getTime() - 30 * 24 * 3600 * 1000)
  const defaultFrom = `${from.getFullYear()}-${pad(from.getMonth() + 1)}-${pad(from.getDate())}`
  const timeFrom = range?.timeFrom || defaultFrom
  const timeTo = range?.timeTo || defaultTo
  const json = (await hbeuRaw(session, '/berserker-search/search/personal/turnover', {
    query: { size, current: page, timeFrom, timeTo },
  })) as { data?: { records?: Record<string, unknown>[]; total?: number } }
  return {
    total: Number(json.data?.total ?? 0),
    list: json.data?.records ?? [],
  }
}

export interface PayCodeMethod {
  id: number
  code: string
  account: string
  payacc: string
  paytype: string
  status: number
  label: string
  balanceText?: string
}

export async function fetchPayCodeMethods(
  session: HbeuSession,
): Promise<PayCodeMethod[]> {
  const json = (await hbeuRaw(session, '/berserker-app/ykt/tsm/codebarPayinfo')) as {
    code?: number
    msg?: string
    data?: Record<string, unknown>[]
  }
  const rows = Array.isArray(json.data) ? json.data : []
  return rows.map((row, idx) => {
    const code = String(row.code ?? 'CARD')
    const account = String(row.account ?? '')
    const payacc = String(row.payacc ?? '###')
    const paytype = String(row.paytype ?? '1')
    let balanceText: string | undefined
    if (code === 'CARD') {
      const fen = Number(row.db_balance ?? 0) + Number(row.unsettle_amount ?? 0)
      if (Number.isFinite(fen)) balanceText = `¥${(fen / 100).toFixed(2)}`
    } else if (code === 'ACCOUNT') {
      const fen = Number(row.accinfo_balance ?? 0)
      if (Number.isFinite(fen)) balanceText = `¥${(fen / 100).toFixed(2)}`
    }
    const label =
      String(row.payname ?? row.name ?? '').trim() ||
      (code === 'CARD' ? '校园卡账户' : code === 'ACCOUNT' ? '电子账户' : '银行卡')
    return {
      id: Number(row.id ?? idx),
      code,
      account,
      payacc,
      paytype,
      status: Number(row.status ?? 1),
      label,
      balanceText,
    }
  })
}

export interface PayBarCodeResult {
  barcodes: string[]
  expires: number
}

export async function fetchPayBarCode(
  session: HbeuSession,
  method: Pick<PayCodeMethod, 'account' | 'payacc' | 'paytype'>,
): Promise<PayBarCodeResult> {
  const json = (await hbeuRaw(session, '/berserker-app/ykt/tsm/batchGetBarCodeGet', {
    query: {
      account: method.account,
      payacc: method.payacc,
      paytype: method.paytype,
    },
  })) as {
    code?: number
    msg?: string
    data?: {
      barcode?: string[]
      expires?: number
      errmsg?: string
    }
  }
  const barcodes = Array.isArray(json.data?.barcode)
    ? json.data!.barcode.filter((b): b is string => typeof b === 'string' && b.length > 0)
    : []
  if (!barcodes.length) {
    throw new Error(json.data?.errmsg || json.msg || '获取付款码失败，请稍后重试')
  }
  return {
    barcodes,
    expires: Math.max(30, Number(json.data?.expires ?? 60)),
  }
}

export interface SecurityKeyboardData {
  uuid: string
  numberKeyboard: string[]
  numberKeyboardImage: string[]
}

export async function fetchSecurityKeyboard(
  session: HbeuSession,
): Promise<SecurityKeyboardData> {
  const json = (await hbeuRaw(session, '/berserker-secure/keyboard', {
    query: { type: 'Number', order: 1 },
  })) as {
    code?: number
    msg?: string
    data?: {
      uuid?: string
      numberKeyboard?: string | string[]
      numberKeyboardImage?: string[]
    }
  }
  const uuid = json.data?.uuid
  const rawKeys = json.data?.numberKeyboard
  const keys = Array.isArray(rawKeys)
    ? rawKeys
    : typeof rawKeys === 'string'
      ? Array.from(rawKeys)
      : []
  const imgs = json.data?.numberKeyboardImage
  if (!uuid || keys.length < 10 || !Array.isArray(imgs) || imgs.length < 10) {
    throw new Error(json.msg || '加载安全密码键盘失败')
  }
  return {
    uuid,
    numberKeyboard: keys,
    numberKeyboardImage: imgs,
  }
}

export async function lostCampusCard(
  session: HbeuSession,
  account: string,
): Promise<{ message: string }> {
  const json = (await hbeuRaw(session, '/berserker-app/ykt/tsm/lostCard', {
    method: 'POST',
    json: { account },
  })) as {
    code?: number
    msg?: string
    data?: { retcode?: string; errmsg?: string }
  }
  const retcode = String(json.data?.retcode ?? '')
  if (json.code !== 200 || (retcode && retcode !== '0' && retcode !== '60008')) {
    throw new Error(json.data?.errmsg || json.msg || '校园卡挂失失败')
  }
  return { message: json.data?.errmsg || '校园卡已挂失' }
}

export async function unlostCampusCard(
  session: HbeuSession,
  account: string,
  options?: { encodedPwd?: string; keyboardUuid?: string },
): Promise<{ message: string }> {
  const body: Record<string, unknown> = { account }
  if (options?.encodedPwd && options?.keyboardUuid) {
    body.pwd = `1$1$${options.encodedPwd}$1$${options.keyboardUuid}`
    body.pwdType = 1
  }
  const json = (await hbeuRaw(session, '/berserker-app/ykt/tsm/unlostCard', {
    method: 'POST',
    json: body,
  })) as {
    code?: number
    msg?: string
    data?: { retcode?: string; errmsg?: string }
  }
  const retcode = String(json.data?.retcode ?? '')
  if (json.code !== 200 || (retcode && retcode !== '0' && retcode !== '60008')) {
    throw new Error(json.data?.errmsg || json.msg || '校园卡解挂失败，请检查查询密码')
  }
  return { message: json.data?.errmsg || '校园卡已解挂' }
}

export async function modifyCampusCardPassword(
  session: HbeuSession,
  params: {
    account: string
    oldPwd: string
    oldUuid: string
    newPwd: string
    newUuid: string
    reNewPwd: string
    reNewUuid: string
  },
): Promise<{ message: string }> {
  const json = (await hbeuRaw(session, '/berserker-app/ykt/tsm/modifyPwd', {
    method: 'POST',
    json: {
      account: params.account,
      oldpw: `1$1$${params.oldPwd}$1$${params.oldUuid}`,
      newpw: `1$1$${params.newPwd}$1$${params.newUuid}`,
      renewpw: `1$1$${params.reNewPwd}$1$${params.reNewUuid}`,
    },
  })) as {
    code?: number
    msg?: string
    data?: { retcode?: string; errmsg?: string }
  }
  const retcode = String(json.data?.retcode ?? '')
  if (json.code !== 200 || (retcode && retcode !== '0')) {
    throw new Error(json.data?.errmsg || json.msg || '修改密码失败，请核对原密码')
  }
  return { message: json.data?.errmsg || '校园卡查询密码修改成功' }
}



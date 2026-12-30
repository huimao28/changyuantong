import * as SecureStore from 'expo-secure-store'

const BASE_URL = 'https://server.ricemiso.com/index.php/'
const CRED_KEY = 'cyt.jingxiang.cred.v1'

export interface JingxiangCredentials {
  code: string
  savedAt: number
}

export interface JingxiangUserInfo {
  nickname: string
  mobile: string
  balance: number
  cardBalance?: number
  schoolName: string
  raw: Record<string, unknown>
}

export interface JingxiangBuilding {
  id: string
  name: string
  raw: Record<string, unknown>
}

export interface JingxiangHouse {
  id: string
  buildingId: string
  name: string
  raw: Record<string, unknown>
}

export interface JingxiangWasher {
  washerNo: string
  id: string
  name: string
  status: number
  statusText: string
  blecode: string
  isBle: boolean
  online: boolean
  remainMinutes?: number
  location: string
  raw: Record<string, unknown>
}

export interface JingxiangModeOption {
  mode: string
  name: string
  price: number
  duration: string
  direction: string
  raw: Record<string, unknown>
}

export interface JingxiangOrder {
  id: string
  washerNo: string
  washerName: string
  modeName: string
  amount: string
  statusText: string
  createdAt: string
  raw: Record<string, unknown>
}

export class JingxiangAuthError extends Error {
  constructor(message = '净享登录凭证（code 可能只能保存约 7 天）已过期，请重新抓取后登录。') {
    super(message)
    this.name = 'JingxiangAuthError'
  }
}

export function sanitizeJingxiangCode(raw: string): string {
  return raw
    .trim()
    .replace(/^PHPSESSID=/i, '')
    .replace(/^["'`]+|["'`;,]+$/g, '')
    .replace(/\s+/g, '')
}

export function extractWasherNoFromQr(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed)
      const segments = parsed.pathname.split('/').filter(Boolean)
      if (segments.length > 0) {
        return decodeURIComponent(segments[segments.length - 1]).trim()
      }
      const fromQuery =
        parsed.searchParams.get('washer_no') ??
        parsed.searchParams.get('washer') ??
        parsed.searchParams.get('code')
      if (fromQuery) return fromQuery.trim()
    }
  } catch {
    /* 非标准 URL 时按路径分隔符兜底 */
  }
  const clean = trimmed.split(/[?#]/)[0].replace(/\/+$/, '')
  const parts = clean.split('/').filter(Boolean)
  return (parts[parts.length - 1] ?? trimmed).trim()
}

export async function readJingxiangCredentials(): Promise<JingxiangCredentials | null> {
  try {
    const raw = await SecureStore.getItemAsync(CRED_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<JingxiangCredentials>
    const code = sanitizeJingxiangCode(parsed.code ?? '')
    if (!code) return null
    return {
      code,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    }
  } catch {
    return null
  }
}

export async function saveJingxiangCredentials(code: string): Promise<void> {
  const clean = sanitizeJingxiangCode(code)
  await SecureStore.setItemAsync(
    CRED_KEY,
    JSON.stringify({
      code: clean,
      savedAt: Date.now(),
    }),
  )
}

export async function clearJingxiangSession(): Promise<void> {
  await SecureStore.deleteItemAsync(CRED_KEY).catch(() => undefined)
}

interface RawResponse<T = unknown> {
  code?: string | number
  desc?: string
  msg?: string
  message?: string
  data?: T
}

/**
 * 严格照净享微信小程序封装发起请求：
 * - POST https://server.ricemiso.com/index.php/<path>
 * - credentials: 'omit'（防止 React Native Android OkHttp CookieJar 覆盖手动传入的 Cookie: PHPSESSID）
 * - body 中附带 {"code": sessionCode}，与请求头 Cookie: PHPSESSID=<sessionCode> 使用完全一致的 code 值
 */
export async function postJingxiang<T = unknown>(
  path: string,
  params: Record<string, unknown> = {},
  sessionCode: string,
  options?: { clearOn401?: boolean },
): Promise<T> {
  const cleanCode = sanitizeJingxiangCode(sessionCode)
  if (!cleanCode) {
    throw new JingxiangAuthError('请先填写净享登录 code。')
  }
  const cleanPath = path.replace(/^\/+/, '')
  const url = `${BASE_URL}${cleanPath}`
  const body = { ...params, code: cleanCode }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const res = await fetch(url, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/plain, */*',
        Cookie: `PHPSESSID=${cleanCode}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })

    const text = await res.text()
    let json: RawResponse<T>
    try {
      json = JSON.parse(text) as RawResponse<T>
    } catch {
      throw new Error(`净享接口返回异常（HTTP ${res.status}）`)
    }

    const resCode = String(json.code ?? res.status)
    const desc = String(json.desc ?? json.msg ?? json.message ?? '').trim()

    if (res.status === 401 || resCode === '401') {
      if (options?.clearOn401 !== false) {
        await clearJingxiangSession()
      }
      throw new JingxiangAuthError(
        desc ? `${desc}（code 可能只能保存约 7 天，过期后需重新抓取登录）` : undefined,
      )
    }

    if (resCode !== '200') {
      const err = new Error(desc || `请求失败（状态码 ${resCode}）`)
      ;(err as Error & { apiCode?: string }).apiCode = resCode
      throw err
    }

    return json.data as T
  } catch (err) {
    if (err instanceof JingxiangAuthError) throw err
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('净享服务器连接超时，请检查网络后重试。')
    }
    throw err instanceof Error ? err : new Error('净享请求失败，请稍后重试。')
  } finally {
    clearTimeout(timer)
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function pickList(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) {
    return data.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
  }
  const obj = asRecord(data)
  for (const key of ['list', 'rows', 'items', 'data', 'washers', 'houses', 'buildings', 'orders']) {
    const candidate = obj[key]
    if (Array.isArray(candidate)) {
      return candidate.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    }
  }
  return []
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  const parsed = Number(String(value ?? '').replace(/[^\d.-]/g, ''))
  return Number.isFinite(parsed) ? parsed : fallback
}

function pickString(obj: Record<string, unknown>, keys: string[], fallback = ''): string {
  for (const key of keys) {
    const val = obj[key]
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim()
    }
  }
  return fallback
}

export async function loginJingxiangWithCode(
  rawCode: string,
): Promise<{ sessionCode: string; user: JingxiangUserInfo }> {
  const sessionCode = sanitizeJingxiangCode(rawCode)
  if (!sessionCode) {
    throw new Error('请先输入或粘贴抓取到的净享 code。')
  }
  const user = await fetchJingxiangUserInfo(sessionCode)
  await saveJingxiangCredentials(sessionCode)
  return { sessionCode, user }
}

export async function fetchJingxiangUserInfo(sessionCode: string): Promise<JingxiangUserInfo> {
  const data = await postJingxiang<Record<string, unknown>>(
    'small_program/user/info',
    {},
    sessionCode,
  )
  const rec = asRecord(data)
  const nickname = pickString(rec, ['nickname', 'nick_name', 'username', 'name'], '净享用户')
  const mobile = pickString(rec, ['mobile', 'phone', 'tel'])
  const balance = toNumber(rec.balance ?? rec.money ?? rec.wallet ?? rec.account_balance, 0)
  const cardBalanceRaw = rec.card_balance ?? rec.campus_balance
  const cardBalance =
    cardBalanceRaw !== undefined && cardBalanceRaw !== null && cardBalanceRaw !== ''
      ? toNumber(cardBalanceRaw, 0)
      : undefined
  const schoolName = pickString(rec, ['school_name', 'school', 'campus_name'])
  return {
    nickname,
    mobile,
    balance,
    cardBalance,
    schoolName,
    raw: rec,
  }
}

export async function fetchJingxiangBuildings(sessionCode: string): Promise<JingxiangBuilding[]> {
  try {
    const data = await postJingxiang<unknown>('small_program/building/list', {}, sessionCode)
    return pickList(data).map((item, idx) => ({
      id: pickString(item, ['id', 'building_id', 'buildingId'], String(idx)),
      name: pickString(item, ['name', 'building_name', 'title'], `楼栋 ${idx + 1}`),
      raw: item,
    }))
  } catch (err) {
    if (err instanceof JingxiangAuthError) throw err
    return []
  }
}

export async function fetchJingxiangHouses(
  sessionCode: string,
  buildingId?: string,
): Promise<JingxiangHouse[]> {
  const params: Record<string, unknown> = {}
  if (buildingId) {
    params.building_id = buildingId
    params.building = buildingId
  }
  const data = await postJingxiang<unknown>('small_program/house/list', params, sessionCode)
  return pickList(data).map((item, idx) => ({
    id: pickString(item, ['id', 'house_id', 'houseId', 'room_id'], String(idx)),
    buildingId: pickString(item, ['building_id', 'buildingId'], buildingId ?? ''),
    name: pickString(item, ['name', 'house_name', 'room_name', 'title'], `洗衣房 ${idx + 1}`),
    raw: item,
  }))
}

function washerStatusText(status: number, isBle: boolean): string {
  if (isBle) return '蓝牙机 · 暂不支持'
  if (status === 0) return '空闲可用'
  if (status >= 1 && status <= 3) return '运行中'
  return '暂不可用'
}

export function normalizeWasher(item: Record<string, unknown>, fallbackNo = ''): JingxiangWasher {
  const washerNo = pickString(
    item,
    ['washer_no', 'washerNo', 'washer', 'device_no', 'no', 'id'],
    fallbackNo,
  )
  const blecode = pickString(item, ['blecode', 'ble_code', 'bleCode'])
  const isBle = Boolean(blecode)
  const status = toNumber(item.status ?? item.work_status ?? item.state, 0)
  const onlineVal = item.online ?? item.is_online
  const online =
    onlineVal === undefined || onlineVal === null
      ? status !== -1
      : onlineVal === true || onlineVal === 1 || onlineVal === '1'
  const remainRaw = item.remain_time ?? item.remainTime ?? item.surplus_time ?? item.left_time
  const remainMinutes =
    remainRaw !== undefined && remainRaw !== null && remainRaw !== ''
      ? Math.max(0, Math.round(toNumber(remainRaw, 0)))
      : undefined
  return {
    washerNo,
    id: pickString(item, ['id', 'washer_id'], washerNo),
    name: pickString(item, ['name', 'washer_name', 'title'], washerNo ? `洗衣机 ${washerNo}` : '洗衣机'),
    status,
    statusText: washerStatusText(status, isBle),
    blecode,
    isBle,
    online,
    remainMinutes,
    location: pickString(item, ['address', 'location', 'house_name', 'building_name']),
    raw: item,
  }
}

export async function fetchJingxiangWashers(
  sessionCode: string,
  params: { buildingId?: string; houseId?: string } = {},
): Promise<JingxiangWasher[]> {
  const body: Record<string, unknown> = {}
  if (params.buildingId) {
    body.building_id = params.buildingId
    body.building = params.buildingId
  }
  if (params.houseId) {
    body.house_id = params.houseId
    body.house = params.houseId
  }
  const data = await postJingxiang<unknown>('small_program/washer/list', body, sessionCode)
  return pickList(data).map((item) => normalizeWasher(item))
}

export async function fetchJingxiangWasherOnline(
  sessionCode: string,
  washerNo: string,
): Promise<JingxiangWasher> {
  const cleanNo = washerNo.trim()
  const data = await postJingxiang<Record<string, unknown>>(
    'small_program/washer/online',
    { washer_no: cleanNo, washer: cleanNo },
    sessionCode,
  )
  return normalizeWasher(asRecord(data), cleanNo)
}

export async function fetchJingxiangParameters(
  sessionCode: string,
  washerNo: string,
): Promise<JingxiangModeOption[]> {
  const cleanNo = washerNo.trim()
  const data = await postJingxiang<unknown>(
    'small_program/parameter/list',
    { washer_no: cleanNo, washer: cleanNo },
    sessionCode,
  )
  return pickList(data).map((item, idx) => ({
    mode: pickString(item, ['mode', 'id', 'mode_id', 'param_id', 'type'], String(idx + 1)),
    name: pickString(item, ['name', 'mode_name', 'title', 'desc'], `洗涤模式 ${idx + 1}`),
    price: toNumber(item.price ?? item.money ?? item.amount ?? item.fee, 0),
    duration: pickString(item, ['time', 'duration', 'work_time', 'minutes']),
    direction: pickString(item, ['direction'], '0'),
    raw: item,
  }))
}

export interface JingxiangPayPayload {
  washer: string
  mode: string
  direction?: string | number
  washingliquid?: string | number
  disinfectant?: string | number
  coupon?: string | number
  pay_way: 0 | 2
}

export async function payJingxiangBalance(
  sessionCode: string,
  payload: JingxiangPayPayload,
): Promise<Record<string, unknown>> {
  const data = await postJingxiang<Record<string, unknown>>(
    'small_program/balance/pay',
    {
      washer: payload.washer,
      mode: payload.mode,
      direction: payload.direction ?? 0,
      washingliquid: payload.washingliquid ?? 0,
      disinfectant: payload.disinfectant ?? 0,
      coupon: payload.coupon ?? 0,
      ble_program_version: 1,
      pay_way: payload.pay_way,
    },
    sessionCode,
  )
  return asRecord(data)
}

export async function fetchJingxiangOrders(
  sessionCode: string,
  page = 1,
): Promise<JingxiangOrder[]> {
  const data = await postJingxiang<unknown>(
    'small_program/order_wash/list',
    { page, limit: 20 },
    sessionCode,
  )
  return pickList(data).map((item, idx) => {
    const amountVal = item.price ?? item.money ?? item.amount ?? item.pay_money
    return {
      id: pickString(item, ['id', 'order_id', 'order_no'], String(idx)),
      washerNo: pickString(item, ['washer_no', 'washer', 'device_no']),
      washerName: pickString(item, ['washer_name', 'device_name', 'house_name'], '净享洗衣机'),
      modeName: pickString(item, ['mode_name', 'parameter_name', 'mode'], '标准洗'),
      amount:
        amountVal !== undefined && amountVal !== null && amountVal !== ''
          ? `¥${toNumber(amountVal, 0).toFixed(2)}`
          : '--',
      statusText: pickString(item, ['status_text', 'status_desc', 'state_name', 'status'], '已完成'),
      createdAt: pickString(item, ['create_time', 'created_at', 'add_time', 'pay_time', 'time']),
      raw: item,
    }
  })
}

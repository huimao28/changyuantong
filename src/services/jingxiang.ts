import * as SecureStore from 'expo-secure-store'

const BASE_URL = 'https://server.ricemiso.com/index.php/'
const CRED_KEY = 'cyt.jingxiang.cred.v1'

export interface JingxiangCredentials {
  code: string
  openId?: string
  mobile?: string
  loginMode: 'openid' | 'mobile'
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
  constructor(message = '登录已失效，请重新登录净享智能洗衣。') {
    super(message)
    this.name = 'JingxiangAuthError'
  }
}

export function generateRandomHex32(): string {
  const chars = '0123456789abcdef'
  let out = ''
  for (let i = 0; i < 32; i += 1) {
    out += chars[Math.floor(Math.random() * 16)]
  }
  return out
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
    if (!parsed.code?.trim()) return null
    return {
      code: parsed.code.trim(),
      openId: parsed.openId?.trim() || undefined,
      mobile: parsed.mobile?.trim() || undefined,
      loginMode: parsed.loginMode === 'mobile' ? 'mobile' : 'openid',
    }
  } catch {
    return null
  }
}

export async function saveJingxiangCredentials(creds: JingxiangCredentials): Promise<void> {
  await SecureStore.setItemAsync(
    CRED_KEY,
    JSON.stringify({
      code: creds.code.trim(),
      openId: creds.openId?.trim() || undefined,
      mobile: creds.mobile?.trim() || undefined,
      loginMode: creds.loginMode,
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

export async function postJingxiang<T = unknown>(
  path: string,
  params: Record<string, unknown> = {},
  sessionCode: string,
  options?: { clearOn401?: boolean },
): Promise<T> {
  const cleanPath = path.replace(/^\/+/, '')
  const url = `${BASE_URL}${cleanPath}`
  const body = { ...params, code: sessionCode }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/plain, */*',
        Cookie: `PHPSESSID=${sessionCode}`,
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
      throw new JingxiangAuthError(desc || '登录已失效，请重新登录净享智能洗衣。')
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

export async function initJingxiangAnonContext(): Promise<{
  anonCode: string
  csrfToken: string
}> {
  const anonCode = generateRandomHex32()
  const data = await postJingxiang<Record<string, unknown>>(
    'small_program/auth/context',
    {},
    anonCode,
    { clearOn401: false },
  )
  const csrfToken = pickString(asRecord(data), ['csrf_token', 'csrfToken'])
  if (!csrfToken) {
    throw new Error('未能获取到净享安全校验令牌（csrf_token），请重试。')
  }
  return { anonCode, csrfToken }
}

export async function sendJingxiangSms(params: {
  mobile: string
  anonCode: string
  csrfToken: string
}): Promise<string> {
  const requestId = generateRandomHex32()
  await postJingxiang(
    'small_program/auth/sendMobileCode',
    {
      mobile: params.mobile.trim(),
      request_id: requestId,
      csrf_token: params.csrfToken,
    },
    params.anonCode,
    { clearOn401: false },
  )
  return requestId
}

export async function loginJingxiangMobile(params: {
  mobile: string
  smsCode: string
  anonCode: string
  csrfToken: string
  openId?: string
}): Promise<{ sessionCode: string; user: JingxiangUserInfo }> {
  const data = await postJingxiang<Record<string, unknown>>(
    'small_program/auth/mobileLogin',
    {
      mobile: params.mobile.trim(),
      code: params.smsCode.trim(),
      csrf_token: params.csrfToken,
      wx_code: params.openId?.trim() || '',
    },
    params.anonCode,
    { clearOn401: false },
  )
  const rec = asRecord(data)
  const sessionCode = pickString(rec, ['session_id', 'sessionId', 'code', 'token'], params.anonCode)
  const user = await fetchJingxiangUserInfo(sessionCode)
  await saveJingxiangCredentials({
    code: sessionCode,
    openId: params.openId?.trim() || undefined,
    mobile: params.mobile.trim(),
    loginMode: 'mobile',
  })
  return { sessionCode, user }
}

export async function loginJingxiangWithOpenId(
  openId: string,
): Promise<{ sessionCode: string; user: JingxiangUserInfo }> {
  const sessionCode = openId.trim()
  if (!sessionCode) {
    throw new Error('请先输入或粘贴净享 openId / 会话码。')
  }
  const user = await fetchJingxiangUserInfo(sessionCode)
  await saveJingxiangCredentials({
    code: sessionCode,
    openId: sessionCode,
    loginMode: 'openid',
  })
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
    const apiCode = (err as Error & { apiCode?: string }).apiCode
    if (apiCode === '404') {
      return []
    }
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

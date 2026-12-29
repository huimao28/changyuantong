import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'

export const GUDONG_API_BASE = 'https://wxhttps.cootoo.com/wxappx_login2'
export const GUDONG_GATEWAY_PATH = '/link/overallSituationToPost'
export const GUDONG_LOGIN_PATH = '/wechat/loginByCode'
export const GUDONG_CHECK_PATH = '/wxapps/people/getPeopleCheck'
export const GUDONG_OPEN_LOCK_PATH = '/wxapps/order/openLock'
export const GUDONG_OPEN_ACCESS_PATH = '/wxapps/accessControl/openAccessControl'

const GUDONG_SECRET_KEY = 'cyt.gudong.secrets.v1'

export interface GudongSession {
  peopleId: string
  peopleName: string
  /** 仅保存于本机 SecureStore，不写入 AsyncStorage 也不输出日志 */
  password: string
  schoolId: string
  token: string
  peopleInternalId?: string
  updatedAt: number
}

export type GudongUnlockKind = 'lock' | 'access'

export interface GudongLockItem {
  id: string
  locationID: string
  peopleID: string
  name: string
  subtitle?: string
  kind: GudongUnlockKind
}

interface GudongApiEnvelope {
  success?: boolean
  code?: number | string
  errorCode?: number | string
  msg?: string
  message?: string
  token?: string
  data?: unknown
}

export async function loadGudongSession(): Promise<GudongSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(GUDONG_SECRET_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<GudongSession>
    if (
      typeof parsed.peopleId !== 'string' ||
      typeof parsed.peopleName !== 'string' ||
      typeof parsed.password !== 'string' ||
      typeof parsed.token !== 'string' ||
      !parsed.token
    ) {
      return null
    }
    return {
      peopleId: parsed.peopleId,
      peopleName: parsed.peopleName,
      password: parsed.password,
      schoolId: typeof parsed.schoolId === 'string' ? parsed.schoolId : '',
      token: parsed.token,
      peopleInternalId:
        typeof parsed.peopleInternalId === 'string' ? parsed.peopleInternalId : undefined,
      updatedAt: Number(parsed.updatedAt ?? Date.now()),
    }
  } catch {
    return null
  }
}

export async function saveGudongSession(session: GudongSession): Promise<void> {
  await SecureStore.setItemAsync(GUDONG_SECRET_KEY, JSON.stringify(session))
}

export async function clearGudongSession(): Promise<void> {
  await SecureStore.deleteItemAsync(GUDONG_SECRET_KEY).catch(() => undefined)
}

async function postJson(
  url: string,
  body: Record<string, unknown>,
  timeoutMs = 15000,
): Promise<GudongApiEnvelope> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
    })
    const text = await res.text()
    let parsed: GudongApiEnvelope
    try {
      parsed = JSON.parse(text) as GudongApiEnvelope
    } catch {
      throw new Error(`咕咚服务响应异常（HTTP ${res.status}）`)
    }
    if (!res.ok) {
      throw new Error(parsed.msg || parsed.message || `咕咚请求失败（HTTP ${res.status}）`)
    }
    return parsed
  } finally {
    clearTimeout(timer)
  }
}

function isAuthExpired(res: GudongApiEnvelope): boolean {
  const errCode = String(res.errorCode ?? res.code ?? '')
  const msg = String(res.msg ?? res.message ?? '')
  return errCode === '401' || /未登录|token|登录过期|失效/i.test(msg)
}

function pickString(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = obj[key]
    if (typeof val === 'string' && val.trim()) return val.trim()
    if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  }
  return ''
}

export async function loginGudong(params: {
  peopleId: string
  peopleName: string
  password: string
  schoolId: string
}): Promise<GudongSession> {
  const peopleId = params.peopleId.trim()
  const peopleName = params.peopleName.trim()
  const schoolId = params.schoolId.trim()
  const rawPassword = params.password
  if (!peopleId || !peopleName || !rawPassword) {
    throw new Error('请填写学号、姓名与咕咚登录密码')
  }

  const passwordMd5 = (
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.MD5, rawPassword)
  ).toLowerCase()

  const payload: Record<string, unknown> = {
    peopleId,
    peopleName,
    password: passwordMd5,
    schoolId,
    userType: 1,
    loginType: 2,
  }

  const res = await postJson(`${GUDONG_API_BASE}${GUDONG_LOGIN_PATH}`, payload)
  if (res.success === false) {
    throw new Error(res.msg || res.message || '咕咚登录失败，请核对学号、姓名、密码与学校 ID')
  }

  const dataObj =
    res.data && typeof res.data === 'object' && !Array.isArray(res.data)
      ? (res.data as Record<string, unknown>)
      : {}

  const token =
    (typeof res.data === 'string' ? res.data.trim() : '') ||
    pickString(dataObj, ['token', 'auth_token', 'authToken', 'accessToken', 'access_token']) ||
    (typeof res.token === 'string' ? res.token.trim() : '')

  if (!token) {
    throw new Error(res.msg || res.message || '登录成功但未返回 auth_token，请检查账号信息')
  }

  const peopleInternalId =
    pickString(dataObj, ['peopleID', 'peopleId', 'userId', 'id']) || peopleId

  const session: GudongSession = {
    peopleId,
    peopleName,
    password: rawPassword,
    schoolId,
    token,
    peopleInternalId,
    updatedAt: Date.now(),
  }
  await saveGudongSession(session)
  return session
}

async function callGateway(
  session: GudongSession,
  requestAddress: string,
  params: Record<string, unknown> = {},
  allowRetry = true,
): Promise<{ res: GudongApiEnvelope; session: GudongSession }> {
  const url = `${GUDONG_API_BASE}${GUDONG_GATEWAY_PATH}?auth_token=${encodeURIComponent(session.token)}`
  const res = await postJson(url, {
    requestAddress,
    ...params,
  })

  if (res.success === false && isAuthExpired(res) && allowRetry && session.password) {
    const refreshed = await loginGudong({
      peopleId: session.peopleId,
      peopleName: session.peopleName,
      password: session.password,
      schoolId: session.schoolId,
    })
    return callGateway(refreshed, requestAddress, params, false)
  }

  if (res.success === false) {
    throw new Error(res.msg || res.message || '咕咚接口返回失败')
  }
  return { res, session }
}

function collectCandidateRecords(
  node: unknown,
  out: { record: Record<string, unknown>; hintKind?: GudongUnlockKind }[],
  hintKind?: GudongUnlockKind,
  depth = 0,
): void {
  if (!node || depth > 5) return
  if (Array.isArray(node)) {
    for (const item of node) collectCandidateRecords(item, out, hintKind, depth + 1)
    return
  }
  if (typeof node !== 'object') return
  const obj = node as Record<string, unknown>

  const hasLoc = Boolean(
    pickString(obj, [
      'locationID',
      'locationId',
      'location_id',
      'lockLocationId',
      'accessControlId',
      'roomId',
    ]),
  )
  if (hasLoc) {
    out.push({ record: obj, hintKind })
  }

  for (const [k, v] of Object.entries(obj)) {
    if (!v || typeof v !== 'object') continue
    const lower = k.toLowerCase()
    const nextHint: GudongUnlockKind | undefined =
      lower.includes('access') || lower.includes('gate') || lower.includes('door')
        ? 'access'
        : lower.includes('room') || lower.includes('lock') || lower.includes('dorm')
          ? 'lock'
          : hintKind
    collectCandidateRecords(v, out, nextHint, depth + 1)
  }
}

export async function fetchGudongLocks(
  session: GudongSession,
): Promise<{ locks: GudongLockItem[]; session: GudongSession }> {
  const { res, session: nextSession } = await callGateway(session, GUDONG_CHECK_PATH, {
    peopleId: session.peopleId,
    peopleID: session.peopleInternalId || session.peopleId,
  })

  const rawCandidates: { record: Record<string, unknown>; hintKind?: GudongUnlockKind }[] = []
  collectCandidateRecords(res.data, rawCandidates)

  const seen = new Set<string>()
  const locks: GudongLockItem[] = []

  for (const { record, hintKind } of rawCandidates) {
    const locationID = pickString(record, [
      'locationID',
      'locationId',
      'location_id',
      'lockLocationId',
      'accessControlId',
      'roomId',
    ])
    if (!locationID) continue

    const peopleID =
      pickString(record, ['peopleID', 'peopleId', 'people_id']) ||
      nextSession.peopleInternalId ||
      nextSession.peopleId

    const building = pickString(record, [
      'buildingName',
      'buildName',
      'areaName',
      'floorName',
    ])
    const roomName = pickString(record, [
      'locationName',
      'roomName',
      'lockName',
      'accessControlName',
      'doorName',
      'name',
      'roomNo',
    ])
    const name = roomName || (building ? `${building} 门锁` : `门锁 #${locationID}`)
    const kindHintText = `${name} ${pickString(record, ['typeName', 'deviceType', 'lockType', 'type'])}`
    const isAccess =
      hintKind === 'access' ||
      /门禁|大门|单元门|楼栋门|闸机|通道/.test(kindHintText)
    const kind: GudongUnlockKind = isAccess ? 'access' : 'lock'

    const dedupeKey = `${kind}:${locationID}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    const subtitleParts = [
      building && !name.includes(building) ? building : '',
      kind === 'access' ? '公共门禁' : '宿舍门锁',
      `ID ${locationID}`,
    ].filter(Boolean)

    locks.push({
      id: dedupeKey,
      locationID,
      peopleID,
      name,
      subtitle: subtitleParts.join(' · '),
      kind,
    })
  }

  return { locks, session: nextSession }
}

export async function openGudongDoor(
  session: GudongSession,
  lock: Pick<GudongLockItem, 'locationID' | 'peopleID' | 'kind'>,
): Promise<{ message: string; session: GudongSession }> {
  const isAccess = lock.kind === 'access'
  const requestAddress = isAccess ? GUDONG_OPEN_ACCESS_PATH : GUDONG_OPEN_LOCK_PATH
  const payload: Record<string, unknown> = isAccess
    ? {
        locationID: lock.locationID,
        peopleID: lock.peopleID || session.peopleInternalId || session.peopleId,
      }
    : {
        locationID: lock.locationID,
      }

  const { res, session: nextSession } = await callGateway(session, requestAddress, payload)
  return {
    message: res.msg || res.message || (isAccess ? '门禁开门指令已发送' : '宿舍门锁开锁指令已发送'),
    session: nextSession,
  }
}

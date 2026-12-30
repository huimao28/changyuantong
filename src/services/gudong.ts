import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'

export const GUDONG_API_BASE = 'https://wxhttps.cootoo.com/wxappx_login2'
export const GUDONG_GATEWAY_PATH = '/link/overallSituationToPost'
export const GUDONG_LOGIN_PATH = '/wechat/loginByCode'
export const GUDONG_CHECK_PATH = '/wxapps/people/getPeopleCheck'
export const GUDONG_AUTH_PATH = '/wxapps/people/getPeopleAuthorization'
export const GUDONG_OPEN_LOCK_PATH = '/wxapps/order/openLock'
export const GUDONG_OPEN_ACCESS_PATH = '/wxapps/accessControl/openAccessControl'
export const GUDONG_QR_CODE_DATA_PATH = '/people/getQrCodeData'
export const GUDONG_QR_CODE_LOCK_PATH = '/wxapps/order/qrCodeLock'
export const GUDONG_BLE_MAC_PATH = '/wxapps/lock/getBluetoothMac'
export const GUDONG_LOCK_LOG_PATH = '/wxapps/locklog/updateLockLog'
export const GUDONG_ORDER_HANDLE_PATH = '/wxapps/returnOrder/orderHandle'
export const GUDONG_SCHOOLS_PATH = '/school/getSchools'

export const GUDONG_DEFAULT_SCHOOL_ID = '13039'
export const GUDONG_DEFAULT_SCHOOL_NAME = '常德学院'

const GUDONG_SECRET_KEY = 'cyt.gudong.secrets.v1'

export interface GudongSession {
  peopleId: string
  peopleName: string
  /** 仅保存于本机 SecureStore，不写入 AsyncStorage 也不输出日志 */
  password: string
  /** 微信用户在咕咚小程序下的固定 openId，拿到一次仅存本机 SecureStore */
  openId: string
  schoolId: string
  token: string
  peopleInternalId?: string
  updatedAt: number
}

export type GudongUnlockKind = 'lock' | 'access'

export interface GudongLockItem {
  id: string
  locationID: string
  lockMacID?: string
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
      openId: typeof parsed.openId === 'string' ? parsed.openId : '',
      schoolId:
        typeof parsed.schoolId === 'string' && parsed.schoolId.trim()
          ? parsed.schoolId.trim()
          : GUDONG_DEFAULT_SCHOOL_ID,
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
  openId: string
  schoolId?: string
}): Promise<GudongSession> {
  const peopleId = params.peopleId.trim()
  const peopleName = params.peopleName.trim()
  const openId = params.openId.trim()
  const schoolId = (params.schoolId ?? '').trim() || GUDONG_DEFAULT_SCHOOL_ID
  const rawPassword = params.password
  if (!peopleId || !peopleName || !rawPassword || !openId) {
    throw new Error('请完整填写学号、姓名、密码与 openId')
  }

  const passwordMd5 = (
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.MD5, rawPassword)
  ).toLowerCase()

  const payload: Record<string, unknown> = {
    peopleId,
    peopleName,
    password: passwordMd5,
    openId,
    schoolId,
    userType: 1,
    loginType: 2,
  }

  const res = await postJson(`${GUDONG_API_BASE}${GUDONG_LOGIN_PATH}`, payload)
  if (res.success === false) {
    throw new Error(res.msg || res.message || '咕咚登录失败，请核对学号、姓名、密码与 openId')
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
    openId,
    schoolId,
    token,
    peopleInternalId,
    updatedAt: Date.now(),
  }
  await saveGudongSession(session)
  return session
}

async function postForm(
  url: string,
  fields: Record<string, unknown>,
  timeoutMs = 15000,
): Promise<GudongApiEnvelope> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const searchParams = new URLSearchParams()
    for (const [k, v] of Object.entries(fields)) {
      if (v === undefined || v === null) continue
      searchParams.append(k, typeof v === 'string' ? v : String(v))
    }
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: searchParams.toString(),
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

async function callGateway(
  session: GudongSession,
  requestAddress: string,
  params: Record<string, unknown> = {},
  allowRetry = true,
): Promise<{ res: GudongApiEnvelope; session: GudongSession }> {
  const url = `${GUDONG_API_BASE}${GUDONG_GATEWAY_PATH}?auth_token=${encodeURIComponent(session.token)}`
  const res = await postForm(url, {
    requestAddress,
    ...params,
  })

  if (
    res.success === false &&
    isAuthExpired(res) &&
    allowRetry &&
    session.password &&
    session.openId
  ) {
    const refreshed = await loginGudong({
      peopleId: session.peopleId,
      peopleName: session.peopleName,
      password: session.password,
      openId: session.openId,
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
  const rawCandidates: { record: Record<string, unknown>; hintKind?: GudongUnlockKind }[] = []
  let activeSession = session
  let checkErr: unknown = null

  try {
    const checkRes = await callGateway(activeSession, GUDONG_CHECK_PATH)
    activeSession = checkRes.session
    collectCandidateRecords(checkRes.res.data, rawCandidates)
  } catch (e) {
    checkErr = e
  }

  try {
    const authRes = await callGateway(activeSession, GUDONG_AUTH_PATH)
    activeSession = authRes.session
    const authData = authRes.res.data
    if (
      authData &&
      typeof authData === 'object' &&
      !Array.isArray(authData) &&
      Array.isArray((authData as Record<string, unknown>).accessControlList)
    ) {
      collectCandidateRecords(
        (authData as Record<string, unknown>).accessControlList,
        rawCandidates,
        'access',
      )
    }
    collectCandidateRecords(authData, rawCandidates, 'access')
  } catch (e) {
    if (checkErr) throw checkErr
    if (rawCandidates.length === 0) throw e
  }

  const nextSession = activeSession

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

    const lockMacID = pickString(record, [
      'lockMacID',
      'lockMacId',
      'lock_mac_id',
      'macID',
      'macId',
      'lockMac',
      'lockId',
      'deviceId',
    ]) || undefined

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
      lockMacID ? '支持蓝牙' : '',
      `ID ${locationID}`,
    ].filter(Boolean)

    locks.push({
      id: dedupeKey,
      locationID,
      lockMacID,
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

async function getJson(url: string, timeoutMs = 15000): Promise<GudongApiEnvelope> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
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

/** 获取动态门禁二维码（不缓存，每次实时拉取） */
export async function fetchGudongQrCode(
  session: GudongSession,
  allowRetry = true,
): Promise<{ qrData: string; session: GudongSession }> {
  const url = `${GUDONG_API_BASE}${GUDONG_QR_CODE_DATA_PATH}?auth_token=${encodeURIComponent(session.token)}`
  const res = await getJson(url)
  if (
    res.success === false &&
    isAuthExpired(res) &&
    allowRetry &&
    session.password &&
    session.openId
  ) {
    const refreshed = await loginGudong({
      peopleId: session.peopleId,
      peopleName: session.peopleName,
      password: session.password,
      openId: session.openId,
      schoolId: session.schoolId,
    })
    return fetchGudongQrCode(refreshed, false)
  }
  if (res.success === false) {
    throw new Error(res.msg || res.message || '获取动态门禁二维码失败')
  }
  const qrData =
    typeof res.data === 'string'
      ? res.data.trim()
      : res.data != null
        ? JSON.stringify(res.data)
        : ''
  if (!qrData) {
    throw new Error(res.msg || res.message || '未返回门禁二维码内容')
  }
  return { qrData, session }
}

/** 扫码开门：将扫码内容整包转发到 /wxapps/order/qrCodeLock */
export async function unlockGudongByQrScan(
  session: GudongSession,
  rawScanned: string,
): Promise<{ message: string; session: GudongSession }> {
  const trimmed = rawScanned.trim()
  if (!trimmed) throw new Error('未识别到有效的门锁二维码内容')
  let qrCodeParam: string
  try {
    qrCodeParam = JSON.stringify(JSON.parse(trimmed))
  } catch {
    qrCodeParam = JSON.stringify(trimmed)
  }
  const { res, session: nextSession } = await callGateway(session, GUDONG_QR_CODE_LOCK_PATH, {
    qrCode: qrCodeParam,
  })
  return {
    message: res.msg || res.message || '扫码开门指令已发送',
    session: nextSession,
  }
}

export interface GudongBleCommand {
  bluetoothMac: string
  orderKey: string[]
}

/** 获取蓝牙门锁广播名与十六进制开锁指令 */
export async function fetchGudongBleCommand(
  session: GudongSession,
  params: { lockMacID: string; locationID: string },
): Promise<{ command: GudongBleCommand; session: GudongSession }> {
  const { res, session: nextSession } = await callGateway(session, GUDONG_BLE_MAC_PATH, {
    lockMacID: params.lockMacID,
    locationID: params.locationID,
  })
  const dataObj =
    res.data && typeof res.data === 'object' && !Array.isArray(res.data)
      ? (res.data as Record<string, unknown>)
      : {}
  const bluetoothMac = pickString(dataObj, [
    'bluetoothMac',
    'bluetoothName',
    'macName',
    'bleName',
    'mac',
  ])
  const rawOrder = dataObj.orderKey ?? dataObj.orderKeys ?? dataObj.order
  const orderKey: string[] = Array.isArray(rawOrder)
    ? rawOrder.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : typeof rawOrder === 'string' && rawOrder.trim().length > 0
      ? [rawOrder.trim()]
      : []

  if (!bluetoothMac || orderKey.length === 0) {
    throw new Error(res.msg || res.message || '未获取到蓝牙门锁广播名或开锁指令')
  }
  return {
    command: { bluetoothMac, orderKey },
    session: nextSession,
  }
}

/** 蓝牙开锁回执上报：updateLockLog（成功 19 / 失败 20）+ orderHandle 回传十六进制回执 */
export async function reportGudongBleResult(
  session: GudongSession,
  params: {
    locationID: string
    lockMacID: string
    peopleID: string
    success: boolean
    receiptHex: string
  },
): Promise<GudongSession> {
  let active = session
  const logCode = params.success ? 19 : 20
  try {
    const logRes = await callGateway(active, GUDONG_LOCK_LOG_PATH, {
      locationID: params.locationID,
      lockMacID: params.lockMacID,
      peopleID: params.peopleID || active.peopleInternalId || active.peopleId,
      openStatus: logCode,
      status: logCode,
      state: logCode,
      logType: logCode,
    })
    active = logRes.session
  } catch {
    /* 日志上报失败不阻断回执回传 */
  }
  if (params.receiptHex) {
    try {
      const handleRes = await callGateway(active, GUDONG_ORDER_HANDLE_PATH, {
        locationID: params.locationID,
        lockMacID: params.lockMacID,
        returnOrder: params.receiptHex,
        order: params.receiptHex,
      })
      active = handleRes.session
    } catch {
      /* 忽略回执上报网络波动 */
    }
  }
  return active
}

export interface GudongSchoolItem {
  schoolId: string
  schoolName: string
}

/** 免 token 拉取咕咚支持的学校列表（GET /school/getSchools） */
export async function fetchGudongSchools(): Promise<GudongSchoolItem[]> {
  const res = await getJson(`${GUDONG_API_BASE}${GUDONG_SCHOOLS_PATH}`)
  if (res.success === false) {
    throw new Error(res.msg || res.message || '获取学校列表失败')
  }
  const rows = Array.isArray(res.data) ? res.data : []
  const list: GudongSchoolItem[] = []
  const seen = new Set<string>()
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue
    const obj = raw as Record<string, unknown>
    const id = pickString(obj, ['schoolId', 'schoolID', 'id'])
    const name = pickString(obj, ['schoolName', 'name'])
    if (!id || !name || seen.has(id)) continue
    seen.add(id)
    list.push({ schoolId: id, schoolName: name })
  }
  if (!list.length) {
    return [{ schoolId: GUDONG_DEFAULT_SCHOOL_ID, schoolName: GUDONG_DEFAULT_SCHOOL_NAME }]
  }
  return list
}

/**
 * 咕咚下发临时密码接口（实验性 · 待实测）：
 * 复用已验证的 form-urlencoded 统一网关 /link/overallSituationToPost?auth_token=...；
 * 由于仓库中尚未留存该子接口的实机抓包记录，默认路径与部分可选字段标注为待实测，
 * 调用方可通过 requestAddressOverride 调整并在界面查看服务端原始提示。
 */
export const GUDONG_TEMP_PASSWORD_DEFAULT_PATH = '/wxapps/order/sendTempPassword'

export interface GudongTempPasswordResult {
  /** 服务端返回或用户下发的临时密码 */
  password: string
  message: string
  rawPreview: string
  session: GudongSession
}

function formatDateTimeForGudong(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export async function issueGudongTempPassword(
  session: GudongSession,
  params: {
    locationID: string
    lockMacID?: string
    peopleID?: string
    /** 可选 6 位数字临时密码；留空时由服务端按默认策略生成（待实测） */
    password?: string
    /** 有效时长（分钟），默认 120 分钟 */
    validMinutes?: number
    /** 可选自定义网关 requestAddress（用于实测核对真实路径） */
    requestAddressOverride?: string
  },
): Promise<GudongTempPasswordResult> {
  const requestAddress =
    params.requestAddressOverride?.trim() || GUDONG_TEMP_PASSWORD_DEFAULT_PATH
  const now = new Date()
  const minutes = Math.max(10, Math.min(72 * 60, params.validMinutes ?? 120))
  const end = new Date(now.getTime() + minutes * 60 * 1000)

  const payload: Record<string, unknown> = {
    locationID: params.locationID,
    peopleID: params.peopleID || session.peopleInternalId || session.peopleId,
    startTime: formatDateTimeForGudong(now),
    endTime: formatDateTimeForGudong(end),
  }
  if (params.lockMacID) {
    payload.lockMacID = params.lockMacID
  }
  const cleanPwd = (params.password ?? '').replace(/\D/g, '').slice(0, 8)
  if (cleanPwd) {
    payload.password = cleanPwd
  }

  const { res, session: nextSession } = await callGateway(session, requestAddress, payload)
  const dataObj =
    res.data && typeof res.data === 'object' && !Array.isArray(res.data)
      ? (res.data as Record<string, unknown>)
      : {}

  const returnedPwd =
    (typeof res.data === 'string' && /^\d{4,10}$/.test(res.data.trim()) ? res.data.trim() : '') ||
    pickString(dataObj, ['password', 'tempPassword', 'temporaryPassword', 'pwd', 'openPwd']) ||
    cleanPwd

  let rawPreview = ''
  try {
    rawPreview = JSON.stringify(res.data ?? { msg: res.msg ?? res.message ?? '' })
  } catch {
    rawPreview = ''
  }

  return {
    password: returnedPwd,
    message: res.msg || res.message || '临时密码下发请求已提交（待实机验证门锁生效）',
    rawPreview,
    session: nextSession,
  }
}




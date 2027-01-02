import * as SecureStore from 'expo-secure-store'
import { fetch as expoFetch } from 'expo/fetch'
import { extractSetCookies, mergeSetCookies } from './cookieFetch'

// 易校园（云马）宿舍热水原生接入。
// 登录链（Familiar 抓包实测）：
//   POST compus/common/token/get {} -> 登录前 token
//   POST compus/common/security/token -> 一次性 securityToken
//   POST compus/compus/user/sendLoginVerificationCode -> 发短信（用户在 App 内点才发）
//   POST compus/login/doLoginByVerificationCode -> 登录后新 token + ymId
//   POST compus/compus/user/getAuthToken -> ymAuthToken
//   GET  auth/authoriz/getCodeV2 -> 302 callback 带 code
//   POST application/app/login/getUser4Authorize -> Set-Cookie shiroJID
// 热水接口在 application.xiaofubao.com，form 表单 + Cookie shiroJID。

const COMPUS = 'https://compus.xiaofubao.com'
const AUTH = 'https://auth.xiaofubao.com'
const APPLICATION = 'https://application.xiaofubao.com'

const SCHOOL_CODE = '2408191000'
const PLATFORM = 'YUNMA_APP'
const APP_VERSION = '740'
const APP_ALL_VERSION = '7.9.7'
const YM_APP_ID = '1810181825222034'
const SESSION_KEY = 'cyt.yixiaoyuan.session.v1'

export interface YixiaoyuanIdentity {
  ymId: string
  deviceId: string
  clientId: string
}

export interface YixiaoyuanPendingLogin extends YixiaoyuanIdentity {
  phone: string
  token: string
}

export interface YixiaoyuanSession extends YixiaoyuanIdentity {
  phone: string
  token: string
  shiroJID: string
  userName: string
  schoolName: string
  savedAt: number
}

export interface YixiaoyuanWaterInfo {
  deviceNum: string
  deviceName: string
  preSetAmount: string
  cardMoney: string
}

export interface YixiaoyuanRecord {
  deviceNum: string
  deviceName: string
  useTime: string
  orderCode: string
  useMoney: string
  tradeNo: string
  waterTakeCount: string
  timeTakeCount: string
}

export class YixiaoyuanAuthError extends Error {
  constructor(message = '易校园登录已过期，请重新登录。') {
    super(message)
    this.name = 'YixiaoyuanAuthError'
  }
}

function randomDigits(length: number): string {
  let out = String(1 + Math.floor(Math.random() * 9))
  while (out.length < length) out += String(Math.floor(Math.random() * 10))
  return out
}

function randomHex(length: number): string {
  const chars = '0123456789abcdef'
  let out = ''
  while (out.length < length) out += chars[Math.floor(Math.random() * 16)]
  return out
}

function randomClientId(): string {
  const chars = '0123456789abcdefghijklmnopqrstuvwxyz'
  let out = ''
  while (out.length < 16) out += chars[Math.floor(Math.random() * chars.length)]
  return out
}

export function createYixiaoyuanIdentity(): YixiaoyuanIdentity {
  return {
    ymId: randomDigits(19),
    deviceId: `ym-${randomHex(32)}`,
    clientId: randomClientId(),
  }
}

interface Envelope {
  statusCode?: number | string
  message?: string
  success?: boolean
  data?: unknown
  rows?: unknown
  total?: number | string
  /** 原始响应文本：19 位账号 id 超过 JS 安全整数，必须从原文按字符串提取。 */
  rawText?: string
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function pickStr(obj: Record<string, unknown>, keys: string[], fallback = ''): string {
  for (const key of keys) {
    const value = obj[key]
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return String(value).trim()
    }
  }
  return fallback
}

async function readEnvelope(res: Awaited<ReturnType<typeof expoFetch>>): Promise<Envelope> {
  const text = await res.text()
  try {
    const env = JSON.parse(text) as Envelope
    env.rawText = text
    return env
  } catch {
    throw new Error(`易校园接口返回异常（HTTP ${res.status}）`)
  }
}

/**
 * 从原始 JSON 文本里按字符串精确提取长数字 id。
 * ymId 是 19 位账号 id，JSON.parse 成 number 会丢精度（超过 2^53），
 * 拿丢精度的值去换授权会被服务端判「鉴权失败」。
 */
function extractLongId(rawText: string | undefined, keys: string[]): string {
  if (!rawText) return ''
  // 优先在 data 对象里找，避免误取外层同名字段。
  const dataStart = rawText.search(/"data"\s*:\s*\{/)
  const scopes = dataStart >= 0 ? [rawText.slice(dataStart), rawText] : [rawText]
  for (const scope of scopes) {
    for (const key of keys) {
      const match = scope.match(new RegExp(`"${key}"\\s*:\\s*"?(\\d{10,})"?`))
      if (match) return match[1]
    }
  }
  return ''
}

function assertOk(env: Envelope, fallback: string, step = ''): void {
  const code = Number(env.statusCode ?? (env.success ? 0 : -1))
  if (code === 0 || env.success) return
  const message = String(env.message ?? '').trim()
  const tagged = step && message ? `${step}：${message}` : message
  if (/登录已过期|重新登录|未登录|会话/.test(message)) {
    throw new YixiaoyuanAuthError(tagged || message)
  }
  throw new Error(tagged || fallback)
}

async function postJson(url: string, body: Record<string, unknown>): Promise<Envelope> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20000)
  try {
    const res = await expoFetch(url, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        Accept: 'application/json, text/plain, */*',
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    return await readEnvelope(res)
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('易校园服务器连接超时，请检查网络后重试。')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

async function postForm(
  path: string,
  fields: Record<string, string | number>,
  shiroJID?: string,
): Promise<{ env: Envelope; shiroJID: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20000)
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json, text/plain, */*',
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
    }
    if (shiroJID) headers.Cookie = `shiroJID=${shiroJID}`
    const res = await expoFetch(`${APPLICATION}${path}`, {
      method: 'POST',
      credentials: 'omit',
      headers,
      body: new URLSearchParams(
        Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, String(v)])),
      ).toString(),
      signal: controller.signal,
    })
    const jar = mergeSetCookies(
      shiroJID ? { shiroJID } : {},
      extractSetCookies(res),
    )
    const env = await readEnvelope(res)
    return { env, shiroJID: jar.shiroJID ?? shiroJID ?? '' }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('易校园服务器连接超时，请检查网络后重试。')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

export async function readYixiaoyuanSession(): Promise<YixiaoyuanSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<YixiaoyuanSession>
    if (!parsed.phone || !parsed.token || !parsed.shiroJID || !parsed.ymId) return null
    return {
      phone: String(parsed.phone),
      token: String(parsed.token),
      shiroJID: String(parsed.shiroJID),
      ymId: String(parsed.ymId),
      deviceId: String(parsed.deviceId ?? ''),
      clientId: String(parsed.clientId ?? ''),
      userName: String(parsed.userName ?? ''),
      schoolName: String(parsed.schoolName ?? ''),
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    }
  } catch {
    return null
  }
}

async function saveYixiaoyuanSession(session: YixiaoyuanSession): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session))
}

export async function clearYixiaoyuanSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => undefined)
}

/** 用户在 App 内点「获取验证码」时才调用，会真的发一条短信。 */
export async function sendYixiaoyuanLoginCode(
  rawPhone: string,
): Promise<YixiaoyuanPendingLogin> {
  const phone = rawPhone.replace(/\D/g, '')
  if (!/^1\d{10}$/.test(phone)) {
    throw new Error('请输入 11 位手机号。')
  }
  const identity = createYixiaoyuanIdentity()

  const tokenEnv = await postJson(`${COMPUS}/common/token/get`, {})
  assertOk(tokenEnv, '获取易校园令牌失败，请稍后重试。')
  const token = typeof tokenEnv.data === 'string' ? tokenEnv.data.trim() : ''
  if (!token) throw new Error('获取易校园令牌失败，请稍后重试。')

  const securityEnv = await postJson(`${COMPUS}/common/security/token`, {
    appVersion: APP_VERSION,
    sceneCode: 'app_user_login',
    nt: Date.now(),
    ymId: identity.ymId,
    deviceId: identity.deviceId,
    platform: PLATFORM,
    schoolCode: SCHOOL_CODE,
    token,
  })
  assertOk(securityEnv, '获取易校园安全令牌失败，请稍后重试。')
  const securityToken = pickStr(asRecord(securityEnv.data), ['securityToken'])
  if (!securityToken) throw new Error('获取易校园安全令牌失败，请稍后重试。')

  const sendEnv = await postJson(`${COMPUS}/compus/user/sendLoginVerificationCode`, {
    securityToken,
    appVersion: APP_VERSION,
    mobilePhone: phone,
    nt: Date.now(),
    ymId: identity.ymId,
    sendCount: 0,
    deviceId: identity.deviceId,
    platform: PLATFORM,
    schoolCode: SCHOOL_CODE,
    token,
  })
  assertOk(sendEnv, '验证码发送失败，请稍后重试。')

  return { ...identity, phone, token }
}

async function exchangeShiroSession(
  identity: YixiaoyuanIdentity,
  token: string,
  ymIdCandidates: string[] = [],
): Promise<{ shiroJID: string; userName: string; schoolName: string; ymId: string }> {
  // ymId 候选依次重试：精确提取的账号 id 优先，鉴权失败再换下一个。
  const candidates = [...new Set([identity.ymId, ...ymIdCandidates].filter(Boolean))]
  if (candidates.length === 0) candidates.push('')
  let ymAuthToken = ''
  let ymId = candidates[0]
  let lastError: Error | null = null
  for (const candidate of candidates) {
    const authEnv = await postJson(`${COMPUS}/compus/user/getAuthToken`, {
      appVersion: APP_VERSION,
      appAllVersion: APP_ALL_VERSION,
      nt: Date.now(),
      ymId: candidate,
      linkUserId: candidate,
      deviceId: identity.deviceId,
      clientId: identity.clientId,
      platform: PLATFORM,
      schoolCode: SCHOOL_CODE,
      token,
    })
    try {
      assertOk(authEnv, '换取易校园授权失败，请重新登录。', '换授权')
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('换取易校园授权失败。')
      if (!/鉴权失败/.test(lastError.message)) throw lastError
      continue
    }
    ymAuthToken =
      typeof authEnv.data === 'string'
        ? authEnv.data.trim()
        : pickStr(asRecord(authEnv.data), ['ymAuthToken', 'authToken', 'token'])
    if (ymAuthToken) {
      ymId = candidate
      break
    }
    lastError = new Error('换授权：未返回授权令牌，请重新登录。')
  }
  if (!ymAuthToken) {
    throw lastError ?? new Error('换取易校园授权失败，请重新登录。')
  }

  const callbackUrl =
    `${APPLICATION}/#/water/ruixin/orderList?unionid=${ymId}` +
    `&schoolCode=${SCHOOL_CODE}`
  const query = new URLSearchParams({
    bindSkip: '1',
    authType: '2',
    ymAppId: YM_APP_ID,
    callbackUrl,
    unionid: ymId,
    schoolCode: SCHOOL_CODE,
    ymAuthToken,
  })
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20000)
  let code = ''
  try {
    const url = `${AUTH}/authoriz/getCodeV2?${query.toString()}`
    const extractCode = (raw: string) =>
      raw.match(/[?&#]code=([0-9a-fA-F]{16,})/)?.[1] ??
      raw.match(/"code"\s*:\s*"([0-9a-fA-F]{16,})"/)?.[1] ??
      ''
    // 先手动跟重定向，直接读 302 的 Location 拿 code，避免跟到 SPA 后丢 code。
    try {
      const manual = await expoFetch(url, {
        method: 'GET',
        credentials: 'omit',
        redirect: 'manual',
        headers: { Accept: 'application/json, text/plain, */*' },
        signal: controller.signal,
      })
      const location =
        manual.headers?.get?.('location') ??
        manual.headers?.get?.('Location') ??
        ''
      code =
        extractCode(location) ||
        extractCode(String((manual as { url?: string }).url ?? '')) ||
        extractCode(await manual.text().catch(() => ''))
    } catch {
      code = ''
    }
    if (!code) {
      const res = await expoFetch(url, {
        method: 'GET',
        credentials: 'omit',
        headers: { Accept: 'application/json, text/plain, */*' },
        signal: controller.signal,
      })
      const finalUrl = String((res as { url?: string }).url ?? '')
      const text = await res.text().catch(() => '')
      code = extractCode(finalUrl) || extractCode(text)
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('易校园服务器连接超时，请检查网络后重试。')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
  if (!code) throw new Error('换会话：未拿到授权 code，请重新登录。')

  const { env, shiroJID } = await postForm('/app/login/getUser4Authorize', {
    code,
    authType: 2,
  })
  assertOk(env, '换取易校园会话失败，请重新登录。', '换会话')
  if (!shiroJID) {
    throw new Error('易校园未下发会话票，请重新登录。')
  }
  const data = asRecord(env.data)
  return {
    shiroJID,
    ymId,
    userName: pickStr(data, ['userName', 'nickName']),
    schoolName: pickStr(data, ['schoolName']),
  }
}

export async function loginYixiaoyuanWithCode(
  pending: YixiaoyuanPendingLogin,
  rawCode: string,
): Promise<YixiaoyuanSession> {
  const verificationCode = rawCode.replace(/\D/g, '')
  if (!verificationCode) throw new Error('请输入短信验证码。')

  // ymId 是账号 id（登录响应 data.id），不是可随机生成的设备标识：
  // 发码时随机 ymId 能过，但登录带随机 ymId 会被服务端判「鉴权失败」。
  // 新设备登录先传空 ymId 让服务端按手机号认账号；若仍鉴权失败，
  // 再依次用发码时的 ymId、换一张新 token 重试（验证码不因鉴权失败作废）。
  const loginBody = (ymId: string, token: string) => ({
    mobilePhone: pending.phone,
    verificationCode,
    schoolCode: SCHOOL_CODE,
    token,
    ymId,
    deviceId: pending.deviceId,
    platform: PLATFORM,
    appVersion: APP_VERSION,
    appAllVersion: APP_ALL_VERSION,
    appPlatform: 'Android',
    osType: 'Android',
    osVersion: '15',
    mobileType: 'V2203A',
    brand: 'vivo',
    clientId: pending.clientId,
    nt: Date.now(),
    linkUserId: ymId,
    invitationCode: '',
  })
  const attempts: { ymId: string; token: string }[] = [
    { ymId: '', token: pending.token },
    { ymId: pending.ymId, token: pending.token },
  ]
  let loginEnv: Envelope | null = null
  let lastError: Error | null = null
  for (let i = 0; i < attempts.length; i += 1) {
    const env = await postJson(
      `${COMPUS}/login/doLoginByVerificationCode`,
      loginBody(attempts[i].ymId, attempts[i].token),
    )
    try {
      assertOk(env, '易校园登录失败，请核对验证码后重试。', '登录')
      loginEnv = env
      break
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('易校园登录失败。')
      if (!/鉴权失败/.test(lastError.message)) throw lastError
      if (i === attempts.length - 1) {
        // 最后一试：换一张新 token 再用空 ymId 登录。
        const tokenEnv = await postJson(`${COMPUS}/common/token/get`, {})
        const fresh = typeof tokenEnv.data === 'string' ? tokenEnv.data.trim() : ''
        if (fresh) {
          const retryEnv = await postJson(
            `${COMPUS}/login/doLoginByVerificationCode`,
            loginBody('', fresh),
          )
          assertOk(retryEnv, '易校园登录失败，请核对验证码后重试。', '登录')
          loginEnv = retryEnv
        }
      }
    }
  }
  if (!loginEnv) throw lastError ?? new Error('易校园登录失败，请重试。')
  const data = asRecord(loginEnv.data)
  const token = pickStr(data, ['token'])
  if (!token) throw new Error('易校园登录失败，未返回登录令牌。')

  // 账号 id 必须从原始文本精确提取：19 位数字经 JSON.parse 会丢精度，
  // beta5 正是拿丢精度的 ymId 换授权被判「换授权：鉴权失败」。
  const exactYmId = extractLongId(loginEnv.rawText, [
    'id',
    'ymId',
    'userId',
    'linkUserId',
  ])
  const parsedYmId = pickStr(data, ['id', 'ymId', 'userId', 'linkUserId'])
  const identity: YixiaoyuanIdentity = {
    ymId: exactYmId || parsedYmId || pending.ymId,
    deviceId: pending.deviceId,
    clientId: pending.clientId,
  }
  const exchanged = await exchangeShiroSession(identity, token, [
    exactYmId,
    parsedYmId,
    pending.ymId,
  ])
  const session: YixiaoyuanSession = {
    ...identity,
    ymId: exchanged.ymId || identity.ymId,
    phone: pending.phone,
    token,
    shiroJID: exchanged.shiroJID,
    userName: pickStr(data, ['userName', 'nickName'], exchanged.userName),
    schoolName: pickStr(data, ['schoolName'], exchanged.schoolName),
    savedAt: Date.now(),
  }
  await saveYixiaoyuanSession(session)
  return session
}

async function refreshYixiaoyuanSession(
  session: YixiaoyuanSession,
): Promise<YixiaoyuanSession> {
  const exchanged = await exchangeShiroSession(session, session.token)
  const next: YixiaoyuanSession = {
    ...session,
    ymId: exchanged.ymId || session.ymId,
    shiroJID: exchanged.shiroJID,
    userName: exchanged.userName || session.userName,
    schoolName: exchanged.schoolName || session.schoolName,
    savedAt: Date.now(),
  }
  await saveYixiaoyuanSession(next)
  return next
}

async function waterPost(
  session: YixiaoyuanSession,
  path: string,
  fields: Record<string, string | number>,
): Promise<{ env: Envelope; session: YixiaoyuanSession }> {
  let current = session
  let result = await postForm(path, fields, current.shiroJID)
  try {
    assertOk(result.env, '易校园热水请求失败，请稍后重试。')
  } catch (err) {
    if (!(err instanceof YixiaoyuanAuthError)) throw err
    current = await refreshYixiaoyuanSession(current)
    result = await postForm(path, fields, current.shiroJID)
    assertOk(result.env, '易校园热水请求失败，请稍后重试。')
  }
  if (result.shiroJID && result.shiroJID !== current.shiroJID) {
    current = { ...current, shiroJID: result.shiroJID, savedAt: Date.now() }
    await saveYixiaoyuanSession(current)
  }
  return { env: result.env, session: current }
}

export async function fetchYixiaoyuanWaterInfo(
  session: YixiaoyuanSession,
  deviceNum: string,
): Promise<{ info: YixiaoyuanWaterInfo; session: YixiaoyuanSession }> {
  const num = deviceNum.trim()
  if (!num) throw new Error('请输入水机号。')
  const { env, session: next } = await waterPost(
    session,
    '/app/water/control/ruixin/getUserInfo',
    { deviceNum: num },
  )
  const data = asRecord(env.data)
  return {
    session: next,
    info: {
      deviceNum: pickStr(data, ['deviceNum'], num),
      deviceName: pickStr(data, ['deviceName']),
      preSetAmount: pickStr(data, ['preSetAmount']),
      cardMoney: pickStr(data, ['cardMoney']),
    },
  }
}

export async function fetchYixiaoyuanRecords(
  session: YixiaoyuanSession,
): Promise<{ records: YixiaoyuanRecord[]; session: YixiaoyuanSession }> {
  const { env, session: next } = await waterPost(
    session,
    '/app/water/control/ruixin/getUserRecord',
    { offset: 0, limit: 3, platform: PLATFORM },
  )
  const rows = Array.isArray(env.rows) ? env.rows : []
  const records = rows
    .filter((row): row is Record<string, unknown> => Boolean(row && typeof row === 'object'))
    .map((row) => ({
      deviceNum: pickStr(row, ['deviceNum']),
      deviceName: pickStr(row, ['deviceName']),
      useTime: pickStr(row, ['useTime']),
      orderCode: pickStr(row, ['orderCode']),
      useMoney: pickStr(row, ['useMoney']),
      tradeNo: pickStr(row, ['tradeNo']),
      waterTakeCount: pickStr(row, ['waterTakeCount']),
      timeTakeCount: pickStr(row, ['timeTakeCount']),
    }))
  return { records, session: next }
}

export async function controlYixiaoyuanWater(
  session: YixiaoyuanSession,
  deviceNum: string,
  start: boolean,
): Promise<{ message: string; session: YixiaoyuanSession }> {
  const num = deviceNum.trim()
  if (!num) throw new Error('请输入水机号。')
  const { env, session: next } = await waterPost(
    session,
    '/app/water/control/ruixin/waterControl',
    { deviceNum: num, controlType: start ? 1 : 0 },
  )
  const message =
    typeof env.data === 'string' && env.data.trim()
      ? env.data.trim()
      : start
        ? '已开始出水'
        : '已结束出水'
  return { message, session: next }
}

export function maskYixiaoyuanPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.length !== 11) return phone
  return `${digits.slice(0, 3)}****${digits.slice(7)}`
}

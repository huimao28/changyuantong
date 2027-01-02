import AsyncStorage from '@react-native-async-storage/async-storage'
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
const IDENTITY_KEY = 'cyt.yixiaoyuan.identity.v1'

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
  while (out.length < 15) out += chars[Math.floor(Math.random() * chars.length)]
  return out
}

export function createYixiaoyuanIdentity(): YixiaoyuanIdentity {
  return {
    // ymId 是账号 id，首次登录成功后从 data.id 学到并持久化；未知时为空。
    ymId: '',
    deviceId: `ym-${randomHex(32)}`,
    clientId: randomClientId(),
  }
}

async function loadYixiaoyuanIdentity(): Promise<YixiaoyuanIdentity> {
  // SecureStore 为主、AsyncStorage 备份双读：任一处读到就用，
  // 避免 SecureStore 偶发读不到时新建身份把已记住的 ymId 覆盖掉。
  let rememberedYmId = ''
  for (const read of [
    () => SecureStore.getItemAsync(IDENTITY_KEY),
    () => AsyncStorage.getItem(IDENTITY_KEY),
  ]) {
    try {
      const raw = await read()
      if (!raw) continue
      const parsed = JSON.parse(raw) as Partial<YixiaoyuanIdentity>
      if (parsed.ymId) rememberedYmId = String(parsed.ymId)
      if (parsed.deviceId && parsed.clientId) {
        return {
          ymId: String(parsed.ymId ?? rememberedYmId),
          deviceId: String(parsed.deviceId),
          clientId: String(parsed.clientId),
        }
      }
    } catch {
      // 继续试下一处。
    }
  }
  const identity = { ...createYixiaoyuanIdentity(), ymId: rememberedYmId }
  await saveYixiaoyuanIdentity(identity)
  return identity
}

async function saveYixiaoyuanIdentity(
  identity: YixiaoyuanIdentity,
): Promise<void> {
  const raw = JSON.stringify(identity)
  await Promise.all([
    SecureStore.setItemAsync(IDENTITY_KEY, raw).catch(() => undefined),
    AsyncStorage.setItem(IDENTITY_KEY, raw).catch(() => undefined),
  ])
}

interface Envelope {
  statusCode?: number | string
  message?: string
  success?: boolean
  data?: unknown
  rows?: unknown
  total?: number | string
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
    return JSON.parse(text) as Envelope
  } catch {
    throw new Error(`易校园接口返回异常（HTTP ${res.status}）`)
  }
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

async function postJsonWithCookies(
  url: string,
  body: Record<string, unknown>,
): Promise<{ env: Envelope; shiroJID: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20000)
  try {
    const res = await expoFetch(url, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        Accept: 'application/json, text/plain, */*',
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    // 可能下发多个 shiroJID，mergeSetCookies 顺序覆盖，取最后一个。
    const jar = mergeSetCookies({}, extractSetCookies(res))
    const env = await readEnvelope(res)
    return { env, shiroJID: jar.shiroJID ?? '' }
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

export interface YixiaoyuanCaptchaChallenge {
  /** data:image/jpeg;base64,... 直接给 RN Image 用。 */
  imageDataUri: string
  securityToken: string
  token: string
  sendYmId: string
  identity: YixiaoyuanIdentity
}

/** 发码被风控升级（security level>=1）时抛出，UI 显示图形验证码后重试。 */
export class YixiaoyuanCaptchaRequiredError extends Error {
  challenge: YixiaoyuanCaptchaChallenge
  constructor(challenge: YixiaoyuanCaptchaChallenge, message: string) {
    super(message)
    this.name = 'YixiaoyuanCaptchaRequiredError'
    this.challenge = challenge
  }
}

async function prepareYixiaoyuanSend(
  identity: YixiaoyuanIdentity,
  sendYmId: string,
): Promise<{ token: string; securityToken: string; level: number }> {
  const tokenEnv = await postJson(`${COMPUS}/common/token/get`, {})
  assertOk(tokenEnv, '获取易校园令牌失败，请稍后重试。')
  const token = typeof tokenEnv.data === 'string' ? tokenEnv.data.trim() : ''
  if (!token) throw new Error('获取易校园令牌失败，请稍后重试。')

  const securityEnv = await postJson(`${COMPUS}/common/security/token`, {
    appVersion: APP_VERSION,
    sceneCode: 'app_user_login',
    nt: Date.now(),
    ymId: sendYmId,
    deviceId: identity.deviceId,
    platform: PLATFORM,
    schoolCode: SCHOOL_CODE,
    token,
  })
  assertOk(securityEnv, '获取易校园安全令牌失败，请稍后重试。')
  const data = asRecord(securityEnv.data)
  const securityToken = pickStr(data, ['securityToken'])
  if (!securityToken) throw new Error('获取易校园安全令牌失败，请稍后重试。')
  // level>=1 表示发码前要先过图形验证码（频繁发码后风控升级，
  // 探针实测：level 0 直接发，level 1 不带 imageCaptchaValue 报
  // 「验证码不能为空」，带错报「验证码错误」，带对才继续校验手机号）。
  return { token, securityToken, level: Number(data.level ?? 0) }
}

async function fetchYixiaoyuanCaptcha(
  identity: YixiaoyuanIdentity,
  sendYmId: string,
  token: string,
  securityToken: string,
): Promise<YixiaoyuanCaptchaChallenge> {
  const env = await postJson(`${COMPUS}/common/security/imageCaptcha`, {
    appVersion: APP_VERSION,
    sceneCode: 'app_user_login',
    nt: Date.now(),
    ymId: sendYmId,
    deviceId: identity.deviceId,
    platform: PLATFORM,
    schoolCode: SCHOOL_CODE,
    token,
    securityToken,
  })
  assertOk(env, '获取图形验证码失败，请稍后重试。')
  const imageDataUri = typeof env.data === 'string' ? env.data.trim() : ''
  if (!imageDataUri.startsWith('data:image')) {
    throw new Error('获取图形验证码失败，请稍后重试。')
  }
  return { imageDataUri, securityToken, token, sendYmId, identity }
}

/** 用户在 App 内点「获取验证码」时才调用，会真的发一条短信。 */
export async function sendYixiaoyuanLoginCode(
  rawPhone: string,
  captcha?: { challenge: YixiaoyuanCaptchaChallenge; value: string },
): Promise<YixiaoyuanPendingLogin> {
  const phone = rawPhone.replace(/\D/g, '')
  if (!/^1\d{10}$/.test(phone)) {
    throw new Error('请输入 11 位手机号。')
  }

  let identity: YixiaoyuanIdentity
  let sendYmId: string
  let token: string
  let securityToken: string
  let imageCaptchaValue = ''

  if (captcha) {
    identity = captcha.challenge.identity
    sendYmId = captcha.challenge.sendYmId
    token = captcha.challenge.token
    securityToken = captcha.challenge.securityToken
    imageCaptchaValue = captcha.value.trim()
    if (!imageCaptchaValue) throw new Error('请输入图形验证码。')
  } else {
    identity = await loadYixiaoyuanIdentity()
    sendYmId = identity.ymId || randomDigits(19)
    const prepared = await prepareYixiaoyuanSend(identity, sendYmId)
    token = prepared.token
    securityToken = prepared.securityToken
    if (prepared.level >= 1) {
      const challenge = await fetchYixiaoyuanCaptcha(
        identity,
        sendYmId,
        token,
        securityToken,
      )
      throw new YixiaoyuanCaptchaRequiredError(
        challenge,
        '发码太频繁，请输入图形验证码后再获取短信验证码。',
      )
    }
  }

  const sendEnv = await postJson(`${COMPUS}/compus/user/sendLoginVerificationCode`, {
    securityToken,
    appVersion: APP_VERSION,
    mobilePhone: phone,
    nt: Date.now(),
    ymId: sendYmId,
    sendCount: 0,
    deviceId: identity.deviceId,
    platform: PLATFORM,
    schoolCode: SCHOOL_CODE,
    token,
    ...(imageCaptchaValue ? { imageCaptchaValue } : {}),
  })
  const sendCode = Number(sendEnv.statusCode ?? (sendEnv.success ? 0 : -1))
  if (sendCode !== 0 && !sendEnv.success) {
    const message = String(sendEnv.message ?? '').trim()
    if (/验证码不能为空|验证码错误/.test(message)) {
      // 图形验证码不对/已过期：换一张新的让用户重填，不用重新点发码流程。
      const prepared = await prepareYixiaoyuanSend(identity, sendYmId)
      const challenge = await fetchYixiaoyuanCaptcha(
        identity,
        sendYmId,
        prepared.token,
        prepared.securityToken,
      )
      throw new YixiaoyuanCaptchaRequiredError(
        challenge,
        message === '验证码错误'
          ? '图形验证码不对，已换一张，请重新输入。'
          : '请输入图形验证码后再获取短信验证码。',
      )
    }
  }
  assertOk(sendEnv, '验证码发送失败，请稍后重试。')

  return { ...identity, phone, token }
}

async function exchangeShiroSession(
  identity: YixiaoyuanIdentity,
  token: string,
): Promise<{ shiroJID: string; userName: string; schoolName: string; ymId: string }> {
  // 抓包原文只有这 6 个字段、这个顺序，不要加 schoolCode/clientId/linkUserId。
  const authEnv = await postJson(`${COMPUS}/compus/user/getAuthToken`, {
    appVersion: APP_VERSION,
    nt: Date.now(),
    ymId: identity.ymId,
    deviceId: identity.deviceId,
    platform: PLATFORM,
    token,
  })
  assertOk(authEnv, '换取易校园授权失败，请重新登录。', '换授权')
  const ymAuthToken =
    typeof authEnv.data === 'string' ? authEnv.data.trim() : ''
  if (!ymAuthToken) throw new Error('换授权：未返回授权令牌，请重新登录。')
  const ymId = identity.ymId

  // callbackUrl 用 application 根路径；深链回调会让 ymCode 落在 hash 路由里。
  // 参数名是 appid 不是 ymAppId，且必须带易校园 WebView UA +
  // X-Requested-With，否则服务端找不到应用容器，报「容器不存在」
  // （假 unionid 探针实测：ymAppId/无 UA -> 容器不存在；
  // appid + UA -> 用户不存在，说明容器已找到。参考开源实现
  // qingfeng72307/huyuantong 的 YxyClient.exchangeShiroJid）。
  const query = new URLSearchParams({
    bindSkip: '1',
    authType: '2',
    appid: YM_APP_ID,
    callbackUrl: `${APPLICATION}/`,
    unionid: ymId,
  })
  const webViewHeaders = {
    Accept: 'application/json, text/plain, */*',
    'User-Agent':
      'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) ' +
      'Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 ZJYXYwebviewbroswer ' +
      `ZJYXYAndroid tourCustomer/yunmaapp.NET/${APP_ALL_VERSION}/${identity.deviceId}`,
    'X-Requested-With': 'cn.com.yunma.school.app',
  }
  void ymAuthToken
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20000)
  let code = ''
  let serverHint = ''
  try {
    const url = `${AUTH}/authoriz/getCodeV2?${query.toString()}`
    // 302 Location 里参数名是 ymCode（不是 code），值也不保证是纯 hex；
    // beta7 的正则只认小写 code= 且要求 16 位 hex，必然匹配不到。
    const extractCode = (raw: string) => {
      const match =
        raw.match(/[?&#](?:ymCode|code)=([^&#\s"'<>]+)/) ??
        raw.match(/"(?:ymCode|code)"\s*:\s*"([^"]+)"/)
      if (!match) return ''
      try {
        return decodeURIComponent(match[1])
      } catch {
        return match[1]
      }
    }
    const hintFrom = (html: string) =>
      html
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/^.*?错误\s*/, '')
        .trim()
        .slice(0, 40)
    try {
      const manual = await expoFetch(url, {
        method: 'GET',
        credentials: 'omit',
        redirect: 'manual',
        headers: webViewHeaders,
        signal: controller.signal,
      })
      const location =
        manual.headers?.get?.('location') ??
        manual.headers?.get?.('Location') ??
        ''
      const body = await manual.text().catch(() => '')
      code =
        extractCode(location) ||
        extractCode(String((manual as { url?: string }).url ?? '')) ||
        extractCode(body)
      if (!code && body) serverHint = hintFrom(body)
    } catch {
      code = ''
    }
    if (!code) {
      const res = await expoFetch(url, {
        method: 'GET',
        credentials: 'omit',
        headers: webViewHeaders,
        signal: controller.signal,
      })
      const finalUrl = String((res as { url?: string }).url ?? '')
      const text = await res.text().catch(() => '')
      code = extractCode(finalUrl) || extractCode(text)
      if (!code && text) serverHint = hintFrom(text) || serverHint
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('易校园服务器连接超时，请检查网络后重试。')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
  if (!code) {
    throw new Error(
      serverHint
        ? `换会话：${serverHint}，请重新登录。`
        : '换会话：未拿到授权 code，请重新登录。',
    )
  }

  // getUser4Authorize 用 JSON 提交（yxy-go 同款），authType 是字符串。
  const { env, shiroJID } = await postJsonWithCookies(
    `${APPLICATION}/app/login/getUser4Authorize`,
    { authType: '2', code },
  )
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

interface LoginResult {
  data: Record<string, unknown>
  token: string
  ymId: string
}

async function loginOnce(
  pending: YixiaoyuanPendingLogin,
  verificationCode: string,
  ymId: string,
  token: string,
): Promise<LoginResult> {
  // 字段与顺序照抓包原文（18 字段，只有 nt 是数字）。
  const env = await postJson(`${COMPUS}/login/doLoginByVerificationCode`, {
    appVersion: APP_VERSION,
    clientId: pending.clientId,
    appAllVersion: APP_ALL_VERSION,
    appPlatform: 'Android',
    nt: Date.now(),
    mobileType: 'V2203A',
    deviceId: pending.deviceId,
    platform: PLATFORM,
    verificationCode,
    token,
    mobilePhone: pending.phone,
    osVersion: '15',
    ymId,
    osType: 'Android',
    linkUserId: ymId,
    brand: 'vivo',
    invitationCode: '',
    schoolCode: SCHOOL_CODE,
  })
  assertOk(env, '易校园登录失败，请核对验证码后重试。', '登录')
  const data = asRecord(env.data)
  const nextToken = pickStr(data, ['token'])
  if (!nextToken) throw new Error('易校园登录失败，未返回登录令牌。')
  // data.id 是 19 位数字字符串（抓包确认），不是数字，无精度问题。
  return { data, token: nextToken, ymId: pickStr(data, ['id'], ymId) }
}

export async function loginYixiaoyuanWithCode(
  pending: YixiaoyuanPendingLogin,
  rawCode: string,
): Promise<YixiaoyuanSession> {
  const verificationCode = rawCode.replace(/\D/g, '')
  if (!verificationCode) throw new Error('请输入短信验证码。')

  // 实测证据：beta7 空 ymId 登录后 getAuthToken 通过（卡在更后面的换会话）；
  // beta10 用记住的真实 ymId 登录、且只试一次，换授权被判鉴权失败，
  // 提示「下次按原链路」但下次走的还是同一条失败链，形成死循环。
  // 所以每次都先复刻 beta7 成功链（空 ymId 登录学 id），失败再依次兜底：
  // 旧 token 换授权、同验证码带真实 ymId 二次登录（新/旧/新取 token）。
  // 不再因为已记住 ymId 就只试一次。
  const first = await loginOnce(pending, verificationCode, '', pending.token)
  const identity: YixiaoyuanIdentity = {
    ymId: first.ymId || pending.ymId,
    deviceId: pending.deviceId,
    clientId: pending.clientId,
  }
  await saveYixiaoyuanIdentity(identity)

  const attempts: (() => Promise<{ login: LoginResult }>)[] = [
    async () => ({ login: first }),
    // 旧 token（发码/登录请求那张）换授权。
    async () => ({ login: { ...first, token: pending.token } }),
    // 同验证码带真实 ymId 二次登录，token 用首次响应新 token。
    async () => ({
      login: await loginOnce(pending, verificationCode, identity.ymId, first.token),
    }),
    // 二次登录，token 用发码那张。
    async () => ({
      login: await loginOnce(pending, verificationCode, identity.ymId, pending.token),
    }),
    // 二次登录，token 换一张新的。
    async () => {
      const tokenEnv = await postJson(`${COMPUS}/common/token/get`, {})
      const fresh =
        typeof tokenEnv.data === 'string' ? tokenEnv.data.trim() : ''
      if (!fresh) throw new Error('登录：获取令牌失败。')
      return {
        login: await loginOnce(pending, verificationCode, identity.ymId, fresh),
      }
    },
  ]

  let lastError: Error | null = null
  for (const attempt of attempts) {
    try {
      const { login } = await attempt()
      const exchanged = await exchangeShiroSession(identity, login.token)
      const session: YixiaoyuanSession = {
        ...identity,
        ymId: exchanged.ymId || identity.ymId,
        phone: pending.phone,
        token: login.token,
        shiroJID: exchanged.shiroJID,
        userName: pickStr(login.data, ['userName', 'nickName'], exchanged.userName),
        schoolName: pickStr(login.data, ['schoolName'], exchanged.schoolName),
        savedAt: Date.now(),
      }
      await saveYixiaoyuanSession(session)
      return session
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('易校园登录失败。')
      if (!/鉴权失败|验证码/.test(lastError.message)) throw lastError
    }
  }
  throw new Error(
    `${lastError?.message ?? '换授权：鉴权失败'}。账号标识已保存，请重新获取验证码再试。`,
  )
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

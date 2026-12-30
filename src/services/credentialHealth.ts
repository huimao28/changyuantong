import {
  fetchGudongLocks,
  loadGudongSession,
  type GudongSession,
} from './gudong'
import {
  JingxiangAuthError,
  fetchJingxiangUserInfo,
  readJingxiangCredentials,
} from './jingxiang'
import {
  QingningAuthError,
  fetchQingningAccount,
  readQingningCredentials,
} from './qingning'
import { recordCachedBalance } from './lowBalanceAlert'

export type CredentialProviderId = 'gudong' | 'jingxiang' | 'qingning'

export type CredentialStatus = 'ok' | 'expiring' | 'expired' | 'missing'

export interface CredentialHealthItem {
  id: CredentialProviderId
  title: string
  subtitle: string
  credentialLabel: string
  status: CredentialStatus
  statusText: string
  detail: string
  savedAt: number | null
  /** 仅净享有约 7 天参考剩余天数；咕咚与青柠为 null */
  remainingDays: number | null
  /** 引导重抓路由 */
  guideRoute: '/gudong-openid-guide' | '/jingxiang-guide' | '/qingning-guide'
  /** 前往业务页面 */
  targetRoute:
    | { pathname: '/(tabs)/life'; params: { segment: 'access' | 'hotwater' } }
    | { pathname: '/jingxiang' }
  checkedLive: boolean
}

export const JINGXIANG_ESTIMATED_TTL_DAYS = 7
export const JINGXIANG_WARN_THRESHOLD_DAYS = 2
const DAY_MS = 24 * 60 * 60 * 1000

export function formatSavedTime(ts: number | null): string {
  if (!ts) return '未记录'
  const d = new Date(ts)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes(),
  ).padStart(2, '0')}`
}

function summarizeGudongLocal(session: GudongSession | null): CredentialHealthItem {
  const base = {
    id: 'gudong' as const,
    title: '咕咚智能（宿舍门禁）',
    subtitle: '远程 / 蓝牙 / 动态码开门',
    credentialLabel: 'openId + 门禁账号',
    guideRoute: '/gudong-openid-guide' as const,
    targetRoute: {
      pathname: '/(tabs)/life' as const,
      params: { segment: 'access' as const },
    },
    checkedLive: false,
  }
  if (!session || !session.openId.trim()) {
    return {
      ...base,
      status: 'missing',
      statusText: '未填写',
      detail: '尚未配置咕咚 openId 与登录信息，配置后即可一键开门。',
      savedAt: null,
      remainingDays: null,
    }
  }
  return {
    ...base,
    status: 'ok',
    statusText: '已填写',
    detail: `已绑定 ${session.peopleName || session.peopleId}（学校码 ${session.schoolId}）· openId 长期固定，仅存于本机 SecureStore。`,
    savedAt: session.updatedAt || null,
    remainingDays: null,
  }
}

export async function inspectGudongHealth(probeLive = false): Promise<CredentialHealthItem> {
  const session = await loadGudongSession()
  const item = summarizeGudongLocal(session)
  if (!probeLive || !session || !session.openId.trim()) return item

  try {
    const res = await fetchGudongLocks(session)
    return {
      ...item,
      status: 'ok',
      statusText: '实测可用',
      detail: `已连通咕咚门禁，当前识别到 ${res.locks.length} 个可用门锁/门禁。`,
      savedAt: res.session.updatedAt || item.savedAt,
      checkedLive: true,
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : '门禁接口校验失败'
    return {
      ...item,
      status: 'expired',
      statusText: '疑似失效',
      detail: `实测校验未通过：${msg}。若提示 openId 或登录异常，请重新获取 openId 或重新登录。`,
      checkedLive: true,
    }
  }
}

export async function inspectJingxiangHealth(probeLive = false): Promise<CredentialHealthItem> {
  const base = {
    id: 'jingxiang' as const,
    title: '净享智能洗衣',
    subtitle: '宿舍洗衣机状态与余额启动',
    credentialLabel: '微信登录 code（约 7 天）',
    guideRoute: '/jingxiang-guide' as const,
    targetRoute: { pathname: '/jingxiang' as const },
    checkedLive: false,
  }
  const cred = await readJingxiangCredentials()
  if (!cred) {
    return {
      ...base,
      status: 'missing',
      statusText: '未填写',
      detail: '尚未填入净享登录 code，抓取一次后 code 可能只能保存约 7 天。',
      savedAt: null,
      remainingDays: null,
    }
  }

  const elapsedDays = Math.max(0, (Date.now() - cred.savedAt) / DAY_MS)
  const remainingDays = Math.max(0, JINGXIANG_ESTIMATED_TTL_DAYS - elapsedDays)
  const roundedRemain = Math.max(0, Math.round(remainingDays * 10) / 10)

  let item: CredentialHealthItem
  if (remainingDays <= 0) {
    item = {
      ...base,
      status: 'expired',
      statusText: '疑似已过期',
      detail: `已填入 ${Math.floor(elapsedDays)} 天，超过约 7 天参考有效期，建议重新抓取 code。`,
      savedAt: cred.savedAt,
      remainingDays: 0,
    }
  } else if (remainingDays <= JINGXIANG_WARN_THRESHOLD_DAYS) {
    item = {
      ...base,
      status: 'expiring',
      statusText: `约剩 ${roundedRemain} 天`,
      detail: `填入于 ${formatSavedTime(cred.savedAt)}，距离约 7 天参考有效期不足 2 天，建议提前重抓。`,
      savedAt: cred.savedAt,
      remainingDays: roundedRemain,
    }
  } else {
    item = {
      ...base,
      status: 'ok',
      statusText: `约剩 ${roundedRemain} 天`,
      detail: `填入于 ${formatSavedTime(cred.savedAt)}，code 可能只能保存约 7 天，当前仍在参考有效期内。`,
      savedAt: cred.savedAt,
      remainingDays: roundedRemain,
    }
  }

  if (!probeLive) return item

  try {
    const info = await fetchJingxiangUserInfo(cred.code)
    await recordCachedBalance('jingxiang', info.balance, '元')
    return {
      ...item,
      status: remainingDays <= JINGXIANG_WARN_THRESHOLD_DAYS ? 'expiring' : 'ok',
      statusText:
        remainingDays <= JINGXIANG_WARN_THRESHOLD_DAYS
          ? `可用 · 约剩 ${roundedRemain} 天`
          : `实测可用 · 约剩 ${roundedRemain} 天`,
      detail: `已连通净享账号（${info.nickname || '已登录'}），当前余额 ¥${info.balance.toFixed(2)}。`,
      checkedLive: true,
    }
  } catch (err) {
    if (err instanceof JingxiangAuthError) {
      return {
        ...item,
        status: 'expired',
        statusText: '已失效（401）',
        detail: '服务端返回登录失效（401），已自动清理旧凭证，请按引导重新抓取 code。',
        remainingDays: 0,
        checkedLive: true,
      }
    }
    const msg = err instanceof Error ? err.message : '网络请求失败'
    return {
      ...item,
      status: 'expired',
      statusText: '校验异常',
      detail: `实测校验失败：${msg}。`,
      checkedLive: true,
    }
  }
}

export async function inspectQingningHealth(probeLive = false): Promise<CredentialHealthItem> {
  const base = {
    id: 'qingning' as const,
    title: '青柠生活（饮水机）',
    subtitle: '饮水机余额查询与扫码取水',
    credentialLabel: 'uid + security 票据',
    guideRoute: '/qingning-guide' as const,
    targetRoute: {
      pathname: '/(tabs)/life' as const,
      params: { segment: 'hotwater' as const },
    },
    checkedLive: false,
  }
  const cred = await readQingningCredentials()
  if (!cred) {
    return {
      ...base,
      status: 'missing',
      statusText: '未填写',
      detail: '尚未填入青柠 uid 与 security 票据，可按 MuMu 模拟器引导提取后填入。',
      savedAt: null,
      remainingDays: null,
    }
  }

  const elapsedDays = Math.floor(Math.max(0, (Date.now() - cred.savedAt) / DAY_MS))
  const item: CredentialHealthItem = {
    ...base,
    status: 'ok',
    statusText: '已填写',
    detail: `填入于 ${formatSavedTime(cred.savedAt)}（已使用 ${elapsedDays} 天 · 票据有效期未知，失效返回 -99）。`,
    savedAt: cred.savedAt,
    remainingDays: null,
  }

  if (!probeLive) return item

  try {
    const acc = await fetchQingningAccount(cred)
    return {
      ...item,
      status: 'ok',
      statusText: '实测可用',
      detail: `已连通青柠账号（${acc.name || acc.pn || acc.id}），已使用 ${elapsedDays} 天（有效期未知）。`,
      checkedLive: true,
    }
  } catch (err) {
    if (err instanceof QingningAuthError) {
      return {
        ...item,
        status: 'expired',
        statusText: '已失效（-99）',
        detail: '服务端返回业务码 -99，已自动清理旧票据，请按 MuMu 模拟器引导重新提取。',
        checkedLive: true,
      }
    }
    const msg = err instanceof Error ? err.message : '网络请求失败'
    return {
      ...item,
      status: 'expired',
      statusText: '校验异常',
      detail: `实测校验失败：${msg}。`,
      checkedLive: true,
    }
  }
}

export async function inspectAllCredentials(probeLive = false): Promise<CredentialHealthItem[]> {
  return Promise.all([
    inspectGudongHealth(probeLive),
    inspectJingxiangHealth(probeLive),
    inspectQingningHealth(probeLive),
  ])
}

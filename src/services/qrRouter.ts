import { extractWasherNoFromQr } from './jingxiang'
import { parseQingningQrCode } from './qingning'

export type CampusQrTarget = 'qingning' | 'jingxiang' | 'hotwater' | 'gudong' | 'unknown'

export interface CampusQrDecision {
  target: CampusQrTarget
  raw: string
  /** 提取后的标识（如饮水机 qrId 或洗衣机 washerNo） */
  extracted?: string
  label: string
}

/**
 * 统一识别校园二维码：
 * - 青柠饮水机：h0.ink 短链、hentre.com、含 qrid/wd/id 参数、15 位数字（或 16 位末位 0）、#+15 位、KLCXKJ 凯路码
 * - 净享洗衣机：ricemiso.com / jingxiang / washer_no / washer 路径
 * - 易校园热水：yunma / yixiaoyuan / 17wanxiao / hotwater / shower / bath
 * - 咕咚门禁：cootoo.com 或含 locationID / lockMacID 的 JSON
 */
export function classifyCampusQr(rawInput: string): CampusQrDecision {
  const raw = rawInput.trim()
  if (!raw) {
    return { target: 'unknown', raw, label: '未知二维码' }
  }

  // 1. 咕咚门禁 JSON 或 cootoo 链接
  if (/cootoo\.com/i.test(raw)) {
    return { target: 'gudong', raw, label: '咕咚门禁' }
  }
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      if (
        parsed &&
        typeof parsed === 'object' &&
        ('locationID' in parsed ||
          'locationId' in parsed ||
          'lockMacID' in parsed ||
          'lockMacId' in parsed ||
          'lockId' in parsed)
      ) {
        return { target: 'gudong', raw, label: '咕咚门禁' }
      }
    } catch {
      /* 非合法 JSON */
    }
  }

  // 2. 净享洗衣机
  if (/ricemiso\.com|jingxiang|washer_no=|\/washer\//i.test(raw)) {
    const washerNo = extractWasherNoFromQr(raw)
    return {
      target: 'jingxiang',
      raw,
      extracted: washerNo || undefined,
      label: '净享洗衣机',
    }
  }

  // 3. 易校园热水
  if (/yunma|yixiaoyuan|17wanxiao|hotwater|shower|bath|watercontrol/i.test(raw)) {
    return { target: 'hotwater', raw, label: '易校园热水' }
  }

  // 4. 青柠饮水机
  if (
    /^https?:\/\/([^/]*\.)?(h0\.ink|hentre\.com)\b/i.test(raw) ||
    /^#?\d{15}0?$/.test(raw) ||
    /^KLCXKJ/i.test(raw)
  ) {
    const qrid = parseQingningQrCode(raw)
    return {
      target: 'qingning',
      raw,
      extracted: qrid || undefined,
      label: '青柠饮水机',
    }
  }

  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw)
      const qVal =
        u.searchParams.get('qrid') ?? u.searchParams.get('wd') ?? u.searchParams.get('id')
      if (qVal && (/^#?\d{15}0?$/.test(qVal.trim()) || /^KLCXKJ/i.test(qVal.trim()))) {
        return {
          target: 'qingning',
          raw,
          extracted: parseQingningQrCode(raw),
          label: '青柠饮水机',
        }
      }
    } catch {
      /* 忽略无效 URL */
    }
  }

  return { target: 'unknown', raw, label: '未识别的二维码' }
}

export interface CampusPhoneItem {
  id: string
  name: string
  phone: string
  category: '行政办公' | '招生咨询' | '紧急与后勤'
  note?: string
}

export interface CampusNewsItem {
  id: string
  title: string
  date: string
  url: string
  summary?: string
  source: 'official' | 'wechat'
}

export interface CampusArticleDetail {
  title: string
  date?: string
  author?: string
  blocks: ({ type: 'text'; text: string } | { type: 'image'; uri: string })[]
}

export interface CampusMapSlide {
  id: string
  label: string
  subtitle: string
  uri: string
}

const OFFICIAL_ORIGIN = 'https://www.changdecollege.cn'

export const CAMPUS_ADDRESS = '湖南省常德市武陵区高泗路 806 号'
export const CAMPUS_COORDS = {
  name: '常德学院',
  lat: 29.0642,
  lon: 111.7185,
} as const

export interface CampusNavTarget {
  id: 'amap' | 'baidu' | 'tencent' | 'system'
  label: string
  desc: string
  url: string
}

export const CAMPUS_NAV_TARGETS: CampusNavTarget[] = [
  {
    id: 'amap',
    label: '高德地图',
    desc: '在 AMap 中定位并导航到常德学院',
    url: `androidamap://viewMap?sourceApplication=changyuantong&poiname=${encodeURIComponent(CAMPUS_COORDS.name)}&lat=${CAMPUS_COORDS.lat}&lon=${CAMPUS_COORDS.lon}&dev=0`,
  },
  {
    id: 'baidu',
    label: '百度地图',
    desc: '在百度地图中查看常德学院位置',
    url: `baidumap://map/marker?location=${CAMPUS_COORDS.lat},${CAMPUS_COORDS.lon}&title=${encodeURIComponent(CAMPUS_COORDS.name)}&content=${encodeURIComponent(CAMPUS_ADDRESS)}&coord_type=gcj02&src=changyuantong`,
  },
  {
    id: 'tencent',
    label: '腾讯地图',
    desc: '在腾讯地图中查看位置与路线',
    url: `qqmap://map/marker?marker=coord:${CAMPUS_COORDS.lat},${CAMPUS_COORDS.lon};title:${encodeURIComponent(CAMPUS_COORDS.name)};addr:${encodeURIComponent(CAMPUS_ADDRESS)}&referer=changyuantong`,
  },
  {
    id: 'system',
    label: '系统地图选择器',
    desc: '调起手机已安装的任意地图应用',
    url: `geo:${CAMPUS_COORDS.lat},${CAMPUS_COORDS.lon}?q=${encodeURIComponent(CAMPUS_COORDS.name)}`,
  },
]

export const DEFAULT_CAMPUS_PHONES: CampusPhoneItem[] = [
  {
    id: 'dzb-tel',
    name: '党政办公室（办公电话）',
    phone: '0736-7716609',
    category: '行政办公',
    note: '学校综合事务咨询与联系',
  },
  {
    id: 'dzb-fax',
    name: '党政办公室（电话 / 传真）',
    phone: '0736-7716617',
    category: '行政办公',
    note: '官方对外联络与传真',
  },
  {
    id: 'zs-1',
    name: '招生咨询热线（一）',
    phone: '0736-7723666',
    category: '招生咨询',
    note: '常德学院招生办官方咨询',
  },
  {
    id: 'zs-2',
    name: '招生咨询热线（二）',
    phone: '0736-7787666',
    category: '招生咨询',
    note: '常德学院招生办备用热线',
  },
  {
    id: 'police',
    name: '报警求助',
    phone: '110',
    category: '紧急与后勤',
    note: '紧急治安求助',
  },
  {
    id: 'medical',
    name: '医疗急救',
    phone: '120',
    category: '紧急与后勤',
    note: '突发疾病或意外急救',
  },
  {
    id: 'fire',
    name: '火警救援',
    phone: '119',
    category: '紧急与后勤',
    note: '火情及紧急救援',
  },
  {
    id: 'mayor',
    name: '常德市市民服务热线',
    phone: '0736-12345',
    category: '紧急与后勤',
    note: '市政交通、生活维权与咨询',
  },
]

export const CAMPUS_MAP_SLIDES: CampusMapSlide[] = [
  {
    id: 'aerial',
    label: '鸟瞰全景图',
    subtitle: '常德学院校园鸟瞰示意图（支持双指缩放与拖动）',
    uri: `${OFFICIAL_ORIGIN}/images/changdexueyuanniaokanshiyitu2.png`,
  },
  {
    id: 'overview-1',
    label: '校园风光（一）',
    subtitle: '校园主建筑与环境实景',
    uri: `${OFFICIAL_ORIGIN}/images23/dt_pic011.jpg`,
  },
  {
    id: 'overview-2',
    label: '校园风光（二）',
    subtitle: '教学楼与生活区分布实景',
    uri: `${OFFICIAL_ORIGIN}/images23/dt_pic012.jpg`,
  },
]

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num)
      return Number.isFinite(code) ? String.fromCharCode(code) : ''
    })
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

function resolveOfficialUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.startsWith('javascript:')) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  if (trimmed.startsWith('/')) return `${OFFICIAL_ORIGIN}${trimmed}`
  return `${OFFICIAL_ORIGIN}/${trimmed.replace(/^(?:\.\.\/)+/, '')}`
}

async function fetchHtml(url: string, timeoutMs = 12000): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
      },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.text()
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchCampusPhones(): Promise<CampusPhoneItem[]> {
  try {
    const html = await fetchHtml(`${OFFICIAL_ORIGIN}/info/2441/3901.htm`, 10000)
    const contentMatch =
      /<div[^>]+class="[^"]*v_news_content[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(html)
    if (!contentMatch) return DEFAULT_CAMPUS_PHONES
    const plain = decodeHtmlEntities(
      contentMatch[1]
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|li|tr)>/gi, '\n')
        .replace(/<[^>]+>/g, ''),
    )
    const seen = new Set(DEFAULT_CAMPUS_PHONES.map((p) => p.phone))
    const dynamic: CampusPhoneItem[] = []
    for (const rawLine of plain.split('\n')) {
      const line = rawLine.replace(/\s+/g, ' ').trim()
      if (!line) continue
      const phoneMatch = /(0736-\d{7,8}|1[3-9]\d{9})/.exec(line)
      if (!phoneMatch) continue
      const phone = phoneMatch[1]
      if (seen.has(phone)) continue
      seen.add(phone)
      const label = line
        .replace(phone, '')
        .replace(/[：:（）()电话传真]+$/g, '')
        .trim()
      dynamic.push({
        id: `live-${phone}`,
        name: label || '校内服务电话',
        phone,
        category: /招生/.test(label) ? '招生咨询' : '行政办公',
        note: '来自常德学院官网最新公布',
      })
    }
    return [...dynamic, ...DEFAULT_CAMPUS_PHONES]
  } catch {
    return DEFAULT_CAMPUS_PHONES
  }
}

export async function fetchCampusNews(): Promise<CampusNewsItem[]> {
  const html = await fetchHtml(`${OFFICIAL_ORIGIN}/index/xxyw.htm`, 12000)
  const items: CampusNewsItem[] = []
  const seen = new Set<string>()
  const re =
    /<a[^>]+href=["']([^"']+)["'][^>]*>[\s\S]*?<p[^>]*class=["'][^"']*bt[^"']*["'][^>]*>([\s\S]*?)<\/p>[\s\S]*?<div[^>]*class=["'][^"']*sj[^"']*["'][^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/gi
  let match: RegExpExecArray | null
  while ((match = re.exec(html)) !== null) {
    const rawHref = match[1]
    const title = stripTags(match[2])
    const date = stripTags(match[3])
    if (!title) continue
    const url = resolveOfficialUrl(rawHref)
    const key = `${title}|${date}`
    if (seen.has(key)) continue
    seen.add(key)
    items.push({
      id: `${items.length}-${date}`,
      title,
      date: date || '近期',
      url,
      source: /mp\.weixin\.qq\.com/i.test(url) ? 'wechat' : 'official',
    })
  }
  return items
}

export async function fetchCampusArticle(
  item: CampusNewsItem,
): Promise<CampusArticleDetail> {
  if (!item.url) {
    return {
      title: item.title,
      date: item.date,
      blocks: [{ type: 'text', text: '该条要闻暂无详情链接，请稍后刷新重试。' }],
    }
  }
  const html = await fetchHtml(item.url, 14000)
  const isWechat = /mp\.weixin\.qq\.com/i.test(item.url)

  let bodyHtml = ''
  if (isWechat) {
    const wxMatch = /id=["']js_content["'][^>]*>([\s\S]*?)<\/div>\s*(?:<script|<div[^>]+id=["']js_tags|<div[^>]+class=["']ct_mpda)/i.exec(
      html,
    )
    if (wxMatch) bodyHtml = wxMatch[1]
    else {
      const idx = html.indexOf('id="js_content"')
      if (idx >= 0) bodyHtml = html.slice(idx, idx + 45000)
    }
  } else {
    const vsbMatch =
      /<div[^>]+class=["'][^"']*v_news_content[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(html)
    if (vsbMatch) bodyHtml = vsbMatch[1]
  }

  if (!bodyHtml) {
    return {
      title: item.title,
      date: item.date,
      blocks: [{ type: 'text', text: '暂时未能提取该文章正文，可点击右上角在原网页中查看。' }],
    }
  }

  const cleaned = bodyHtml
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')

  const blocks: CampusArticleDetail['blocks'] = []
  const tokenRe =
    /<img[^>]+(?:data-src|src)=["']([^"']+)["'][^>]*>|<p[^>]*>([\s\S]*?)<\/p>|<section[^>]*>([\s\S]*?)<\/section>/gi
  let m: RegExpExecArray | null
  const seenText = new Set<string>()
  const seenImg = new Set<string>()

  while ((m = tokenRe.exec(cleaned)) !== null) {
    if (m[1]) {
      const rawSrc = m[1].trim()
      if (!rawSrc || rawSrc.startsWith('data:')) continue
      const uri = /^https?:\/\//i.test(rawSrc)
        ? rawSrc
        : rawSrc.startsWith('//')
          ? `https:${rawSrc}`
          : resolveOfficialUrl(rawSrc)
      if (uri && !seenImg.has(uri) && !/loading\.png|spacer\.gif/i.test(uri)) {
        seenImg.add(uri)
        blocks.push({ type: 'image', uri })
      }
      continue
    }
    const inner = m[2] ?? m[3] ?? ''
    if (!inner || /<section|<p/i.test(inner)) continue
    const text = stripTags(inner)
    if (text.length >= 2 && !seenText.has(text)) {
      seenText.add(text)
      blocks.push({ type: 'text', text })
    }
  }

  if (!blocks.length) {
    const fallbackText = stripTags(cleaned)
    if (fallbackText) {
      blocks.push({ type: 'text', text: fallbackText.slice(0, 4000) })
    }
  }

  return {
    title: item.title,
    date: item.date,
    author: isWechat ? '常德学院官方公众号' : '常德学院官网',
    blocks,
  }
}

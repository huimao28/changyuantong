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

export interface CampusNewsChannel {
  id: string
  name: string
  group: 'school' | 'college'
  url: string
  basePath: string
}

export const CAMPUS_NEWS_CHANNELS: CampusNewsChannel[] = [
  {
    id: 'xxyw',
    name: '学校要闻',
    group: 'school',
    url: `${OFFICIAL_ORIGIN}/index/xxyw.htm`,
    basePath: `${OFFICIAL_ORIGIN}/index/`,
  },
  {
    id: 'home',
    name: '官网聚焦',
    group: 'school',
    url: `${OFFICIAL_ORIGIN}/`,
    basePath: `${OFFICIAL_ORIGIN}/`,
  },
  {
    id: 'zxxs',
    name: '在校学生',
    group: 'school',
    url: `${OFFICIAL_ORIGIN}/index/zxxs.htm`,
    basePath: `${OFFICIAL_ORIGIN}/index/`,
  },
  {
    id: 'xxxy',
    name: '信息学院',
    group: 'college',
    url: `${OFFICIAL_ORIGIN}/xxxy/index.htm`,
    basePath: `${OFFICIAL_ORIGIN}/xxxy/`,
  },
  {
    id: 'znzz',
    name: '智能制造学院',
    group: 'college',
    url: `${OFFICIAL_ORIGIN}/znzz/index.htm`,
    basePath: `${OFFICIAL_ORIGIN}/znzz/`,
  },
  {
    id: 'znjz',
    name: '智能建筑学院',
    group: 'college',
    url: `${OFFICIAL_ORIGIN}/znjz/index.htm`,
    basePath: `${OFFICIAL_ORIGIN}/znjz/`,
  },
  {
    id: 'yxy',
    name: '药学院',
    group: 'college',
    url: `${OFFICIAL_ORIGIN}/yxy/index.htm`,
    basePath: `${OFFICIAL_ORIGIN}/yxy/`,
  },
  {
    id: 'glxy',
    name: '管理学院',
    group: 'college',
    url: `${OFFICIAL_ORIGIN}/glxy/index.htm`,
    basePath: `${OFFICIAL_ORIGIN}/glxy/`,
  },
  {
    id: 'jyxy',
    name: '教育学院',
    group: 'college',
    url: `${OFFICIAL_ORIGIN}/jyxy/index.htm`,
    basePath: `${OFFICIAL_ORIGIN}/jyxy/`,
  },
  {
    id: 'rwysxy',
    name: '人文艺术学院',
    group: 'college',
    url: `${OFFICIAL_ORIGIN}/rwysxy/index.htm`,
    basePath: `${OFFICIAL_ORIGIN}/rwysxy/`,
  },
  {
    id: 'mkszy',
    name: '马克思主义学院',
    group: 'college',
    url: `${OFFICIAL_ORIGIN}/mkszy/index.htm`,
    basePath: `${OFFICIAL_ORIGIN}/mkszy/`,
  },
]

export interface CampusFaqItem {
  id: string
  q: string
  a: string
}

export const CAMPUS_HELP_FAQS: CampusFaqItem[] = [
  {
    id: 'card-paycode',
    q: '食堂、超市怎么直接用常院通刷码？',
    a: '进入「生活 → 水电」登录一卡通后，点击顶部卡片「付款码」即可生成动态付款二维码，自动定时刷新，POS 机直接扫码即可扣款。',
  },
  {
    id: 'card-recharge',
    q: '为什么一卡通余额充值需要去微信，而宿舍水电可以直接充？',
    a: '学校一卡通余额充值接口限制仅微信服务号渠道可调起微信支付；宿舍电费与冷水则支持在常院通内直接使用一卡通余额完成原生缴费，无需跳转网页。',
  },
  {
    id: 'card-loss',
    q: '校园卡丢了怎么办？找回后怎么解挂？',
    a: '在「生活 → 水电」点击「挂失·解挂」即可一键冻结卡片；找回卡片后，在同一弹窗中使用学校安全数字键盘输入 6 位查询密码即可直接解挂。',
  },
  {
    id: 'card-pwd',
    q: '一卡通查询密码是什么？忘记了怎么改？',
    a: '默认初始查询密码通常为身份证后 6 位（含 X 一般以 0 代替）。在常院通内支持凭原密码直接修改；如彻底忘记，请携带校园卡或身份证前往卡务中心或在微信校园卡服务号通过短信找回。',
  },
  {
    id: 'jwxt-net',
    q: '课表同步为什么提示连接失败？',
    a: '常德学院正方教务系统仅开放校园网内网访问，请在连接学校 Wi-Fi 后使用「导入课表」功能；导入完成后课表会保存在本地，校外离线也可随时查看。',
  },
  {
    id: 'life-mini',
    q: '热水、门禁和洗衣机怎么快速打开？',
    a: '「生活 → 热水」集成了易校园 / 青柠热水与净享洗衣；「生活 → 门禁」集成了咕咚智能门禁。因微信/支付宝小程序封闭限制，常院通提供一键复制短链并拉起对应 App 的快捷入口。',
  },
]

function resolveChannelUrl(raw: string, basePath: string): string {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.startsWith('javascript:') || trimmed.startsWith('#')) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  if (trimmed.startsWith('/')) return `${OFFICIAL_ORIGIN}${trimmed}`
  if (trimmed.startsWith('../')) {
    return `${OFFICIAL_ORIGIN}/${trimmed.replace(/^(?:\.\.\/)+/, '')}`
  }
  return `${basePath}${trimmed.replace(/^\.\//, '')}`
}

export async function fetchChannelNews(channelId = 'xxyw'): Promise<CampusNewsItem[]> {
  const channel =
    CAMPUS_NEWS_CHANNELS.find((c) => c.id === channelId) ?? CAMPUS_NEWS_CHANNELS[0]
  const html = await fetchHtml(channel.url, 12000)
  const items: CampusNewsItem[] = []
  const seenUrl = new Set<string>()
  const seenTitle = new Set<string>()

  // 1. 优先匹配学校要闻列表结构 (<p class="bt"> + <div class="sj">)
  const structuredRe =
    /<a[^>]+href=["']([^"']+)["'][^>]*>[\s\S]*?<p[^>]*class=["'][^"']*bt[^"']*["'][^>]*>([\s\S]*?)<\/p>[\s\S]*?<div[^>]*class=["'][^"']*sj[^"']*["'][^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/gi
  let match: RegExpExecArray | null
  while ((match = structuredRe.exec(html)) !== null) {
    const title = stripTags(match[2])
    const date = stripTags(match[3])
    const url = resolveChannelUrl(match[1], channel.basePath)
    if (!title || seenTitle.has(title)) continue
    seenTitle.add(title)
    if (url) seenUrl.add(url)
    items.push({
      id: `${channel.id}-${items.length}`,
      title,
      date: date || '近期',
      url,
      source: /mp\.weixin\.qq\.com/i.test(url) ? 'wechat' : 'official',
    })
  }
  if (items.length > 0) return items

  // 2. 通用常德学院 WebPlus CMS 文章链接解析（覆盖 8 个二级学院与官网聚焦）
  const genericRe =
    /<a[^>]+href=["']([^"']*(?:info\/\d+\/\d+\.htm|mp\.weixin\.qq\.com\/s\/[^"']+))["'][^>]*>([\s\S]*?)<\/a>/gi
  while ((match = genericRe.exec(html)) !== null) {
    const url = resolveChannelUrl(match[1], channel.basePath)
    if (!url || seenUrl.has(url)) continue
    let rawText = stripTags(match[2])
    if (rawText.length < 6) {
      const titleAttr = /title=["']([^"']+)["']/i.exec(match[0])
      if (titleAttr) rawText = stripTags(titleAttr[1])
    }
    if (rawText.length < 6) continue

    let date = ''
    const ymd = /(20\d{2}[-/.]\d{2}[-/.]\d{2})/.exec(rawText)
    const mdY = /(\d{2}-\d{2})\s+(20\d{2})/.exec(rawText)
    if (ymd) {
      date = ymd[1].replace(/[/.]/g, '-')
      rawText = rawText.replace(ymd[0], '').trim()
    } else if (mdY) {
      date = `${mdY[2]}-${mdY[1]}`
      rawText = rawText.replace(mdY[0], '').trim()
    }
    if (!rawText || rawText.length < 5 || seenTitle.has(rawText)) continue
    seenUrl.add(url)
    seenTitle.add(rawText)
    items.push({
      id: `${channel.id}-${items.length}`,
      title: rawText,
      date: date || '近期',
      url,
      source: /mp\.weixin\.qq\.com/i.test(url) ? 'wechat' : 'official',
    })
    if (items.length >= 40) break
  }

  return items
}

export async function fetchCampusNews(): Promise<CampusNewsItem[]> {
  return fetchChannelNews('xxyw')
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

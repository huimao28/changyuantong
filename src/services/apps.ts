import type { LucideIcon } from 'lucide-react-native'
import {
  BookOpen,
  Box,
  Building2,
  CalendarDays,
  ClipboardCheck,
  CloudSun,
  Compass,
  CreditCard,
  Droplets,
  Flame,
  Globe,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Landmark,
  LayoutGrid,
  Library,
  LockKeyhole,
  Map,
  Monitor,
  Newspaper,
  Phone,
  QrCode,
  ReceiptText,
  School,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
  Zap,
} from 'lucide-react-native'
import type { HbeuAppItem } from './hbeu'

export type ServiceCategory = '常用' | '学习' | '生活' | '办事' | '信息' | '图书馆'
export type ServiceSource = 'hbeu' | 'ehall' | 'mobile' | 'desktop'

export interface ServiceApp {
  id: string
  name: string
  desc: string
  url: string
  icon: LucideIcon
  color: string
  bg: string
  category: ServiceCategory
  hot?: boolean
  /** 需要融合门户或一卡通登录态 */
  requiresLogin?: boolean
  /** 网页需要定位能力，打开前申请系统定位权限 */
  needsLocation?: boolean
  source: ServiceSource
  /** 应用内原生页面路由，设置后不走网页 */
  nativeRoute?: string
  hbeuApp?: HbeuAppItem
}

interface AppMeta {
  icon: LucideIcon
  color: string
  bg: string
  category: ServiceCategory
  desc: string
  hot?: boolean
}

const YKT_BASE = 'http://ykt.changdecollege.cn'

const HBEU_APP_META: Record<string, AppMeta> = {
  'card-lost': {
    icon: CreditCard,
    color: '#dc2626',
    bg: '#fee2e2',
    category: '办事',
    desc: '挂失与解挂校园卡',
    hot: true,
  },
  'change-password': {
    icon: KeyRound,
    color: '#d97706',
    bg: '#fef3c7',
    category: '办事',
    desc: '修改一卡通查询密码',
  },
  tianqi: {
    icon: CloudSun,
    color: '#0ea5e9',
    bg: '#e0f2fe',
    category: '信息',
    desc: '校园天气查询',
  },
  sousuo: {
    icon: Search,
    color: '#6366f1',
    bg: '#eef2ff',
    category: '信息',
    desc: '搜索服务与应用',
  },
  richeng: {
    icon: CalendarDays,
    color: '#7c3aed',
    bg: '#f3e8ff',
    category: '学习',
    desc: '课程与日程安排',
  },
  'pay-code': {
    icon: QrCode,
    color: '#059669',
    bg: '#d1fae5',
    category: '生活',
    desc: '校园码付款',
    hot: true,
  },
  'card-bag': {
    icon: CreditCard,
    color: '#0ea5e9',
    bg: '#e0f2fe',
    category: '生活',
    desc: '一卡通余额 · 卡包',
    hot: true,
  },
  bill: {
    icon: ReceiptText,
    color: '#f59e0b',
    bg: '#fef3c7',
    category: '生活',
    desc: '一卡通消费账单',
    hot: true,
  },
  'help-center': {
    icon: HelpCircle,
    color: '#64748b',
    bg: '#f1f5f9',
    category: '办事',
    desc: '常见问题与使用帮助',
  },
  statistics: {
    icon: ClipboardCheck,
    color: '#2563eb',
    bg: '#eff6ff',
    category: '信息',
    desc: '消费统计查询',
  },
  'card-recharge': {
    icon: Wallet,
    color: '#f97316',
    bg: '#ffedd5',
    category: '生活',
    desc: '一卡通卡片充值（校外/非微信渠道可能受限）',
  },
  water: {
    icon: Droplets,
    color: '#0ea5e9',
    bg: '#e0f2fe',
    category: '生活',
    desc: '宿舍冷水查询与缴费',
  },
  electricity: {
    icon: Zap,
    color: '#f59e0b',
    bg: '#fef3c7',
    category: '生活',
    desc: '宿舍电费冷水查询',
    hot: true,
  },
}

const DEFAULT_META: AppMeta = {
  icon: LayoutGrid,
  color: '#2F5D50',
  bg: '#E3ECE6',
  category: '生活',
  desc: '常德学院一卡通服务',
}

export const HBEU_APPS_FALLBACK: HbeuAppItem[] = [
  { appName: '卡包', appCode: 'card-bag', website: '/campus-card/?name=campusCard', bh: 14, appOrder: 1, flagIsLoginRequired: 1 },
  { appName: '账单', appCode: 'bill', website: '/campus-card/?name=billList', bh: 16, appOrder: 2, flagIsLoginRequired: 1 },
  { appName: '付款', appCode: 'pay-code', website: '/plat/?name=pay', bh: 12, appOrder: 3, flagIsLoginRequired: 1 },
  { appName: '卡片充值', appCode: 'card-recharge', website: '/campus-card/?name=cardRecharge', bh: 27, appOrder: 4, flagIsLoginRequired: 1 },
  { appName: '挂失·解挂', appCode: 'card-lost', website: '/campus-card/?name=cardOperation', bh: 3, appOrder: 5, flagIsLoginRequired: 1 },
  { appName: '修改密码', appCode: 'change-password', website: '/campus-card/?name=cardSetPwd', bh: 6, appOrder: 6, flagIsLoginRequired: 1 },
  { appName: '帮助中心', appCode: 'help-center', website: '/plat/?name=help', bh: 19, appOrder: 7, flagIsLoginRequired: 1 },
]

function nativeRouteForHbeuCode(code: string, isElecOrWater: boolean): string | undefined {
  if (isElecOrWater) return '/(tabs)/life?segment=water'
  switch (code) {
    case 'pay-code':
      return '/(tabs)/life?segment=water&action=paycode'
    case 'bill':
    case 'statistics':
      return '/(tabs)/life?segment=water&action=bill'
    case 'card-lost':
      return '/(tabs)/life?segment=water&action=loss'
    case 'change-password':
      return '/(tabs)/life?segment=water&action=changepwd'
    case 'help-center':
      return '/campus-help'
    case 'card-bag':
      return '/(tabs)/life?segment=water'
    default:
      return undefined
  }
}

export function toHbeuServiceApps(items: HbeuAppItem[]): ServiceApp[] {
  const sorted = [...items].sort((a, b) => Number(a.appOrder ?? 999) - Number(b.appOrder ?? 999))
  const result: ServiceApp[] = []
  const seen = new Set<string>()
  for (const item of sorted) {
    const rawUrl = (item.website || '').trim()
    if (!rawUrl) continue
    const code = item.appCode || item.appName
    if (!code || seen.has(code)) continue
    const isElecOrWater =
      /^(electricity|water)/i.test(code) || /电费|冷水|水费/.test(item.appName || '')
    const metaKey = isElecOrWater ? 'electricity' : code
    const meta = HBEU_APP_META[metaKey] ?? DEFAULT_META
    const nativeRoute = nativeRouteForHbeuCode(code, isElecOrWater)
    seen.add(code)
    result.push({
      id: `ykt:${code}`,
      name: item.appName || meta.desc,
      desc: item.appDesc?.trim() || meta.desc,
      url: rawUrl,
      icon: meta.icon,
      color: meta.color,
      bg: meta.bg,
      category: meta.category,
      hot: meta.hot,
      requiresLogin: nativeRoute ? false : Number(item.flagIsLoginRequired ?? 1) !== 0,
      nativeRoute,
      source: 'hbeu',
      hbeuApp: item,
    })
  }
  return result
}

export function buildHbeuAppUrl(app: ServiceApp, token?: string | null): string {
  const raw = app.url.trim()
  if (!raw) return ''
  if (!app.hbeuApp) return raw
  const chargeMatch = /\/charge\/feeitem\/toAppitem\?.*feeitemid=(\d+)/i.exec(raw)
  if (chargeMatch) {
    return `${YKT_BASE}/charge-app/?name=pays&id=${chargeMatch[1]}${
      token ? `&token=${encodeURIComponent(token)}` : ''
    }`
  }
  let url = raw.startsWith('http')
    ? raw
    : `${YKT_BASE}${raw.startsWith('/') ? '' : '/'}${raw}`
  if (token) {
    const hashIndex = url.indexOf('#')
    const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url
    const hash = hashIndex >= 0 ? url.slice(hashIndex) : ''
    const params = [
      `synjones-auth=${encodeURIComponent(token)}`,
      'loginFrom=h5',
      'synAccessSource=h5',
    ]
    if (app.hbeuApp.bh) params.push(`appId=${app.hbeuApp.bh}`)
    url = `${base}${base.includes('?') ? '&' : '?'}${params.join('&')}${hash}`
  }
  return url
}

const EXTRA_APPS: ServiceApp[] = [
  {
    id: 'home',
    name: '常德学院官网',
    desc: '官网聚焦动态 · 原生阅读',
    url: 'https://www.changdecollege.cn/',
    icon: Building2,
    color: '#2F5D50',
    bg: '#E3ECE6',
    category: '信息',
    nativeRoute: '/campus-news?channel=home',
    source: 'mobile',
  },
  {
    id: 'cas',
    name: '统一身份认证',
    desc: '正方云 · 账号激活与认证',
    url: 'https://cas.changdecollege.cn:4443/cas/',
    icon: ShieldCheck,
    color: '#4338ca',
    bg: '#e0e7ff',
    category: '办事',
    source: 'mobile',
  },
  {
    id: 'vr-campus',
    name: 'VR 全景瞰校',
    desc: '360° 校园实景导览',
    url: 'https://www.720yun.com/vr/334j5Ownvk5',
    icon: Compass,
    color: '#0284c7',
    bg: '#e0f2fe',
    category: '信息',
    source: 'mobile',
  },
  {
    id: 'campus-3d',
    name: '校园 3D',
    desc: '常德学院三维模型 · 原生渲染',
    url: '',
    icon: Box,
    color: '#0f766e',
    bg: '#ccfbf1',
    category: '信息',
    nativeRoute: '/campus-3d',
    source: 'mobile',
  },
  {
    id: 'campus-map',
    name: '常院地图',
    desc: '校区平面图 · 原生缩放导览',
    url: 'https://www.changdecollege.cn/xxgk/cydt.htm',
    icon: Map,
    color: '#0f766e',
    bg: '#ccfbf1',
    category: '信息',
    nativeRoute: '/campus-map',
    source: 'mobile',
  },
]

const DESKTOP_APPS: ServiceApp[] = [
  {
    id: 'news',
    name: '学校要闻',
    desc: '常德学院校园新闻 · 原生阅读',
    url: 'https://www.changdecollege.cn/index/xxyw.htm',
    icon: Newspaper,
    color: '#b91c1c',
    bg: '#fee2e2',
    category: '信息',
    nativeRoute: '/campus-news?channel=xxyw',
    source: 'desktop',
  },
  {
    id: 'student-portal',
    name: '在校学生',
    desc: '学生动态与通知 · 原生阅读',
    url: 'https://www.changdecollege.cn/index/zxxs.htm',
    icon: School,
    color: '#2563eb',
    bg: '#eff6ff',
    category: '信息',
    nativeRoute: '/campus-news?channel=zxxs',
    source: 'desktop',
  },
  {
    id: 'phones',
    name: '主要服务电话',
    desc: '校内各部门电话 · 一键拨号',
    url: 'https://www.changdecollege.cn/info/2441/3901.htm',
    icon: Phone,
    color: '#0f766e',
    bg: '#d1fae5',
    category: '信息',
    nativeRoute: '/campus-phones',
    source: 'desktop',
  },
  {
    id: 'yxxt',
    name: '智慧迎新系统',
    desc: '正方新生报到入口',
    url: 'http://yxxt.changdecollege.cn:10035/yxxt/web/xsLogin/login.zf',
    icon: Sparkles,
    color: '#ea580c',
    bg: '#ffedd5',
    category: '办事',
    source: 'desktop',
  },
  {
    id: 'college-xx',
    name: '信息学院',
    desc: '信息学院动态与公告 · 原生阅读',
    url: 'https://www.changdecollege.cn/xxxy/index.htm',
    icon: Monitor,
    color: '#4f46e5',
    bg: '#eef2ff',
    category: '信息',
    nativeRoute: '/campus-news?channel=xxxy',
    source: 'desktop',
  },
  {
    id: 'college-znzz',
    name: '智能制造学院',
    desc: '智能制造学院动态 · 原生阅读',
    url: 'https://www.changdecollege.cn/znzz/index.htm',
    icon: Globe,
    color: '#0369a1',
    bg: '#e0f2fe',
    category: '信息',
    nativeRoute: '/campus-news?channel=znzz',
    source: 'desktop',
  },
  {
    id: 'college-znjz',
    name: '智能建筑学院',
    desc: '智能建筑学院动态 · 原生阅读',
    url: 'https://www.changdecollege.cn/znjz/index.htm',
    icon: Building2,
    color: '#475569',
    bg: '#e2e8f0',
    category: '信息',
    nativeRoute: '/campus-news?channel=znjz',
    source: 'desktop',
  },
  {
    id: 'college-yxy',
    name: '药学院',
    desc: '药学院动态与通知 · 原生阅读',
    url: 'https://www.changdecollege.cn/yxy/index.htm',
    icon: BookOpen,
    color: '#059669',
    bg: '#d1fae5',
    category: '信息',
    nativeRoute: '/campus-news?channel=yxy',
    source: 'desktop',
  },
  {
    id: 'college-glxy',
    name: '管理学院',
    desc: '管理学院动态与通知 · 原生阅读',
    url: 'https://www.changdecollege.cn/glxy/index.htm',
    icon: Landmark,
    color: '#ca8a04',
    bg: '#fef9c3',
    category: '信息',
    nativeRoute: '/campus-news?channel=glxy',
    source: 'desktop',
  },
  {
    id: 'college-jyxy',
    name: '教育学院',
    desc: '教育学院动态与通知 · 原生阅读',
    url: 'https://www.changdecollege.cn/jyxy/index.htm',
    icon: GraduationCap,
    color: '#7c3aed',
    bg: '#f3e8ff',
    category: '信息',
    nativeRoute: '/campus-news?channel=jyxy',
    source: 'desktop',
  },
  {
    id: 'college-rwys',
    name: '人文艺术学院',
    desc: '人文艺术学院动态 · 原生阅读',
    url: 'https://www.changdecollege.cn/rwysxy/index.htm',
    icon: BookOpen,
    color: '#be123c',
    bg: '#ffe4e6',
    category: '信息',
    nativeRoute: '/campus-news?channel=rwysxy',
    source: 'desktop',
  },
  {
    id: 'college-mks',
    name: '马克思主义学院',
    desc: '马克思主义学院动态 · 原生阅读',
    url: 'https://www.changdecollege.cn/mkszy/index.htm',
    icon: Landmark,
    color: '#b91c1c',
    bg: '#fee2e2',
    category: '信息',
    nativeRoute: '/campus-news?channel=mkszy',
    source: 'desktop',
  },
]

export const EXTRA_SERVICE_APPS = EXTRA_APPS
export const DESKTOP_SERVICE_APPS = DESKTOP_APPS

export const EHALL_SERVICE_APPS: ServiceApp[] = [
  {
    id: 'ehall-home',
    name: '融合门户',
    desc: '正方云 · 统一认证办事大厅',
    url: 'https://home.changdecollege.cn:4443/',
    icon: Landmark,
    color: '#2F5D50',
    bg: '#E3ECE6',
    category: '办事',
    hot: true,
    source: 'ehall',
  },
  {
    id: 'ehall-card',
    name: '校园卡与水电',
    desc: '余额 · 账单 · 挂失 · 电费冷水',
    url: `${YKT_BASE}/plat/`,
    icon: CreditCard,
    color: '#0ea5e9',
    bg: '#e0f2fe',
    category: '生活',
    hot: true,
    nativeRoute: '/(tabs)/life?segment=water',
    source: 'ehall',
  },
  {
    id: 'life-paycode',
    name: '校园付款码',
    desc: '食堂超市扫码付款 · 原生刷新',
    url: '',
    icon: QrCode,
    color: '#059669',
    bg: '#d1fae5',
    category: '生活',
    hot: true,
    nativeRoute: '/(tabs)/life?segment=water&action=paycode',
    source: 'ehall',
  },
  {
    id: 'ehall-jwgl',
    name: '课表同步',
    desc: '校内网正方教务 · 课表导入',
    url: '',
    icon: GraduationCap,
    color: '#2563eb',
    bg: '#eff6ff',
    category: '学习',
    hot: true,
    nativeRoute: '/import',
    source: 'ehall',
  },
  {
    id: 'ehall-course',
    name: '超星课程网',
    desc: '网络教学平台与课程超市',
    url: 'https://cdxywljxpt.mh.chaoxing.com/',
    icon: BookOpen,
    color: '#059669',
    bg: '#d1fae5',
    category: '学习',
    hot: true,
    source: 'ehall',
  },
  {
    id: 'ehall-library',
    name: '常院图书馆',
    desc: '超星馆藏门户与数字资源',
    url: 'https://cdxylib2.mh.chaoxing.com',
    icon: Library,
    color: '#7c3aed',
    bg: '#f3e8ff',
    category: '学习',
    hot: true,
    source: 'ehall',
  },
  {
    id: 'ehall-sunshine',
    name: '阳光服务',
    desc: '常德学院阳光服务平台',
    url: 'http://ygfw.changdecollege.cn:10034/',
    icon: CloudSun,
    color: '#ea580c',
    bg: '#ffedd5',
    category: '办事',
    hot: true,
    source: 'ehall',
  },
  {
    id: 'life-hotwater',
    name: '热水与洗衣',
    desc: '易校园 / 青柠热水 · 净享洗衣',
    url: '',
    icon: Flame,
    color: '#b85f2d',
    bg: '#fde8d4',
    category: '生活',
    hot: true,
    nativeRoute: '/(tabs)/life?segment=hotwater',
    source: 'ehall',
  },
  {
    id: 'life-access',
    name: '咕咚门禁',
    desc: '公寓智能门锁快捷入口',
    url: '',
    icon: LockKeyhole,
    color: '#0f766e',
    bg: '#ccfbf1',
    category: '生活',
    hot: true,
    nativeRoute: '/(tabs)/life?segment=access',
    source: 'ehall',
  },
  {
    id: 'info-news',
    name: '校园要闻',
    desc: '常德学院官网新闻原生阅读',
    url: '',
    icon: Newspaper,
    color: '#b91c1c',
    bg: '#fee2e2',
    category: '信息',
    hot: true,
    nativeRoute: '/campus-news',
    source: 'ehall',
  },
  {
    id: 'info-phones',
    name: '校内电话本',
    desc: '各部门联系方式 · 一键拨号',
    url: '',
    icon: Phone,
    color: '#0f766e',
    bg: '#d1fae5',
    category: '信息',
    hot: true,
    nativeRoute: '/campus-phones',
    source: 'ehall',
  },
  {
    id: 'info-map',
    name: '常院地图',
    desc: '高清校园鸟瞰图原生缩放',
    url: '',
    icon: Map,
    color: '#0284c7',
    bg: '#e0f2fe',
    category: '信息',
    nativeRoute: '/campus-map',
    source: 'ehall',
  },
]

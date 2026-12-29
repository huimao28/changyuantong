/** 应用名称与标语 */
export const APP_NAME = '常院通'
export const APP_TAGLINE = '课表 · 水电 · 热水 · 门禁 · 服务大厅'
export const SCHOOL_NAME = '常德学院'

/**
 * 可选的自建更新通道（静态站点，版本清单为 /version.json）。
 * 留空时仅检查你配置的 GitHub 仓库；两者皆留空时“检查更新”提示已是最新版本。
 */
export const UPDATE_BASE_URL = (process.env.EXPO_PUBLIC_UPDATE_URL ?? '').trim()

/**
 * GitHub 仓库（格式 owner/repo），用于检查更新与拉取公告/横幅。
 * 默认指向 huimao28/changyuantong，可通过 EXPO_PUBLIC_GITHUB_REPO 覆盖。
 */
export const GITHUB_REPO = (
  process.env.EXPO_PUBLIC_GITHUB_REPO ?? 'huimao28/changyuantong'
).trim()

/** 开源项目主页 */
export const PROJECT_URL = GITHUB_REPO
  ? `https://github.com/${GITHUB_REPO}`
  : 'https://github.com/huimao28/changyuantong'

/** 灰猫应用官方网站 */
export const OFFICIAL_WEBSITE_URL = 'https://huimaotech.com'

/** 灰猫系列 Sponsor 支持页面 */
export const SPONSOR_URL = 'https://huimaotech.com/sponsor/'

/** 上游开源致谢项目（湖工通 MIT） */
export const UPSTREAM_HUGONGTONG_URL = 'https://github.com/Hiroshi2233/hugongtong'

/**
 * 可选的夸克网盘更新分享链接（如 https://pan.quark.cn/s/xxxx）。
 * 若 GitHub Release 正文中包含 pan.quark.cn 链接，会优先使用该版本对应的夸克链接。
 */
export const QUARK_UPDATE_URL = (
  process.env.EXPO_PUBLIC_QUARK_UPDATE_URL ??
  'https://pan.quark.cn/s/23a2be379a36#/list/share'
).trim()

/** 清单镜像前缀（与微信通知进化一致：直连优先，超时/失败自动切 ghfast.top） */
export const UPDATE_MANIFEST_MIRROR_PREFIX = 'https://ghfast.top/'

/** GitHub 加速镜像（第三方公益节点，失败会自动切换下一个） */
export const GITHUB_MIRROR_PREFIXES = [
  'https://ghfast.top/',
  'https://xsadwsd.kdns.fr/',
  'https://tvv.tw/',
  'https://fastgit.cc/',
  'https://github.ednovas.xyz/',
  'https://gh-proxy.org/',
  'https://ghproxy.net/',
  'https://gh-proxy.com/',
]

/** 青柠生活（常德学院宿舍热水）支付宝小程序配置 */
export const QINGNING_ALIPAY_APP_ID = '2021004164633040'
export const QINGNING_ALIPAY_SCHEME =
  `alipays://platformapi/startapp?appId=${QINGNING_ALIPAY_APP_ID}&page=pages%2Fmain%2Fmain`
export const QINGNING_FALLBACK_URL = 'https://www.wmslz.com/s/fIOqKXf60OE'

/** 咕咚智能门禁默认配置（咕咚网络(北京)有限公司微信小程序） */
export const GUDONG_DEFAULT_NAME = '咕咚智能'
export const GUDONG_DEFAULT_PACKAGE = ''
export const GUDONG_WECHAT_APP_ID = 'wxa281444ec52608e2'
export const GUDONG_WECHAT_ORIGINAL_ID = 'gh_c085d7e7f9fb'
export const GUDONG_WECHAT_DEFAULT_PATH = 'pages/index/index'
export const GUDONG_WECHAT_SHORT_LINK = '#小程序://咕咚智能/Xw2YuvVBpDGSkiu'
export function buildGudongWechatScheme(path = GUDONG_WECHAT_DEFAULT_PATH): string {
  const cleanPath = path.trim().replace(/^\/+/, '')
  return `weixin://dl/business/?appid=${GUDONG_WECHAT_APP_ID}&path=${encodeURIComponent(cleanPath)}`
}

/** 净享洗衣（常德学院宿舍洗衣，杭州唛多网络科技有限公司微信小程序） */
export const LAUNDRY_WECHAT_NAME = '净享洗衣'
export const LAUNDRY_WECHAT_APP_ID = 'wxea0615da71c525ee'
export const LAUNDRY_WECHAT_ORIGINAL_ID = 'gh_be4143b4b24b'
export const LAUNDRY_WECHAT_DEFAULT_PATH = 'pages/index/index'
export function buildLaundryWechatScheme(path = LAUNDRY_WECHAT_DEFAULT_PATH): string {
  const cleanPath = path.trim().replace(/^\/+/, '')
  return `weixin://dl/business/?appid=${LAUNDRY_WECHAT_APP_ID}&path=${encodeURIComponent(cleanPath)}`
}

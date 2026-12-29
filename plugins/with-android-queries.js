const { withAndroidManifest } = require('@expo/config-plugins')

const PACKAGES = [
  'cn.com.yunma.school.app', // 易校园
  'com.tencent.mm', // 微信
  'com.eg.android.AlipayGphone', // 支付宝
  'com.autonavi.minimap', // 高德地图
  'com.baidu.BaiduMap', // 百度地图
  'com.tencent.map', // 腾讯地图
]

const SCHEMES = ['alipays', 'weixin']

/**
 * Android 11+ (API 30+) 强制要求在 AndroidManifest.xml 的 <queries> 中声明目标包名/协议，
 * 否则 Linking.canOpenURL / IntentLauncher 无法解析并拉起第三方 App（如易校园、微信、支付宝）。
 */
module.exports = function withAndroidQueries(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest
    if (!Array.isArray(manifest.queries)) {
      manifest.queries = [{}]
    }
    const queriesNode = manifest.queries[0] || {}
    manifest.queries[0] = queriesNode

    if (!Array.isArray(queriesNode.package)) {
      queriesNode.package = []
    }
    const existingPkgs = new Set(
      queriesNode.package
        .map((item) => item?.$?.['android:name'])
        .filter(Boolean),
    )
    for (const pkg of PACKAGES) {
      if (!existingPkgs.has(pkg)) {
        queriesNode.package.push({ $: { 'android:name': pkg } })
      }
    }

    if (!Array.isArray(queriesNode.intent)) {
      queriesNode.intent = []
    }
    const existingSchemes = new Set(
      queriesNode.intent
        .map((item) => item?.data?.[0]?.$?.['android:scheme'])
        .filter(Boolean),
    )
    for (const scheme of SCHEMES) {
      if (!existingSchemes.has(scheme)) {
        queriesNode.intent.push({
          action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
          data: [{ $: { 'android:scheme': scheme } }],
        })
      }
    }

    return cfg
  })
}

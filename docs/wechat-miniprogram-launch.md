# 常院通：Android 第三方 App 跳转微信小程序限制与方案总结

> 本文档总结了在「常院通」（`com.huinaotech.Changyuantong`）开发与实测过程中，关于**无法直接一键跳转微信小程序**的技术原因、已收集的小程序标识参数、当前替代方案，以及未来实现真·直跳所需的微信开放平台接入条件。

---

## 一、核心原因：为什么不能像支付宝一样直接跳转？

与支付宝小程序不同（支付宝允许外部 App 直接通过 `alipays://platformapi/startapp?appId=...` 拉起，例如「青柠生活」热水小程序可正常直跳），**微信对外部 App 拉起小程序有严格的平台级权限控制**，目前常见的三种「免 SDK 跳转」方式都会受限：

### 1. 明文 URL Scheme（`weixin://dl/business/?appid=...&path=...`）
- **微信官方限制**：目标小程序的开发者必须登录微信公众平台后台（`开发管理 → 开发设置 → 明文 URL Scheme`），**手动将允许被外部拉起的页面路径加入白名单**。
- **实测结果**：
  - 第三方商业小程序（如「咕咚智能」）默认不会开放路径白名单。
  - 强行调起明文 Scheme 时，微信会直接拦截并提示：**「对不起，当前页面无法访问」**。

### 2. 微信分享短链（`#小程序://名称/xxxx`）
- **本质**：这是微信 App 内部识别的文本口令，**不是标准 Android URI Scheme**。
- **限制**：Android 系统 `Linking.openURL` 无法直接用它定位到小程序，只能复制后粘贴到微信聊天（如「文件传输助手」）或微信搜索框中点击打开。

### 3. 加密 URL Scheme / URL Link（`weixin://dl/business/?t=xxxx` / `https://wxaurl.cn/xxxx`）
- **限制**：必须由**目标小程序的开发者服务端**使用该小程序自己的 `AppID + AppSecret` 调用微信接口生成，且默认有 **30 天有效期**（单个链接访问人数也受限）。
- 常院通作为学生侧第三方聚合 App，无法持有对方小程序的 `AppSecret`，因此无法自行生成。

---

## 二、为什么市面上有些 App 可以直接跳转微信小程序？

大厂 App 或部分高校官方 App 能从 App 内一键直达任意小程序，靠的**不是**明文 URL Scheme，而是接入了 **微信开放平台（WeChat Open Platform）移动应用 OpenSDK**：

1. 以**企业 / 个体工商户 / 组织主体**在 [微信开放平台](https://open.weixin.qq.com/) 注册账号并完成开发者资质认证（个人主体目前无法认证，认证费 ¥300/年）。
2. 在开放平台创建「移动应用」，填写 Android 包名与正式版签名 MD5，提交审核通过后获得移动应用 `WX_APP_ID`。
3. 在 Android 端集成官方 SDK（`com.tencent.mm.opensdk:wechat-sdk-android`），调用 `WXLaunchMiniProgram.Req`：
   - 只需传入目标小程序的 **原始 ID（`gh_xxxx`）** 和可选页面路径；
   - **不需要**目标小程序在后台配置明文 Scheme 白名单；
   - **不需要**目标小程序与你的移动应用同主体。

---

## 三、常院通涉及的小程序参数汇总

以下参数均已采集并写入 [src/config.ts](../src/config.ts)：

| 服务 | 平台 | 名称 | AppID | 原始 ID（OpenSDK 必填） | 已知分享短链 / Scheme | 当前状态 |
| --- | --- | --- | --- | --- | --- | --- |
| 宿舍门禁 | 微信小程序 | 咕咚智能 | `wxa281444ec52608e2` | `gh_c085d7e7f9fb` | `#小程序://咕咚智能/Xw2YuvVBpDGSkiu` | 明文 Scheme 未开白名单，会被拦截 |
| 宿舍洗衣 | 微信小程序 | 净享洗衣（净享智能洗衣） | `wxea0615da71c525ee` | `gh_be4143b4b24b` | 暂未配置（支持用户自定义） | 受微信白名单限制，默认走复制+打开微信 |
| 宿舍热水（对照） | 支付宝小程序 | 青柠生活 | `2021004164633040` | — | `alipays://platformapi/startapp?appId=2021004164633040&page=pages%2Fmain%2Fmain` | **可直接跳转**（支付宝无白名单拦截） |

---

## 四、常院通当前采用的稳妥方案

在暂未注册企业主体微信开放平台移动应用的前提下，常院通在 [AccessControlPanel.tsx](../src/components/AccessControlPanel.tsx) 和 [HotWaterPanel.tsx](../src/components/HotWaterPanel.tsx) 中统一采用**双按钮降级策略**：

1. **主按钮（推荐、稳定可用）**：
   - 一键将小程序短链（`#小程序://...`）或小程序名称复制到系统剪贴板；
   - 自动通过 `weixin://`（失败时回退 `intent://#Intent;package=com.tencent.mm;end`）拉起微信；
   - 用户进入微信后直接粘贴到聊天框点击，或在下拉「最近使用的小程序」中点开即可。
2. **次按钮（实验性）**：
   - 保留「尝试 Scheme 直跳」，使用 `weixin://dl/business/?appid=...&path=pages/index/index`；
   - 一旦对方小程序后续在后台放开明文 Scheme 白名单，无需发版即可生效。
3. **自定义入口配置**：
   - 支持在对应面板的「配置入口」中随时粘贴最新的 `#小程序://...` 短链或自定义跳转地址。

---

## 五、后续若接入微信开放平台 OpenSDK 的准备清单

常院通的 Android 正式版签名已经固定，未来若以企业/组织主体申请微信开放平台移动应用，可直接填写以下信息（**不含任何密钥或密码**）：

- **Android 包名（Application ID）**：`com.huinaotech.Changyuantong`
- **微信开放平台应用签名（32 位小写 MD5，无冒号）**：`4fc861bde44dfab1d4ed2bf13099b60e`
- **证书 SHA-1**：`C4:91:CA:FC:08:E6:BA:CA:C3:95:68:6F:72:C2:BC:E8:8A:94:A6:51`
- **证书 SHA-256**：`CB:DD:68:B2:5B:7E:CD:55:4E:82:BD:8A:2E:1D:C3:13:11:94:20:F5:48:35:7B:37:78:51:A7:09:62:08:DC:3C`

### 审核通过后的接入步骤
1. 在微信开放平台拿到移动应用 `WX_APP_ID`（格式 `wx...`）。
2. 为 Expo 项目添加一个轻量 Android 原生模块（Expo Module / Config Plugin），引入 `com.tencent.mm.opensdk:wechat-sdk-android`。
3. 暴露 `launchMiniProgram(userName: string, path?: string)` 给 JS 层：
   - 咕咚门禁传入 `userName = "gh_c085d7e7f9fb"`；
   - 净享洗衣传入 `userName = "gh_be4143b4b24b"`。
4. 将 `AccessControlPanel` 和 `HotWaterPanel` 的主按钮直接切到该原生方法，即可实现真正的「一键直达微信小程序」。

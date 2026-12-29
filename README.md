# 常院通

常德学院校园生活非官方工具（基于开源项目 [Hiroshi2233/hugongtong](https://github.com/Hiroshi2233/hugongtong) 依 MIT 协议适配改造，Expo / React Native）。

## 下载

- 官网：https://huimaotech.com/zh-cn/apps/changyuantong/
- 国内下载（夸克网盘）：https://pan.quark.cn/s/23a2be379a36
- GitHub Release：https://github.com/huimao28/changyuantong/releases/latest

## 主要功能

- **今日与课表**：今日课程、周课表、常德学院校园天气（默认免密钥 Open-Meteo，可选和风天气）。
- **融合门户与正方教务同步**：支持登录常德学院融合门户（`https://home.changdecollege.cn:4443/` / 正方统一身份认证与正方云扫码）；连接校园网进入正方教务（`/jwglxt`）后可一键提取整学期课表，并自动记住校内教务地址。
- **校园卡与水电**：对接新开普（Synjones）校园卡系统，查询校园卡余额、消费账单、宿舍电费、冷水与热水余量。
- **饮水机**：独立页签，一键打开热水/饮水机相关服务（易校园、青柠生活等入口）。
- **咕咚智能门禁（原生开门）**：openId 登录（内置抓包引导，学校列表选择、默认常德学院），支持远程开门、出示动态码、扫码开门与蓝牙开门，不跳小程序。
- **净享智能洗衣（原生直调，开发中）**：洗衣机列表与状态、余额/校园卡支付启动、订单查询；微信充值需回小程序。
- **服务大厅与超星图书馆**：聚合融合门户、一卡通、常德学院超星图书馆（`cdxylib2.mh.chaoxing.com`）、超星课程网（`cdxywljxpt.mh.chaoxing.com`）、阳光服务、智慧迎新、常院地图、VR 全景及各二级学院主页。
- **关于**：「我的」页关于入口，含版本号、官网、GitHub 与三份声明。
- **纸本设计语言**：内嵌思源宋体（OFL 1.1）、4 套浅/深配色主题（常院纸本 / 夜读纸本 / 海盐蓝绿 / 墨玉流光）与液态玻璃底栏。

## 隐私与安全

- 仓库与安装包**不内置任何个人账号、密码、openId、学号、房间或门禁凭证**。
- 账号密码、openId 等凭据只保存在本机 SecureStore，直连学校及对应第三方服务接口，不收集、不上报。
- 隐私政策：https://huimaotech.com/zh-cn/privacy/changyuantong.html
- 用户协议：https://huimaotech.com/zh-cn/privacy/changyuantong-terms.html
- 免责声明：https://huimaotech.com/zh-cn/privacy/changyuantong-disclaimer.html

## 本地运行与打包

环境：Node.js 20+、JDK 17、Android SDK（或使用 Expo EAS 云端构建）。

```bash
npm install
npx expo start
npm run lint
npx tsc --noEmit
```

本地生成 Android 工程并构建：

```bash
npx expo prebuild -p android
npx expo run:android
```

### 可选环境变量

复制 `.env.example` 为 `.env.local`（已被 `.gitignore` 忽略）：

```bash
EXPO_PUBLIC_QWEATHER_API_KEY=和风天气 Key（可选，留空自动使用 Open-Meteo）
EXPO_PUBLIC_QWEATHER_API_HOST=和风天气 Host（可选）
EXPO_PUBLIC_GITHUB_REPO=你自己的 GitHub 仓库 owner/repo（可选，用于更新与公告）
EXPO_PUBLIC_UPDATE_URL=自建静态更新清单地址（可选）
```

## 开源许可与致谢

本项目基于 [Hiroshi2233/hugongtong](https://github.com/Hiroshi2233/hugongtong)（MIT License）改造，完整保留原作者版权与许可协议（见 `LICENSE`）；内嵌思源宋体子集依 SIL Open Font License 1.1 授权（见 `assets/fonts/OFL.txt`）。

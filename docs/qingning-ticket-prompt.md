# 青柠生活票据抓取提示词

复制下面整段发给电脑上的 AI 助手（需在 MuMu 模拟器开启 Root、登录支付宝并打开过「青柠生活」小程序 `2021004164633040` 后使用）：

```text
帮我拿青柠生活支付宝小程序（appId 2021004164633040）的登录票据 uid 和 security，只做这一件事。

我已在电脑 MuMu 模拟器开启 Root、登录支付宝并打开「青柠生活」确认已登录。
通过模拟器 adb（Root）在支付宝私有目录 /data/user/0/com.eg.android.AlipayGphone/files/antkv/<支付宝用户ID>/kv/ 下，搜索包含 ta_ext_pla_security 的 .antkv 文件，提取键 ta_ext_pla_uid 和 ta_ext_pla_security 的值（各 16 位小写十六进制）。
只提取青柠生活的 uid 和 security，不看其他小程序、聊天或支付数据。
只读验证：GET https://smartmgr.hentre.com/acc/view，请求头 Authorization: Basic <uid><security>（uid 与 security 直接相连，共 32 位小写 hex，无冒号、无 Base64）。判断响应 JSON 中的 code 字段：code=0 才交付，code=-99 不要交付。
严禁调用出水（start/end）、支付或下单接口。
交付时只发 uid 和 security 两行纯文本，供我填入常院通饮水机页；不要输出其他账号信息，也不要把票据发到公开渠道。票据有效期未知，失效后按引导重取。
```

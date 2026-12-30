# 净享 code 抓取提示词

复制下面整段发给电脑上的 AI 助手：

```text
帮我拿净享智能洗衣的登录 code，只做这一件事。

电脑微信打开净享小程序，点「我的」确认已登录。
打开微信小程序缓存目录，定位净享 appid wxea0615da71c525ee。
查微信运行时 usrmmkvstorage1 的 cache|login，取最近一次 wx.login code。
只看净享，不看其他小程序和聊天内容。
验证：POST https://server.ricemiso.com/index.php/small_program/user/info，body {"code":"<code>"}，Cookie PHPSESSID=<code>，注意判断响应 JSON 中的 code 字段（HTTP 状态码永远是 200），JSON 的 code=200 才交付，401 不要交付。
交付只发 code 一行，我填常院通净享输入框。code 可能只能保存约 7 天，过期重取。
不要展示其他账号信息，完成后关闭相关窗口。
```

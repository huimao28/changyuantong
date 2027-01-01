# 常院通「常小桃」AI 官方中转 Worker

部署于 Cloudflare Workers，将常院通 App 的对话请求中转至硅基流动（SiliconFlow），并在服务端强制锁定**仅允许使用免费对话模型**，防止误扣付费余额。

## 端点

- 自定义域名：`https://ai.huimaotech.com`
- `GET /health`：健康检查与当前白名单模型
- `GET /v1/models`：返回当前允许的免费模型列表
- `POST /v1/chat/completions`：OpenAI 兼容流式/非流式对话（非白名单模型直接返回 `403`）

## 环境变量与 Secret

| 名称 | 类型 | 说明 |
| --- | --- | --- |
| `SILICONFLOW_API_KEY` | **Secret**（必填） | 硅基流动 API Key（请在 Cloudflare Dashboard 或 `wrangler secret put` 配置） |
| `DEFAULT_MODEL` | Text（可选） | 默认免费模型，默认 `Qwen/Qwen3-8B` |
| `ALLOWED_MODELS` | Text（可选） | 逗号分隔的免费模型白名单，留空使用内置列表 |
| `MAX_TOKENS_CAP` | Text（可选） | 单次最大输出 token 上限，默认 `2048` |
| `APP_CLIENT_TOKEN` | Secret（可选） | 若设置，则要求请求头携带 `Authorization: Bearer <token>` |

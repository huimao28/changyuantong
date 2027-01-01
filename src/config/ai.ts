/**
 * 常小桃 AI 官方中转默认配置（通过环境变量在构建期注入，不把密钥提交到仓库）。
 *
 * 在项目根目录 .env.local 或 GitHub Actions Secrets 中配置：
 *   EXPO_PUBLIC_AI_PROXY_URL=https://你的中转域名/v1
 *   EXPO_PUBLIC_AI_PROXY_KEY=你的中转令牌（可留空，若中转免鉴权）
 *   EXPO_PUBLIC_AI_PROXY_MODEL=deepseek-chat
 *
 * 未注入时，用户也可在 App 内「常小桃 → 右上角设置」中填写自建中转或任意 OpenAI 兼容 BYOK 密钥。
 */
export const AI_MASCOT_NAME = '常小桃'
export const AI_MASCOT_TAGLINE = '常德学院校园 AI 助手 · 课表、天气、余额都能问'

export interface OfficialFreeModel {
  id: string
  label: string
  tag: string
}

/** 官方 Cloudflare 中转允许的硅基流动免费对话模型（与服务端白名单一致） */
export const OFFICIAL_FREE_MODELS: OfficialFreeModel[] = [
  { id: 'Qwen/Qwen3-8B', label: 'Qwen3 8B', tag: '推荐' },
  { id: 'THUDM/GLM-4-9B-0414', label: 'GLM-4 9B', tag: '快速' },
  { id: 'THUDM/GLM-Z1-9B-0414', label: 'GLM-Z1 9B', tag: '推理' },
  { id: 'deepseek-ai/DeepSeek-R1-0528-Qwen3-8B', label: 'DeepSeek-R1 8B', tag: '推理' },
  { id: 'Qwen/Qwen2.5-7B-Instruct', label: 'Qwen2.5 7B', tag: '通用' },
  { id: 'Qwen/Qwen3.5-4B', label: 'Qwen3.5 4B', tag: '轻量' },
]

export const OFFICIAL_AI_PROXY_URL = (
  process.env.EXPO_PUBLIC_AI_PROXY_URL ?? 'https://ai.huimaotech.com/v1'
)
  .trim()
  .replace(/\/+$/, '')

export const OFFICIAL_AI_PROXY_KEY = (process.env.EXPO_PUBLIC_AI_PROXY_KEY ?? '').trim()

export const OFFICIAL_AI_PROXY_MODEL =
  (process.env.EXPO_PUBLIC_AI_PROXY_MODEL ?? '').trim() || OFFICIAL_FREE_MODELS[0].id

export const hasOfficialAiProxy = OFFICIAL_AI_PROXY_URL.length > 0

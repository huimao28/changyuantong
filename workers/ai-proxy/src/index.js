/**
 * 常院通「常小桃」AI 官方中转 Worker（Cloudflare Workers → 硅基流动 SiliconFlow）
 *
 * 安全策略：
 * 1. 严格白名单：仅允许硅基流动 0 元免费对话模型，任何付费 / Pro 模型直接 403 拒绝。
 * 2. 上游密钥仅存于 Cloudflare Worker Encrypted Secret（SILICONFLOW_API_KEY），永不下发客户端。
 * 3. 请求体积上限（64 KB）、消息条数上限（30 条）、max_tokens 上限（2048）与基础单 IP 速率限制。
 * 4. 仅暴露 GET /health、GET /v1/models、POST /v1/chat/completions。
 */

const SILICONFLOW_CHAT_URL = 'https://api.siliconflow.cn/v1/chat/completions'

/**
 * 硅基流动实测免费对话模型白名单（2027-01-01 核对 siliconflow.cn/pricing 实时价格均为 ¥0）
 * 可在 Cloudflare Dashboard 通过环境变量 ALLOWED_MODELS（逗号分隔）覆盖，无需改代码重部署。
 */
const DEFAULT_FREE_MODELS = [
  {
    id: 'Qwen/Qwen3-8B',
    name: 'Qwen3 8B（推荐 · 免费）',
    owned_by: 'Qwen',
    context_length: 131072,
    supports_reasoning: true,
  },
  {
    id: 'THUDM/GLM-4-9B-0414',
    name: 'GLM-4 9B（快速对话 · 免费）',
    owned_by: 'THUDM',
    context_length: 32768,
    supports_reasoning: false,
  },
  {
    id: 'THUDM/GLM-Z1-9B-0414',
    name: 'GLM-Z1 9B（深度推理 · 免费）',
    owned_by: 'THUDM',
    context_length: 131072,
    supports_reasoning: true,
  },
  {
    id: 'deepseek-ai/DeepSeek-R1-0528-Qwen3-8B',
    name: 'DeepSeek-R1 Qwen3-8B（推理 · 免费）',
    owned_by: 'deepseek-ai',
    context_length: 131072,
    supports_reasoning: true,
  },
  {
    id: 'Qwen/Qwen2.5-7B-Instruct',
    name: 'Qwen2.5 7B（经典通用 · 免费）',
    owned_by: 'Qwen',
    context_length: 32768,
    supports_reasoning: false,
  },
  {
    id: 'Qwen/Qwen3.5-4B',
    name: 'Qwen3.5 4B（轻量极速 · 免费）',
    owned_by: 'Qwen',
    context_length: 262144,
    supports_reasoning: true,
  },
]

const MAX_BODY_BYTES = 64 * 1024
const MAX_MESSAGES = 30
const RATE_WINDOW_MS = 60 * 1000
const RATE_MAX_REQUESTS = 20

/** 单实例内存滑动窗口限流（防止突发刷量，零额外存储成本） */
const ipWindowMap = new Map()

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-App-Client',
    'Access-Control-Max-Age': '86400',
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(),
    },
  })
}

function errorResponse(status, message, type = 'invalid_request_error', code = null) {
  return jsonResponse(
    {
      error: {
        message,
        type,
        ...(code ? { code } : {}),
      },
    },
    status,
  )
}

function getAllowedModelList(env) {
  const custom = (env.ALLOWED_MODELS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  if (custom.length > 0) {
    const metaById = new Map(DEFAULT_FREE_MODELS.map((m) => [m.id, m]))
    return custom.map(
      (id) =>
        metaById.get(id) || {
          id,
          name: id,
          owned_by: id.split('/')[0] || 'siliconflow',
          context_length: 32768,
          supports_reasoning: false,
        },
    )
  }
  return DEFAULT_FREE_MODELS
}

function checkRateLimit(ip) {
  const now = Date.now()
  const cutoff = now - RATE_WINDOW_MS
  const list = ipWindowMap.get(ip) || []
  const recent = list.filter((ts) => ts > cutoff)
  if (recent.length >= RATE_MAX_REQUESTS) {
    ipWindowMap.set(ip, recent)
    return false
  }
  recent.push(now)
  ipWindowMap.set(ip, recent)
  if (ipWindowMap.size > 2000) {
    for (const [key, timestamps] of ipWindowMap) {
      if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= cutoff) {
        ipWindowMap.delete(key)
      }
    }
  }
  return true
}

function checkClientAuth(request, env) {
  const requiredToken = (env.APP_CLIENT_TOKEN || '').trim()
  if (!requiredToken) return true
  const auth = request.headers.get('Authorization') || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : auth.trim()
  return token === requiredToken
}

async function handleChatCompletions(request, env) {
  if (!checkClientAuth(request, env)) {
    return errorResponse(401, '未授权的客户端请求', 'authentication_error', 'unauthorized')
  }

  const upstreamKey = (env.SILICONFLOW_API_KEY || '').trim()
  if (!upstreamKey) {
    return errorResponse(
      503,
      '中转服务尚未配置 SILICONFLOW_API_KEY，请在 Cloudflare Worker 设置中添加 Secret',
      'service_unavailable',
      'missing_upstream_key',
    )
  }

  const clientIp =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For') ||
    'unknown'
  if (!checkRateLimit(clientIp)) {
    return errorResponse(
      429,
      '请求过于频繁，请稍等片刻再问常小桃~',
      'rate_limit_error',
      'rate_limited',
    )
  }

  const contentLength = Number(request.headers.get('Content-Length') || '0')
  if (contentLength > MAX_BODY_BYTES) {
    return errorResponse(413, '请求内容过长，请精简上下文后重试', 'invalid_request_error')
  }

  const rawText = await request.text()
  if (rawText.length > MAX_BODY_BYTES) {
    return errorResponse(413, '请求内容过长，请精简上下文后重试', 'invalid_request_error')
  }

  let body
  try {
    body = JSON.parse(rawText)
  } catch {
    return errorResponse(400, '请求体不是有效的 JSON', 'invalid_request_error')
  }

  if (!body || typeof body !== 'object') {
    return errorResponse(400, '请求体格式无效', 'invalid_request_error')
  }

  const allowedModels = getAllowedModelList(env)
  const allowedIds = new Set(allowedModels.map((m) => m.id))
  const defaultModel =
    (env.DEFAULT_MODEL || '').trim() && allowedIds.has((env.DEFAULT_MODEL || '').trim())
      ? env.DEFAULT_MODEL.trim()
      : allowedModels[0].id

  const requestedModel = typeof body.model === 'string' ? body.model.trim() : ''
  const targetModel = requestedModel || defaultModel

  // 严格拦截任何非白名单（付费 / Pro）模型，防止消耗硅基流动付费余额
  if (!allowedIds.has(targetModel)) {
    return errorResponse(
      403,
      `模型「${targetModel}」不在免费模型白名单内，当前仅允许使用硅基流动免费模型：${allowedModels.map((m) => m.id).join(', ')}`,
      'permission_error',
      'model_not_allowed',
    )
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return errorResponse(400, 'messages 不能为空', 'invalid_request_error')
  }

  // 仅保留合法角色和文本内容，防止超大数组或非预期多模态计费负载
  const sanitizedMessages = body.messages
    .slice(-MAX_MESSAGES)
    .filter(
      (m) =>
        m &&
        typeof m === 'object' &&
        (m.role === 'system' || m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0,
    )
    .map((m) => ({
      role: m.role,
      content: m.content.slice(0, 8000),
    }))

  if (sanitizedMessages.length === 0) {
    return errorResponse(400, 'messages 中没有有效的文本消息', 'invalid_request_error')
  }

  const maxTokensCap = Math.max(256, Math.min(4096, Number(env.MAX_TOKENS_CAP || '2048') || 2048))
  const requestedMaxTokens =
    typeof body.max_tokens === 'number' && Number.isFinite(body.max_tokens)
      ? Math.floor(body.max_tokens)
      : 1536
  const maxTokens = Math.max(64, Math.min(maxTokensCap, requestedMaxTokens))

  const temperature =
    typeof body.temperature === 'number' && Number.isFinite(body.temperature)
      ? Math.max(0, Math.min(1.5, body.temperature))
      : 0.7

  const stream = body.stream !== false

  const upstreamPayload = {
    model: targetModel,
    messages: sanitizedMessages,
    stream,
    temperature,
    max_tokens: maxTokens,
  }

  if (typeof body.top_p === 'number' && Number.isFinite(body.top_p)) {
    upstreamPayload.top_p = Math.max(0.05, Math.min(1, body.top_p))
  }
  if (typeof body.enable_thinking === 'boolean') {
    upstreamPayload.enable_thinking = body.enable_thinking
  }

  const upstreamRes = await fetch(SILICONFLOW_CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${upstreamKey}`,
    },
    body: JSON.stringify(upstreamPayload),
  })

  if (!upstreamRes.ok) {
    const errText = await upstreamRes.text().catch(() => '')
    return new Response(errText || JSON.stringify({ error: { message: '上游接口错误' } }), {
      status: upstreamRes.status,
      headers: {
        'Content-Type': upstreamRes.headers.get('Content-Type') || 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...corsHeaders(),
      },
    })
  }

  const resHeaders = new Headers(corsHeaders())
  resHeaders.set(
    'Content-Type',
    upstreamRes.headers.get('Content-Type') ||
      (stream ? 'text/event-stream; charset=utf-8' : 'application/json; charset=utf-8'),
  )
  resHeaders.set('Cache-Control', 'no-cache, no-transform')
  resHeaders.set('X-Relay-Model', targetModel)

  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    headers: resHeaders,
  })
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() })
    }

    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, '') || '/'

    if (request.method === 'GET' && (path === '/' || path === '/health')) {
      const allowedModels = getAllowedModelList(env)
      return jsonResponse({
        ok: true,
        service: 'changyuantong-ai-proxy',
        upstream: 'siliconflow-free-only',
        configured: Boolean((env.SILICONFLOW_API_KEY || '').trim()),
        default_model: (env.DEFAULT_MODEL || '').trim() || allowedModels[0].id,
        allowed_models: allowedModels.map((m) => m.id),
      })
    }

    if (request.method === 'GET' && (path === '/v1/models' || path === '/models')) {
      const allowedModels = getAllowedModelList(env)
      return jsonResponse({
        object: 'list',
        data: allowedModels.map((m) => ({
          id: m.id,
          object: 'model',
          owned_by: m.owned_by,
          name: m.name,
          context_length: m.context_length,
          supports_reasoning: m.supports_reasoning,
          free: true,
        })),
      })
    }

    if (
      request.method === 'POST' &&
      (path === '/v1/chat/completions' || path === '/chat/completions')
    ) {
      return handleChatCompletions(request, env)
    }

    return errorResponse(404, 'Not Found', 'not_found')
  },
}

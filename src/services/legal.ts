import AsyncStorage from '@react-native-async-storage/async-storage'
import { OFFICIAL_WEBSITE_URL } from '../config'

export type LegalDocId = 'terms' | 'privacy' | 'disclaimer'

export interface LegalDocMeta {
  id: LegalDocId
  label: string
  url: string
}

export interface LegalSection {
  title: string
  paragraphs: string[]
}

export interface LegalDocument {
  id: LegalDocId
  label: string
  url: string
  title: string
  meta: string
  intro: string
  sections: LegalSection[]
  fetchedAt: number
}

const BASE = OFFICIAL_WEBSITE_URL.replace(/\/+$/, '')

export const LEGAL_DOC_METAS: LegalDocMeta[] = [
  {
    id: 'terms',
    label: '用户协议',
    url: `${BASE}/zh-cn/privacy/changyuantong-terms.html`,
  },
  {
    id: 'privacy',
    label: '隐私政策',
    url: `${BASE}/zh-cn/privacy/changyuantong.html`,
  },
  {
    id: 'disclaimer',
    label: '免责声明',
    url: `${BASE}/zh-cn/privacy/changyuantong-disclaimer.html`,
  },
]

const CACHE_PREFIX = 'cyt.legal.online.v1.'
const memoryCache = new Map<LegalDocId, LegalDocument>()

export function getLegalDocMeta(id: LegalDocId): LegalDocMeta {
  return LEGAL_DOC_METAS.find((m) => m.id === id) ?? LEGAL_DOC_METAS[0]
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&middot;/gi, '·')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = parseInt(dec, 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/[ \t\r\f\v]+/g, ' ')
      .replace(/\n\s+/g, '\n')
      .trim(),
  )
}

export function parseLegalHtml(meta: LegalDocMeta, html: string): LegalDocument {
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)
  const scope = mainMatch ? mainMatch[1] : html

  const titleMatch = scope.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)
  const title = titleMatch ? stripTags(titleMatch[1]) : `常院通${meta.label}`

  const metaMatch = scope.match(/<p\b[^>]*class=["'][^"']*\bmeta\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i)
  const metaText = metaMatch ? stripTags(metaMatch[1]) : ''

  const articleMatch = scope.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)
  const beforeArticle = articleMatch
    ? scope.slice(0, scope.indexOf(articleMatch[0]))
    : scope.slice(0, scope.search(/<h2\b/i) > -1 ? scope.search(/<h2\b/i) : scope.length)

  const introParts: string[] = []
  const introRe = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi
  let introExec: RegExpExecArray | null
  while ((introExec = introRe.exec(beforeArticle)) !== null) {
    const attrs = introExec[1] ?? ''
    if (/class=["'][^"']*\b(?:eyebrow|meta)\b[^"']*["']/i.test(attrs)) continue
    const text = stripTags(introExec[2])
    if (text) introParts.push(text)
  }
  const intro = introParts.join('\n')

  const articleBody = articleMatch ? articleMatch[1] : scope
  const sections: LegalSection[] = []

  const sectionMatches = Array.from(
    articleBody.matchAll(/<section\b[^>]*>([\s\S]*?)<\/section>/gi),
  )

  const rawBlocks =
    sectionMatches.length > 0
      ? sectionMatches.map((m) => m[1])
      : articleBody.split(/(?=<h2\b)/i).filter((chunk) => /<h2\b/i.test(chunk))

  for (const block of rawBlocks) {
    const h2Match = block.match(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i)
    const sectionTitle = h2Match ? stripTags(h2Match[1]) : ''
    const paragraphs: string[] = []
    const itemRe = /<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi
    let itemExec: RegExpExecArray | null
    while ((itemExec = itemRe.exec(block)) !== null) {
      const tag = itemExec[1].toLowerCase()
      const text = stripTags(itemExec[2])
      if (!text) continue
      paragraphs.push(tag === 'li' ? `• ${text}` : text)
    }
    if (sectionTitle || paragraphs.length > 0) {
      sections.push({ title: sectionTitle, paragraphs })
    }
  }

  if (sections.length === 0 && !intro) {
    throw new Error('未能从官网页面解析出声明正文，请稍后重试。')
  }

  return {
    id: meta.id,
    label: meta.label,
    url: meta.url,
    title,
    meta: metaText,
    intro,
    sections,
    fetchedAt: Date.now(),
  }
}

export function getCachedLegalDocument(id: LegalDocId): LegalDocument | null {
  return memoryCache.get(id) ?? null
}

async function readDiskCache(id: LegalDocId): Promise<LegalDocument | null> {
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${id}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as LegalDocument
    if (parsed && Array.isArray(parsed.sections) && parsed.sections.length > 0) {
      memoryCache.set(id, parsed)
      return parsed
    }
  } catch {
    /* 忽略损坏缓存 */
  }
  return null
}

export async function fetchLegalDocument(
  id: LegalDocId,
  options?: { forceRefresh?: boolean },
): Promise<LegalDocument> {
  const meta = getLegalDocMeta(id)
  if (!options?.forceRefresh) {
    const mem = memoryCache.get(id)
    if (mem) return mem
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12000)
  try {
    const res = await fetch(meta.url, {
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Cache-Control': 'no-cache',
      },
      signal: controller.signal,
    })
    if (!res.ok) {
      throw new Error(`官网返回 HTTP ${res.status}`)
    }
    const html = await res.text()
    const doc = parseLegalHtml(meta, html)
    memoryCache.set(id, doc)
    void AsyncStorage.setItem(`${CACHE_PREFIX}${id}`, JSON.stringify(doc)).catch(() => undefined)
    return doc
  } catch (err) {
    if (!options?.forceRefresh) {
      const disk = await readDiskCache(id)
      if (disk) return disk
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('拉取官网声明超时，请检查网络连接后重试。')
    }
    throw err instanceof Error ? err : new Error('拉取官网声明失败，请稍后重试。')
  } finally {
    clearTimeout(timer)
  }
}

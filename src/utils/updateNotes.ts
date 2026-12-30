export type UpdateInlineSpan =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'code'; text: string }

export type UpdateNoteBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'bullet'; indent: number; spans: UpdateInlineSpan[] }
  | { type: 'paragraph'; spans: UpdateInlineSpan[] }

/** 解析单行中的 **加粗** 与 `行内代码`，剥离原始 Markdown 符号 */
export function parseInlineMarkdown(line: string): UpdateInlineSpan[] {
  const cleaned = line
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
  const spans: UpdateInlineSpan[] = []
  const tokenRe = /(\*\*([^*]+)\*\*|`([^`]+)`|\*([^*]+)\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tokenRe.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      spans.push({ type: 'text', text: cleaned.slice(lastIndex, match.index) })
    }
    if (match[2] !== undefined) {
      spans.push({ type: 'bold', text: match[2] })
    } else if (match[3] !== undefined) {
      spans.push({ type: 'code', text: match[3] })
    } else if (match[4] !== undefined) {
      spans.push({ type: 'text', text: match[4] })
    }
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < cleaned.length) {
    spans.push({ type: 'text', text: cleaned.slice(lastIndex) })
  }

  return spans.length > 0 ? spans : [{ type: 'text', text: cleaned }]
}

/** 剥离所有 Markdown 标记，转成干净纯文本 */
export function stripMarkdownText(line: string): string {
  return line
    .replace(/^#{1,6}\s+/, '')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/(^|\s)\*([^*]+)\*(?=\s|$)/g, '$1$2')
    .trim()
}

/**
 * 将 Release Note Markdown 解析为结构化区块（标题、层级列表、段落），
 * 完整保留全部内容，不再截断，且正确处理 ### 标题、- 列表、**加粗** 与 `代码`。
 */
export function parseUpdateMarkdown(notes: string | undefined | null): UpdateNoteBlock[] {
  if (!notes?.trim()) {
    return [{ type: 'paragraph', spans: [{ type: 'text', text: '优化使用体验，修复已知问题' }] }]
  }

  const lines = notes.replace(/\r\n?/g, '\n').split('\n')
  const blocks: UpdateNoteBlock[] = []

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed) continue
    if (/^[-*_]{3,}$/.test(trimmed)) continue

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/)
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: stripMarkdownText(headingMatch[2]),
      })
      continue
    }

    const leadingSpaces = rawLine.match(/^(\s*)/)?.[1].replace(/\t/g, '  ').length ?? 0
    const bulletMatch = trimmed.match(/^(?:[-*•·]|\d+[.、)])\s+(.+)$/)
    if (bulletMatch) {
      blocks.push({
        type: 'bullet',
        indent: leadingSpaces >= 2 ? 1 : 0,
        spans: parseInlineMarkdown(bulletMatch[1].trim()),
      })
      continue
    }

    blocks.push({
      type: 'paragraph',
      spans: parseInlineMarkdown(trimmed),
    })
  }

  return blocks.length > 0
    ? blocks
    : [{ type: 'paragraph', spans: [{ type: 'text', text: '优化使用体验，修复已知问题' }] }]
}

/** 用于“我的”页等紧凑摘要处的纯文本条目列表（自动剥离 Markdown 符号） */
export function splitUpdateNotes(notes: string | undefined | null): string[] {
  const blocks = parseUpdateMarkdown(notes)
  const items: string[] = []
  for (const block of blocks) {
    if (block.type === 'heading') continue
    const text = block.spans
      .map((s) => s.text)
      .join('')
      .trim()
    if (text) items.push(text)
  }
  return items.length ? items.slice(0, 6) : ['优化使用体验，修复已知问题']
}

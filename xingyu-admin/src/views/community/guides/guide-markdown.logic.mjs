export const COMMUNITY_RULES_SLUG = 'community-rules'
const MD_NAME = /\.(md|markdown|txt)$/i

export function publicGuidePath(slug) {
  return slug === COMMUNITY_RULES_SLUG ? '/rules' : `/guide/${slug || ''}`
}

export function isCommunityRulesSlug(slug) {
  return slug === COMMUNITY_RULES_SLUG
}

export function isGuideMarkdownFileName(name) {
  return MD_NAME.test(String(name || ''))
}

export function readGuideMarkdownFile(file) {
  if (!file || !isGuideMarkdownFileName(file.name)) {
    return Promise.reject(new Error('请上传 .md、.markdown 或 .txt 文件'))
  }
  return file.text()
}

export function imageMarkdown(url, alt = '') {
  return `![${alt}](${url})`
}

export function insertMarkdown(body, start, end, { prefix, suffix = '', placeholder = '' }) {
  const source = String(body ?? '')
  const from = Math.max(0, start ?? 0)
  const to = Math.max(from, end ?? from)
  const before = source.slice(0, from)
  const selected = source.slice(from, to)
  const after = source.slice(to)
  if (
    prefix &&
    suffix &&
    selected.startsWith(prefix) &&
    selected.endsWith(suffix) &&
    selected.length >= prefix.length + suffix.length
  ) {
    const inner = selected.slice(prefix.length, selected.length - suffix.length)
    return { body: `${before}${inner}${after}`, cursor: before.length + inner.length }
  }
  if (prefix && suffix && before.endsWith(prefix) && after.startsWith(suffix)) {
    const nextBefore = before.slice(0, before.length - prefix.length)
    return {
      body: `${nextBefore}${selected}${after.slice(suffix.length)}`,
      cursor: nextBefore.length + selected.length
    }
  }
  const inner = selected || placeholder
  const next = `${before}${prefix}${inner}${suffix}${after}`
  const innerStart = before.length + prefix.length
  return { body: next, cursor: innerStart, cursorEnd: innerStart + inner.length }
}

const BLOCK_PREFIX = /^(?:#{1,3}\s+|>\s+|[-*+]\s+|\d+\.\s+)/

export function toggleLinePrefix(body, start, end, marker) {
  const source = String(body ?? '')
  const token = String(marker ?? '')
  const from = Math.max(0, start ?? 0)
  const to = Math.max(from, end ?? from)
  const lineStart = source.lastIndexOf('\n', Math.max(0, from - 1)) + 1
  const newlineAt = source.indexOf('\n', to)
  const lineEnd = newlineAt === -1 ? source.length : newlineAt
  const block = source.slice(lineStart, lineEnd)
  const lines = block.split('\n')
  const content = lines.filter((line) => line.trim())
  const allPrefixed = token !== '' && content.length > 0 && content.every((line) => line.startsWith(token))
  const nextLines = lines.map((line) => {
    if (!line.trim()) return line
    if (!token || allPrefixed) return line.replace(BLOCK_PREFIX, '')
    const stripped = line.replace(BLOCK_PREFIX, '')
    return `${token}${stripped}`
  })
  const nextBlock = nextLines.join('\n')
  return {
    body: `${source.slice(0, lineStart)}${nextBlock}${source.slice(lineEnd)}`,
    cursor: lineStart + nextBlock.length
  }
}

export function resolveEditorAction(event) {
  const mod = !!(event?.ctrlKey || event?.metaKey)
  const shift = !!event?.shiftKey
  const alt = !!event?.altKey
  const code = String(event?.code || '')
  const key = String(event?.key || '')
  if (mod && !alt && !shift && code === 'KeyB') {
    return { wrap: { prefix: '**', suffix: '**', placeholder: '加粗' } }
  }
  if (mod && !alt && !shift && code === 'KeyI') {
    return { wrap: { prefix: '*', suffix: '*', placeholder: '斜体' } }
  }
  if (mod && !alt && !shift && code === 'KeyE') {
    return { wrap: { prefix: '`', suffix: '`', placeholder: '代码' } }
  }
  if (mod && !alt && !shift && code === 'KeyK') {
    return { wrap: { prefix: '[', suffix: '](https://)', placeholder: '链接文字' } }
  }
  if (mod && shift && !alt && code === 'KeyX') {
    return { wrap: { prefix: '~~', suffix: '~~', placeholder: '删除线' } }
  }
  if (mod && alt && !shift && code === 'Digit2') return { linePrefix: '## ' }
  if (mod && alt && !shift && code === 'Digit3') return { linePrefix: '### ' }
  if (mod && shift && !alt && code === 'Digit8') return { linePrefix: '- ' }
  if (mod && shift && !alt && code === 'Digit7') return { linePrefix: '1. ' }
  if (mod && shift && !alt && (code === 'Period' || key === '>' || key === '.')) {
    return { linePrefix: '> ' }
  }
  if (key === 'Enter' && !mod && !alt && !shift) return { enter: true }
  return null
}

export function continueBlockLine(body, start, end) {
  const source = String(body ?? '')
  const from = Math.max(0, start ?? 0)
  const to = Math.max(from, end ?? from)
  const lineStart = source.lastIndexOf('\n', Math.max(0, from - 1)) + 1
  const newlineAt = source.indexOf('\n', from)
  const lineEnd = newlineAt === -1 ? source.length : newlineAt
  const fullLine = source.slice(lineStart, lineEnd)

  const emptyList = /^(\s*)(?:[-*+]|\d+\.|>(?:\s+)?)\s*$/.exec(fullLine)
  if (emptyList && from <= lineEnd && from >= lineStart) {
    return {
      body: `${source.slice(0, lineStart)}${source.slice(lineEnd)}`,
      cursor: lineStart
    }
  }

  const ul = /^(\s*)[-*+]\s+/.exec(fullLine)
  if (ul) {
    const prefix = `${ul[1]}- `
    const next = `${source.slice(0, from)}\n${prefix}${source.slice(to)}`
    const cursor = from + 1 + prefix.length
    return { body: next, cursor }
  }
  const ol = /^(\s*)(\d+)\.\s+/.exec(fullLine)
  if (ol) {
    const prefix = `${ol[1]}${Number(ol[2]) + 1}. `
    const next = `${source.slice(0, from)}\n${prefix}${source.slice(to)}`
    const cursor = from + 1 + prefix.length
    return { body: next, cursor }
  }
  const quote = /^>\s?/.exec(fullLine)
  if (quote) {
    const next = `${source.slice(0, from)}\n> ${source.slice(to)}`
    const cursor = from + 3
    return { body: next, cursor }
  }
  return null
}

export function applyEditorAction(body, start, end, action) {
  if (!action) return null
  if (action.wrap) return insertMarkdown(body, start, end, action.wrap)
  if (action.linePrefix) return toggleLinePrefix(body, start, end, action.linePrefix)
  if (action.enter) return continueBlockLine(body, start, end)
  return null
}

export const SLASH_ITEMS = [
  { id: 'h2', label: '标题', hint: 'H2', keys: '标题 h2 heading', linePrefix: '## ' },
  { id: 'h3', label: '小标题', hint: 'H3', keys: '小标题 h3', linePrefix: '### ' },
  { id: 'ul', label: '无序列表', hint: '•', keys: '列表 ul bullet', linePrefix: '- ' },
  { id: 'ol', label: '有序列表', hint: '1.', keys: '有序 ol number', linePrefix: '1. ' },
  { id: 'quote', label: '引用', hint: '“', keys: '引用 quote', linePrefix: '> ' },
  { id: 'task', label: '任务', hint: '☑', keys: '任务 todo task', linePrefix: '- [ ] ' },
  { id: 'code', label: '代码块', hint: '{ }', keys: '代码 code fence', snippet: '```\n\n```', cursor: 4 },
  { id: 'hr', label: '分割线', hint: '—', keys: '分割线 hr divider', snippet: '---\n', cursor: 4 }
]

export function slashTokenAt(body, cursor) {
  const source = String(body ?? '')
  const from = Math.max(0, cursor ?? 0)
  const lineStart = source.lastIndexOf('\n', Math.max(0, from - 1)) + 1
  const before = source.slice(lineStart, from)
  const match = /^(\s*)\/([^\s]*)$/.exec(before)
  if (!match) return null
  return {
    lineStart,
    tokenStart: lineStart + match[1].length,
    cursor: from,
    query: match[2]
  }
}

export function filterSlashItems(query) {
  const q = String(query ?? '').trim().toLowerCase()
  if (!q) return SLASH_ITEMS
  return SLASH_ITEMS.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.keys.includes(q) ||
      item.hint.toLowerCase().includes(q)
  )
}

export function applySlashItem(body, token, item) {
  const source = String(body ?? '')
  if (!token || !item) return { body: source, cursor: token?.cursor ?? 0 }
  const before = source.slice(0, token.tokenStart)
  const after = source.slice(token.cursor)
  if (item.snippet) {
    const cursor = before.length + (item.cursor ?? item.snippet.length)
    return { body: `${before}${item.snippet}${after}`, cursor }
  }
  const prefix = item.linePrefix ?? ''
  return { body: `${before}${prefix}${after}`, cursor: before.length + prefix.length }
}

function countOccurrences(text, token) {
  let count = 0
  let index = 0
  while ((index = text.indexOf(token, index)) !== -1) {
    count += 1
    index += token.length
  }
  return count
}

function countChar(text, char) {
  let count = 0
  for (const item of text) if (item === char) count += 1
  return count
}

function currentLineAt(body, cursor) {
  const source = String(body ?? '')
  const at = Math.max(0, Math.min(Number(cursor) || 0, source.length))
  const lineStart = source.lastIndexOf('\n', Math.max(0, at - 1)) + 1
  const newlineAt = source.indexOf('\n', at)
  const lineEnd = newlineAt === -1 ? source.length : newlineAt
  return {
    line: source.slice(lineStart, lineEnd),
    column: Math.max(0, Math.min(at - lineStart, lineEnd - lineStart)),
    lineStart
  }
}

function isInsideFence(source, lineStart) {
  const before = source.slice(0, lineStart)
  let fences = 0
  for (const line of before.split(/\r?\n/)) {
    if (/^ {0,3}```/.test(line)) fences += 1
  }
  return fences % 2 === 1
}

export function activeInlineMarks(body, cursor) {
  const source = String(body ?? '')
  const { line, column, lineStart } = currentLineAt(source, cursor)
  if (/^\s*```/.test(line) || isInsideFence(source, lineStart)) return []
  const before = line.slice(0, column)
  const after = line.slice(column)
  const marks = []
  const doubleStars = countOccurrences(before, '**')
  if (doubleStars % 2 === 1) marks.push('bold')
  if ((countChar(before, '*') - doubleStars * 2) % 2 === 1) marks.push('italic')
  if (countOccurrences(before, '~~') % 2 === 1) marks.push('strike')
  if (countChar(before, '`') % 2 === 1) marks.push('code')
  const openBracket = before.lastIndexOf('[')
  if (openBracket !== -1 && !before.slice(openBracket).includes(']') && after.includes('](')) {
    marks.push('link')
  }
  return marks
}

export function activeBlockKind(body, cursor) {
  const { line } = currentLineAt(String(body ?? ''), cursor)
  if (/^\s*###\s/.test(line)) return 'h3'
  if (/^\s*##\s/.test(line)) return 'h2'
  if (/^\s*>\s?/.test(line)) return 'quote'
  if (/^\s*[-*+]\s/.test(line)) return 'ul'
  if (/^\s*\d+\.\s/.test(line)) return 'ol'
  return 'p'
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function inline(raw) {
  let out = escapeHtml(raw)
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>')
  out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>')
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  out = out.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')
  out = out.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, url) => {
    if (!/^(https?:|\/)/i.test(url)) return escapeHtml(`![${alt}](${url})`)
    return `<img alt="${escapeHtml(alt)}" src="${escapeHtml(url)}">`
  })
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
    if (!/^(https?:|\/|#|mailto:)/i.test(url)) return label
    return `<a href="${escapeHtml(url)}">${label}</a>`
  })
  return out
}

export function renderGuideMarkdownPreview(source) {
  const lines = String(source ?? '').split(/\r?\n/)
  const html = []
  const list = []
  const quotes = []
  let listOrdered = false
  let inFence = false
  const fence = []

  const flushList = () => {
    if (!list.length) return
    const tag = listOrdered ? 'ol' : 'ul'
    html.push(`<${tag}>${list.map((item) => `<li>${inline(item)}</li>`).join('')}</${tag}>`)
    list.length = 0
  }

  const flushQuotes = () => {
    if (!quotes.length) return
    const inner = quotes.map((item) => `<p>${inline(item)}</p>`).join('')
    html.push(`<blockquote>${inner}</blockquote>`)
    quotes.length = 0
  }

  for (const raw of lines) {
    if (inFence) {
      if (/^ {0,3}```/.test(raw)) {
        html.push(`<pre><code>${escapeHtml(fence.join('\n'))}</code></pre>`)
        fence.length = 0
        inFence = false
      } else {
        fence.push(raw)
      }
      continue
    }
    if (/^ {0,3}```/.test(raw)) {
      flushList()
      flushQuotes()
      inFence = true
      continue
    }
    if (/^ {0,3}(-{3,}|\*{3,}|_{3,})\s*$/.test(raw)) {
      flushList()
      flushQuotes()
      html.push('<hr>')
      continue
    }
    const heading = /^(#{2,3})\s+(.+)$/.exec(raw.trim())
    if (heading) {
      flushList()
      flushQuotes()
      const level = heading[1].length
      html.push(`<h${level}>${inline(heading[2])}</h${level}>`)
      continue
    }
    const quote = /^ {0,3}>\s?(.*)$/.exec(raw)
    if (quote) {
      flushList()
      quotes.push(quote[1])
      continue
    }
    flushQuotes()
    const ol = /^\s*\d+\.\s+(.+)$/.exec(raw)
    if (ol) {
      if (list.length && !listOrdered) flushList()
      listOrdered = true
      list.push(ol[1])
      continue
    }
    const ul = /^\s*[-*+]\s+(.+)$/.exec(raw)
    if (ul) {
      if (list.length && listOrdered) flushList()
      listOrdered = false
      list.push(ul[1])
      continue
    }
    flushList()
    if (!raw.trim()) continue
    html.push(`<p>${inline(raw.trim())}</p>`)
  }
  if (inFence) html.push(`<pre><code>${escapeHtml(fence.join('\n'))}</code></pre>`)
  flushQuotes()
  flushList()
  return html.join('')
}

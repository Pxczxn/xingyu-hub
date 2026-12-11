import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  activeBlockKind,
  activeInlineMarks,
  applyEditorAction,
  applySlashItem,
  continueBlockLine,
  filterSlashItems,
  imageMarkdown,
  insertMarkdown,
  isCommunityRulesSlug,
  isGuideMarkdownFileName,
  publicGuidePath,
  readGuideMarkdownFile,
  renderGuideMarkdownPreview,
  resolveEditorAction,
  slashTokenAt,
  toggleLinePrefix
} from '../src/views/community/guides/guide-markdown.logic.mjs'

test('community-rules public path stays on /rules', () => {
  assert.equal(publicGuidePath('community-rules'), '/rules')
  assert.equal(publicGuidePath('getting-started'), '/guide/getting-started')
  assert.equal(isCommunityRulesSlug('community-rules'), true)
  assert.equal(isCommunityRulesSlug('creating'), false)
})

test('accepts markdown file names and reads their text', async () => {
  assert.equal(isGuideMarkdownFileName('公约.md'), true)
  assert.equal(isGuideMarkdownFileName('notes.TXT'), true)
  assert.equal(isGuideMarkdownFileName('photo.png'), false)
  const file = { name: 'page.md', text: async () => '## 标题\n\n**星友**' }
  assert.equal(await readGuideMarkdownFile(file), '## 标题\n\n**星友**')
  await assert.rejects(() => readGuideMarkdownFile({ name: 'x.png', text: async () => 'nope' }), /请上传/)
})

test('inserts markdown around the current selection', () => {
  assert.deepEqual(insertMarkdown('你好世界', 2, 4, { prefix: '**', suffix: '**', placeholder: '加粗' }), {
    body: '你好**世界**',
    cursor: 4,
    cursorEnd: 6
  })
  assert.equal(imageMarkdown('/files/a.png', '封面'), '![封面](/files/a.png)')
})

test('bold/italic/code unwrap when markers already wrap the selection', () => {
  assert.equal(insertMarkdown('请记住 **星友**。', 4, 10, { prefix: '**', suffix: '**' }).body, '请记住 星友。')
  assert.equal(insertMarkdown('请记住 **星友**。', 6, 8, { prefix: '**', suffix: '**' }).body, '请记住 星友。')
  assert.equal(insertMarkdown('用 `code` 标记', 2, 8, { prefix: '`', suffix: '`' }).body, '用 code 标记')
})

test('quote/heading/list toggle the current line instead of inserting a placeholder', () => {
  assert.equal(toggleLinePrefix('在这里，遇见好内容。', 0, 0, '> ').body, '> 在这里，遇见好内容。')
  assert.equal(toggleLinePrefix('> 在这里，遇见好内容。', 0, 3, '> ').body, '在这里，遇见好内容。')
  assert.equal(
    toggleLinePrefix('欢迎来到星语。\n在这里，遇见好内容。', 10, 10, '> ').body,
    '欢迎来到星语。\n> 在这里，遇见好内容。'
  )
  assert.equal(toggleLinePrefix('从感兴趣的内容开始', 0, 0, '## ').body, '## 从感兴趣的内容开始')
  assert.equal(toggleLinePrefix('## 从感兴趣的内容开始', 0, 0, '- ').body, '- 从感兴趣的内容开始')
  assert.equal(toggleLinePrefix('1. 打开探索', 0, 0, '- ').body, '- 打开探索')
})

test('preview renders emphasis, headings, lists and fenced code as HTML', () => {
  const html = renderGuideMarkdownPreview('## 总则\n\n请记住 **星友** 和 *寻星者*。\n\n1. 一项\n2. 二项\n\n```\n<a>\n```\n\n> 引用')
  assert.match(html, /<h2>总则<\/h2>/)
  assert.match(html, /<strong>星友<\/strong>/)
  assert.match(html, /<em>寻星者<\/em>/)
  assert.match(html, /<ol><li>一项<\/li><li>二项<\/li><\/ol>/)
  assert.match(html, /<pre><code>&lt;a&gt;<\/code><\/pre>/)
  assert.match(html, /<blockquote><p>引用<\/p><\/blockquote>/)
  assert.match(renderGuideMarkdownPreview('~~旧稿~~\n\n---'), /<del>旧稿<\/del>/)
  assert.match(renderGuideMarkdownPreview('~~旧稿~~\n\n---'), /<hr>/)
  assert.equal(renderGuideMarkdownPreview('<script>alert(1)</script>').includes('<script>'), false)
})

test('preview merges consecutive quote lines into one blockquote', () => {
  const html = renderGuideMarkdownPreview('> 第一行\n> 第二行\n\n正文')
  assert.match(html, /<blockquote><p>第一行<\/p><p>第二行<\/p><\/blockquote>/)
  assert.match(html, /<p>正文<\/p>/)
})

test('Feishu-style shortcuts map to wrap and line formats', () => {
  assert.deepEqual(resolveEditorAction({ code: 'KeyB', ctrlKey: true, key: 'b' }), {
    wrap: { prefix: '**', suffix: '**', placeholder: '加粗' }
  })
  assert.equal(resolveEditorAction({ code: 'KeyI', metaKey: true, key: 'i' }).wrap.prefix, '*')
  assert.equal(resolveEditorAction({ code: 'Digit2', ctrlKey: true, altKey: true, key: '2' }).linePrefix, '## ')
  assert.equal(resolveEditorAction({ code: 'Digit8', ctrlKey: true, shiftKey: true, key: '8' }).linePrefix, '- ')
  assert.equal(resolveEditorAction({ code: 'Digit7', ctrlKey: true, shiftKey: true, key: '7' }).linePrefix, '1. ')
  assert.equal(resolveEditorAction({ code: 'Period', ctrlKey: true, shiftKey: true, key: '>' }).linePrefix, '> ')
  assert.equal(resolveEditorAction({ code: 'KeyK', ctrlKey: true, key: 'k' }).wrap.suffix, '](https://)')
  assert.equal(resolveEditorAction({ key: 'Enter' }).enter, true)
  assert.equal(resolveEditorAction({ code: 'KeyB', ctrlKey: true, shiftKey: true, key: 'B' }), null)
  const bolded = applyEditorAction('星语', 0, 2, resolveEditorAction({ code: 'KeyB', ctrlKey: true, key: 'b' }))
  assert.equal(bolded.body, '**星语**')
})

test('Enter continues lists and quotes, and leaves an empty item', () => {
  assert.equal(continueBlockLine('- 一项', 4, 4).body, '- 一项\n- ')
  assert.equal(continueBlockLine('1. 打开', 5, 5).body, '1. 打开\n2. ')
  assert.equal(continueBlockLine('> 引用', 4, 4).body, '> 引用\n> ')
  assert.equal(continueBlockLine('- ', 2, 2).body, '')
  assert.equal(continueBlockLine('普通段落', 2, 2), null)
})

test('slash menu reads /query on the current line and inserts a block', () => {
  assert.deepEqual(slashTokenAt('/', 1), { lineStart: 0, tokenStart: 0, cursor: 1, query: '' })
  assert.equal(slashTokenAt('正文 /标题', 3), null)
  assert.equal(filterSlashItems('h2')[0].id, 'h2')
  assert.equal(filterSlashItems('引用')[0].id, 'quote')
  const token = slashTokenAt('前言\n/h2', '前言\n/h2'.length)
  assert.equal(applySlashItem('前言\n/h2', token, { id: 'h2', linePrefix: '## ' }).body, '前言\n## ')
  assert.equal(
    applySlashItem('/', slashTokenAt('/', 1), { id: 'code', snippet: '```\n\n```', cursor: 4 }).body,
    '```\n\n```'
  )
})

test('activeInlineMarks reflects the marks wrapping the caret', () => {
  const bold = '这是 **加粗** 文本'
  assert.deepEqual(activeInlineMarks(bold, bold.indexOf('加')), ['bold'])
  assert.deepEqual(activeInlineMarks(bold, 1), [])
  const italic = '这是 *斜体* 文本'
  assert.deepEqual(activeInlineMarks(italic, italic.indexOf('斜')), ['italic'])
  const boldItalic = '这是 ***二者*** 文本'
  assert.deepEqual(activeInlineMarks(boldItalic, boldItalic.indexOf('二')), ['bold', 'italic'])
  const strike = '这是 ~~删除~~ 文本'
  assert.deepEqual(activeInlineMarks(strike, strike.indexOf('删')), ['strike'])
  const code = '这是 `代码` 文本'
  assert.deepEqual(activeInlineMarks(code, code.indexOf('代')), ['code'])
  const link = '看 [探索](https://example.com) 吧'
  assert.deepEqual(activeInlineMarks(link, link.indexOf('探')), ['link'])
})

test('activeInlineMarks is line-scoped and ignores fenced code', () => {
  const multi = '**加粗**\n普通行'
  const secondLineCaret = multi.indexOf('普通')
  assert.deepEqual(activeInlineMarks(multi, secondLineCaret + 1), [])
  const fenced = '```\n**不是加粗**\n```'
  assert.deepEqual(activeInlineMarks(fenced, fenced.indexOf('不是')), [])
})

test('activeBlockKind reads the current line block type', () => {
  assert.equal(activeBlockKind('## 主标题', 4), 'h2')
  assert.equal(activeBlockKind('### 小标题', 5), 'h3')
  assert.equal(activeBlockKind('> 引用行', 3), 'quote')
  assert.equal(activeBlockKind('- 列表项', 3), 'ul')
  assert.equal(activeBlockKind('1. 编号项', 4), 'ol')
  assert.equal(activeBlockKind('普通正文', 2), 'p')
  const multi = '## 标题\n普通正文'
  assert.equal(activeBlockKind(multi, multi.indexOf('普通') + 1), 'p')
})

test('preview keeps bold, lists, headings, quotes and links from real guide copy', () => {
  const html = renderGuideMarkdownPreview(`**星语**是社区。

> 有人在这里寻找星辰。

## 从感兴趣的内容开始

1. 打开**探索**
2. 放进**书架**

- **星友**：已经加入的人。
- **访客**：尚未登录。

看 [探索](https://example.com) 和 \`创作中心\`。`)
  assert.match(html, /<strong>星语<\/strong>/)
  assert.match(html, /<blockquote><p>有人在这里寻找星辰。<\/p><\/blockquote>/)
  assert.match(html, /<h2>从感兴趣的内容开始<\/h2>/)
  assert.match(html, /<ol><li>打开<strong>探索<\/strong><\/li><li>放进<strong>书架<\/strong><\/li><\/ol>/)
  assert.match(html, /<ul><li><strong>星友<\/strong>：已经加入的人。<\/li><li><strong>访客<\/strong>：尚未登录。<\/li><\/ul>/)
  assert.match(html, /<a href="https:\/\/example.com">探索<\/a>/)
  assert.match(html, /<code>创作中心<\/code>/)
})

export const COMMUNITY_RULES_SLUG: 'community-rules'
export function publicGuidePath(slug: string): string
export function isCommunityRulesSlug(slug: string): boolean
export function isGuideMarkdownFileName(name: string): boolean
export function readGuideMarkdownFile(file: { name: string; text: () => Promise<string> }): Promise<string>
export function imageMarkdown(url: string, alt?: string): string
export function insertMarkdown(
  body: string,
  start: number,
  end: number,
  snippet: { prefix: string; suffix?: string; placeholder?: string }
): { body: string; cursor: number }
export function renderGuideMarkdownPreview(source: string): string
export function activeInlineMarks(body: string, cursor: number): Array<'bold' | 'italic' | 'strike' | 'code' | 'link'>
export function activeBlockKind(body: string, cursor: number): 'p' | 'h2' | 'h3' | 'quote' | 'ul' | 'ol'

export interface EditorAction {
  wrap?: { prefix: string; suffix?: string; placeholder?: string }
  linePrefix?: string
  enter?: boolean
}
export interface SlashToken {
  lineStart: number
  tokenStart: number
  cursor: number
  query: string
}
export interface SlashItem {
  id: string
  label: string
  hint: string
  keys: string
  linePrefix?: string
  snippet?: string
  cursor?: number
}
export function applyEditorAction(body: string, start: number, end: number, action: EditorAction | null): { body: string; cursor: number; cursorEnd?: number } | null
export function resolveEditorAction(event: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean; code?: string; key?: string }): EditorAction | null
export function continueBlockLine(body: string, start: number, end: number): { body: string; cursor: number } | null
export function toggleLinePrefix(body: string, start: number, end: number, marker: string): { body: string; cursor: number }
export function slashTokenAt(body: string, cursor: number): SlashToken | null
export function filterSlashItems(query: string): SlashItem[]
export function applySlashItem(body: string, token: SlashToken | null, item: Partial<SlashItem> | null): { body: string; cursor: number }

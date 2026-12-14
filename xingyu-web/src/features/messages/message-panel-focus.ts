/*
 * Which conversation the header card is showing right now.
 *
 * The shell skips a message toast for the conversation the reader is already
 * looking at, and the two mailbox surfaces (the header card, the /messages
 * page) both publish what they have open here.
 *
 * 2026-12-14：这里原本还有一套 requestMessagePanel/subscribeMessagePanel 的
 * "交接"机制，专供 `/messages` 打开头部卡片：路由页把目标推过去，自己则
 * navigate 离开（首次访问直接回首页）。它使 URL 与内容不一致——刷新、收藏、
 * 分享全部失效。`/messages` 现在渲染真实页面（MailboxPage），交接机制没有
 * 存在的理由，已随之删除。
 */

let focusedConversationId: string | null = null;

export function setMessagePanelFocus(conversationId: string | null): void {
  focusedConversationId = conversationId;
}

export function getMessagePanelFocus(): string | null {
  return focusedConversationId;
}

export function resetMessagePanel(): void {
  focusedConversationId = null;
}

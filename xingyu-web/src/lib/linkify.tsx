import type { ReactNode } from "react";

/*
 * 纯文本正文里的裸 URL 自动转链接（2026-12-08，用户："输入链接可以识别链接"）。
 *
 * 动态是纯文本流，不做 markdown：发布框里贴一个 URL，读出来就该是可以点的。
 * 只识别 http(s) 显式协议——`example.com` 这种裸域名不转（容易把句号当链接尾巴）。
 * URL 匹配排除全部 CJK 字符（统一表意文字 + CJK 标点 + 全角标点）：链接在野外
 * 不含 CJK（国际化域名是 Punycode），这样 `https://a.b。明天见` 的句读和后文
 * 不会被扫进链接；半角尾随标点（`,.` 等）由尾随修剪处理。
 *
 * 返回值是 ReactNode（字符串分段 + 锚点），交给 whitespace-pre-wrap 的容器，
 * 换行原样保留；没有 URL 时原字符串返回，调用处的渲染结构不变。锚点统一新
 * 标签打开 + stopPropagation：动态 Feed 的正文块自己是一个 role="link"（点击
 * 进详情），链接点击不能冒泡把它也触发。
 */

const URL_PATTERN =
  /https?:\/\/[^\s"'<>（）【】《》「」『』\u3000-\u303f\uff00-\uffef\u4e00-\u9fff]+/g;
/* 半角尾随标点不算 URL 的一部分。 */
const TRAILING_PUNCTUATION = /["'.,;:!?)\]}]+$/;

export function renderLinkifiedText(text: string): ReactNode {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const start = match.index ?? 0;
    const raw = match[0];
    const trailing = raw.match(TRAILING_PUNCTUATION)?.[0] ?? "";
    const url = raw.slice(0, raw.length - trailing.length);
    if (!url) continue;
    if (start > cursor) nodes.push(text.slice(cursor, start));
    nodes.push(
      <a
        key={`${url}:${start}`}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => event.stopPropagation()}
        className="break-all text-accent-strong underline decoration-accent-line/60 underline-offset-2 transition-colors hover:decoration-accent-strong"
      >
        {url}
      </a>,
    );
    cursor = start + url.length + trailing.length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  if (nodes.length === 0) return text;
  if (nodes.length === 1 && typeof nodes[0] === "string") return nodes[0];
  return nodes;
}

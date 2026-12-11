import { cn } from "@/lib/cn";

/*
 * Reading-column typography shared by every content reader that uses
 * `ArticleMarkdownBody`. Kept next to the preference store so article / guide
 * pages do not each copy a descendant-selector stack.
 */
export const READER_BODY_TYPOGRAPHY = cn(
  "[&_.article-body]:leading-[var(--reader-line-height)]",
  "[&_.article-body_p]:leading-[var(--reader-line-height)]",
  "[&_.article-body>*+*]:mt-[1.15em]",
  "[&_.article-body_h2]:[margin-top:max(3rem,calc(var(--reading-body-size)*2.667))]",
  "[&_.article-body_h2]:mb-4",
  "[&_.article-body_h2]:text-[1.5556em]",
  "[&_.article-body_h3]:text-[1.2em]",
  "[&_.article-body_blockquote]:border-l-[3px]",
  "[&_.article-body_ol]:gap-2",
  "[&_.article-body_ul]:gap-2",
  "[&_.article-body_ol]:pl-[1.5em]",
  "[&_.article-body_ul]:pl-[1.5em]",
);

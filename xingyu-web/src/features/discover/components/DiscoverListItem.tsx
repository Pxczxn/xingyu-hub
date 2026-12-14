import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { Link } from "react-router-dom";
import { Bookmark, Heart, MessageSquare } from "lucide-react";
import type { ContentSummary } from "@/api/common.types";
import { contentHref } from "@/components/shared/ContentCard";
import { cn } from "@/lib/cn";
import { formatDateTime, formatRelativeTime } from "@/lib/relative-time";

/*
 * 发现列表的一行。整行可点：普通左键在发现页就地打开阅读层，其余点击交回浏览器。
 *
 * 2026-12-14：这一行此前是 `<div role="button">`。可点、可聚焦、键盘可用，但
 * **不是链接**：⌘/Ctrl 点击开不了新标签，右键没有「复制链接」，中键也无效——
 * 读者想"留着待会儿看"时，唯一的路是先进抽屉再点一次「查看详情」。
 * 现在外层是真正的 `<Link>`：普通左键 preventDefault 后仍走就地阅读（本页的
 * 产品选择），带修饰键的点击 / 中键 / 右键菜单完全不拦。读屏也会念「链接」，
 * 而不是「按钮」——它本来就把人带到一篇内容去。
 */

interface DiscoverListItemProps {
  item: ContentSummary;
  onToggleExpand: () => void;
  className?: string;
  /*
   * 元信息行首的类型徽章（文章/系列/动态）。推荐页是混合流，「这是什么类型」
   * 是读者的第一识别要素，值得一个安静的小胶囊；文章页（?type=ARTICLE）整页
   * 都是文章，徽章成了每行重复一遍的废话，传 false 关掉——这也是推荐页和
   * 文章页之间为数不多的可感知差异。
   */
  showTypeBadge?: boolean;
}

/*
 * 上传占位图几乎是一整块纯色（测试封面会写着 upload）。缩到 16×16 后亮度方差很低。
 * 真实照片的方差远高于这个门槛。跨域图读不了像素时保留原图。
 */
function isFlatPlate(image: HTMLImageElement): boolean {
  try {
    const size = 16;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return false;
    context.drawImage(image, 0, 0, size, size);
    const { data } = context.getImageData(0, 0, size, size);
    let sum = 0;
    let sumSq = 0;
    const count = size * size;
    for (let index = 0; index < data.length; index += 4) {
      const luminance = 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];
      sum += luminance;
      sumSq += luminance * luminance;
    }
    const mean = sum / count;
    // 实测上传占位图约 170；街景、食物一类封面会到数千。
    return sumSq / count - mean * mean < 400;
  } catch {
    return false;
  }
}

export function DiscoverListItem({
  item,
  onToggleExpand,
  className,
  showTypeBadge = true,
}: DiscoverListItemProps) {
  const coverRef = useRef<HTMLImageElement>(null);
  const cover = item.cover?.trim() ?? "";
  const [trackedCover, setTrackedCover] = useState(cover);
  const [verdict, setVerdict] = useState<"pending" | "show" | "hide">("pending");
  if (cover !== trackedCover) {
    setTrackedCover(cover);
    setVerdict("pending");
  }

  useEffect(() => {
    if (!cover || verdict === "hide") return;
    const image = coverRef.current;
    if (!image) return;
    const judge = () => {
      if (image.naturalWidth === 0) {
        setVerdict("hide");
        return;
      }
      setVerdict(isFlatPlate(image) ? "hide" : "show");
    };
    const reject = () => setVerdict("hide");
    if (image.complete) judge();
    else {
      image.addEventListener("load", judge);
      image.addEventListener("error", reject);
    }
    return () => {
      image.removeEventListener("load", judge);
      image.removeEventListener("error", reject);
    };
  }, [cover, verdict]);
  const typeLabel =
    item.objectType === "SERIES" ? "星册" : item.objectType === "MOMENT" ? "此刻" : "文章";

  return (
    <Link
      to={contentHref(item)}
      /*
       * 只有「干净的左键」被改写成就地展开。修饰键点击、非主键点击、
       * 以及已被前序处理器 preventDefault 的点击一律不动，浏览器按链接的
       * 默认行为处理（新标签 / 新窗口 / 复制链接）。
       */
      onClick={(event: ReactMouseEvent<HTMLAnchorElement>) => {
        if (event.defaultPrevented) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (event.button !== 0) return;
        event.preventDefault();
        onToggleExpand();
      }}
      className={cn(
        "discover-row group -mx-3 flex cursor-pointer items-start gap-6 rounded-card px-3 py-5 text-left transition-colors hover:bg-surface-sunken/60 focus-ring",
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <h3 className="text-h3 text-primary break-words">{item.title}</h3>
        {item.summary ? (
          <p className="discover-summary mt-2 line-clamp-2 text-meta leading-6 text-muted-foreground">
            {item.summary}
          </p>
        ) : null}
        <p className="mt-4 flex flex-wrap items-center gap-y-1 text-caption text-foreground-soft">
          {[
            /*
             * 类型徽章：混合流里的第一识别要素，做成安静的描边胶囊。文章页不传，
             * 整页都是文章时它只是噪音。
             */
            showTypeBadge ? (
              <span
                key="type"
                className="rounded-chip border border-border/70 px-1.5 py-px text-foreground-subtle"
              >
                {typeLabel}
              </span>
            ) : null,
            item.authorName ? <span key="author">{item.authorName}</span> : null,
            item.updatedAt ? (
              <time
                key="time"
                dateTime={item.updatedAt}
                /* 粗粒度年龄给扫读，精确时刻收进 tooltip；title 为 undefined 时不渲染属性。 */
                title={formatDateTime(item.updatedAt) ?? undefined}
              >
                {formatRelativeTime(item.updatedAt) ?? item.updatedAt}
              </time>
            ) : null,
            /*
             * 0 不占位：发现页满屏「0 赞 · 0 评论」时，真正有互动的行反而找不到。
             * 没有互动本身就是常态，不需要每行声明一遍。
             */
            typeof item.likeCount === "number" && item.likeCount > 0 ? (
              <span key="likes" className="inline-flex items-center gap-1 tabular-nums">
                <Heart
                  className={cn(
                    "h-3.5 w-3.5 shrink-0",
                    item.liked && "fill-current text-accent-strong",
                  )}
                  aria-hidden="true"
                />
                {item.likeCount}
                <span className="sr-only"> 赞</span>
              </span>
            ) : null,
            typeof item.commentCount === "number" && item.commentCount > 0 ? (
              <span key="comments" className="inline-flex items-center gap-1 tabular-nums">
                <MessageSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {item.commentCount}
                <span className="sr-only"> 评论</span>
              </span>
            ) : null,
            item.bookmarked === true ? (
              <span
                key="bookmarked"
                className="inline-flex items-center gap-1 text-accent-strong"
                title="已收藏"
              >
                <Bookmark className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
                <span className="sr-only">已收藏</span>
              </span>
            ) : null,
            item.readMinutes !== undefined && item.readMinutes > 0 ? (
              <span key="read">{item.readMinutes} 分钟</span>
            ) : null,
          ]
            .filter((part) => part !== null)
            .map((part, index) => (
              <span key={index} className="inline-flex items-center">
                {index > 0 ? (
                  <span className="px-1.5" aria-hidden>
                    ·
                  </span>
                ) : null}
                {part}
              </span>
            ))}
        </p>
      </div>

      {cover && verdict !== "hide" ? (
        <div
          className={cn(
            "shrink-0",
            verdict === "show"
              ? "hidden sm:block"
              : "pointer-events-none absolute h-0 w-0 overflow-hidden opacity-0",
          )}
          aria-hidden
        >
          <img
            ref={coverRef}
            src={cover}
            alt=""
            className="h-[120px] w-[180px] rounded-control object-cover"
          />
        </div>
      ) : null}
    </Link>
  );
}

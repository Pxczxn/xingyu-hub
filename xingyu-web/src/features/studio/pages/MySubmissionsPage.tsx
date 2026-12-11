import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "@/api/client";
import { submissionsApi } from "@/api/submissions/submissions.api";
import type { ReviewSubmissionDetailView } from "@/api/submissions/submissions.types";
import {
  isSubmissionPending,
  submissionArticleHref,
  submissionStatusLabel,
  submissionTitle,
} from "@/api/submissions/submissions.types";
import { PageState } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { StudioContentSubTabs } from "@/features/studio/components/StudioSubTabs";
import { cn } from "@/lib/cn";
import { formatRelativeTime } from "@/lib/relative-time";

function submissionStatusStyle(status: string | null | undefined): string {
  if (isSubmissionPending(status ?? "")) {
    return "border-accent/40 bg-accent/5 text-accent-strong";
  }
  if ((status ?? "").toUpperCase() === "APPROVED") {
    return "border-border-strong/40 bg-muted/70 text-foreground";
  }
  return "border-border bg-card text-muted-foreground";
}

function formatSubmittedTime(value: string): string {
  if (!value) return "时间未知";
  return formatRelativeTime(value) ?? value;
}

export function MySubmissionsPage() {
  const [items, setItems] = useState<ReviewSubmissionDetailView[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<"auth" | "other" | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(null);

    submissionsApi
      .listMine()
      .then((rows) => {
        if (!active) return;
        setItems(rows);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        const status = error instanceof ApiError ? error.problem.status : 0;
        setFailed(status === 401 ? "auth" : "other");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  const pendingCount = items.filter((item) => isSubmissionPending(item.status)).length;

  return (
    <div className="flex flex-col gap-5">
      {/* ── 顶卡：与内容管理完全同构，loading/error 时也不卸载 ────────── */}
      <section className="overflow-hidden rounded-card border border-border/70 bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
          <h1 className="sr-only">我的投稿</h1>
          <StudioContentSubTabs active="submissions" />
          <div className="flex h-9 items-center gap-2">
            {!loading && !failed && pendingCount > 0 ? (
              <span className="rounded-pill border border-accent/40 bg-accent/5 px-2.5 py-0.5 text-caption tabular-nums text-accent-strong">
                {pendingCount} 条待审核
              </span>
            ) : null}
          </div>
        </div>
      </section>

      {/* ── 主卡：审核记录列表 ────────────────────────────────────────── */}
      <section className="rounded-card border border-border/70 bg-card p-5 sm:p-6">
        {loading ? (
          <PageState kind="loading" />
        ) : failed === "auth" ? (
          <div className="py-4 text-center">
            <PageState kind="error" title="登录状态已过期" description="请重新登录后查看你的投稿。" />
            <p className="mt-3">
              <Link to="/login" className="text-meta text-accent-strong hover:underline">
                去登录
              </Link>
            </p>
          </div>
        ) : failed ? (
          <div className="py-4 text-center">
            <PageState kind="error" title="投稿列表加载失败" description="请稍后重试。" />
            <div className="mt-3">
              <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
                重新加载
              </Button>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-meta font-medium text-foreground">暂无投稿记录</p>
          </div>
        ) : (
          <ul
            aria-label="我的投稿列表"
            className="flex list-none flex-col divide-y divide-border/60 p-0"
          >
            {items.map((item) => {
              const href = submissionArticleHref(item.status, item.articleId);
              return (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-x-6"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <h2 className="text-meta font-semibold break-words text-primary">
                      <Link
                        to={`/studio/submissions/${encodeURIComponent(item.id)}`}
                        className="focus-ring rounded-sm hover:text-accent-strong"
                      >
                        {submissionTitle(item)}
                      </Link>
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted-foreground">
                      <time dateTime={item.submittedAt} className="tabular-nums">
                        提交于 {formatSubmittedTime(item.submittedAt)}
                      </time>
                      <Link
                        to={`/studio/submissions/${encodeURIComponent(item.id)}`}
                        className="focus-ring rounded-sm text-accent-strong hover:underline"
                      >
                        查看详情
                      </Link>
                      {href ? (
                        <Link to={href} className="focus-ring rounded-sm hover:text-foreground">
                          {item.status?.toUpperCase() === "APPROVED" ? "查看文章" : "去编辑"}
                        </Link>
                      ) : null}
                    </div>
                  </div>

                  <span
                    className={cn(
                      "w-fit shrink-0 rounded-pill border px-2.5 py-0.5 text-caption",
                      submissionStatusStyle(item.status),
                    )}
                  >
                    {submissionStatusLabel(item.status)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

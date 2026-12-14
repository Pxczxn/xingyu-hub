import { ClipboardCheck, FileText, Inbox, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { OverviewStats } from "@/components/shared/OverviewStats";
import { formatDateTime, formatRelativeTime } from "@/lib/relative-time";
import { galaxyTodoPriorityLabel } from "../galaxy-labels";
import { GalaxyWorkbenchShell } from "./GalaxyWorkbenchShell";

export function GalaxyWorkbenchOverviewPage() {
  return (
    <GalaxyWorkbenchShell>
      {({ overview }) => {
        const base = `/galaxies/${encodeURIComponent(overview.slug)}/workbench`;
        const canManageMembers = overview.capabilities.includes("member:manage");
        const canCurate = overview.capabilities.includes("content:curate");
        const canAnnounce = overview.capabilities.includes("content:announce");
        const pendingTotal = overview.pendingJoinRequests + overview.pendingSubmissions;

        return (
          <div className="space-y-6">
            {/*
              复用共享的 OverviewStats：工作台原来是本地手写的 StatCard（18px 数值、
              无链接），和 /me/* 各页的「概览」形状不一致。这里顺带把「待审入群 /
              待审推荐」做成去治理页的入口 —— 概览上的数字本来的意义就是「点进去处理」。
            */}
            <OverviewStats
              stats={[
                { label: "成员人数", value: String(overview.memberCount), icon: Users },
                { label: "公开内容", value: String(overview.contentCount), icon: FileText },
                {
                  label: "待审入群",
                  value: String(overview.pendingJoinRequests),
                  icon: Inbox,
                  to: canManageMembers ? `${base}/governance` : undefined,
                },
                {
                  label: "待审推荐",
                  value: String(overview.pendingSubmissions),
                  icon: ClipboardCheck,
                  to: canCurate ? `${base}/governance` : undefined,
                },
              ]}
            />

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-card border border-border/70 bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-h2 text-primary">我的待办</h2>
                  {pendingTotal > 0 ? (
                    <Link
                      to={`${base}/governance`}
                      className="focus-ring rounded-sm text-caption text-accent-strong hover:underline"
                    >
                      去处理 {pendingTotal} 项申请
                    </Link>
                  ) : null}
                </div>

                {overview.todos.length === 0 ? (
                  <p className="mt-3 text-meta text-muted-foreground">
                    {pendingTotal > 0
                      ? "没有指派给你的待办，但还有申请等待审核。"
                      : "当前没有待处理事项。"}
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-border/60">
                    {overview.todos.map((todo) => {
                      const overdue = todo.dueAt ? new Date(todo.dueAt).getTime() < Date.now() : false;
                      return (
                        <li key={todo.id} className="flex items-start justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-meta text-foreground">{todo.title}</p>
                            {todo.dueAt ? (
                              <p
                                className={
                                  overdue
                                    ? "mt-0.5 text-caption text-destructive"
                                    : "mt-0.5 text-caption text-muted-foreground"
                                }
                              >
                                {/* 截止时间是未来时刻，不能走「N 天前」的相对时间格式化。 */}
                                截止 {formatDateTime(todo.dueAt)}
                                {overdue ? " · 已逾期" : ""}
                              </p>
                            ) : null}
                          </div>
                          <span className="shrink-0 rounded-pill bg-surface-sunken px-2 py-0.5 text-caption text-muted-foreground">
                            {galaxyTodoPriorityLabel(todo.priority)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="rounded-card border border-border/70 bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-h2 text-primary">星系公告</h2>
                  {canAnnounce ? (
                    <Link
                      to={`${base}/content`}
                      className="focus-ring rounded-sm text-caption text-accent-strong hover:underline"
                    >
                      管理公告
                    </Link>
                  ) : null}
                </div>
                {overview.announcements.length === 0 ? (
                  <p className="mt-3 text-meta text-muted-foreground">
                    {canAnnounce ? "还没有公告，去内容页发布第一条。" : "暂无公告。"}
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-border/60">
                    {overview.announcements.map((ann) => (
                      <li key={ann.id} className="py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="flex min-w-0 items-center gap-1.5">
                            {ann.pinned ? (
                              <span className="shrink-0 rounded-pill bg-accent/15 px-1.5 py-0.5 text-caption text-accent-strong">
                                置顶
                              </span>
                            ) : null}
                            <span className="truncate text-meta font-medium text-primary">
                              {ann.title}
                            </span>
                          </p>
                          <span className="shrink-0 text-caption text-muted-foreground">
                            {formatRelativeTime(ann.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-caption text-muted-foreground">{ann.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        );
      }}
    </GalaxyWorkbenchShell>
  );
}

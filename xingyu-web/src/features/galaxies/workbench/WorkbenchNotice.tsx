import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/*
 * 工作台内的动作反馈条。
 *
 * 之前四个工作台页面在 `try { … } finally { setBusy(false) }` 里吞掉了异常：
 * 发布公告失败、改角色被拒、暂停运营 403 —— 界面只会「按钮弹回来」，用户
 * 不知道发生过什么。这条提示把后端 detail（见 workbench-errors.ts）原样
 * 展示出来，并用 role=alert 让读屏也能听到失败。
 */
export type WorkbenchNoticeTone = "success" | "error" | "info";

export function WorkbenchNotice({
  tone,
  children,
}: {
  tone: WorkbenchNoticeTone;
  children: ReactNode;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-control border px-3 py-2 text-meta",
        tone === "error" && "border-destructive/30 bg-destructive/10 text-destructive",
        tone === "success" && "border-accent/30 bg-accent/10 text-primary",
        tone === "info" && "border-border/70 bg-surface-sunken text-muted-foreground",
      )}
    >
      {children}
    </p>
  );
}

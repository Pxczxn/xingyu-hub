import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import type { GalaxyWorkbenchOverview } from "@/api/galaxies/galaxies.types";
import { Button } from "@/components/ui/button";
import { ReauthenticateDialog } from "@/features/settings/ReauthenticateDialog";
import { getStoredRecentAuth } from "@/features/settings/recent-auth";
import {
  galaxyKindLabel,
  galaxyLicenseLabel,
  galaxyStatusLabel,
} from "../galaxy-labels";
import { GalaxyWorkbenchShell } from "./GalaxyWorkbenchShell";
import { WorkbenchNotice } from "./WorkbenchNotice";
import { describeActionError } from "./workbench-errors";

export function GalaxyWorkbenchSettingsPage() {
  return (
    <GalaxyWorkbenchShell>
      {({ overview, refresh }) => <SettingsPanel overview={overview} onRefresh={refresh} />}
    </GalaxyWorkbenchShell>
  );
}

function SettingsPanel({
  overview,
  onRefresh,
}: {
  overview: GalaxyWorkbenchOverview;
  onRefresh: () => void;
}) {
  const navigate = useNavigate();
  const canLifecycle = overview.capabilities.includes("galaxy:lifecycle");
  const [busy, setBusy] = useState(false);
  const [reauthOpen, setReauthOpen] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function run(
    action: () => Promise<void>,
    successText: string,
    onSuccess?: () => void,
  ) {
    setBusy(true);
    setNotice(null);
    try {
      await action();
      setNotice({ tone: "success", text: successText });
      onSuccess?.();
    } catch (err: unknown) {
      setNotice({ tone: "error", text: describeActionError(err) });
    } finally {
      setBusy(false);
    }
  }

  function handlePause() {
    void run(() => galaxiesApi.pauseGalaxy(overview.slug), "星系已暂停运营。", onRefresh);
  }

  function handleResume() {
    void run(() => galaxiesApi.resumeGalaxy(overview.slug), "星系已恢复运营。", onRefresh);
  }

  function handleDissolve() {
    const recentAuthId = getStoredRecentAuth()?.id;
    if (!recentAuthId) {
      // 之前这里静默返回：点完「解散」什么都不会发生。现在说清楚要重新验证。
      setNotice({ tone: "error", text: "二次验证已过期，请重新点击「正式解散星系」并再次验证。" });
      return;
    }
    void run(
      () => galaxiesApi.dissolveGalaxy(overview.slug, recentAuthId),
      "星系已解散。",
      () => navigate("/galaxies", { replace: true }),
    );
  }

  const facts: { label: string; value: string }[] = [
    { label: "星系名称", value: overview.name },
    { label: "别名（URL）", value: `/galaxies/${overview.slug}` },
    { label: "星系类型", value: galaxyKindLabel(overview.official) },
    { label: "成员人数", value: String(overview.memberCount) },
    { label: "当前状态", value: galaxyStatusLabel(overview.status) },
    { label: "默认版权协议", value: galaxyLicenseLabel(overview.defaultLicense) },
  ];

  return (
    <div className="space-y-6">
      {notice ? <WorkbenchNotice tone={notice.tone}>{notice.text}</WorkbenchNotice> : null}

      <section className="rounded-card border border-border/70 bg-card p-5">
        <h2 className="text-h2 text-primary">星系档案</h2>
        <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {facts.map((fact) => (
            <div key={fact.label} className="min-w-0">
              <dt className="text-caption text-muted-foreground">{fact.label}</dt>
              <dd className="mt-0.5 truncate text-meta text-foreground">{fact.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-caption text-muted-foreground">
          别名一经公开会进入旧别名重定向表，改名不会让老链接失效。
        </p>
      </section>

      {canLifecycle ? (
        <section className="space-y-3 rounded-card border border-destructive/30 bg-card p-5">
          <h2 className="text-h2 text-destructive">生命周期控制</h2>
          <p className="text-meta text-muted-foreground">
            暂停后星系仍可浏览，成员不能再发布内容；解散不可撤销，内容会从公开入口下线。
          </p>
          <div className="flex flex-wrap gap-3">
            {overview.status === "ACTIVE" ? (
              <Button type="button" variant="outline" disabled={busy} onClick={handlePause}>
                {busy ? "处理中…" : "暂停运营"}
              </Button>
            ) : overview.status === "PAUSED" ? (
              <Button type="button" variant="outline" disabled={busy} onClick={handleResume}>
                {busy ? "处理中…" : "恢复运营"}
              </Button>
            ) : null}
            {overview.status !== "DISSOLVED" ? (
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => setReauthOpen(true)}
              >
                正式解散星系
              </Button>
            ) : null}
          </div>
          <ReauthenticateDialog
            open={reauthOpen}
            onOpenChange={setReauthOpen}
            onVerified={handleDissolve}
          />
        </section>
      ) : (
        <p className="text-meta text-muted-foreground">
          暂停、恢复与解散由星系创建者控制，当前角色只能查看。
        </p>
      )}
    </div>
  );
}

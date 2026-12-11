import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/api/client";
import { usersApi } from "@/api/users/users.api";
import type { FollowersVisibility } from "@/api/users/users.types";
import { PageState } from "@/components/shared/PageState";
import { ArchetypeFrame } from "@/components/layout";
import { PageSection } from "@/components/shared/PageSection";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { SessionsSection } from "@/features/settings/components/SessionsSection";
import {
  FOLLOWERS_VISIBILITY_OPTIONS,
  toFollowersVisibility,
} from "@/features/settings/settings-form";

/*
 * /settings/privacy — Privacy (Phase 2A-1).
 *
 * Scope, per the Phase 2-0 capability map:
 *   followersVisibility -> PATCH /api/v1/me/profile/privacy
 *
 * This is the ONLY privacy field with a working contract. Deliberately absent:
 *   - "资料可见性" (visibility) lives on /settings/profile because it is part of
 *     the same PATCH /me/profile body — keeping it there means one atomic request
 *     instead of two half-appliable ones.
 *   - preference keys such as searchHistoryEnabled / personalizedRecommendationEnabled
 *     are DEAD KEYS: the backend persists them into an opaque JSON blob but nothing
 *     ever reads them (only readingHistoryEnabled has a consumer). Exposing them
 *     would be a fake switch, so they are not rendered at all.
 *   - notification preferences have no endpoint whatsoever.
 *
 * NOTE: this endpoint ignores lockVersion and unconditionally increments it, so a
 * write here can never 409 — but it DOES move the version, which is why the profile
 * form always re-reads on mount.
 *
 * --- 2026-10-03 structure pass ---------------------------------------------
 * This page used to be the same four-step vertical stack as every other settings
 * page: 标题 → 说明 → 竖排单选堆叠 → 下方浮动保存按钮. That shape is wrong for
 * this page, because this page holds exactly ONE enum with TWO values. A stack of
 * two radios plus a detached save button gives a one-bit setting the same visual
 * weight as the profile form.
 *
 * It is now a single SETTING ROW: the label and its explanation sit on the left,
 * the control sits on the right of the same line.
 *
 * --- 2026-11-28 instant apply ---------------------------------------------
 * Selecting an option PATCHes immediately. There is no save button: the control
 * is the commitment. A no-op click (the already-selected value) never fires
 * onChange, so it never sends. Failure reverts to the last accepted value so
 * the radios stay retryable.
 *
 * --- 2026-11-10 批次 C：SK3 · 壳 / 松 / 错 -------------------------------
 * 壳：h1「设置」由 `SettingsLayout` 出，本页只出 `PageSection` 的 h2「隐私」。
 * 松：卡内边距 24px、说明行独立成行（`leading-6`），一个 bit 的设置占一块完整的面 ——
 *     本页因此与「紧」的两页（登录会话 / 屏蔽管理）不会长成同一个样子。
 * 错：`ArchetypeFrame` 传 `rail`，lg 起为 `[1fr | 280]`。侧轨复述当前生效值。
 */

type LoadState = "loading" | "error" | "ready";

export function SettingsPrivacyPage() {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [reloadKey, setReloadKey] = useState(0);

  const [baseline, setBaseline] = useState<FollowersVisibility | null>(null);
  const [value, setValue] = useState<FollowersVisibility>("PRIVATE");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadState("loading");
    usersApi
      .getMyProfile()
      .then((profile) => {
        if (!active) return;
        const next = toFollowersVisibility(profile.followersVisibility);
        setBaseline(next);
        setValue(next);
        setSaving(false);
        setSaveError(null);
        setLoadState("ready");
      })
      .catch(() => {
        if (active) setLoadState("error");
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const apply = useCallback(
    async (next: FollowersVisibility) => {
      if (baseline === null || next === baseline || saving) return;

      setValue(next);
      setSaving(true);
      setSaveError(null);
      try {
        const updated = await usersApi.updateMyPrivacy({ followersVisibility: next });
        const accepted = toFollowersVisibility(updated.followersVisibility);
        setBaseline(accepted);
        setValue(accepted);
      } catch (error) {
        setValue(baseline);
        setSaveError(error instanceof ApiError ? error.problem.detail : "保存失败，请稍后重试。");
      } finally {
        setSaving(false);
      }
    },
    [baseline, saving],
  );

  if (loadState === "loading") {
    return (
      <ArchetypeFrame skeleton="SK3" header="shell" density="loose">
        <PageState kind="loading" />
      </ArchetypeFrame>
    );
  }
  if (loadState === "error" || baseline === null) {
    return (
      <ArchetypeFrame skeleton="SK3" header="shell" density="loose">
        <PageState kind="error" title="隐私设置加载失败" description="请稍后重试。" />
        <div>
          <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
            重新加载
          </Button>
        </div>
      </ArchetypeFrame>
    );
  }

  const currentLabel =
    FOLLOWERS_VISIBILITY_OPTIONS.find((option) => option.value === baseline)?.label ?? "—";

  return (
    <ArchetypeFrame
      skeleton="SK3"
      header="shell"
      density="loose"
      railAt="settings"
      railLabel="隐私说明"
      rail={
        <div className="flex flex-col gap-4 rounded-card border border-border/70 bg-card p-4">
          <div>
            <p className="text-caption uppercase tracking-[0.12em] text-muted-foreground">
              当前
            </p>
            <p className="mt-1 text-card font-medium text-primary">{currentLabel}</p>
          </div>
          <div>
            <p className="text-caption uppercase tracking-[0.12em] text-muted-foreground">
              立刻生效
            </p>
            <p className="mt-1 text-meta leading-6 text-muted-foreground">
              点选后马上写入账户。选「公开」后，别人就能看到你关注了谁。
            </p>
          </div>
        </div>
      }
    >
      <PageSection id="settings-privacy-heading" title="隐私" description="控制谁可以看到你的关注关系。">
        <div className="overflow-hidden rounded-card border border-border/70 bg-card">
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:p-6">
            <div className="min-w-0">
              <p className="text-card font-medium text-primary">关注列表可见性</p>
              <p className="mt-1 text-meta leading-6 text-muted-foreground">
                决定谁能看到你关注了哪些人。
              </p>
            </div>

            <fieldset
              className="flex shrink-0 items-center gap-1 rounded-control bg-surface-sunken p-1"
              disabled={saving}
            >
              <legend className="sr-only">关注列表可见性</legend>
              {FOLLOWERS_VISIBILITY_OPTIONS.map((option) => {
                const selected = value === option.value;
                return (
                  <label
                    key={option.value}
                    className={cn(
                      "cursor-pointer rounded-chip px-3 py-1.5 text-meta transition-colors",
                      selected
                        ? "bg-card font-medium text-primary shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                      saving && "cursor-not-allowed opacity-60",
                    )}
                  >
                    <input
                      type="radio"
                      name="followersVisibility"
                      value={option.value}
                      checked={selected}
                      onChange={() => {
                        void apply(option.value);
                      }}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                );
              })}
            </fieldset>
          </div>

          {saveError ? (
            <p
              role="alert"
              data-testid="privacy-save-error"
              className="border-t border-destructive/25 bg-destructive/5 px-5 py-3 text-meta text-destructive"
            >
              {saveError}
            </p>
          ) : null}
        </div>
      </PageSection>

      {/*
        登录会话并入本页（2026-11-28）：「谁能看到你的关注」与「谁正登录着你的
        账号」同属隐私范畴，没必要各占一个导航项。区块自带标题与加载/错误态。
      */}
      <SessionsSection />
    </ArchetypeFrame>
  );
}

import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/api/client";
import { usersApi } from "@/api/users/users.api";
import { ArchetypeFrame } from "@/components/layout";
import { PageState } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { resolveAvatarSrc } from "@/features/settings/avatar-file";
import { AvatarEditor } from "@/features/settings/components/AvatarEditor";
import { ReadingPreferencesSection } from "@/features/settings/components/ReadingPreferencesSection";
import {
  PROFILE_FIELD_LABELS,
  VISIBILITY_OPTIONS,
  buildProfilePatch,
  findClearAttempts,
  hasProfileChanges,
  toProfileFormValues,
  validateWebsiteUrlInput,
  type ProfileFieldName,
  type ProfileFormValues,
} from "@/features/settings/settings-form";

/*
 * /settings/profile — Profile text fields (Phase 2A-1).
 *
 * Scope, per the Phase 2-0 capability map:
 *   displayName / bio / websiteUrl / visibility  -> PATCH /api/v1/me/profile
 *   avatar                                       -> POST /api/v1/messages/upload
 *                                                -> PUT  /api/v1/me/client-settings
 *
 * Explicitly NOT here:
 *   - username   : 30-day cooldown, scoped to a later phase
 *   - password   : no self-service endpoint exists on this backend (B10)
 *   - email      : needs a verification link (human gate)
 *
 * Save is always explicit — there is no autosave. A failed save keeps whatever
 * the user typed (we never re-GET over their input).
 *
 * The avatar is deliberately NOT part of this form: it is stored in
 * `settings_json`, written by its own two-request flow, and saving the text
 * fields must never include it. AvatarEditor owns that loop and reports the
 * persisted value back through `onAvatarSaved`.
 *
 * --- 2026-10-03 structure pass ---------------------------------------------
 * The old page was one narrow column (max-w-xl): avatar upload, then five form
 * controls stacked, then a save row. Nothing on it answered the only question a
 * profile editor raises — "what will other people actually see?" The reader had
 * to save, navigate to their own profile, and come back to find out.
 *
 * It is now a TWO-COLUMN page: the work surface (avatar + fields) on the left,
 * and a LIVE PUBLIC-PREVIEW card pinned on the right at >=lg. Every control in
 * the form writes into `values`, which the preview renders directly, so the
 * answer updates as you type rather than after a save.
 *
 * The preview is the reason this page is not a stack of inputs. It is not
 * decoration and it is not a second source of truth: it renders `values`, never
 * the server copy, and it is aria-hidden because a screen reader would otherwise
 * hear every field twice.
 * ---------------------------------------------------------------------------
 *
 * --- 2026-11-28：头像、用户名、昵称同一行；主列不再出「资料」标题。
 * 壳：h1「设置」由 SettingsLayout 出。预览与保存仍在 SK3 settings 右轨。
 */

type LoadState = "loading" | "error" | "ready";
type SaveState = "idle" | "saving" | "saved";

export function SettingsProfilePage() {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [reloadKey, setReloadKey] = useState(0);

  const [username, setUsername] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [baseline, setBaseline] = useState<ProfileFormValues | null>(null);
  const [values, setValues] = useState<ProfileFormValues | null>(null);
  const [lockVersion, setLockVersion] = useState(0);

  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadState("loading");
    usersApi
      .getMyProfile()
      .then((profile) => {
        if (!active) return;
        const next = toProfileFormValues(profile);
        setUsername(profile.username ?? "");
        setAvatar(profile.avatar ?? null);
        setBaseline(next);
        setValues(next);
        setLockVersion(profile.lockVersion ?? 0);
        setSaveState("idle");
        setSaveError(null);
        setConflict(false);
        setLoadState("ready");
      })
      .catch(() => {
        if (active) setLoadState("error");
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const setField = useCallback((field: ProfileFieldName, value: string) => {
    setValues((prev) => (prev ? { ...prev, [field]: value } : prev));
    // Any edit invalidates the "已保存" badge and the previous error.
    setSaveState("idle");
    setSaveError(null);
  }, []);

  const save = useCallback(async () => {
    if (!baseline || !values) return;
    /*
     * Re-check every guard here, not just in the submit button's `disabled`.
     * A disabled button is a UI affordance, not an invariant: implicit form
     * submission (Enter in a text field), a future second submit path, or a
     * dropped `disabled` prop would all bypass it. Since the backend answers a
     * blanked field with 200-while-keeping-the-old-value, getting through here
     * would produce a fake success — exactly what this round must not ship.
     */
    if (findClearAttempts(baseline, values).length > 0) return;
    if (validateWebsiteUrlInput(values.websiteUrl) !== null) return;
    if (!hasProfileChanges(baseline, values)) return;

    setSaveState("saving");
    setSaveError(null);
    setConflict(false);
    try {
      const updated = await usersApi.updateMyProfile(
        buildProfilePatch(baseline, values, lockVersion),
      );
      const next = toProfileFormValues(updated);
      // Adopt the server's view as the new clean baseline (lockVersion included).
      setBaseline(next);
      setValues(next);
      setLockVersion(updated.lockVersion ?? lockVersion + 1);
      setSaveState("saved");
    } catch (error) {
      // Local input is deliberately left untouched.
      setSaveState("idle");
      if (error instanceof ApiError && error.problem.status === 409) {
        setConflict(true);
        setSaveError("资料已被其他会话更新，请重新加载后再保存。");
      } else {
        setSaveError(error instanceof ApiError ? error.problem.detail : "保存失败，请稍后重试。");
      }
    }
  }, [baseline, values, lockVersion]);

  if (loadState === "loading") {
    return (
      <ArchetypeFrame skeleton="SK3" header="shell" density="compact">
        <PageState kind="loading" />
      </ArchetypeFrame>
    );
  }
  if (loadState === "error" || !baseline || !values) {
    return (
      <ArchetypeFrame skeleton="SK3" header="shell" density="compact">
        <PageState kind="error" title="资料加载失败" description="请稍后重试。" />
        <div>
          <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
            重新加载
          </Button>
        </div>
      </ArchetypeFrame>
    );
  }

  const previewAvatarSrc = resolveAvatarSrc(avatar);
  const clearAttempts = findClearAttempts(baseline, values);
  const websiteError = validateWebsiteUrlInput(values.websiteUrl);
  const dirty = hasProfileChanges(baseline, values);
  const blocked = clearAttempts.length > 0 || websiteError !== null;
  const saving = saveState === "saving";

  return (
    <ArchetypeFrame
      skeleton="SK3"
      header="shell"
      density="compact"
      railAt="settings"
      railLabel="预览与保存"
      rail={
        <div className="overflow-hidden rounded-card border border-border/70 bg-card">
          <div className="p-5" data-testid="profile-preview">
            <p className="eyebrow mb-3">主页预览</p>
            <div
              aria-hidden
              className={cn(values.visibility === "PRIVATE" && "opacity-40")}
            >
              <div className="flex min-w-0 items-center gap-3">
                {previewAvatarSrc ? (
                  <img
                    src={previewAvatarSrc}
                    alt=""
                    className="h-12 w-12 shrink-0 rounded-pill object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-pill bg-primary text-base font-semibold text-primary-foreground">
                    {(values.displayName || username || "?").slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-card font-semibold text-primary">
                    {values.displayName || "（未填写昵称）"}
                  </p>
                  <p className="truncate text-meta text-muted-foreground">
                    {username ? `@${username}` : "@—"}
                  </p>
                </div>
              </div>
              <p className="mt-4 line-clamp-3 text-meta leading-6 text-muted-foreground">
                {values.bio || "（还没有填写简介）"}
              </p>
              {values.websiteUrl ? (
                <p className="mt-2 truncate text-meta text-accent-strong">{values.websiteUrl}</p>
              ) : null}
            </div>

            <div className="mt-4" data-testid="profile-visibility">
              <TooltipProvider delayDuration={700}>
                <div
                  role="radiogroup"
                  aria-label="资料可见性"
                  className="grid grid-cols-3 gap-1"
                >
                  {VISIBILITY_OPTIONS.map((option) => {
                    const selected = values.visibility === option.value;
                    return (
                      <Tooltip key={option.value}>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            role="radio"
                            aria-label={option.label}
                            aria-checked={selected}
                            disabled={saving}
                            onClick={() => setField("visibility", option.value)}
                            className={cn(
                              "focus-ring h-8 rounded-control px-1 text-caption font-medium transition-colors",
                              selected
                                ? "bg-primary text-primary-foreground"
                                : "border border-border/70 bg-card text-foreground hover:bg-surface-sunken",
                            )}
                          >
                            {option.label}
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" className="max-w-[16rem] text-left leading-5">
                          {option.hint}
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}
                </div>
              </TooltipProvider>
            </div>
          </div>

          <div
            className="flex flex-col gap-2 border-t border-border/60 px-5 py-4"
            data-testid="profile-preview-actions"
          >
            {clearAttempts.length > 0 ? (
              <p role="alert" data-testid="clear-blocked" className="text-meta text-destructive">
                以下字段暂不支持清空，请填写内容后再保存：
                {clearAttempts.map((field) => PROFILE_FIELD_LABELS[field]).join("、")}
              </p>
            ) : null}
            {saveError ? (
              <p role="alert" data-testid="profile-save-error" className="text-meta text-destructive">
                {saveError}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                form="settings-profile-form"
                variant={dirty && !blocked ? "default" : "outline"}
                disabled={!dirty || blocked || saving}
              >
                {saving ? "保存中…" : "保存"}
              </Button>
              {dirty && !saving ? (
                <span data-testid="profile-dirty" className="text-meta text-muted-foreground">
                  有未保存的修改
                </span>
              ) : null}
              {saveState === "saved" ? (
                <span
                  role="status"
                  data-testid="profile-saved"
                  className="text-meta font-medium text-accent-strong"
                >
                  已保存
                </span>
              ) : null}
              {conflict ? (
                <Button variant="outline" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
                  重新加载
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      }
    >
      {/*
        SK3 · 壳 / 紧 / 错：预览与保存同一张右轨卡、吸顶。头像与资料字段
        收在一张卡里，避免两块标题之间空一截。提交按钮用 form= 挂回本表。
      */}
      <form
        id="settings-profile-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="grid gap-4 rounded-card border border-border/70 bg-card p-5 sm:grid-cols-[auto_minmax(0,1fr)]">
          <div className="sm:row-span-2 sm:self-start">
            <AvatarEditor
              avatar={avatar}
              fallbackText={values.displayName || username}
              onAvatarSaved={setAvatar}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="settings-username">用户名</Label>
            <TooltipProvider delayDuration={700}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="cursor-not-allowed">
                    <Input id="settings-username" value={username} readOnly disabled />
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top">暂时不能修改</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="settings-displayName">昵称</Label>
            <Input
              id="settings-displayName"
              value={values.displayName}
              onChange={(event) => setField("displayName", event.target.value)}
              disabled={saving}
            />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="settings-bio">简介</Label>
            <textarea
              id="settings-bio"
              rows={2}
              value={values.bio}
              onChange={(event) => setField("bio", event.target.value)}
              disabled={saving}
              className="focus-ring min-h-[4.5rem] w-full rounded-control border border-input bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="settings-websiteUrl">个人网站</Label>
            <Input
              id="settings-websiteUrl"
              value={values.websiteUrl}
              onChange={(event) => setField("websiteUrl", event.target.value)}
              disabled={saving}
              aria-invalid={websiteError !== null}
            />
            {websiteError ? (
              <p role="alert" data-testid="website-error" className="text-meta text-destructive">
                {websiteError}
              </p>
            ) : null}
          </div>
        </div>
      </form>

      {/*
        阅读偏好并入本页（2026-11-28）：字号/行距只有一个设置项，不值得单占一个
        导航项；它与资料同属「我的偏好」。区块自带标题，设备级说明写在其内部。
      */}
      <ReadingPreferencesSection />
    </ArchetypeFrame>
  );
}

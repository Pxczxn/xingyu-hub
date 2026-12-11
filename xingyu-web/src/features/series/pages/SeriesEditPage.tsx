import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ImagePlus, Trash2 } from "lucide-react";
import { filesApi } from "@/api/files/files.api";
import { seriesApi } from "@/api/series/series.api";
import { SeriesCover } from "@/components/visual/SeriesCover";
import type { SeriesDetail, SeriesStatus } from "@/api/series/series.types";
import { PageState } from "@/components/shared/PageState";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";
import { SeriesEditorHeader } from "../components/SeriesEditorHeader";
import { SeriesLeaveGuard } from "../components/SeriesLeaveGuard";
import {
  apiErrorDetail,
  isConflictError,
  isNotFoundError,
  SERIES_CATEGORY_PRESETS,
  seriesStatusDescription,
} from "../series-labels";

type LoadState = "loading" | "error" | "notfound" | "ready";
type SaveState = "idle" | "saving" | "saved" | "error" | "conflict";
type ConflictReloadState = "idle" | "confirm" | "loading";

type Baseline = {
  title: string;
  description: string;
  category: string;
  coverUrl: string;
  status: SeriesStatus;
};

const MAX_TITLE_LENGTH = 256;
const MAX_DESCRIPTION_LENGTH = 1024;
const MAX_CATEGORY_LENGTH = 32;

export function SeriesEditPage() {
  const { id = "" } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<SeriesStatus>("ACTIVE");
  const [collaborationRole, setCollaborationRole] = useState<"OWNER" | "EDITOR">("OWNER");
  const [lockVersion, setLockVersion] = useState(0);
  const [baseline, setBaseline] = useState<Baseline | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [conflictReload, setConflictReload] = useState<ConflictReloadState>("idle");
  const [createdNotice, setCreatedNotice] = useState(searchParams.get("created") === "1");
  const [reloadKey, setReloadKey] = useState(0);

  const idRef = useRef(id);
  const revisionRef = useRef(0);
  const sessionRef = useRef(0);
  const savingRef = useRef(false);

  useEffect(() => {
    idRef.current = id;
  }, [id]);

  const applyDetail = useCallback((detail: SeriesDetail) => {
    setTitle(detail.title);
    setSlug(detail.slug);
    setDescription(detail.description ?? "");
    setCategory(detail.category ?? "");
    setCoverUrl(detail.coverUrl ?? "");
    setStatus(detail.status);
    setCollaborationRole(detail.collaborationRole === "EDITOR" ? "EDITOR" : "OWNER");
    setLockVersion(detail.lockVersion);
    setBaseline({
      title: detail.title,
      description: detail.description ?? "",
      category: detail.category ?? "",
      coverUrl: detail.coverUrl ?? "",
      status: detail.status,
    });
    setLoadedId(detail.id);
    setSaveState("idle");
    setSaveError(null);
    setSaveMessage(null);
    setFieldError(null);
    setConflictReload("idle");
    revisionRef.current += 1;
  }, []);

  useEffect(() => {
    if (!id) {
      setLoadState("notfound");
      return;
    }
    let active = true;
    savingRef.current = false;
    setLoadState("loading");
    setLoadedId(null);
    setSaveState("idle");
    setSaveError(null);
    setSaveMessage(null);
    setFieldError(null);
    setConflictReload("idle");
    revisionRef.current += 1;

    seriesApi
      .getMine(id)
      .then((detail) => {
        if (!active) return;
        applyDetail(detail);
        setLoadState("ready");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadState(isNotFoundError(error) ? "notfound" : "error");
      });
    return () => {
      active = false;
      sessionRef.current += 1;
    };
  }, [id, reloadKey, applyDetail]);

  const dirty =
    baseline !== null &&
    (title !== baseline.title ||
      description !== baseline.description ||
      category !== baseline.category ||
      coverUrl.trim() !== baseline.coverUrl.trim() ||
      status !== baseline.status);

  function markEdited() {
    revisionRef.current += 1;
    setSaveError(null);
    setSaveMessage(null);
    setFieldError(null);
    setSaveState((current) => (current === "saving" || current === "conflict" ? current : "idle"));
    setConflictReload("idle");
  }

  async function onSave(event: FormEvent) {
    event.preventDefault();
    if (!id || !dirty || savingRef.current || saveState === "conflict") return;

    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    if (!trimmedTitle) {
      setFieldError("请填写标题");
      return;
    }
    if (trimmedTitle.length > MAX_TITLE_LENGTH) {
      setFieldError("标题不能超过 256 个字符");
      return;
    }
    if (trimmedDescription.length > MAX_DESCRIPTION_LENGTH) {
      setFieldError("简介不能超过 1024 个字符");
      return;
    }

    const requestSeriesId = id;
    const session = sessionRef.current;
    savingRef.current = true;
    const revisionAtStart = revisionRef.current;
    setSaveState("saving");
    setSaveError(null);
    setSaveMessage(null);
    setFieldError(null);
    setConflictReload("idle");

    let updated: SeriesDetail;
    try {
      updated = await seriesApi.update(requestSeriesId, {
        title: trimmedTitle,
        description: trimmedDescription,
        category: category.trim(),
        coverUrl: coverUrl.trim(),
        ...(collaborationRole === "OWNER" ? { status } : {}),
        lockVersion,
      });
    } catch (error) {
      if (idRef.current !== requestSeriesId || sessionRef.current !== session) return;
      savingRef.current = false;
      if (isConflictError(error)) {
        setSaveState("conflict");
      } else {
        setSaveState("error");
        setSaveError(apiErrorDetail(error, "保存失败，请稍后重试。"));
      }
      return;
    }
    if (idRef.current !== requestSeriesId || sessionRef.current !== session) return;

    savingRef.current = false;
    const nextBaseline: Baseline = {
      title: updated.title,
      description: updated.description ?? "",
      category: updated.category ?? "",
      coverUrl: updated.coverUrl ?? "",
      status: updated.status,
    };
    setLockVersion(updated.lockVersion);
    setBaseline(nextBaseline);
    setSlug(updated.slug);

    if (revisionRef.current === revisionAtStart) {
      setTitle(updated.title);
      setDescription(updated.description ?? "");
      setCategory(updated.category ?? "");
      setCoverUrl(updated.coverUrl ?? "");
      setStatus(updated.status);
      setSaveState("saved");
      setSaveMessage("已保存。");
    } else {
      setSaveState("idle");
      setSaveMessage("已保存上一版内容；保存期间的修改尚未提交。");
    }
  }

  async function reloadServerAfterConflict() {
    if (!id) return;
    const session = sessionRef.current;
    const revision = revisionRef.current;
    setConflictReload("loading");
    try {
      const detail = await seriesApi.getMine(id);
      if (idRef.current !== id || sessionRef.current !== session) return;
      if (revisionRef.current !== revision) {
        setConflictReload("idle");
        setSaveMessage("读取期间又有修改，已保留本地内容；请重新确认是否载入服务端版本。");
        return;
      }
      applyDetail(detail);
      setSaveState("saved");
      setSaveMessage("已载入服务端最新内容。");
    } catch (error) {
      if (idRef.current !== id || sessionRef.current !== session) return;
      setConflictReload("idle");
      setSaveState("conflict");
      setSaveError(apiErrorDetail(error, "重新读取失败，请稍后重试。"));
    }
  }

  if (loadState === "loading" || (loadState === "ready" && loadedId !== id)) {
    return <PageState kind="loading" />;
  }
  if (loadState === "error") {
    return (
      <div className="section-gap">
        <PageState kind="error" description="星册信息加载失败，请稍后重试。" />
        <div className="text-center">
          <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
            重新加载
          </Button>
        </div>
        <p className="text-center">
          <Link
            to="/studio/series"
            className="focus-ring inline-flex items-center gap-1 text-meta text-accent-strong hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            返回星册管理
          </Link>
        </p>
      </div>
    );
  }
  if (loadState === "notfound" || loadedId !== id) {
    return (
      <div className="section-gap">
        <PageState
          kind="empty"
          title="星册不存在或无权编辑"
          description="地址可能有误，或该星册不属于当前账号。"
        />
        <p className="text-center">
          <Link
            to="/studio/series"
            className="focus-ring inline-flex items-center gap-1 text-meta text-accent-strong hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            返回星册管理
          </Link>
        </p>
      </div>
    );
  }

  const statusText =
    saveState === "saving"
      ? "保存中…"
      : saveState === "conflict"
        ? "版本冲突"
        : saveState === "error"
          ? "保存失败"
          : dirty
            ? "有未保存的修改"
            : saveState === "saved"
              ? "已保存"
              : "已是最新";

  return (
    <>
      <SeriesLeaveGuard
        when={dirty}
        title="有未保存的星册信息"
        description="离开当前页面会丢失尚未保存的标题、简介或状态修改，确定要离开吗？"
      />
      <div className="flex flex-col gap-5">
        <SeriesEditorHeader
          id={id}
          title={title.trim() || "编辑星册"}
          status={status}
          activeTab="edit"
        />

        {createdNotice ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border/70 bg-card px-5 py-3.5 sm:px-6"
          >
            <p className="text-meta text-foreground">
              星册已创建，可以继续完善信息或切换至「章节编排」添加文章。
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                to={`/studio/series/${encodeURIComponent(id)}/articles`}
                className={cn(buttonVariants({ size: "sm" }))}
              >
                去编排章节
              </Link>
              <Button type="button" variant="ghost" size="sm" onClick={() => setCreatedNotice(false)}>
                关闭
              </Button>
            </div>
          </div>
        ) : null}

        <form onSubmit={(event) => void onSave(event)} className="flex flex-col gap-5" noValidate>
          {/* 卡片 1：核心信息（封面 + 标题 / 简介 / 公开链接） */}
          <section className="rounded-card border border-border/70 bg-card p-5 sm:p-6">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-[120px_minmax(0,1fr)]">
              <div className="flex flex-col items-start gap-2.5">
                <div className="w-[120px] shrink-0">
                  <SeriesCover
                    stableKey={id}
                    title={title.trim() || "星册"}
                    coverUrl={coverUrl || null}
                    variant="poster"
                  />
                </div>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setUploadingCover(true);
                    setCoverError(null);
                    filesApi
                      .uploadSeriesCover(file, id)
                      .then((uploaded) => {
                        setCoverUrl(uploaded.url);
                        markEdited();
                      })
                      .catch(() => setCoverError("封面上传失败，请稍后重试。"))
                      .finally(() => setUploadingCover(false));
                  }}
                />
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saveState === "saving" || uploadingCover}
                    onClick={() => coverInputRef.current?.click()}
                  >
                    <ImagePlus className="mr-1 h-3.5 w-3.5" aria-hidden />
                    {uploadingCover ? "上传中…" : coverUrl ? "更换封面" : "上传封面"}
                  </Button>
                  {coverUrl ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={saveState === "saving" || uploadingCover}
                      onClick={() => {
                        setCoverUrl("");
                        markEdited();
                      }}
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" aria-hidden />
                      移除
                    </Button>
                  ) : null}
                </div>
                {coverError ? <p className="text-caption text-destructive">{coverError}</p> : null}
              </div>

              <div className="flex min-w-0 flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <Label htmlFor="series-title">标题</Label>
                    <span className="text-caption text-muted-foreground">必填 · 最多 256 字</span>
                  </div>
                  <Input
                    id="series-title"
                    name="title"
                    value={title}
                    maxLength={MAX_TITLE_LENGTH}
                    aria-invalid={fieldError?.includes("标题") || undefined}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      markEdited();
                    }}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <Label htmlFor="series-description">简介</Label>
                    <span className="text-caption text-muted-foreground">可选 · 最多 1024 字</span>
                  </div>
                  <Textarea
                    id="series-description"
                    name="description"
                    value={description}
                    rows={3}
                    maxLength={MAX_DESCRIPTION_LENGTH}
                    onChange={(event) => {
                      setDescription(event.target.value);
                      markEdited();
                    }}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <Label htmlFor="series-slug">公开链接</Label>
                    <span className="text-caption text-muted-foreground">创建后不可修改</span>
                  </div>
                  <div className="flex min-w-0 items-stretch">
                    <span className="inline-flex shrink-0 items-center rounded-l-control border border-r-0 border-border bg-surface-sunken/70 px-2.5 font-mono text-caption text-muted-foreground">
                      /series/
                    </span>
                    <Input
                      id="series-slug"
                      name="slug"
                      value={slug}
                      readOnly
                      className="rounded-l-none bg-surface-sunken/60 font-mono text-muted-foreground focus-visible:ring-0"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 卡片 2：分类与公开状态 */}
          <section className="flex flex-col gap-5 rounded-card border border-border/70 bg-card p-5 sm:p-6">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Label htmlFor="series-category">分类</Label>
                <span className="text-caption text-muted-foreground">可选 · 最多 32 字</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SERIES_CATEGORY_PRESETS.map((preset) => {
                  const selected = category.trim() === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setCategory(selected ? "" : preset);
                        markEdited();
                      }}
                      className={cn(
                        "focus-ring rounded-chip px-2.5 py-1 text-caption transition-colors",
                        selected
                          ? "bg-primary text-primary-foreground"
                          : "border border-border bg-card text-foreground-soft hover:border-foreground/30 hover:text-foreground",
                      )}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
              <Input
                id="series-category"
                name="category"
                value={category}
                maxLength={MAX_CATEGORY_LENGTH}
                placeholder="选择上方分类，或输入自定义分类"
                onChange={(event) => {
                  setCategory(event.target.value);
                  markEdited();
                }}
              />
            </div>

            {collaborationRole === "OWNER" ? (
              <fieldset className="border-t border-border/60 pt-5">
                <legend className="mb-2.5 text-meta font-medium text-foreground">公开状态</legend>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(["ACTIVE", "ARCHIVED"] as const).map((value) => {
                    const active = value === "ACTIVE";
                    const selected = status === value;
                    return (
                      <label
                        key={value}
                        htmlFor={`series-status-radio-${value}`}
                        aria-label={active ? "公开中" : "已归档"}
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-control border p-3.5 transition-colors",
                          selected
                            ? "border-primary bg-primary/[0.04]"
                            : "border-border/70 bg-card hover:bg-surface-sunken/50",
                        )}
                      >
                        <input
                          id={`series-status-radio-${value}`}
                          type="radio"
                          name="status"
                          value={value}
                          checked={selected}
                          className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]"
                          aria-describedby={`series-status-hint-${value}`}
                          onChange={() => {
                            setStatus(value);
                            markEdited();
                          }}
                        />
                        <span className="min-w-0">
                          <span className="block text-meta font-medium text-foreground">
                            {active ? "公开中" : "已归档"}
                          </span>
                          <span
                            id={`series-status-hint-${value}`}
                            className="mt-0.5 block text-caption leading-5 text-muted-foreground"
                          >
                            {seriesStatusDescription(value)}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}
          </section>

          {saveState === "conflict" ? (
            <div
              role="alert"
              className="rounded-card border border-destructive/30 bg-card p-5"
            >
              <p className="text-meta font-medium text-destructive">
                版本冲突：这本星册已在其他页面被更新，本次保存没有生效。
              </p>
              <p className="mt-1 text-caption leading-5 text-muted-foreground">
                你修改的标题、简介和状态仍保留在本页。载入服务端版本会覆盖这些未保存内容，请确认后操作。
              </p>
              {conflictReload === "confirm" || conflictReload === "loading" ? (
                <div
                  role="group"
                  aria-label="确认载入服务端版本"
                  className="mt-3 rounded-control border border-border bg-card p-3"
                >
                  <p className="text-caption leading-5 text-foreground">
                    载入会覆盖你当前未保存的修改。确定继续吗？
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={conflictReload === "loading"}
                      onClick={() => void reloadServerAfterConflict()}
                    >
                      {conflictReload === "loading" ? "读取中…" : "确认载入"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={conflictReload === "loading"}
                      onClick={() => setConflictReload("idle")}
                    >
                      取消
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => setConflictReload("confirm")}
                >
                  载入服务端最新内容
                </Button>
              )}
            </div>
          ) : null}

          {/* 粘底操作条 */}
          <div className="sticky bottom-0 z-rail flex flex-wrap items-center justify-between gap-3 rounded-card border border-border/70 bg-card/95 px-5 py-3 backdrop-blur">
            {fieldError || saveError ? (
              <p role="alert" className="text-meta text-destructive">
                {fieldError ?? saveError}
              </p>
            ) : (
              <span role="status" aria-live="polite" className="text-meta text-muted-foreground">
                {saveMessage ?? statusText}
              </span>
            )}
            <Button
              type="submit"
              disabled={!dirty || saveState === "saving" || saveState === "conflict"}
              data-testid="series-save"
            >
              {saveState === "saving" ? "保存中…" : "保存修改"}
            </Button>
          </div>
        </form>
      </div>
    </>
  );
}

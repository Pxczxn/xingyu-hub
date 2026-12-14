import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ImagePlus, Trash2, Wand2 } from "lucide-react";
import { filesApi } from "@/api/files/files.api";
import { seriesApi } from "@/api/series/series.api";
import { SeriesCover } from "@/components/visual/SeriesCover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";
import { SeriesLeaveGuard } from "../components/SeriesLeaveGuard";
import { apiErrorDetail, SERIES_CATEGORY_PRESETS } from "../series-labels";
import { isValidSeriesSlug, suggestSeriesSlug } from "../series-slug";

const MAX_TITLE_LENGTH = 256;
const MAX_DESCRIPTION_LENGTH = 1024;
const MAX_CATEGORY_LENGTH = 32;

type FieldErrors = {
  title?: string;
  slug?: string;
  description?: string;
};

export function SeriesNewPage() {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const pendingRef = useRef(false);

  const dirty = Boolean(
    title.trim() || slug.trim() || description.trim() || category.trim() || coverUrl.trim(),
  );

  useEffect(() => {
    if (!createdId) return;
    navigate(`/studio/series/${encodeURIComponent(createdId)}/edit?created=1`, {
      replace: true,
    });
  }, [createdId, navigate]);

  function clearFieldError(field: keyof FieldErrors) {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function onTitleChange(value: string) {
    setTitle(value);
    clearFieldError("title");
    if (!slugTouched) {
      setSlug(suggestSeriesSlug(value));
      clearFieldError("slug");
    }
  }

  function regenerateSlug() {
    setSlugTouched(false);
    setSlug(suggestSeriesSlug(title));
    clearFieldError("slug");
  }

  function validate(): FieldErrors {
    const errors: FieldErrors = {};
    const trimmedTitle = title.trim();
    const trimmedSlug = slug.trim();
    if (!trimmedTitle) {
      errors.title = "请填写标题";
    } else if (trimmedTitle.length > MAX_TITLE_LENGTH) {
      errors.title = "标题不能超过 256 个字符";
    }
    if (!trimmedSlug) {
      errors.slug = "请填写公开链接";
    } else if (!isValidSeriesSlug(trimmedSlug)) {
      errors.slug = "公开链接需为 2–64 位小写字母、数字或连字符";
    }
    if (description.trim().length > MAX_DESCRIPTION_LENGTH) {
      errors.description = "简介不能超过 1024 个字符";
    }
    return errors;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pendingRef.current) return;
    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitError(null);
      return;
    }
    pendingRef.current = true;
    setPending(true);
    setFieldErrors({});
    setSubmitError(null);
    try {
      const created = await seriesApi.create({
        title: title.trim(),
        slug: slug.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(category.trim() ? { category: category.trim() } : {}),
        ...(coverUrl.trim() ? { coverUrl: coverUrl.trim() } : {}),
      });
      setCreatedId(created.id);
    } catch (error) {
      setSubmitError(apiErrorDetail(error, "创建失败，请稍后重试。"));
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <SeriesLeaveGuard
        when={dirty && !createdId}
        title="有未保存的星册信息"
        description="离开当前页面会丢失尚未创建的星册内容，确定要离开吗？"
      />
      <div className="flex flex-col gap-5">
        <header className="rounded-card border border-border/70 bg-card px-5 py-4 sm:px-6">
          <Link
            to="/studio/series"
            className="focus-ring inline-flex w-fit items-center gap-1 rounded-sm text-meta text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            返回星册管理
          </Link>
          <h1 className="mt-2 text-h2 font-semibold text-primary">创建星册</h1>
        </header>

        <form onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-5" noValidate>
          {/* 卡片 1：核心信息（封面 + 标题 / 简介 / 公开链接） */}
          <section className="rounded-card border border-border/70 bg-card p-5 sm:p-6">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-[120px_minmax(0,1fr)]">
              <div className="flex flex-col items-start gap-2.5">
                <div className="w-[120px] shrink-0">
                  <SeriesCover
                    stableKey="new-series"
                    title={title.trim() || "新星册"}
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
                      .uploadSeriesCover(file)
                      .then((uploaded) => setCoverUrl(uploaded.url))
                      .catch(() => setCoverError("封面上传失败，请稍后重试。"))
                      .finally(() => setUploadingCover(false));
                  }}
                />
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending || uploadingCover}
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
                      disabled={pending || uploadingCover}
                      onClick={() => setCoverUrl("")}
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
                    disabled={pending}
                    value={title}
                    maxLength={MAX_TITLE_LENGTH}
                    placeholder="例如：星语开发日志"
                    aria-invalid={fieldErrors.title ? true : undefined}
                    aria-describedby={fieldErrors.title ? "series-title-error" : undefined}
                    onChange={(event) => onTitleChange(event.target.value)}
                  />
                  {fieldErrors.title ? (
                    <p id="series-title-error" className="text-caption text-destructive">
                      {fieldErrors.title}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <Label htmlFor="series-description">简介</Label>
                    <span className="text-caption text-muted-foreground">可选 · 最多 1024 字</span>
                  </div>
                  <Textarea
                    id="series-description"
                    name="description"
                    disabled={pending}
                    value={description}
                    rows={3}
                    maxLength={MAX_DESCRIPTION_LENGTH}
                    placeholder="简述这本星册的内容与阅读顺序。"
                    onChange={(event) => {
                      setDescription(event.target.value);
                      clearFieldError("description");
                    }}
                  />
                  {fieldErrors.description ? (
                    <p className="text-caption text-destructive">{fieldErrors.description}</p>
                  ) : null}
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <Label htmlFor="series-slug">公开链接</Label>
                    <span className="text-caption text-muted-foreground">创建后不可修改</span>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-stretch">
                      <span className="inline-flex shrink-0 items-center rounded-l-control border border-r-0 border-border bg-surface-sunken/70 px-2.5 font-mono text-caption text-muted-foreground">
                        /series/
                      </span>
                      <Input
                        id="series-slug"
                        name="slug"
                        disabled={pending}
                        value={slug}
                        placeholder="xing-yu-kai-fa-ri-zhi"
                        aria-invalid={fieldErrors.slug ? true : undefined}
                        aria-describedby="series-slug-hint"
                        onChange={(event) => {
                          setSlugTouched(true);
                          setSlug(event.target.value);
                          clearFieldError("slug");
                        }}
                        className="rounded-l-none font-mono"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0"
                      disabled={pending || !title.trim()}
                      onClick={regenerateSlug}
                    >
                      <Wand2 className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                      重新生成
                    </Button>
                  </div>
                  <p id="series-slug-hint" className="text-caption text-muted-foreground">
                    2–64 位小写字母、数字或连字符
                  </p>
                  {fieldErrors.slug ? (
                    <p className="text-caption text-destructive">{fieldErrors.slug}</p>
                  ) : null}
                </div>
              </div>
            </div>
          </section>

          {/* 卡片 2：分类 */}
          <section className="flex flex-col gap-3 rounded-card border border-border/70 bg-card p-5 sm:p-6">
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
                    disabled={pending}
                    onClick={() => setCategory(selected ? "" : preset)}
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
              disabled={pending}
              value={category}
              maxLength={MAX_CATEGORY_LENGTH}
              placeholder="选择上方分类，或输入自定义分类"
              onChange={(event) => setCategory(event.target.value)}
            />
          </section>

          {/* 粘底操作条 */}
          <div className="sticky bottom-0 z-rail flex flex-wrap items-center justify-between gap-3 rounded-card border border-border/70 bg-card/95 px-5 py-3 backdrop-blur">
            {submitError ? (
              <p role="alert" className="text-meta text-destructive">
                {submitError}
              </p>
            ) : (
              <p className="text-caption text-muted-foreground">
                创建后默认公开，可继续编排章节
              </p>
            )}
            <Button type="submit" disabled={pending} className="shrink-0">
              {pending ? "创建中…" : "创建星册"}
            </Button>
          </div>
        </form>
      </div>
    </>
  );
}

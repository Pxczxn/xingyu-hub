import { useRef, useState } from "react";
import { ImagePlus, Loader2, Plus, Trash2, X } from "lucide-react";
import { filesApi } from "@/api/files/files.api";
import type { ArticleVisibility } from "@/api/articles/articles.types";
import type { CreationSpaceCategory } from "@/api/creation-space/creation-space.types";
import type { TopicSummary } from "@/api/topics/topics.types";
import { CommunityPrivateMediaImage } from "@/components/media/CommunityPrivateMediaImage";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AVATAR_ACCEPT_ATTR, validateAvatarFile } from "@/features/settings/avatar-file";
import { VISIBILITY_OPTIONS } from "@/lib/article-editor-draft";
import { cn } from "@/lib/cn";

type ArticleEditorSettingsProps = {
  topics: TopicSummary[];
  topicIds: string[];
  categories: CreationSpaceCategory[];
  categoryId: string | null;
  summary: string;
  visibility: ArticleVisibility;
  coverUrl: string;
  /** Real article id when known; omitted on `/studio/content/new` before first save. */
  articleId?: string;
  readOnly?: boolean;
  onToggleTopic: (topicId: string) => void;
  onCategoryChange: (categoryId: string | null) => void;
  onSummaryChange: (value: string) => void;
  onVisibilityChange: (value: ArticleVisibility) => void;
  onCoverUrlChange: (url: string) => void;
  onCoverUploadError?: (message: string | null) => void;
};

export function ArticleEditorSettings({
  topics,
  topicIds,
  categories,
  categoryId,
  summary,
  visibility,
  coverUrl,
  articleId,
  readOnly = false,
  onToggleTopic,
  onCategoryChange,
  onSummaryChange,
  onVisibilityChange,
  onCoverUrlChange,
  onCoverUploadError,
}: ArticleEditorSettingsProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [topicQuery, setTopicQuery] = useState("");

  const selectedTopics = topics.filter((topic) => topicIds.includes(topic.id));
  const normalizedTopicQuery = topicQuery.trim().toLowerCase();
  const filteredTopics = normalizedTopicQuery
    ? topics.filter((topic) => topic.name.toLowerCase().includes(normalizedTopicQuery))
    : topics;

  const visibleCategories = categories.filter(
    (cat) => cat.status === "ACTIVE" || cat.id === categoryId,
  );

  const handleCoverPick = async (file: File) => {
    const validationError = validateAvatarFile(file);
    if (validationError) {
      onCoverUploadError?.(validationError.replaceAll("头像", "封面"));
      return;
    }
    onCoverUploadError?.(null);
    setCoverUploading(true);
    try {
      const uploaded = await filesApi.uploadArticleCover(file, articleId);
      onCoverUrlChange(uploaded.url);
    } catch {
      onCoverUploadError?.("封面上传失败，请稍后重试");
    } finally {
      setCoverUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <aside className="flex flex-col divide-y divide-border/60" aria-label="文章设置">
      {/* 封面 */}
      <section className="flex flex-col gap-2.5 py-4 first:pt-0">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-meta font-semibold text-foreground">封面</h2>
          <span className="text-caption text-muted-foreground">可选</span>
        </div>
        {coverUrl ? (
          <CommunityPrivateMediaImage
            url={coverUrl}
            alt=""
            className="aspect-[2.15/1] w-full rounded-control border border-border/60 object-cover"
          />
        ) : null}
        <input
          ref={inputRef}
          type="file"
          accept={AVATAR_ACCEPT_ATTR}
          className="sr-only"
          disabled={readOnly || coverUploading}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleCoverPick(file);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={readOnly || coverUploading}
            onClick={() => inputRef.current?.click()}
          >
            {coverUploading ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />
                上传中…
              </>
            ) : (
              <>
                <ImagePlus className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                {coverUrl ? "更换封面" : "上传封面"}
              </>
            )}
          </Button>
          {coverUrl ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={readOnly || coverUploading}
              onClick={() => onCoverUrlChange("")}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              移除封面
            </Button>
          ) : null}
        </div>
        <p className="text-caption text-muted-foreground">支持 JPG、PNG、WebP，不超过 2MB</p>
      </section>

      {/* 摘要 */}
      <section className="flex flex-col gap-2 py-4">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="article-editor-summary" className="text-meta font-semibold text-foreground">
            摘要
          </label>
          <span className="text-caption text-muted-foreground">选填</span>
        </div>
        <Textarea
          id="article-editor-summary"
          rows={3}
          maxLength={280}
          value={summary}
          readOnly={readOnly}
          placeholder="用一两句话概括文章要点（选填）"
          onChange={(event) => onSummaryChange(event.target.value)}
        />
      </section>

      {/* 空间分类 */}
      <section className="flex flex-col gap-2.5 py-4">
        <h2 className="text-meta font-semibold text-foreground">空间分类</h2>
        {visibleCategories.length ? (
          <div className="flex flex-wrap gap-1.5">
            {visibleCategories.map((cat) => {
              const active = categoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  disabled={readOnly}
                  aria-pressed={active}
                  onClick={() => onCategoryChange(active ? null : cat.id)}
                  className={cn(
                    "focus-ring cursor-pointer rounded-chip px-2.5 py-1 text-caption transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-card text-foreground-soft hover:border-foreground/30 hover:text-foreground",
                  )}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="text-caption text-muted-foreground">暂无空间分类</span>
        )}
      </section>

      {/* 话题 */}
      <section className="flex flex-col gap-2.5 py-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-meta font-semibold text-foreground">话题</h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={readOnly}
            onClick={() => setTopicModalOpen(true)}
          >
            <Plus className="mr-1 h-3.5 w-3.5" aria-hidden />
            {selectedTopics.length ? `调整 (${selectedTopics.length})` : "选择话题"}
          </Button>
        </div>
        {selectedTopics.length ? (
          <div className="flex flex-wrap gap-1.5">
            {selectedTopics.map((topic) => (
              <span
                key={topic.id}
                className="inline-flex items-center gap-1 rounded-chip bg-primary px-2.5 py-1 text-caption text-primary-foreground"
              >
                #{topic.name}
                {!readOnly ? (
                  <button
                    type="button"
                    aria-label={`移除话题 ${topic.name}`}
                    onClick={() => onToggleTopic(topic.id)}
                    className="focus-ring rounded-full p-0.5 text-primary-foreground/80 hover:text-primary-foreground"
                  >
                    <X className="h-3 w-3" aria-hidden />
                  </button>
                ) : null}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-caption text-muted-foreground">暂未选择话题</p>
        )}
      </section>

      <Dialog
        open={topicModalOpen}
        onOpenChange={(open) => {
          setTopicModalOpen(open);
          if (!open) setTopicQuery("");
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>选择话题</DialogTitle>
          </DialogHeader>
          <Input
            value={topicQuery}
            onChange={(event) => setTopicQuery(event.target.value)}
            placeholder="搜索话题名称"
            aria-label="搜索话题"
          />
          <div className="max-h-64 overflow-y-auto py-1">
            {filteredTopics.length ? (
              <div className="flex flex-wrap gap-1.5">
                {filteredTopics.map((topic) => {
                  const active = topicIds.includes(topic.id);
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      disabled={readOnly}
                      aria-pressed={active}
                      onClick={() => onToggleTopic(topic.id)}
                      className={cn(
                        "focus-ring cursor-pointer rounded-chip px-2.5 py-1 text-caption transition-colors",
                        active
                          ? "bg-primary text-primary-foreground"
                          : "border border-border bg-card text-foreground-soft hover:border-foreground/30 hover:text-foreground",
                      )}
                    >
                      #{topic.name}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="py-6 text-center text-caption text-muted-foreground">
                {topics.length ? "没有匹配的话题" : "暂无可选话题"}
              </p>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-border/60 pt-3">
            <span className="text-caption text-muted-foreground">已选 {topicIds.length} 个</span>
            <Button type="button" size="sm" onClick={() => setTopicModalOpen(false)}>
              完成
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 可见范围 */}
      <section className="flex flex-col gap-2.5 py-4 last:pb-0">
        <h2 className="text-meta font-semibold text-foreground">可见范围</h2>
        <div className="flex flex-wrap gap-1.5">
          {VISIBILITY_OPTIONS.map((option) => {
            const active = visibility === option.value;
            return (
              <button
                key={option.value}
                type="button"
                disabled={readOnly}
                aria-pressed={active}
                onClick={() => onVisibilityChange(option.value)}
                className={cn(
                  "focus-ring cursor-pointer rounded-chip px-2.5 py-1 text-caption transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card text-foreground-soft hover:border-foreground/30 hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
}

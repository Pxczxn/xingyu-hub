import styles from "@/features/studio/editor/editor-workspace.module.css";
import { cn } from "@/lib/cn";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Eye, Loader2, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageState } from "@/components/shared/PageState";
import { creationSpaceApi } from "@/api/creation-space/creation-space.api";
import type { CreationSpaceCategory } from "@/api/creation-space/creation-space.types";
import { ArticleEditorBody } from "@/features/studio/editor/article-editor-body";
import { ArticleEditorOutline } from "@/features/studio/editor/article-editor-outline";
import { ArticleEditorSettings } from "@/features/studio/editor/article-editor-settings";
import { EditorLeaveGuard } from "@/features/studio/editor/editor-leave-guard";
import { EditorSubmitConfirm } from "@/features/studio/editor/editor-submit-confirm";
import { extractEditorOutline } from "@/lib/article-editor-outline";
import { ensureCanonicalMarkdownBody } from "@/lib/article-body-markdown";
import type { ArticleBodyMode } from "@/lib/article-body-convert";
import type { ArticleEditorBodyController } from "@/lib/article-editor-body-controller";
import type { ArticleLifecycleStatus, ArticleVisibility } from "@/api/articles/articles.types";
import type { TopicSummary } from "@/api/topics/topics.types";
import { articlesApi } from "@/api/articles/articles.api";
import { topicsApi } from "@/api/topics/topics.api";
import { ApiError } from "@/api/client";
import {
  buildDraftSavePayload,
  isDraftDirty,
  NEW_DRAFT_ROUTE_ID,
  toEditorDraftFields,
  validateForReview,
  type EditorDraftFields,
} from "@/lib/article-editor-draft";

/*
 * EditorPage (Phase 1C-2 + 1C-3) — draft load, manual save, settings, leave
 * guard, and the creator-side lifecycle action.
 *
 * Data lifecycle (verified against the real backend contract):
 *   /studio/content/:articleId -> GET /api/v1/me/articles/{id} on entry
 *   /studio/content/new        -> LOCAL BLANK EDITOR ONLY, no request on entry.
 *                                 The shell is created by the FIRST MANUAL SAVE:
 *                                 POST /api/v1/me/articles, then PUT .../{id}/draft,
 *                                 then replace the URL with the real id.
 *
 * LIFECYCLE (Phase 1C-3) — the backend has NO creator-facing publish endpoint
 * (POST/PUT /api/v1/me/articles/{id}/publish -> 404, verified live). The only
 * creator-side action is POST /api/v1/me/articles/{id}/submit, which moves the
 * article DRAFT -> IN_REVIEW. Publication (IN_REVIEW -> PUBLISHED) requires the
 * ADMIN review decision. The UI therefore says 「已提交审核」 and never claims the
 * article is published.
 *
 * Once IN_REVIEW the backend rejects every save with 409 「文章当前不可编辑」, so the
 * editing surface is disabled in that state instead of offering a control that
 * can only fail.
 *
 * Still explicitly NOT here: autosave, scheduled publish, revision history,
 * trash, delete, backend image upload, series management, studio content list,
 * collaboration, review back-office.
 */

type LoadState = "loading" | "ready" | "notfound" | "error";
type SaveStatus = "idle" | "saving" | "saved" | "error";

function describeSaveError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.problem.status === 409) return "草稿已被他人更新，请刷新后重试";
    if (error.problem.status === 404) return "草稿不存在或无权编辑";
    return error.problem.detail || "保存失败，请稍后重试";
  }
  return "保存失败，请稍后重试";
}

function describeSubmitError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.problem.status === 409) {
      // The only 409 sources are "文章已在审核中" and "文章当前不可编辑".
      return error.problem.detail || "文章当前不可提交审核";
    }
    if (error.problem.status === 404) return "草稿不存在或无权编辑";
    if (error.problem.status === 401) return "登录状态已失效，请重新登录";
    return error.problem.detail || "提交审核失败，请稍后重试";
  }
  return "提交审核失败，请稍后重试";
}

function SaveStatusLabel({ status }: { status: SaveStatus }) {
  if (status === "saving") {
    return (
      <span className={cn(styles.toolbarStatus)} data-editor-save-status="saving">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        正在保存…
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className={cn(styles.toolbarStatus, styles.isError)} data-editor-save-status="error">
        保存失败
      </span>
    );
  }
  if (status === "saved") {
    return (
      <span className={cn(styles.toolbarStatus, styles.isSaved)} data-editor-save-status="saved">
        已保存
      </span>
    );
  }
  return null;
}

export function EditorPage() {
  const { articleId = "" } = useParams<{ articleId: string }>();
  const [searchParams] = useSearchParams();
  const seriesId = searchParams.get("seriesId")?.trim() || null;
  const backTo = seriesId ? `/studio/series/${encodeURIComponent(seriesId)}/articles` : "/studio";
  const backLabel = seriesId ? "返回章节编排" : "返回星坊";
  const navigate = useNavigate();

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [fields, setFields] = useState<EditorDraftFields | null>(null);
  const [baseline, setBaseline] = useState<EditorDraftFields | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [topics, setTopics] = useState<TopicSummary[]>([]);
  const [categories, setCategories] = useState<CreationSpaceCategory[]>([]);
  const [previewEnabled, setPreviewEnabled] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );
  const [inspectorTab, setInspectorTab] = useState<"settings" | "outline">("settings");
  const inspectorToggleRef = useRef<HTMLButtonElement>(null);
  const inspectorCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!inspectorOpen) return;
    inspectorCloseRef.current?.focus({ preventScroll: true });
  }, [inspectorOpen]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [activeOutline, setActiveOutline] = useState(0);
  /** Editorial status; the draft DTO does not expose it (see articlesApi.getMyArticleStatus). */
  const [lifecycle, setLifecycle] = useState<ArticleLifecycleStatus>("DRAFT");
  /**
   * True when the status lookup itself failed or came back empty.
   *
   * We then degrade silently: the editor stays fully usable and NO lifecycle
   * banner is shown, because we must never guess that an article is (or is not)
   * published. The only thing the user sees is a lightweight note.
   */
  const [statusUnavailable, setStatusUnavailable] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  /**
   * Id of a shell created by this page's own first save on /studio/content/new.
   * It is set as soon as POST succeeds — before the PUT — so a failed PUT can be
   * retried without creating a second draft.
   */
  const [createdDraftId, setCreatedDraftId] = useState<string | null>(null);
  /**
   * Source of truth for an in-flight save. State updates land on the next render,
   * so a save and a submit that overlap would both read `createdDraftId === null`
   * and each POST a new draft. The queue below runs one write at a time, and
   * these refs are updated before the next write starts.
   */
  const createdDraftIdRef = useRef<string | null>(null);
  const lockVersionRef = useRef(0);
  const persistQueueRef = useRef<Promise<void>>(Promise.resolve());
  /** Set after a successful first save; the URL is adopted once the editor is clean. */
  const [adoptDraftId, setAdoptDraftId] = useState<string | null>(null);
  /* Bumping the key replays the load effect — the retry mechanism for the
     error branch below. The effect keeps its per-run `active` guard. */
  const [reloadKey, setReloadKey] = useState(0);

  const bodyControllerRef = useRef<ArticleEditorBodyController | null>(null);
  /** Guards the post-save `replace` navigation from re-fetching and clobbering local state. */
  const adoptedIdRef = useRef<string | null>(null);
  /** One mount-time normalization per load is treated as loading, not as an edit. */
  const richTextSettledRef = useRef(false);
  const creating = articleId === NEW_DRAFT_ROUTE_ID;
  const readOnly = lifecycle === "IN_REVIEW";

  // --- load ---------------------------------------------------------------
  useEffect(() => {
    // After the first save of a brand-new draft we already hold the authoritative
    // local state (and the "已保存" status). Adopting the new URL must not re-fetch
    // and overwrite it.
    if (adoptedIdRef.current && adoptedIdRef.current === articleId) {
      adoptedIdRef.current = null;
      return;
    }

    let active = true;
    setLoadState("loading");
    setFields(null);
    setBaseline(null);
    setSaveStatus("idle");
    setSaveError(null);
    setSubmitError(null);
    setSubmitting(false);
    setSubmitConfirmOpen(false);
    setSubmissionId(null);
    setLifecycle("DRAFT");
    setStatusUnavailable(false);
    richTextSettledRef.current = false;

    if (creating) {
      /*
       * /studio/content/new — LOCAL BLANK EDITOR ONLY. No POST here.
       *
       * Creating the shell on entry would mint an orphan empty draft for every
       * visit. The shell is created by the first manual save instead, which is
       * the same backend contract, just deferred. Defaults mirror what
       * POST /me/articles returns (bodyMode MARKDOWN, visibility PRIVATE,
       * lockVersion 0) so the first PUT is contract-correct.
       */
      const blank = toEditorDraftFields({
        articleId: "",
        title: null,
        summary: null,
        coverUrl: null,
        bodyMode: "RICH_TEXT",
        body: null,
        slug: null,
        visibility: "PRIVATE",
        categoryId: null,
        topicIds: [],
        lockVersion: 0,
        updatedAt: "",
        scheduledPublishAt: null,
      });
      setFields(blank);
      setBaseline(blank);
      lockVersionRef.current = 0;
      setCreatedDraftId(null);
      createdDraftIdRef.current = null;
      setLoadState("ready");
      return () => {
        active = false;
      };
    }

    /*
     * Status lookup runs alongside the draft read and never blocks it.
     *
     * `getMyArticleStatus` resolves `null` when the article is missing from the
     * owner list; it rejects when the request itself fails. BOTH mean "unknown",
     * and an unknown status must never be rendered as a lifecycle claim — so the
     * editor falls back to DRAFT internally and flags the status as unavailable.
     */
    const statusPromise = articlesApi
      .getMyArticleStatus(articleId)
      .then((status) => ({ resolved: true as const, status }))
      .catch(() => ({ resolved: false as const, status: null }));

    articlesApi
      .getDraft(articleId)
      .then((draft) => {
        if (!active) return;
        const mapped = toEditorDraftFields(draft);
        setFields(mapped);
        setBaseline(mapped);
        lockVersionRef.current = draft.lockVersion;
        setCreatedDraftId(draft.articleId);
        createdDraftIdRef.current = draft.articleId;
        setLoadState("ready");
        void statusPromise.then((result) => {
          if (!active) return;
          if (result.resolved && result.status) {
            setLifecycle(result.status);
            setStatusUnavailable(false);
          } else {
            // Draft loaded fine, but we do not know the editorial status.
            setLifecycle("DRAFT");
            setStatusUnavailable(true);
          }
        });
      })
      .catch((error) => {
        if (!active) return;
        // The backend answers 404 for "missing" AND for "not mine" — there is no
        // distinct 403, so there is no separate forbidden state to show.
        const status = error instanceof ApiError ? error.problem.status : 0;
        setLoadState(status === 404 ? "notfound" : "error");
      });

    return () => {
      active = false;
    };
  }, [articleId, creating, reloadKey]);

  // Topics and space categories feed the settings panel only; failures never block the editor.
  useEffect(() => {
    let active = true;
    topicsApi
      .getTopics()
      .then((list) => {
        if (active) setTopics(list);
      })
      .catch(() => {
        if (active) setTopics([]);
      });
    creationSpaceApi
      .listCategories()
      .then((list) => {
        if (active) setCategories(list);
      })
      .catch(() => {
        if (active) setCategories([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const isDirty = isDraftDirty(fields, baseline);

  const updateFields = useCallback((patch: Partial<EditorDraftFields>) => {
    setFields((current) => (current ? { ...current, ...patch } : current));
  }, []);

  const handleTitleChange = useCallback(
    (value: string) => updateFields({ title: value }),
    [updateFields],
  );

  const handleSummaryChange = useCallback(
    (value: string) => updateFields({ summary: value }),
    [updateFields],
  );

  const handleBodyChange = useCallback(
    (value: string) => updateFields({ body: ensureCanonicalMarkdownBody(value) }),
    [updateFields],
  );

  const handleModeChange = useCallback(
    (mode: ArticleBodyMode, nextBody: string) => {
      setUploadError(null);
      updateFields({ bodyMode: mode, body: ensureCanonicalMarkdownBody(nextBody) });
    },
    [updateFields],
  );

  const handleToggleTopic = useCallback((topicId: string) => {
    setFields((current) => {
      if (!current) return current;
      const next = current.topicIds.includes(topicId)
        ? current.topicIds.filter((id) => id !== topicId)
        : [...current.topicIds, topicId];
      return { ...current, topicIds: next };
    });
  }, []);

  const handleVisibilityChange = useCallback(
    (value: ArticleVisibility) => updateFields({ visibility: value }),
    [updateFields],
  );

  const handleCoverUrlChange = useCallback(
    (url: string) => updateFields({ coverUrl: url }),
    [updateFields],
  );

  const handleCategoryChange = useCallback(
    (categoryId: string | null) => updateFields({ categoryId }),
    [updateFields],
  );

  /**
   * The rich-text editor re-serializes the loaded document on mount, which can
   * differ from the stored body (plain-text `[` / `_` get escaped). That first
   * report is part of LOADING, not an edit: adopt it into the fields AND the
   * clean baseline so a freshly opened RICH_TEXT draft is not born dirty.
   */
  const handleRichTextSettle = useCallback((markdown: string) => {
    if (richTextSettledRef.current) return;
    richTextSettledRef.current = true;
    setFields((current) => (current ? { ...current, body: markdown } : current));
    setBaseline((current) => (current ? { ...current, body: markdown } : current));
  }, []);

  /** In rich-text mode the live ProseMirror document is the source of truth. */
  const resolvePayloadFields = useCallback((): EditorDraftFields | null => {
    if (!fields) return null;
    if (fields.bodyMode === "RICH_TEXT" && bodyControllerRef.current?.getMarkdown) {
      try {
        const live = ensureCanonicalMarkdownBody(bodyControllerRef.current.getMarkdown());
        return live === fields.body ? fields : { ...fields, body: live };
      } catch {
        return fields;
      }
    }
    return fields;
  }, [fields]);

  /**
   * Creates the shell if needed, then PUTs the draft. Returns the article id.
   * Throws on failure — callers decide how to surface it.
   *
   * The id is remembered the moment POST succeeds, BEFORE the PUT, so a failed
   * PUT is retried against the same draft instead of minting a second one.
   */
  const persistDraft = useCallback(
    (payloadFields: EditorDraftFields): Promise<string> => {
      const write = async (): Promise<string> => {
        let targetId = creating ? createdDraftIdRef.current : articleId;
        let expectedLockVersion = lockVersionRef.current;

        if (!targetId) {
          const created = await articlesApi.createDraft();
          targetId = created.articleId;
          expectedLockVersion = created.lockVersion;
          // Remember the id before the PUT. A failed PUT must retry this draft,
          // and a save that is already queued behind this one must not POST again.
          createdDraftIdRef.current = targetId;
          lockVersionRef.current = expectedLockVersion;
          setCreatedDraftId(targetId);
        }

        const saved = await articlesApi.saveDraft(
          targetId,
          buildDraftSavePayload(payloadFields, expectedLockVersion),
        );
        lockVersionRef.current = saved.lockVersion;
        // The current values become the new clean baseline.
        setBaseline(payloadFields);
        // Adopt the real id in the URL (see the effect below).
        if (creating) setAdoptDraftId(targetId);
        return targetId;
      };

      const task = persistQueueRef.current.then(write);
      persistQueueRef.current = task.then(
        () => undefined,
        () => undefined,
      );
      return task;
    },
    [articleId, creating],
  );

  // --- manual save ---------------------------------------------------------
  const handleSave = useCallback(async () => {
    if (!fields || saveStatus === "saving" || submitting || readOnly) return;
    const payloadFields = resolvePayloadFields();
    if (!payloadFields) return;

    setSaveStatus("saving");
    setSaveError(null);

    try {
      await persistDraft(payloadFields);
      setSaveStatus("saved");
    } catch (error) {
      // A failed save must NOT touch the local content — it stays editable and
      // the user can press save again.
      setSaveStatus("error");
      setSaveError(describeSaveError(error));
    }
  }, [fields, persistDraft, readOnly, resolvePayloadFields, saveStatus, submitting]);

  // --- submit for review (the real creator-side lifecycle action) ----------
  const handleRequestSubmit = useCallback(() => {
    if (!fields || submitting || readOnly) return;
    // Local check mirrors the backend rule exactly, so the user gets the same
    // message without a round-trip. The backend stays authoritative.
    const invalid = validateForReview(fields);
    if (invalid) {
      setSubmitError(invalid);
      return;
    }
    setSubmitError(null);
    setSubmitConfirmOpen(true);
  }, [fields, readOnly, submitting]);

  const handleConfirmSubmit = useCallback(async () => {
    if (!fields || submitting || readOnly) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      let targetId = creating ? createdDraftId : articleId;
      const payloadFields = resolvePayloadFields();
      if (!payloadFields) throw new Error("editor not ready");

      // Never submit a stale body: persist first when there is no draft yet or
      // when the editor is dirty. A failed save aborts the submit entirely.
      if (!targetId || isDraftDirty(payloadFields, baseline)) {
        targetId = await persistDraft(payloadFields);
        setSaveStatus("saved");
      }

      const result = await articlesApi.submitForReview(targetId);
      setSubmissionId(result.submissionId);
      setLifecycle("IN_REVIEW");
      setSaveStatus("idle");
      setSubmitConfirmOpen(false);
    } catch (error) {
      // Stay on the page, keep the local content, allow a retry.
      setSubmitError(describeSubmitError(error));
      setSubmitConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  }, [
    articleId,
    baseline,
    creating,
    createdDraftId,
    fields,
    persistDraft,
    readOnly,
    resolvePayloadFields,
    submitting,
  ]);

  /*
   * Adopt the created draft's id in the URL once the editor has gone clean.
   *
   * The wait matters: `navigate()` consults the leave guard, and `useBlocker`
   * still holds the pre-save predicate in the same tick as `setBaseline`. By
   * deferring to an effect we guarantee the clean state has rendered and the
   * blocker is released before we navigate ourselves.
   */
  useEffect(() => {
    if (!adoptDraftId || isDraftDirty(fields, baseline)) return;
    adoptedIdRef.current = adoptDraftId;
    setAdoptDraftId(null);
    navigate(`/studio/content/${adoptDraftId}`, { replace: true });
  }, [adoptDraftId, fields, baseline, navigate]);

  const title = fields?.title ?? "";
  const summary = fields?.summary ?? "";
  const body = fields?.body ?? "";
  const bodyMode = fields?.bodyMode ?? "MARKDOWN";
  const visibility = fields?.visibility ?? "PRIVATE";
  const categoryId = fields?.categoryId ?? null;
  const coverUrl = fields?.coverUrl ?? "";
  const topicIds = fields?.topicIds ?? [];
  const uploadArticleId = creating
    ? (createdDraftId ?? undefined)
    : articleId !== NEW_DRAFT_ROUTE_ID
      ? articleId
      : undefined;

  const outline = useMemo(() => extractEditorOutline(body), [body]);

  const scrollToOutlineItem = useCallback(
    (lineIndex: number) => {
      if (bodyMode === "RICH_TEXT") {
        const headings = document.querySelectorAll(
          ".xy-editor-milkdown .ProseMirror h1, .xy-editor-milkdown .ProseMirror h2, .xy-editor-milkdown .ProseMirror h3",
        );
        const target = headings[lineIndex] as HTMLElement | undefined;
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }

      const textarea = document.querySelector<HTMLTextAreaElement>("[data-editor-body-input]");
      if (!textarea) return;
      const lines = body.split("\n");
      let charIndex = 0;
      for (let i = 0; i < lineIndex; i += 1) {
        charIndex += lines[i].length + 1;
      }
      textarea.focus();
      textarea.setSelectionRange(charIndex, charIndex);
      const lineHeight = parseFloat(window.getComputedStyle(textarea).lineHeight) || 28;
      textarea.scrollTop = Math.max(0, lineIndex * lineHeight - textarea.clientHeight / 3);
    },
    [body, bodyMode],
  );

  // Active outline item follows the textarea caret (Legacy behaviour, Markdown mode only).
  useEffect(() => {
    if (!outline.length || bodyMode !== "MARKDOWN") {
      setActiveOutline(0);
      return;
    }
    const textarea = document.querySelector<HTMLTextAreaElement>("[data-editor-body-input]");
    if (!textarea) return;

    const updateActive = () => {
      const caretLine = textarea.value.slice(0, textarea.selectionStart).split("\n").length - 1;
      let nextActive = 0;
      outline.forEach((item, index) => {
        if (item.lineIndex <= caretLine) nextActive = index;
      });
      setActiveOutline(nextActive);
    };

    textarea.addEventListener("keyup", updateActive);
    textarea.addEventListener("click", updateActive);
    textarea.addEventListener("select", updateActive);
    updateActive();
    return () => {
      textarea.removeEventListener("keyup", updateActive);
      textarea.removeEventListener("click", updateActive);
      textarea.removeEventListener("select", updateActive);
    };
  }, [outline, bodyMode]);

  // Ctrl+S / Cmd+S shortcut to save draft
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!readOnly && saveStatus !== "saving" && !submitting) {
          void handleSave();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave, readOnly, saveStatus, submitting]);

  const wordCount = useMemo(() => body.replace(/\s+/g, "").length, [body]);

  if (loadState === "loading") {
    return <PageState kind="loading" />;
  }

  if (loadState === "notfound") {
    return (
      <div className="section-gap">
        <PageState
          kind="empty"
          title="草稿不存在或无权编辑"
          description="它可能已被删除，或不属于当前账号。"
        />
        <Link to="/studio" className="text-sm text-accent-strong hover:underline">
          返回星坊
        </Link>
      </div>
    );
  }

  if (loadState === "error") {
    return (
      <div className="section-gap">
        <PageState kind="error" description="草稿加载失败，请稍后重试。" />
        <div className="text-center">
          <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
            重新加载
          </Button>
        </div>
        <p className="text-center">
          <Link to="/studio" className="text-sm text-accent-strong hover:underline">
            返回星坊
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className={cn(styles.editorPage)} data-editor-root>
      {/*
       * SK8 创作台 — the page's action row, full width, ABOVE the three tracks.
       *
       * Why the row moved out of the toolbar slot and why its sticky inset is not
       * 0 any more: the site header is `sticky top-0 z-30` (AppLayout.tsx:345).
       * This row used to be `sticky top: 0; z-index: 20` as well, so both lived in
       * the band [0, header-height] and the lower layer lost — scrolling the
       * document slid 「保存草稿 / 提交审核」 underneath the header. The row now
       * parks at `var(--shell-header-height)` (see `.toolbar`), i.e. directly
       * BELOW the header, and the workbench below it is an inner scroll container,
       * so editor content cannot paint over it either.
       */}
      <header className={cn(styles.toolbar)}>
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Link
            to={backTo}
            aria-label={backLabel}
            className="focus-ring inline-flex min-h-9 items-center gap-1.5 rounded-sm px-1 text-meta text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
            <span className="hidden sm:inline">{backLabel}</span>
          </Link>
          <span className="text-caption tabular-nums text-muted-foreground">{wordCount} 字</span>
        </div>

        <div className={cn(styles.toolbarActions)}>
          {saveStatus === "saving" || saveStatus === "error" ? (
            <SaveStatusLabel status={saveStatus} />
          ) : isDirty ? (
            <span className={cn(styles.toolbarStatus)} data-editor-dirty>
              有未保存的修改
            </span>
          ) : saveStatus === "saved" ? (
            <SaveStatusLabel status="saved" />
          ) : null}

          <button
            type="button"
            className={cn(
              styles.railButton,
              "focus-ring",
              previewEnabled && "bg-muted text-foreground",
            )}
            aria-pressed={previewEnabled}
            aria-label={previewEnabled ? "关闭预览" : "预览"}
            title={previewEnabled ? "关闭预览" : "预览"}
            onClick={() => setPreviewEnabled((current) => !current)}
          >
            <Eye className="h-4 w-4" aria-hidden />
          </button>

          <button
            ref={inspectorToggleRef}
            type="button"
            className={cn(
              styles.railButton,
              "focus-ring",
              inspectorOpen && "bg-muted text-foreground",
            )}
            aria-expanded={inspectorOpen}
            aria-label={inspectorOpen ? "收起侧栏" : "展开侧栏"}
            title={inspectorOpen ? "收起侧栏" : "展开侧栏"}
            onClick={() => setInspectorOpen((current) => !current)}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden />
          </button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="cursor-pointer"
            disabled={saveStatus === "saving" || submitting || readOnly}
            onClick={() => void handleSave()}
          >
            保存草稿
          </Button>
          <Button
            type="button"
            size="sm"
            className="cursor-pointer"
            disabled={submitting || readOnly}
            data-editor-submit
            onClick={handleRequestSubmit}
          >
            {readOnly ? "已提交审核" : submitting ? "提交中…" : "提交审核"}
          </Button>
        </div>
      </header>

      <div className={cn(styles.workspace)}>
        <div className={cn(styles.main)}>
          <h1 className="sr-only">{title.trim() || "编辑文章"}</h1>

          {readOnly ? (
            <p className={cn(styles.lifecycleNotice)} data-editor-lifecycle="IN_REVIEW">
              已提交审核，等待审核处理。审核期间文章不可编辑。
              {submissionId ? `（审核单号 ${submissionId}）` : ""}
            </p>
          ) : null}

          {lifecycle === "PUBLISHED" ? (
            <p
              className={cn(styles.lifecycleNotice, styles.lifecycleNoticePublished)}
              data-editor-lifecycle="PUBLISHED"
            >
              <strong>此文章已有公开版本。</strong>
              当前修改只会保存到草稿，不会立即影响公开内容；完成修改后需要重新提交审核。
            </p>
          ) : null}

          {statusUnavailable ? (
            <p className={cn(styles.statusNotice)} data-editor-status-unknown>
              未能获取文章状态，暂不显示发布状态提示。编辑与保存不受影响。
            </p>
          ) : null}

          {saveError ? (
            <p className={cn(styles.uploadAlert)} role="alert" data-editor-save-error>
              {saveError}
            </p>
          ) : null}

          {submitError ? (
            <p className={cn(styles.uploadAlert)} role="alert" data-editor-submit-error>
              {submitError}
            </p>
          ) : null}

          {uploadError ? (
            <p className={cn(styles.uploadAlert)} role="alert">
              {uploadError}
            </p>
          ) : null}

          <div className={cn(styles.canvas)}>
            <ArticleEditorBody
              articleId={uploadArticleId}
              bodyMode={bodyMode}
              title={title}
              value={body}
              readOnly={readOnly}
              previewEnabled={previewEnabled}
              onTitleChange={handleTitleChange}
              onChange={handleBodyChange}
              onModeChange={handleModeChange}
              onControllerChange={(controller) => {
                bodyControllerRef.current = controller;
              }}
              onUploadError={setUploadError}
              onRichTextSettle={handleRichTextSettle}
            />
          </div>
        </div>

        {inspectorOpen ? (
          <>
            <div
              aria-hidden
              className="fixed inset-x-0 bottom-0 top-[var(--shell-header-height)] z-modal bg-black/40 lg:hidden"
              onClick={() => {
                setInspectorOpen(false);
                inspectorToggleRef.current?.focus({ preventScroll: true });
              }}
            />
            <aside className={cn(styles.inspector)} aria-label="大纲与设置">
            <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3">
              <div className="inline-flex rounded-pill border border-border bg-surface-sunken/70 p-0.5">
                <button
                  type="button"
                  onClick={() => setInspectorTab("settings")}
                  className={cn(
                    "focus-ring rounded-pill px-3 py-1 text-caption font-medium transition-colors",
                    inspectorTab === "settings"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  文章设置
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab("outline")}
                  className={cn(
                    "focus-ring rounded-pill px-3 py-1 text-caption font-medium transition-colors",
                    inspectorTab === "outline"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  目录大纲
                </button>
              </div>
              <button
                ref={inspectorCloseRef}
                type="button"
                className={cn(styles.railButton, "focus-ring")}
                aria-label="收起侧栏"
                onClick={() => {
                  setInspectorOpen(false);
                  inspectorToggleRef.current?.focus({ preventScroll: true });
                }}
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <div className="pt-3">
              {inspectorTab === "settings" ? (
                <ArticleEditorSettings
                  topics={topics}
                  topicIds={topicIds}
                  categories={categories}
                  categoryId={categoryId}
                  summary={summary}
                  visibility={visibility}
                  coverUrl={coverUrl}
                  articleId={uploadArticleId}
                  readOnly={readOnly}
                  onToggleTopic={handleToggleTopic}
                  onCategoryChange={handleCategoryChange}
                  onSummaryChange={handleSummaryChange}
                  onVisibilityChange={handleVisibilityChange}
                  onCoverUrlChange={handleCoverUrlChange}
                  onCoverUploadError={setUploadError}
                />
              ) : (
                <ArticleEditorOutline
                  items={outline}
                  activeIndex={activeOutline}
                  onSelect={(item, index) => {
                    setActiveOutline(index);
                    scrollToOutlineItem(item.lineIndex);
                  }}
                />
              )}
            </div>
          </aside>
          </>
        ) : null}
      </div>

      <EditorSubmitConfirm
        open={submitConfirmOpen}
        busy={submitting}
        onCancel={() => setSubmitConfirmOpen(false)}
        onConfirm={() => void handleConfirmSubmit()}
      />

      <EditorLeaveGuard when={isDirty} />
    </div>
  );
}

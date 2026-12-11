import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { momentsApi } from "@/api/moments/moments.api";
import {
  MOMENT_EDIT_WINDOW_SECONDS,
  OWNER_LIST_LIMIT,
  type MomentView,
  momentAuthorLabel,
} from "@/api/moments/moments.types";
import { ApiError } from "@/api/client";
import {
  ReaderCompactToolCluster,
  ReaderFrame,
  ReaderSettingsButton,
} from "@/components/layout";
import { PageState } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ArticleInteractions } from "@/features/article/components/ArticleInteractions";
import { CommentSection } from "@/features/article/components/CommentSection";
import { ReportLink } from "@/features/moderation/components/ReportLink";
import { useAuth } from "@/features/auth/auth.store";
import { cn } from "@/lib/cn";
import { renderLinkifiedText } from "@/lib/linkify";
import { MOMENT_MEASURE } from "@/features/moments/moment-measure";
import { useReaderPreferences } from "@/lib/reader-preferences";
import { formatDateTime, formatRelativeTime } from "@/lib/relative-time";
import { useWideReaderRails } from "@/lib/use-wide-reader-rails";

type LoadState =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "error" }
  | { kind: "ready"; moment: MomentView };

function isNotFound(err: unknown): boolean {
  return (
    err instanceof ApiError && (err.problem.status === 404 || err.problem.code === "NOT_FOUND")
  );
}

function isEditWindowConflict(err: unknown): boolean {
  return err instanceof ApiError && err.problem.status === 409 && err.problem.code === "CONFLICT";
}

function editWindowOpen(createdAt: string): boolean {
  const created = Date.parse(createdAt);
  if (Number.isNaN(created)) return true;
  return Date.now() - created <= MOMENT_EDIT_WINDOW_SECONDS * 1000;
}

export function MomentDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [ownerConfirmed, setOwnerConfirmed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pendingRef = useRef(false);
  const generationRef = useRef(0);
  /* Bumping the key replays the load effect — the retry mechanism for the
     error branch below. The effect keeps its per-run generation guard. */
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    generationRef.current += 1;
    const generation = generationRef.current;
    setOwnerConfirmed(false);
    setEditing(false);
    setDraft("");
    setDraftError(null);
    setSaveError(null);
    setConfirmDelete(false);
    pendingRef.current = false;

    if (!id) {
      setState({ kind: "unavailable" });
      return;
    }

    setState({ kind: "loading" });
    momentsApi
      .getById(id)
      .then((moment) => {
        if (generation !== generationRef.current) return;
        setDraft(moment.body);
        setState({ kind: "ready", moment });
      })
      .catch((err: unknown) => {
        if (generation !== generationRef.current) return;
        setState({ kind: isNotFound(err) ? "unavailable" : "error" });
      });

    if (isAuthenticated) {
      momentsApi
        .listMine(OWNER_LIST_LIMIT)
        .then((mine) => {
          if (generation !== generationRef.current) return;
          setOwnerConfirmed(mine.some((item) => item.id === id));
        })
        .catch(() => {
          if (generation !== generationRef.current) return;
          setOwnerConfirmed(false);
        });
    }

    return () => {
      generationRef.current += 1;
    };
  }, [id, isAuthenticated, reloadKey]);

  async function onSave(event: FormEvent) {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      setDraftError("请填写此刻正文");
      return;
    }
    if (!id || pendingRef.current) return;
    pendingRef.current = true;
    setDraftError(null);
    setSaveError(null);
    try {
      const updated = await momentsApi.update(id, { body: trimmed });
      setState({ kind: "ready", moment: updated });
      setDraft(updated.body);
      setEditing(false);
    } catch (error) {
      if (isNotFound(error)) {
        setState({ kind: "unavailable" });
        setEditing(false);
      } else if (isEditWindowConflict(error)) {
        setSaveError("已超过可编辑时间窗口");
        setEditing(false);
      } else {
        setSaveError(error instanceof ApiError ? error.problem.detail : "保存失败，请稍后重试。");
      }
    } finally {
      pendingRef.current = false;
    }
  }

  async function onTrash() {
    if (!id || pendingRef.current) return;
    pendingRef.current = true;
    setSaveError(null);
    try {
      await momentsApi.trash(id);
      navigate("/moments", { replace: true });
    } catch (error) {
      if (isNotFound(error)) {
        setState({ kind: "unavailable" });
        setConfirmDelete(false);
      } else {
        setConfirmDelete(false);
        setSaveError(error instanceof ApiError ? error.problem.detail : "删除失败，请稍后重试。");
      }
      pendingRef.current = false;
    }
  }

  if (state.kind === "loading") return <PageState kind="loading" />;
  if (state.kind === "error") {
    return (
      <div className="section-gap">
        <PageState kind="error" />
        <div className="text-center">
          <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
            重新加载
          </Button>
        </div>
      </div>
    );
  }
  if (state.kind === "unavailable") {
    return <PageState kind="empty" title="此刻不存在或已不可访问" />;
  }

  return (
    <MomentReading
      moment={state.moment}
      ownerConfirmed={ownerConfirmed}
      editing={editing}
      draft={draft}
      draftError={draftError}
      saveError={saveError}
      confirmDelete={confirmDelete}
      pendingRef={pendingRef}
      setDraft={setDraft}
      setDraftError={setDraftError}
      setSaveError={setSaveError}
      setEditing={setEditing}
      setConfirmDelete={setConfirmDelete}
      onSave={onSave}
      onTrash={() => void onTrash()}
    />
  );
}

function MomentReading({
  moment,
  ownerConfirmed,
  editing,
  draft,
  draftError,
  saveError,
  confirmDelete,
  pendingRef,
  setDraft,
  setDraftError,
  setSaveError,
  setEditing,
  setConfirmDelete,
  onSave,
  onTrash,
}: {
  moment: MomentView;
  ownerConfirmed: boolean;
  editing: boolean;
  draft: string;
  draftError: string | null;
  saveError: string | null;
  confirmDelete: boolean;
  pendingRef: { current: boolean };
  setDraft: (value: string) => void;
  setDraftError: (value: string | null) => void;
  setSaveError: (value: string | null) => void;
  setEditing: (value: boolean) => void;
  setConfirmDelete: (value: boolean) => void;
  onSave: (event: FormEvent) => void;
  onTrash: () => void;
}) {
  const { fontSize, lineHeight, setFontSize, setLineHeight } = useReaderPreferences();
  const wideRails = useWideReaderRails();
  const canEdit = ownerConfirmed && editWindowOpen(moment.createdAt);
  const windowHint = ownerConfirmed && !editWindowOpen(moment.createdAt);
  const bodyStyle = {
    "--reading-body-size": `${fontSize}px`,
    "--reader-line-height": String(lineHeight),
  } as CSSProperties;

  const settings = (
    <ReaderSettingsButton
      fontSize={fontSize}
      onFontSize={setFontSize}
      lineHeight={lineHeight}
      onLineHeight={setLineHeight}
    />
  );

  const comments = (
    <CommentSection
      variant={wideRails ? "rail" : "inline"}
      objectType="MOMENT"
      objectId={moment.id}
    />
  );

  return (
    <article>
      <h1 className="sr-only">此刻</h1>
      <ReaderFrame
        asideLeftLabel="阅读设置"
        asideLeft={
          <ReaderSettingsButton
            size="sm"
            fontSize={fontSize}
            onFontSize={setFontSize}
            lineHeight={lineHeight}
            onLineHeight={setLineHeight}
          />
        }
        asideRightLabel="评论"
        asideRightWidth="minmax(240px,360px)"
        asideRightScroll={false}
        asideRight={wideRails ? comments : <span aria-hidden />}
      >
        <div className="rounded-card border border-border bg-card px-3 py-6 max-md:-mx-4 md:p-6 min-[1024px]:px-14 min-[1024px]:py-12">
          <header>
            <Link
              to="/moments"
              className="focus-ring mb-3 inline-flex rounded-sm text-meta text-accent-strong hover:underline"
            >
              返回此刻
            </Link>
            <div className="flex items-start justify-between gap-4">
              <p className="eyebrow">此刻</p>
              <ReaderCompactToolCluster placement="header">{settings}</ReaderCompactToolCluster>
            </div>
            <p className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-muted-foreground">
              {moment.authorUsername ? (
                <Link
                  to={`/u/${moment.authorUsername}`}
                  className="focus-ring rounded-sm font-medium text-foreground-soft transition-colors hover:text-accent-strong"
                >
                  {momentAuthorLabel(moment)}
                </Link>
              ) : (
                <span className="font-medium text-foreground-soft">{momentAuthorLabel(moment)}</span>
              )}
              <span aria-hidden>·</span>
              <time dateTime={moment.createdAt} title={formatDateTime(moment.createdAt) ?? undefined}>
                {formatRelativeTime(moment.createdAt) ?? moment.createdAt}
              </time>
            </p>
            <div aria-hidden className="mt-6 border-b border-border" />
          </header>

          <p
            data-moment-body
            className={cn(
              "mx-auto mt-12 w-full whitespace-pre-wrap text-primary",
              MOMENT_MEASURE,
            )}
            style={{
              ...bodyStyle,
              fontSize: "var(--reading-body-size)",
              lineHeight: "var(--reader-line-height)",
            }}
          >
            {renderLinkifiedText(moment.body)}
          </p>
          {windowHint ? (
            <p className="mt-3 text-meta text-muted-foreground">已超过可编辑时间</p>
          ) : null}

          <div className={cn("mt-10 flex flex-wrap items-center gap-x-3 gap-y-2", MOMENT_MEASURE)}>
            <ArticleInteractions objectType="MOMENT" objectId={moment.id} />
            {ownerConfirmed ? (
              <div className="ml-auto flex flex-wrap items-center gap-2">
                {canEdit && !editing ? (
                  <Button
                    type="button"
                    className="w-fit"
                    onClick={() => {
                      setDraft(moment.body);
                      setDraftError(null);
                      setSaveError(null);
                      setEditing(true);
                    }}
                  >
                    编辑此刻
                  </Button>
                ) : null}
                <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
                  <DialogTrigger asChild>
                    <Button
                      variant="outline"
                      className="w-fit border-destructive/40 text-destructive hover:border-destructive/60 hover:text-destructive"
                      disabled={pendingRef.current}
                    >
                      删除此刻
                    </Button>
                  </DialogTrigger>
                  <DialogContent role="alertdialog" className="max-w-sm rounded-xl bg-card">
                    <DialogTitle className="text-primary">删除此刻？</DialogTitle>
                    <DialogDescription className="text-sm leading-6 text-muted-foreground">
                      确定删除这条此刻吗？删除后将无法继续公开访问。
                    </DialogDescription>
                    <DialogFooter className="gap-2">
                      <Button
                        variant="outline"
                        onClick={() => setConfirmDelete(false)}
                        disabled={pendingRef.current}
                      >
                        取消
                      </Button>
                      <Button variant="destructive" onClick={onTrash}>
                        确认删除
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            ) : (
              <ReportLink objectType="MOMENT" objectId={moment.id} className="ml-auto" />
            )}
          </div>

          {editing ? (
            <form
              onSubmit={(event) => void onSave(event)}
              className={cn("mt-8 space-y-3", MOMENT_MEASURE)}
            >
              <label className="block text-meta font-semibold">
                此刻正文
                <textarea
                  name="body"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  className="mt-1 min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </label>
              {draftError ? (
                <p role="alert" className="text-sm text-destructive">
                  {draftError}
                </p>
              ) : null}
              <Button type="submit">保存</Button>
            </form>
          ) : null}

          {saveError ? (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {saveError}
            </p>
          ) : null}

          {!wideRails ? <footer className="mt-12">{comments}</footer> : null}
        </div>
      </ReaderFrame>
    </article>
  );
}

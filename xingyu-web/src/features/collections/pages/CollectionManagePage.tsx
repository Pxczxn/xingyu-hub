import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Pencil, Trash2 } from "lucide-react";
import { collectionsApi } from "@/api/collections/collections.api";
import {
  COLLECTION_VISIBILITIES,
  isCollectionVisibility,
  visibilityLabel,
  type CollectionDetail,
  type CollectionVisibility,
} from "@/api/collections/collections.types";
import { ApiError } from "@/api/client";
import { ArchetypeFrame } from "@/components/layout";
import { PageMasthead } from "@/components/shared/PageMasthead";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/cn";

type LoadState =
  | { kind: "loading" }
  | { kind: "notfound" }
  | { kind: "error" }
  | { kind: "ready"; collection: CollectionDetail };

function isNotFound(err: unknown): boolean {
  return (
    err instanceof ApiError && (err.problem.status === 404 || err.problem.code === "NOT_FOUND")
  );
}

function objectTypeLabel(type: string): string {
  if (type === "SERIES") return "星册";
  if (type === "MOMENT") return "此刻";
  if (type === "ARTICLE") return "文章";
  return type;
}

function itemHref(objectType: string, objectId: string): string | null {
  const normalized = objectType.toUpperCase();
  if (!objectId) return null;
  if (normalized === "ARTICLE") return `/articles/${encodeURIComponent(objectId)}`;
  if (normalized === "SERIES") return `/series/${encodeURIComponent(objectId)}`;
  if (normalized === "MOMENT") return `/moments/${encodeURIComponent(objectId)}`;
  return null;
}

export function CollectionManagePage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [visibility, setVisibility] = useState<CollectionVisibility>("PRIVATE");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [removingItemId, setRemovingItemId] = useState<string | null>(null);
  const pendingRef = useRef(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!id) {
      setState({ kind: "notfound" });
      return;
    }
    let active = true;
    setState({ kind: "loading" });
    void (async () => {
      try {
        const mine = await collectionsApi.listMine();
        if (!active) return;
        if (!mine.some((item) => item.id === id)) {
          setState({ kind: "notfound" });
          return;
        }
        const collection = await collectionsApi.getById(id);
        if (!active) return;
        setTitle(collection.title);
        setVisibility(
          isCollectionVisibility(collection.visibility) ? collection.visibility : "UNLISTED",
        );
        setState({ kind: "ready", collection });
      } catch (err: unknown) {
        if (!active) return;
        setState({ kind: isNotFound(err) ? "notfound" : "error" });
      }
    })();
    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  async function onSave(event: FormEvent) {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setTitleError("请填写收藏夹名称");
      return;
    }
    if (!id || pendingRef.current) return;
    pendingRef.current = true;
    setTitleError(null);
    setSaveError(null);
    try {
      const summary = await collectionsApi.update(id, { title: trimmed, visibility });
      setState((current) =>
        current.kind === "ready"
          ? {
              kind: "ready",
              collection: {
                ...current.collection,
                title: summary.title,
                visibility: summary.visibility,
              },
            }
          : current,
      );
      setTitle(summary.title);
      if (isCollectionVisibility(summary.visibility)) setVisibility(summary.visibility);
      setEditing(false);
    } catch (error) {
      setSaveError(error instanceof ApiError ? error.problem.detail : "保存失败，请稍后重试。");
    } finally {
      pendingRef.current = false;
    }
  }

  async function onDelete() {
    if (!id || pendingRef.current) return;
    pendingRef.current = true;
    setSaveError(null);
    try {
      await collectionsApi.remove(id);
      navigate("/me/collections", { replace: true });
    } catch (error) {
      setConfirmDelete(false);
      setSaveError(error instanceof ApiError ? error.problem.detail : "删除失败，请稍后重试。");
      pendingRef.current = false;
    }
  }

  async function onRemoveItem(itemId: string) {
    if (!id || removingItemId) return;
    setRemovingItemId(itemId);
    setSaveError(null);
    try {
      await collectionsApi.removeItem(id, itemId);
      setState((current) =>
        current.kind === "ready"
          ? {
              kind: "ready",
              collection: {
                ...current.collection,
                items: (current.collection.items ?? []).filter((item) => item.id !== itemId),
              },
            }
          : current,
      );
    } catch (error) {
      setSaveError(error instanceof ApiError ? error.problem.detail : "移出失败，请稍后重试。");
    } finally {
      setRemovingItemId(null);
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
        <p className="text-center">
          <BackLink />
        </p>
      </div>
    );
  }
  if (state.kind === "notfound") {
    return (
      <div className="section-gap">
        <PageState
          kind="empty"
          title="收藏夹不存在或暂不可访问"
          description="地址可能有误，或该收藏夹当前不可查看。"
        />
        <BackLink />
      </div>
    );
  }

  const { collection } = state;
  const items = collection.items ?? [];

  return (
    <ArchetypeFrame
      skeleton="SK3"
      header="line"
      density="compact"
      headerSlot={
        <PageMasthead
          title={collection.title}
          description={`${visibilityLabel(collection.visibility)} · 收录 ${items.length} 项`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setTitle(collection.title);
                  setVisibility(
                    isCollectionVisibility(collection.visibility) ? collection.visibility : "PRIVATE",
                  );
                  setTitleError(null);
                  setSaveError(null);
                  setEditing(true);
                }}
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                编辑信息
              </Button>
              <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
                <DialogTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className="text-destructive hover:text-destructive">
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                    删除收藏夹
                  </Button>
                </DialogTrigger>
                <DialogContent role="alertdialog" className="max-w-sm rounded-card bg-card">
                  <DialogTitle className="text-primary">删除收藏夹？</DialogTitle>
                  <DialogDescription className="text-sm leading-6 text-muted-foreground">
                    确定删除这个收藏夹吗？此操作无法撤销。
                  </DialogDescription>
                  <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={() => setConfirmDelete(false)}>
                      取消
                    </Button>
                    <Button variant="destructive" onClick={() => void onDelete()}>
                      确认删除
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              <BackLink />
            </div>
          }
        />
      }
      rail={<ManageRail collection={collection} items={items} />}
      railLabel="收藏夹侧栏"
    >
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-w-md rounded-card bg-card">
          <DialogTitle className="text-primary">编辑收藏夹</DialogTitle>
          <DialogDescription className="text-meta text-muted-foreground">
            修改收藏夹名称或调整可见范围。
          </DialogDescription>
          <form onSubmit={(event) => void onSave(event)} className="mt-2 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-collection-title">名称</Label>
              <Input
                id="edit-collection-title"
                name="title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
              {titleError ? (
                <p role="alert" className="text-meta text-destructive">
                  {titleError}
                </p>
              ) : null}
            </div>

            <fieldset className="space-y-2">
              <legend className="text-meta font-semibold text-foreground">可见范围</legend>
              <div className="grid gap-2">
                {COLLECTION_VISIBILITIES.map((value) => {
                  const selected = visibility === value;
                  return (
                    <label
                      key={value}
                      className={cn(
                        "flex cursor-pointer items-center gap-2.5 rounded-control border px-3 py-2 text-meta transition-colors",
                        selected
                          ? "border-primary bg-surface-sunken font-medium text-primary"
                          : "border-border/70 bg-card text-foreground-soft hover:border-border-strong",
                      )}
                    >
                      <input
                        type="radio"
                        name="manage-visibility"
                        value={value}
                        checked={selected}
                        onChange={() => setVisibility(value)}
                        className="accent-primary"
                      />
                      <span>{visibilityLabel(value)}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {saveError ? (
              <p role="alert" className="text-meta text-destructive">
                {saveError}
              </p>
            ) : null}

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditing(false)}>
                取消
              </Button>
              <Button type="submit">保存</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <section aria-labelledby="collection-items-heading" className="min-w-0">
        <h2 id="collection-items-heading" className="section-heading">
          收录内容
        </h2>
        {saveError && !editing ? (
          <p role="alert" className="mt-2 text-meta text-destructive">
            {saveError}
          </p>
        ) : null}
        {items.length === 0 ? (
          <div className="mt-3 rounded-card border border-dashed border-border/70 bg-card/60 px-4 py-10 text-center text-meta text-muted-foreground">
            暂时没有收录内容
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-border/60 rounded-card border border-border/70 bg-card">
            {items.map((item) => {
              const href = itemHref(item.objectType, item.objectId);
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3"
                >
                  {href ? (
                    <Link
                      to={href}
                      className="focus-ring min-w-0 flex-1 truncate text-body text-foreground hover:text-accent-strong"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    <p className="min-w-0 flex-1 truncate text-body text-foreground">{item.title}</p>
                  )}
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="rounded-chip bg-surface-sunken px-2 py-0.5 text-caption text-muted-foreground">
                      {objectTypeLabel(item.objectType)}
                    </span>
                    <button
                      type="button"
                      disabled={removingItemId === item.id}
                      onClick={() => void onRemoveItem(item.id)}
                      className="focus-ring text-caption text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
                    >
                      {removingItemId === item.id ? "移出中…" : "移出"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </ArchetypeFrame>
  );
}

function ManageRail({
  collection,
  items,
}: {
  collection: CollectionDetail;
  items: NonNullable<CollectionDetail["items"]>;
}) {
  const counts = items.reduce<Record<string, number>>((acc, item) => {
    const label = objectTypeLabel(item.objectType);
    acc[label] = (acc[label] ?? 0) + 1;
    return acc;
  }, {});
  const distribution = Object.entries(counts)
    .map(([label, count]) => `${label} ${count}`)
    .join(" · ");

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-labelledby="collection-rail-overview"
        className="rounded-card border border-border/70 bg-card p-4"
      >
        <h2 id="collection-rail-overview" className="text-h2 text-primary">
          收藏夹概览
        </h2>
        <dl className="mt-3 flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-caption text-muted-foreground">范围</dt>
            <dd className="shrink-0 text-meta text-foreground-soft">
              {visibilityLabel(collection.visibility)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-caption text-muted-foreground">收录条目</dt>
            <dd className="shrink-0 text-meta tabular-nums text-foreground-soft">
              {items.length} 项
            </dd>
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="collection-rail-types"
        className="rounded-card border border-border/70 bg-card p-4"
      >
        <h2 id="collection-rail-types" className="text-h2 text-primary">
          类型分布
        </h2>
        <p className="mt-2 text-meta text-foreground-soft">
          {distribution || "暂无可统计的条目"}
        </p>
      </section>
    </div>
  );
}

function BackLink() {
  return (
    <Link
      to="/me/collections"
      className="focus-ring text-meta text-accent-strong hover:underline"
    >
      返回收藏夹列表
    </Link>
  );
}

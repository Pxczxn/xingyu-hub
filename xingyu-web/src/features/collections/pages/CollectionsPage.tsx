import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { collectionsApi } from "@/api/collections/collections.api";
import {
  COLLECTION_VISIBILITIES,
  visibilityLabel,
  type CollectionSummary,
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
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/cn";

type LoadState = "loading" | "error" | "ready";

export function CollectionsPage() {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [items, setItems] = useState<CollectionSummary[]>([]);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [visibility, setVisibility] = useState<CollectionVisibility>("PRIVATE");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const pendingRef = useRef(false);

  function reload() {
    setLoadState("loading");
    collectionsApi
      .listMine()
      .then((data) => {
        setItems(data);
        setLoadState("ready");
      })
      .catch(() => setLoadState("error"));
  }

  useEffect(() => {
    let active = true;
    collectionsApi
      .listMine()
      .then((data) => {
        if (!active) return;
        setItems(data);
        setLoadState("ready");
      })
      .catch(() => {
        if (active) setLoadState("error");
      });
    return () => {
      active = false;
    };
  }, []);

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setTitleError("请填写收藏夹名称");
      return;
    }
    if (pendingRef.current) return;
    pendingRef.current = true;
    setTitleError(null);
    setCreateError(null);
    try {
      const created = await collectionsApi.create({ title: trimmed, visibility });
      setItems((current) => [created, ...current]);
      setTitle("");
      setVisibility("PRIVATE");
      setCreating(false);
    } catch (error) {
      setCreateError(error instanceof ApiError ? error.problem.detail : "创建失败，请稍后重试。");
    } finally {
      pendingRef.current = false;
    }
  }

  if (loadState === "loading") return <PageState kind="loading" />;
  if (loadState === "error") {
    return (
      <div className="section-gap">
        <PageState kind="error" />
        <div className="text-center">
          <Button variant="outline" onClick={reload}>
            重新加载
          </Button>
        </div>
      </div>
    );
  }

  return (
    <ArchetypeFrame
      skeleton="SK2"
      header="line"
      density="compact"
      headerSlot={
        <PageMasthead
          title="我的收藏夹"
          description="按可见范围整理收藏夹。"
          actions={
            <Button
              onClick={() => {
                setTitle("");
                setVisibility("PRIVATE");
                setTitleError(null);
                setCreateError(null);
                setCreating(true);
              }}
            >
              新建收藏夹
            </Button>
          }
        />
      }
    >
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="max-w-md rounded-card bg-card">
          <DialogTitle className="text-primary">新建收藏夹</DialogTitle>
          <DialogDescription className="text-meta text-muted-foreground">
            设置收藏夹名称与可见范围，创建后可随时修改。
          </DialogDescription>
          <form onSubmit={(event) => void onCreate(event)} className="mt-2 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-collection-title">名称</Label>
              <Input
                id="new-collection-title"
                name="title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="例如：周末慢读"
                aria-invalid={Boolean(titleError)}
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
                        name="visibility"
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

            {createError ? (
              <p role="alert" className="text-meta text-destructive">
                {createError}
              </p>
            ) : null}

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setCreating(false);
                  setTitle("");
                  setTitleError(null);
                }}
              >
                取消
              </Button>
              <Button type="submit">创建</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {items.length === 0 ? (
        <PageState kind="empty" title="还没有收藏夹" description="可以先新建一个收藏夹。" />
      ) : (
        <ul className="grid gap-[var(--density-grid-gap)] md:grid-cols-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-2 rounded-card border border-border/70 bg-card p-[var(--density-card-pad)]"
            >
              <Link
                to={`/me/collections/${encodeURIComponent(item.id)}`}
                className="focus-ring text-h3 text-primary hover:text-accent-strong"
              >
                {item.title}
              </Link>
              <p className="text-caption text-muted-foreground">
                {`${visibilityLabel(item.visibility)} · ${item.itemCount} 项`}
              </p>
              {item.visibility === "PUBLIC" ? (
                <Link
                  to={`/collections/${encodeURIComponent(item.id)}`}
                  className="focus-ring mt-auto w-fit text-caption text-accent-strong hover:underline"
                >
                  公开页
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </ArchetypeFrame>
  );
}

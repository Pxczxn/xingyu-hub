import { useEffect, useState, type FormEvent } from "react";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import type { GalaxyAnnouncement, GalaxyCollection } from "@/api/galaxies/galaxies.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatRelativeTime } from "@/lib/relative-time";
import { GalaxyWorkbenchShell } from "./GalaxyWorkbenchShell";
import { WorkbenchNotice } from "./WorkbenchNotice";
import { describeActionError } from "./workbench-errors";

/** 后端 DTO 的 @Size 上限，前端不再让用户写完才被 400 打回。 */
const LIMITS = {
  announcementTitle: 120,
  announcementBody: 4000,
  collectionTitle: 80,
  collectionDescription: 300,
} as const;

type Visibility = "PUBLIC" | "INTERNAL";

export function GalaxyWorkbenchContentPage() {
  return (
    <GalaxyWorkbenchShell>
      {({ overview }) => <ContentPanel slug={overview.slug} capabilities={overview.capabilities} />}
    </GalaxyWorkbenchShell>
  );
}

function ContentPanel({ slug, capabilities }: { slug: string; capabilities: string[] }) {
  const canAnnounce = capabilities.includes("content:announce");
  const canCollection = capabilities.includes("content:collection");

  const [announcements, setAnnouncements] = useState<GalaxyAnnouncement[]>([]);
  const [collections, setCollections] = useState<GalaxyCollection[]>([]);
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annVisibility, setAnnVisibility] = useState<Visibility>("PUBLIC");
  const [colTitle, setColTitle] = useState("");
  const [colDesc, setColDesc] = useState("");
  const [annBusy, setAnnBusy] = useState(false);
  const [colBusy, setColBusy] = useState(false);
  const [annNotice, setAnnNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [colNotice, setColNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    void galaxiesApi
      .listAnnouncements(slug)
      .then((rows) => {
        if (active) setAnnouncements(rows);
      })
      .catch((err: unknown) => {
        if (active) setAnnNotice({ tone: "error", text: describeActionError(err, "公告加载失败。") });
      });
    void galaxiesApi
      .listCollections(slug)
      .then((rows) => {
        if (active) setCollections(rows);
      })
      .catch((err: unknown) => {
        if (active) setColNotice({ tone: "error", text: describeActionError(err, "合集加载失败。") });
      });
    return () => {
      active = false;
    };
  }, [slug]);

  async function handleCreateAnnouncement(event: FormEvent) {
    event.preventDefault();
    if (!annTitle.trim() || !annBody.trim() || annBusy) return;
    setAnnBusy(true);
    setAnnNotice(null);
    try {
      const created = await galaxiesApi.createAnnouncement(slug, {
        title: annTitle.trim(),
        body: annBody.trim(),
        visibility: annVisibility,
      });
      setAnnouncements((prev) => [created, ...prev]);
      setAnnTitle("");
      setAnnBody("");
      setAnnVisibility("PUBLIC");
      setAnnNotice({
        tone: "success",
        text: annVisibility === "INTERNAL" ? "公告已发布，仅星系成员可见。" : "公告已发布，公开可见。",
      });
    } catch (err: unknown) {
      setAnnNotice({ tone: "error", text: describeActionError(err, "公告发布失败。") });
    } finally {
      setAnnBusy(false);
    }
  }

  async function handleCreateCollection(event: FormEvent) {
    event.preventDefault();
    if (!colTitle.trim() || colBusy) return;
    setColBusy(true);
    setColNotice(null);
    try {
      const created = await galaxiesApi.createCollection(slug, {
        title: colTitle.trim(),
        description: colDesc.trim() || undefined,
        visibility: "PUBLIC",
      });
      setCollections((prev) => [created, ...prev]);
      setColTitle("");
      setColDesc("");
      setColNotice({ tone: "success", text: "合集已创建。" });
    } catch (err: unknown) {
      setColNotice({ tone: "error", text: describeActionError(err, "合集创建失败。") });
    } finally {
      setColBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="space-y-4 rounded-card border border-border/70 bg-card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-h2 text-primary">星系公告</h2>
          <span className="text-caption text-muted-foreground">{announcements.length} 条</span>
        </div>

        {canAnnounce ? (
          <form
            onSubmit={(event) => void handleCreateAnnouncement(event)}
            className="space-y-3 border-b border-border/60 pb-4"
          >
            <div className="space-y-1">
              <Label htmlFor="ann-title">公告标题</Label>
              <Input
                id="ann-title"
                value={annTitle}
                onChange={(event) => setAnnTitle(event.target.value)}
                maxLength={LIMITS.announcementTitle}
                placeholder="一句话说清这次要通知什么"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ann-body">公告正文</Label>
              <Textarea
                id="ann-body"
                rows={3}
                value={annBody}
                onChange={(event) => setAnnBody(event.target.value)}
                maxLength={LIMITS.announcementBody}
                placeholder="时间、范围、需要成员做什么"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ann-visibility">可见范围</Label>
              <select
                id="ann-visibility"
                value={annVisibility}
                onChange={(event) => setAnnVisibility(event.target.value as Visibility)}
                className="w-full rounded-control border border-border/70 bg-surface-sunken px-3 py-2 text-meta"
              >
                <option value="PUBLIC">公开：星系主页也能看到</option>
                <option value="INTERNAL">仅成员：只出现在工作台</option>
              </select>
            </div>
            <Button type="submit" size="sm" disabled={annBusy}>
              {annBusy ? "发布中…" : "发布公告"}
            </Button>
          </form>
        ) : null}

        {annNotice ? <WorkbenchNotice tone={annNotice.tone}>{annNotice.text}</WorkbenchNotice> : null}

        {announcements.length === 0 ? (
          <p className="text-meta text-muted-foreground">
            {canAnnounce ? "还没有公告，用上面的表单发布第一条。" : "暂无公告。"}
          </p>
        ) : (
          <ul className="divide-y divide-border/60">
            {announcements.map((ann) => (
              <li key={ann.id} className="py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-1.5">
                    {ann.pinned ? (
                      <span className="shrink-0 rounded-pill bg-accent/15 px-1.5 py-0.5 text-caption text-accent-strong">
                        置顶
                      </span>
                    ) : null}
                    <span className="truncate text-meta font-medium text-primary">{ann.title}</span>
                  </p>
                  <span className="shrink-0 text-caption text-muted-foreground">
                    {formatRelativeTime(ann.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-caption text-muted-foreground">{ann.body}</p>
                {ann.visibility === "INTERNAL" ? (
                  <p className="mt-1 text-caption text-muted-foreground">仅成员可见</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4 rounded-card border border-border/70 bg-card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-h2 text-primary">内容合集</h2>
          <span className="text-caption text-muted-foreground">{collections.length} 个</span>
        </div>

        {canCollection ? (
          <form
            onSubmit={(event) => void handleCreateCollection(event)}
            className="space-y-3 border-b border-border/60 pb-4"
          >
            <div className="space-y-1">
              <Label htmlFor="col-title">合集名称</Label>
              <Input
                id="col-title"
                value={colTitle}
                onChange={(event) => setColTitle(event.target.value)}
                maxLength={LIMITS.collectionTitle}
                placeholder="例如：入门必读"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="col-desc">简介（可选）</Label>
              <Input
                id="col-desc"
                value={colDesc}
                onChange={(event) => setColDesc(event.target.value)}
                maxLength={LIMITS.collectionDescription}
                placeholder="这个合集收什么内容"
              />
            </div>
            <Button type="submit" size="sm" disabled={colBusy}>
              {colBusy ? "创建中…" : "新建合集"}
            </Button>
          </form>
        ) : null}

        {colNotice ? <WorkbenchNotice tone={colNotice.tone}>{colNotice.text}</WorkbenchNotice> : null}

        {collections.length === 0 ? (
          <p className="text-meta text-muted-foreground">
            {canCollection ? "还没有合集，先建一个把同主题作品归到一起。" : "暂无内容合集。"}
          </p>
        ) : (
          <ul className="divide-y divide-border/60">
            {collections.map((collection) => (
              <li key={collection.id} className="py-2.5">
                <p className="text-meta font-medium text-primary">{collection.title}</p>
                {collection.description ? (
                  <p className="mt-0.5 text-caption text-muted-foreground">{collection.description}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

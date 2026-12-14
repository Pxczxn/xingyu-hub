import { useEffect, useState } from "react";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import type { GalaxySummary } from "@/api/galaxies/galaxies.types";
import { ApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";

export function SubmitToGalaxyModal({
  open,
  onOpenChange,
  objectType,
  objectId,
  objectTitle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  objectType: "ARTICLE" | "SERIES";
  objectId: string;
  objectTitle?: string | null;
}) {
  const [galaxies, setGalaxies] = useState<GalaxySummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDone(false);
    setLoading(true);
    galaxiesApi
      .listMine()
      .then((list) => {
        setGalaxies(list);
        if (list.length > 0 && !selectedSlug) {
          setSelectedSlug(list[0].slug);
        }
      })
      .catch(() => setGalaxies([]))
      .finally(() => setLoading(false));
  }, [open, selectedSlug]);

  async function handleSubmit() {
    if (!selectedSlug || !objectId || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await galaxiesApi.submitContent(selectedSlug, {
        objectType,
        objectId,
        note: note.trim() || undefined,
      });
      setDone(true);
      setNote("");
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.problem.detail || "推荐失败，请稍后重试"
          : "推荐失败，请稍后重试",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-card bg-card">
        <DialogTitle className="text-primary">推荐收录到星系</DialogTitle>
        <DialogDescription className="text-meta text-muted-foreground">
          {objectTitle ? `将《${objectTitle}》推荐到你已加入的星系，审核通过后展示在星系主页。` : "选择你已加入的星系并提交收录申请。"}
        </DialogDescription>

        {loading ? (
          <p className="py-4 text-meta text-muted-foreground">正在加载你的星系…</p>
        ) : galaxies.length === 0 ? (
          <p className="py-4 text-meta text-muted-foreground">你还没有加入任何星系，请先加入星系后再推荐。</p>
        ) : done ? (
          <p className="rounded-control border border-border/70 bg-surface-sunken px-3 py-3 text-meta text-foreground-soft">
            已提交推荐申请，星系管理员审核通过后将自动收录。
          </p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>选择星系</Label>
              <div className="grid max-h-44 gap-2 overflow-y-auto">
                {galaxies.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedSlug(g.slug)}
                    className={cn(
                      "flex items-center justify-between rounded-control border px-3 py-2 text-left text-meta transition-colors",
                      selectedSlug === g.slug
                        ? "border-primary bg-surface-sunken font-medium text-primary"
                        : "border-border/70 bg-card text-foreground-soft hover:border-border-strong",
                    )}
                  >
                    <span className="truncate">{g.name}</span>
                    {g.official ? (
                      <span className="rounded-pill bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground">
                        官方
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="submit-galaxy-note">推荐附言（可选）</Label>
              <Textarea
                id="submit-galaxy-note"
                rows={3}
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="简单说明推荐理由…"
              />
            </div>

            {error ? (
              <p role="alert" className="text-meta text-destructive">
                {error}
              </p>
            ) : null}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {done ? "完成" : "取消"}
          </Button>
          {!loading && galaxies.length > 0 && !done ? (
            <Button type="button" disabled={!selectedSlug || submitting} onClick={() => void handleSubmit()}>
              {submitting ? "提交中…" : "提交推荐"}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

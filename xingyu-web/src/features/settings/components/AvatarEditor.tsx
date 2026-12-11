import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/api/client";
import { filesApi } from "@/api/files/files.api";
import { clientSettingsApi } from "@/api/settings/client-settings.api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AVATAR_ACCEPT_ATTR,
  resolveAvatarSrc,
  storedAvatarUrl,
  validateAvatarFile,
} from "@/features/settings/avatar-file";

/*
 * Click the circle to open a modal: large preview + upload / reset.
 * Click the preview inside the modal to enlarge further.
 * 「上传头像」 picks a file and uploads it in one step.
 */

type AvatarStatus = "idle" | "uploading" | "success" | "error";

function describeError(error: unknown, phase: "upload" | "save"): string {
  const detail = error instanceof ApiError ? error.problem.detail : null;
  if (phase === "upload") {
    return detail ? `图片上传失败：${detail}` : "图片上传失败，请稍后重试。";
  }
  return detail
    ? `图片已上传，但头像保存失败：${detail}。当前头像未变更。`
    : "图片已上传，但头像保存失败，当前头像未变更。请稍后重试。";
}

export function AvatarEditor({
  avatar,
  fallbackText,
  onAvatarSaved,
}: {
  avatar: string | null;
  fallbackText: string;
  onAvatarSaved: (avatar: string | null) => void;
}) {
  const [status, setStatus] = useState<AvatarStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const pendingRef = useRef(false);
  const previewRef = useRef<string | null>(null);

  const clearPreview = useCallback(() => {
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
    }
    setPreviewUrl(null);
  }, []);

  useEffect(() => {
    return () => {
      if (previewRef.current) {
        URL.revokeObjectURL(previewRef.current);
        previewRef.current = null;
      }
    };
  }, []);

  const runUpload = useCallback(
    async (file: File | null, existingUrl: string | null) => {
      if (pendingRef.current) return;
      if (!file && !existingUrl) return;

      pendingRef.current = true;
      setStatus("uploading");
      setError(null);

      let phase: "upload" | "save" = "upload";
      try {
        let url = existingUrl;
        if (!url) {
          const uploaded = await filesApi.uploadAvatar(file as File);
          url = storedAvatarUrl(uploaded.url);
          if (!url) throw new Error("上传响应缺少文件地址");
          setUploadedUrl(url);
        }

        phase = "save";
        const settings = await clientSettingsApi.updateAvatar(url);
        const saved = storedAvatarUrl(settings.avatar) ?? url;
        onAvatarSaved(saved);

        clearPreview();
        setSelectedFile(null);
        setUploadedUrl(null);
        setStatus("success");
      } catch (caught) {
        setStatus("error");
        setError(describeError(caught, phase));
      } finally {
        pendingRef.current = false;
      }
    },
    [onAvatarSaved, clearPreview],
  );

  const pickFile = useCallback(
    (file: File) => {
      if (pendingRef.current) return;

      const message = validateAvatarFile(file);
      clearPreview();
      setUploadedUrl(null);
      setImageFailed(false);

      if (message !== null) {
        setSelectedFile(null);
        setStatus("error");
        setError(message);
        return;
      }

      const url = URL.createObjectURL(file);
      previewRef.current = url;
      setPreviewUrl(url);
      setSelectedFile(file);
      setError(null);
      void runUpload(file, null);
    },
    [clearPreview, runUpload],
  );

  const handleInputChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      pickFile(file);
    },
    [pickFile],
  );

  const onUploadClick = useCallback(() => {
    if (pendingRef.current) return;
    if (uploadedUrl) {
      void runUpload(null, uploadedUrl);
      return;
    }
    if (selectedFile && status === "error") {
      void runUpload(selectedFile, null);
      return;
    }
    inputRef.current?.click();
  }, [uploadedUrl, selectedFile, status, runUpload]);

  const resetToDefault = useCallback(async () => {
    if (pendingRef.current) return;

    pendingRef.current = true;
    setStatus("uploading");
    setError(null);
    try {
      const settings = await clientSettingsApi.updateAvatar(null);
      onAvatarSaved(storedAvatarUrl(settings.avatar));
      clearPreview();
      setSelectedFile(null);
      setUploadedUrl(null);
      setStatus("success");
    } catch (caught) {
      setStatus("error");
      setError(describeError(caught, "save"));
    } finally {
      pendingRef.current = false;
    }
  }, [onAvatarSaved, clearPreview]);

  const savedAvatar = storedAvatarUrl(avatar);
  const displayedAvatar = previewUrl ?? resolveAvatarSrc(avatar);
  const showImage = Boolean(displayedAvatar) && !imageFailed;
  const uploading = status === "uploading";
  const initial = (fallbackText || "?").trim().slice(0, 1) || "?";

  useEffect(() => {
    setImageFailed(false);
  }, [displayedAvatar]);

  const face = (sizeClass: string, testId?: string) =>
    showImage ? (
      <img
        src={displayedAvatar ?? undefined}
        alt=""
        data-testid={testId}
        className={`${sizeClass} object-cover`}
        onError={() => setImageFailed(true)}
      />
    ) : (
      <span
        data-testid={testId === "avatar-image" ? "avatar-fallback" : undefined}
        className={`grid ${sizeClass} place-items-center bg-muted font-medium text-muted-foreground`}
      >
        {initial}
      </span>
    );

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <input
        ref={inputRef}
        type="file"
        accept={AVATAR_ACCEPT_ATTR}
        aria-label="选择头像图片"
        onChange={handleInputChange}
        className="sr-only"
      />

      <button
        type="button"
        data-testid="avatar-trigger"
        aria-haspopup="dialog"
        aria-expanded={dialogOpen}
        aria-label="编辑头像"
        onClick={() => setDialogOpen(true)}
        className="focus-ring relative h-32 w-32 shrink-0 overflow-hidden rounded-full border border-border transition-opacity hover:opacity-90"
      >
        {face("h-full w-full text-[length:var(--type-h2)]", "avatar-image")}
      </button>

      {previewUrl && status !== "success" ? (
        <p data-testid="avatar-preview-hint" className="text-meta text-muted-foreground">
          预览（尚未保存）
        </p>
      ) : null}
      {status === "success" ? (
        <p role="status" data-testid="avatar-saved" className="text-meta text-accent-strong">
          头像已更新
        </p>
      ) : null}
      {status === "error" && error ? (
        <p role="alert" data-testid="avatar-error" className="text-meta text-destructive">
          {error}
        </p>
      ) : null}

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (uploading) return;
          setDialogOpen(open);
          if (!open) setLightboxOpen(false);
        }}
      >
        <DialogContent className="max-w-sm rounded-xl bg-card p-6">
          <DialogTitle>头像</DialogTitle>
          <DialogDescription className="sr-only">上传新头像，或恢复为默认头像。</DialogDescription>

          <div className="flex flex-col items-center gap-4 py-2">
            <button
              type="button"
              disabled={!showImage}
              aria-label={showImage ? "放大头像" : undefined}
              onClick={() => {
                if (showImage) setLightboxOpen(true);
              }}
              className="focus-ring h-36 w-36 overflow-hidden rounded-full border border-border disabled:cursor-default"
            >
              {face("h-full w-full text-[length:var(--type-h1)]")}
            </button>

            {previewUrl && status !== "success" ? (
              <p className="text-meta text-muted-foreground">预览（尚未保存）</p>
            ) : null}
            {status === "success" ? (
              <p className="text-meta text-accent-strong">头像已更新</p>
            ) : null}
            {status === "error" && error ? (
              <p className="text-center text-meta text-destructive">{error}</p>
            ) : null}
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
            <Button type="button" disabled={uploading} onClick={onUploadClick}>
              {uploading ? "上传中…" : "上传头像"}
            </Button>
            {savedAvatar ? (
              <Button
                type="button"
                variant="ghost"
                disabled={uploading}
                onClick={() => void resetToDefault()}
              >
                恢复默认头像
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {lightboxOpen && showImage ? (
        <button
          type="button"
          data-testid="avatar-lightbox"
          aria-label="关闭放大头像"
          className="fixed inset-0 z-[90] grid place-items-center bg-black/80"
          onClick={() => setLightboxOpen(false)}
        >
          <img
            src={displayedAvatar ?? undefined}
            alt=""
            className="max-h-[min(32rem,80vh)] max-w-[min(32rem,80vw)] rounded-full object-cover shadow-xl"
          />
        </button>
      ) : null}
    </div>
  );
}

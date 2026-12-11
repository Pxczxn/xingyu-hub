import styles from "./editor-workspace.module.css";
import { cn } from "@/lib/cn";

import { useCallback, useEffect, useRef, useState } from "react";
import type { EditorFormatState } from "@/lib/milkdown-editor-format-state";
import { ArticleEditorMarkdownBody } from "./article-editor-markdown-body";
import { ArticleEditorMilkdownBody } from "./article-editor-milkdown-body";
import type {
  ArticleEditorBodyController,
  EditorCaretAnchor,
  EditorLinkDraft,
} from "@/lib/article-editor-body-controller";
import { ArticleEditorLinkPortal } from "./article-editor-link-portal";
import { ArticleEditorToolbar } from "./article-editor-toolbar";
import type { ArticleBodyMode } from "@/lib/article-body-convert";
import { ensureCanonicalMarkdownBody } from "@/lib/article-body-markdown";

/*
 * Migrated from Legacy components/studio/article-editor-body.tsx.
 * Adaptation: CSS module / cn import paths + local sibling imports for the
 * toolbar, link portal and the two body implementations. Controller wiring,
 * mode switching and markup are 1:1.
 */

type ArticleEditorBodyProps = {
  articleId?: string;
  bodyMode: ArticleBodyMode;
  title: string;
  value: string;
  previewEnabled?: boolean;
  onTitleChange: (value: string) => void;
  onChange: (value: string) => void;
  onModeChange: (mode: ArticleBodyMode, nextBody: string) => void;
  onControllerChange?: (controller: ArticleEditorBodyController | null) => void;
  onUploadError?: (message: string) => void;
  /** Rich-text only: fires once after mount with the serializer's canonical markdown. */
  onRichTextSettle?: (markdown: string) => void;
  /**
   * Phase 1C-3: the backend rejects every save once an article is IN_REVIEW
   * (`canEditDraft` -> 409). Rather than leave an editable surface whose save can
   * only fail, the whole editing surface is disabled in that state.
   */
  readOnly?: boolean;
};

type LinkOverlayState = {
  draft: EditorLinkDraft;
  anchor: EditorCaretAnchor;
};

export function ArticleEditorBody({
  articleId,
  bodyMode,
  title,
  value,
  previewEnabled = false,
  onTitleChange,
  onChange,
  onModeChange,
  onControllerChange,
  onUploadError,
  onRichTextSettle,
  readOnly = false,
}: ArticleEditorBodyProps) {
  const controllerRef = useRef<ArticleEditorBodyController | null>(null);
  const formatUnsubRef = useRef<(() => void) | null>(null);
  const [uploading, setUploading] = useState(false);
  const [formatState, setFormatState] = useState<EditorFormatState | null>(null);
  const [linkOverlay, setLinkOverlay] = useState<LinkOverlayState | null>(null);

  const registerController = useCallback(
    (controller: ArticleEditorBodyController | null) => {
      controllerRef.current = controller;
      onControllerChange?.(controller);
      formatUnsubRef.current?.();
      formatUnsubRef.current = controller?.subscribeFormatState?.(setFormatState) ?? null;
      if (!controller) setLinkOverlay(null);
    },
    [onControllerChange],
  );

  const closeLinkPopover = useCallback(() => {
    setLinkOverlay(null);
    requestAnimationFrame(() => controllerRef.current?.focusEditor?.());
  }, []);

  const openLinkPopover = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller?.readLinkDraft || !controller.readCaretAnchor) return;

    if (linkOverlay) {
      closeLinkPopover();
      return;
    }

    const draft = controller.readLinkDraft();
    const anchor = controller.readCaretAnchor();
    if (!draft || !anchor) return;

    setLinkOverlay({ draft, anchor });
    requestAnimationFrame(() => controller.focusEditor?.());
  }, [closeLinkPopover, linkOverlay]);

  useEffect(() => {
    return () => formatUnsubRef.current?.();
  }, []);

  useEffect(() => {
    setLinkOverlay(null);
  }, [bodyMode]);

  function switchMode(next: ArticleBodyMode) {
    if (next === bodyMode) return;

    if (bodyMode === "RICH_TEXT") {
      // Both the try and the catch assign, so there is no meaningful initial
      // value — declaring without one avoids a dead assignment.
      let markdown: string;
      try {
        markdown = ensureCanonicalMarkdownBody(controllerRef.current?.getMarkdown?.() ?? value);
      } catch {
        markdown = ensureCanonicalMarkdownBody(value);
      }
      onModeChange(next, markdown);
      return;
    }

    onModeChange(next, ensureCanonicalMarkdownBody(value));
  }

  return (
    <div className={cn(styles.body)}>
      <ArticleEditorToolbar
        bodyMode={bodyMode}
        formatState={formatState}
        onModeChange={switchMode}
        onFormat={(action) => controllerRef.current?.format(action)}
        onImageSelect={(file) => void controllerRef.current?.uploadImage(file)}
        linkPopoverOpen={Boolean(linkOverlay)}
        onLinkOpen={openLinkPopover}
        disabled={uploading || readOnly}
      />

      <input
        id="article-editor-title"
        className={cn(styles.titleInput)}
        value={title}
        readOnly={readOnly}
        onChange={(event) => onTitleChange(event.target.value)}
        placeholder="输入文章标题"
        aria-label="文章标题"
        maxLength={120}
      />

      {bodyMode === "MARKDOWN" ? (
        <ArticleEditorMarkdownBody
          key="markdown"
          articleId={articleId}
          value={value}
          readOnly={readOnly}
          previewEnabled={previewEnabled}
          onChange={onChange}
          onUploadError={onUploadError}
          onRegister={registerController}
          onUploadingChange={setUploading}
        />
      ) : (
        <ArticleEditorMilkdownBody
          key="rich"
          articleId={articleId}
          value={value}
          readOnly={readOnly}
          previewEnabled={previewEnabled}
          onChange={onChange}
          onUploadError={onUploadError}
          onRegister={registerController}
          onUploadingChange={setUploading}
          onSettle={onRichTextSettle}
        />
      )}

      {linkOverlay ? (
        <ArticleEditorLinkPortal
          open
          draft={linkOverlay.draft}
          anchor={linkOverlay.anchor}
          disabled={uploading}
          onConfirm={(payload) => {
            controllerRef.current?.applyLink?.(payload);
            closeLinkPopover();
          }}
          onCancel={closeLinkPopover}
          onRemoveLink={
            linkOverlay.draft.isEditingLink
              ? () => {
                  controllerRef.current?.removeLink?.();
                  closeLinkPopover();
                }
              : undefined
          }
        />
      ) : null}
    </div>
  );
}

<script lang="ts">
  import MarkdownBlock from "../document/MarkdownBlock.svelte";
  import MarkdownEditor from "./MarkdownEditor.svelte";
  import { openExternalUrl } from "../../features/documents/document-service";
  import type {
    DocumentTab,
    DraftPreview,
    EditState,
    TextEdit,
  } from "../../features/documents/document-types";
  import { t } from "../../features/i18n/i18n.svelte";
  import { normalizeAppError } from "../../lib/errors";

  type EditorViewMode = "source" | "split" | "preview";

  let {
    tab,
    source,
    draftRevision,
    initialPercent = 50,
    onApplyEdits,
    onDirty,
    onPreview,
    onSave,
    onError,
    onSnapshot,
    onSplitEnd,
    onCopyCode,
  }: {
    tab: DocumentTab;
    source: string;
    draftRevision: number;
    initialPercent?: number;
    onApplyEdits: (baseRevision: number, edits: TextEdit[]) => Promise<EditState>;
    onDirty: () => void;
    onPreview: (
      draftRevision: number,
      startLine?: number,
      endLine?: number,
    ) => Promise<DraftPreview>;
    onSave: () => void | Promise<void>;
    onError: (error: unknown) => void;
    onSnapshot: (source: string, draftRevision: number) => void;
    onSplitEnd?: (percent: number) => void;
    onCopyCode?: () => void;
  } = $props();

  let editor: MarkdownEditor;
  let preview = $state<DraftPreview | null>(null);
  let previewBusy = $state(false);
  let previewTimer: number | undefined;
  let previewScrollEl = $state<HTMLElement | null>(null);
  let requestNonce = 0;
  let viewMode = $state<EditorViewMode>("split");
  // Seed the split from the persisted preference once; later drags own the value.
  // svelte-ignore state_referenced_locally
  let editorPercent = $state(initialPercent);

  function schedulePreview(state: EditState, visibleStart: number, visibleEnd: number) {
    window.clearTimeout(previewTimer);
    const delay = tab.metadata.mode === "virtualized" ? 750 : 250;
    previewTimer = window.setTimeout(() => {
      const partial = tab.metadata.mode !== "full";
      const context = tab.metadata.mode === "huge" ? 100 : 200;
      const start = partial ? Math.max(0, visibleStart - context) : undefined;
      const end = partial ? visibleEnd + context : undefined;
      void refreshPreview(state.draftRevision, start, end);
    }, delay);
  }

  async function refreshPreview(revision: number, startLine?: number, endLine?: number) {
    const nonce = ++requestNonce;
    previewBusy = true;
    try {
      const result = await onPreview(revision, startLine, endLine);
      if (nonce === requestNonce) preview = result;
    } catch (error) {
      onError(error);
    } finally {
      if (nonce === requestNonce) previewBusy = false;
    }
  }

  function handleScrollRatio(ratio: number) {
    if (tab.metadata.mode !== "full" || viewMode !== "split" || !previewScrollEl) return;
    const max = previewScrollEl.scrollHeight - previewScrollEl.clientHeight;
    if (max > 0) previewScrollEl.scrollTop = ratio * max;
  }

  function resize(event: PointerEvent) {
    const container = (event.currentTarget as HTMLElement).parentElement;
    if (!container) return;
    const bounds = container.getBoundingClientRect();
    editorPercent = Math.max(
      25,
      Math.min(75, ((event.clientX - bounds.left) / bounds.width) * 100),
    );
  }

  function beginResize(event: PointerEvent) {
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture?.(event.pointerId);
    const move = (next: PointerEvent) => resize(next);
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      // Persist only when the drag finishes, not on every pointer move.
      onSplitEnd?.(editorPercent);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
  }

  function resetSplit() {
    editorPercent = 50;
    onSplitEnd?.(50);
  }

  async function handlePreviewClick(event: MouseEvent) {
    const target = event.target;
    if (!(target instanceof Element) || !(event.currentTarget instanceof Element)) return;
    const anchor = target.closest("a");
    if (!anchor || !event.currentTarget.contains(anchor)) return;
    const href = anchor.getAttribute("href");
    if (!href) return;
    event.preventDefault();
    if (href.startsWith("#")) {
      globalThis.document.getElementById(href.slice(1))?.scrollIntoView?.({ block: "start" });
      return;
    }
    try {
      await openExternalUrl(href);
    } catch (error) {
      onError(normalizeAppError(error));
    }
  }

  function interceptLinks(node: HTMLElement) {
    node.addEventListener("click", handlePreviewClick);
    return {
      destroy() {
        node.removeEventListener("click", handlePreviewClick);
      },
    };
  }

  export function replaceDocument(content: string, revision: number) {
    editor.replaceDocument(content, revision);
    void refreshPreview(revision);
  }

  export function hasConflictMarkers() {
    return editor.hasConflictMarkers();
  }

  export function setDraftRevision(revision: number) {
    editor.setDraftRevision(revision);
  }

  export function hasSelection() {
    return editor.hasSelection();
  }

  export function cut() {
    void editor.cutSelection();
  }

  export function copy() {
    void editor.copySelection();
  }

  export function paste() {
    void editor.pasteClipboard();
  }

  export function selectAll() {
    editor.selectAllText();
  }

  export function undo() {
    editor.undoEdit();
  }

  export function redo() {
    editor.redoEdit();
  }

  export function find() {
    editor.openFind();
  }

  export function commandPalette() {
    editor.openCommandPalette();
  }
</script>

{#snippet viewSwitcher()}
  <div class="editor-view-switch" role="group" aria-label={t("editor.toolbar.aria")}>
    <button
      type="button"
      class:active={viewMode === "source"}
      aria-pressed={viewMode === "source"}
      onclick={() => (viewMode = "source")}
    >
      {t("editor.view.source")}
    </button>
    <button
      type="button"
      class:active={viewMode === "split"}
      aria-pressed={viewMode === "split"}
      onclick={() => (viewMode = "split")}
    >
      {t("editor.view.split")}
    </button>
    <button
      type="button"
      class:active={viewMode === "preview"}
      aria-pressed={viewMode === "preview"}
      onclick={() => (viewMode = "preview")}
    >
      {t("editor.view.preview")}
    </button>
  </div>
{/snippet}

<div
  class="editor-workspace"
  class:mode-source={viewMode === "source"}
  class:mode-split={viewMode === "split"}
  class:mode-preview={viewMode === "preview"}
  style={`--editor-percent: ${editorPercent}%`}
>
  <section class="source-pane" aria-label={t("editor.aria.editor")}>
    <div class="editor-toolbar">
      <div class="editor-format-actions">
        <button
          type="button"
          class="editor-tool-btn"
          title={t("editor.format.bold")}
          aria-label={t("editor.format.bold")}
          onclick={() => editor?.wrapSelection("**", "**", "bold")}
        >
          <strong>B</strong>
        </button>
        <button
          type="button"
          class="editor-tool-btn"
          title={t("editor.format.italic")}
          aria-label={t("editor.format.italic")}
          onclick={() => editor?.wrapSelection("*", "*", "italic")}
        >
          <em>I</em>
        </button>
        <button
          type="button"
          class="editor-tool-btn"
          title={t("editor.format.code")}
          aria-label={t("editor.format.code")}
          onclick={() => editor?.wrapSelection("`", "`", "code")}
        >
          <span class="editor-tool-mono">&lt;/&gt;</span>
        </button>
        <button
          type="button"
          class="editor-tool-btn"
          title={t("editor.format.heading")}
          aria-label={t("editor.format.heading")}
          onclick={() => editor?.prefixCurrentLine("## ")}
        >
          H2
        </button>
        <span class="editor-tool-sep" aria-hidden="true"></span>
        <button
          type="button"
          class="editor-tool-btn"
          title={t("editor.format.link")}
          aria-label={t("editor.format.link")}
          onclick={() => editor?.wrapSelection("[", "](https://example.com)", "text")}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
            <path
              d="M6.7 9.3a2.6 2.6 0 0 0 3.7 0l2-2a2.6 2.6 0 0 0-3.7-3.7l-.8.8M9.3 6.7a2.6 2.6 0 0 0-3.7 0l-2 2a2.6 2.6 0 0 0 3.7 3.7l.8-.8"
              stroke-width="1.35"
              stroke-linecap="round"
            />
          </svg>
        </button>
        <button
          type="button"
          class="editor-tool-btn"
          title={t("editor.format.quote")}
          aria-label={t("editor.format.quote")}
          onclick={() => editor?.prefixCurrentLine("> ")}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
            <path
              d="M3.5 3.5v9M6.8 5.5h5.7M6.8 8.5h4.5M6.8 11.5h3"
              stroke-width="1.4"
              stroke-linecap="round"
            />
          </svg>
        </button>
        <button
          type="button"
          class="editor-tool-btn"
          title={t("editor.format.task")}
          aria-label={t("editor.format.task")}
          onclick={() => editor?.prefixCurrentLine("- [ ] ")}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
            <rect x="2.5" y="3" width="10" height="10" rx="2" stroke-width="1.35" />
            <path
              d="m5 8.1 1.9 1.9 3.6-4"
              stroke-width="1.35"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
        <button
          type="button"
          class="editor-tool-btn"
          title={t("editor.format.codeBlock")}
          aria-label={t("editor.format.codeBlock")}
          onclick={() => editor?.wrapSelection("```\n", "\n```", "code")}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
            <path
              d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5M8.8 3.2l-1.6 9.6"
              stroke-width="1.35"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
        <button
          type="button"
          class="editor-tool-btn"
          title={t("editor.palette.openHint")}
          aria-label={t("editor.palette.title")}
          onclick={() => editor?.openCommandPalette()}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
            <path
              d="M3 4.5 6.5 8 3 11.5M8 11.5h5"
              stroke-width="1.4"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
      </div>
      {@render viewSwitcher()}
    </div>
    <MarkdownEditor
      bind:this={editor}
      {source}
      {draftRevision}
      {onApplyEdits}
      {onDirty}
      onSynced={schedulePreview}
      {onSave}
      {onError}
      {onSnapshot}
      onScrollRatio={handleScrollRatio}
    />
  </section>
  <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
  <button
    type="button"
    class="splitter"
    role="separator"
    aria-label={t("editor.aria.resize")}
    aria-orientation="vertical"
    aria-valuenow={Math.round(editorPercent)}
    tabindex="0"
    onpointerdown={beginResize}
    ondblclick={resetSplit}
    onkeydown={(event) => {
      if (event.key === "ArrowLeft") editorPercent = Math.max(25, editorPercent - 5);
      else if (event.key === "ArrowRight") editorPercent = Math.min(75, editorPercent + 5);
      else return;
      onSplitEnd?.(editorPercent);
    }}
  ></button>
  <section class="preview-pane" aria-label={t("editor.aria.preview")}>
    <div class="preview-heading">
      <div class="preview-heading-meta">
        <strong>{t("editor.preview")}</strong>
        {#if previewBusy}<span>{t("editor.updating")}</span>{/if}
        {#if preview && tab.metadata.mode !== "full"}
          <span>{t("editor.lines", { start: preview.startLine + 1, end: preview.endLine })}</span>
        {/if}
      </div>
      {#if viewMode === "preview"}
        {@render viewSwitcher()}
      {/if}
    </div>
    <div class="draft-preview-scroll" bind:this={previewScrollEl}>
      <article class="markdown-document draft-preview" use:interceptLinks>
        {#if preview}
          {#each preview.blocks as block (block.id)}
            <MarkdownBlock {block} documentId={tab.documentId} {onCopyCode} />
          {/each}
        {:else}
          {#each tab.blocks as block (block.id)}
            <MarkdownBlock {block} documentId={tab.documentId} {onCopyCode} />
          {/each}
        {/if}
      </article>
    </div>
  </section>
</div>

<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import {
    autocompletion,
    closeBrackets,
    closeBracketsKeymap,
    completionKeymap,
  } from "@codemirror/autocomplete";
  import {
    defaultKeymap,
    history,
    historyKeymap,
    redo,
    selectAll,
    undo,
  } from "@codemirror/commands";
  import { markdown } from "@codemirror/lang-markdown";
  import {
    bracketMatching,
    defaultHighlightStyle,
    foldAll,
    foldGutter,
    foldKeymap,
    HighlightStyle,
    indentOnInput,
    syntaxHighlighting,
    type TagStyle,
    unfoldAll,
  } from "@codemirror/language";
  import { Annotation, EditorSelection, EditorState, type Extension } from "@codemirror/state";
  import {
    gotoLine,
    highlightSelectionMatches,
    openSearchPanel,
    searchKeymap,
  } from "@codemirror/search";
  import {
    crosshairCursor,
    drawSelection,
    dropCursor,
    EditorView,
    highlightActiveLine,
    highlightActiveLineGutter,
    highlightSpecialChars,
    keymap,
    lineNumbers,
    rectangularSelection,
    type ViewUpdate,
  } from "@codemirror/view";

  import type { EditState, TextEdit } from "../../features/documents/document-types";
  import { t } from "../../features/i18n/i18n.svelte";
  import { readClipboardText, writeClipboardText } from "../../lib/clipboard";

  let {
    source,
    draftRevision,
    onApplyEdits,
    onDirty,
    onSynced,
    onSave,
    onError,
    onSnapshot,
    onScrollRatio,
  }: {
    source: string;
    draftRevision: number;
    onApplyEdits: (baseRevision: number, edits: TextEdit[]) => Promise<EditState>;
    onDirty: () => void;
    onSynced: (state: EditState, visibleStartLine: number, visibleEndLine: number) => void;
    onSave: () => void | Promise<void>;
    onError: (error: unknown) => void;
    onSnapshot: (source: string, draftRevision: number) => void;
    onScrollRatio?: (ratio: number) => void;
  } = $props();

  let host: HTMLDivElement;
  let view: EditorView | null = null;
  let currentDraftRevision = $state(0);
  let syncQueue: Promise<void> = Promise.resolve();
  let paletteOpen = $state(false);
  let paletteQuery = $state("");
  let activeCommandIndex = $state(0);
  let scrollFrame: number | null = null;
  let stopScrollListener: (() => void) | null = null;

  const remoteUpdate = Annotation.define<boolean>();

  // Build a theme-variable-driven HighlightStyle from CodeMirror's own specs so we never
  // import @lezer/highlight directly under pnpm's strict dependency isolation.
  const litheHighlightStyle = HighlightStyle.define(
    defaultHighlightStyle.specs.map((spec): TagStyle => {
      const label = String(spec.tag);
      if (label === "heading") {
        return { tag: spec.tag, color: "var(--syntax-heading)", fontWeight: "700" };
      }
      if (label === "meta") {
        return { tag: spec.tag, color: "var(--syntax-meta)" };
      }
      if (label === "link") {
        return { tag: spec.tag, color: "var(--syntax-link)", textDecoration: "underline" };
      }
      if (label === "emphasis") {
        return { tag: spec.tag, fontStyle: "italic" };
      }
      if (label === "strong") {
        return { tag: spec.tag, color: "var(--syntax-strong)", fontWeight: "700" };
      }
      if (label === "strikethrough") {
        return { tag: spec.tag, textDecoration: "line-through", color: "var(--text-faint)" };
      }
      if (label === "keyword") {
        return { tag: spec.tag, color: "var(--syntax-keyword)" };
      }
      if (label === "comment") {
        return { tag: spec.tag, color: "var(--syntax-quote)", fontStyle: "italic" };
      }
      if (label === "invalid") {
        return { tag: spec.tag, color: "var(--danger)" };
      }
      if (
        label.includes("string") ||
        label.includes("literal") ||
        label.includes("inserted") ||
        label.includes("deleted")
      ) {
        return { tag: spec.tag, color: "var(--syntax-code)" };
      }
      if (label.includes("url") || label.includes("atom") || label.includes("labelName")) {
        return { tag: spec.tag, color: "var(--syntax-link)" };
      }
      return { tag: spec.tag, color: "var(--syntax-heading)" };
    }),
  );

  type CommandItem = { label: string; hint?: string; run: () => void };
  const commands = $derived(
    [
      { label: t("editor.palette.save"), hint: "Ctrl+S", run: () => void flushAndSave() },
      {
        label: t("editor.palette.findReplace"),
        hint: "Ctrl+F",
        run: () => view && openSearchPanel(view),
      },
      { label: t("editor.palette.gotoLine"), hint: "Alt+G", run: () => view && gotoLine(view) },
      { label: t("editor.palette.undo"), hint: "Ctrl+Z", run: () => view && undo(view) },
      { label: t("editor.palette.redo"), hint: "Ctrl+Y", run: () => view && redo(view) },
      { label: t("editor.palette.foldAll"), run: () => view && foldAll(view) },
      { label: t("editor.palette.unfoldAll"), run: () => view && unfoldAll(view) },
      {
        label: t("editor.palette.insertLink"),
        run: () => wrapSelection("[", "](https://example.com)", "text"),
      },
      {
        label: t("editor.palette.insertImage"),
        run: () => insertSnippet("![alt](images/file.png)"),
      },
      { label: t("editor.palette.insertTask"), run: () => prefixCurrentLine("- [ ] ") },
      { label: t("editor.palette.insertCodeFence"), run: () => insertSnippet("```text\n\n```") },
      {
        label: t("editor.palette.insertTable"),
        run: () => insertSnippet("| Column | Column |\n| --- | --- |\n| Value | Value |"),
      },
    ].filter((command) => command.label.toLowerCase().includes(paletteQuery.trim().toLowerCase())),
  );

  $effect(() => {
    paletteQuery;
    activeCommandIndex = 0;
  });

  function focusInput(node: HTMLInputElement) {
    void tick().then(() => node.focus());
  }

  onMount(() => {
    currentDraftRevision = draftRevision;
    const extensions: Extension[] = [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      history(),
      foldGutter(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      syntaxHighlighting(litheHighlightStyle, { fallback: true }),
      bracketMatching(),
      closeBrackets(),
      autocompletion(),
      rectangularSelection(),
      crosshairCursor(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      EditorView.lineWrapping,
      markdown(),
      keymap.of([
        {
          key: "Mod-s",
          preventDefault: true,
          run: () => {
            void flushAndSave();
            return true;
          },
        },
        {
          key: "Mod-b",
          preventDefault: true,
          run: () => {
            wrapSelection("**", "**", "bold");
            return true;
          },
        },
        {
          key: "Mod-i",
          preventDefault: true,
          run: () => {
            wrapSelection("*", "*", "italic");
            return true;
          },
        },
        {
          key: "Mod-Shift-p",
          run: () => {
            openCommandPalette();
            return true;
          },
        },
        {
          key: "F1",
          run: () => {
            openCommandPalette();
            return true;
          },
        },
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...searchKeymap,
        ...historyKeymap,
        ...foldKeymap,
        ...completionKeymap,
      ]),
      EditorView.updateListener.of(handleViewUpdate),
      EditorView.theme({
        "&": {
          height: "100%",
          fontSize: "14px",
          backgroundColor: "var(--surface-document)",
          color: "var(--text-primary)",
        },
        ".cm-scroller": {
          fontFamily: "var(--font-mono)",
          lineHeight: "1.65",
          overflow: "auto",
        },
        ".cm-content": {
          padding: "1.25rem 0 5rem",
          caretColor: "var(--accent)",
        },
        ".cm-line": {
          padding: "0 1rem",
        },
        ".cm-cursor, .cm-dropCursor": {
          borderLeftColor: "var(--accent)",
          borderLeftWidth: "2px",
        },
        "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
          backgroundColor: "color-mix(in srgb, var(--accent) 22%, transparent)",
        },
        ".cm-selectionMatch": {
          backgroundColor: "color-mix(in srgb, var(--accent-2) 22%, transparent)",
          borderRadius: "2px",
        },
        ".cm-gutters": {
          backgroundColor: "var(--surface-app)",
          color: "var(--text-faint)",
          borderRight: "1px solid var(--border-subtle)",
        },
        ".cm-activeLine": {
          backgroundColor: "var(--accent-soft)",
        },
        ".cm-activeLineGutter": {
          backgroundColor: "var(--accent-soft)",
          color: "var(--text-primary)",
        },
        ".cm-foldPlaceholder": {
          backgroundColor: "var(--surface-panel)",
          border: "1px solid var(--border-subtle)",
          color: "var(--text-secondary)",
          borderRadius: "4px",
          padding: "0 4px",
        },
        ".cm-panels": {
          backgroundColor: "var(--surface-elevated)",
          color: "var(--text-primary)",
          borderColor: "var(--border-subtle)",
        },
        ".cm-panels.cm-panels-bottom": {
          borderTop: "1px solid var(--border-subtle)",
        },
        ".cm-search": {
          fontFamily: "var(--font-ui)",
          padding: "0.45rem 0.75rem",
          gap: "0.4rem",
        },
        ".cm-textfield": {
          backgroundColor: "var(--surface-document)",
          color: "var(--text-primary)",
          border: "1px solid var(--border-strong)",
          borderRadius: "var(--radius-sm)",
          padding: "0.2rem 0.45rem",
          fontFamily: "var(--font-ui)",
        },
        ".cm-button": {
          backgroundImage: "none",
          backgroundColor: "var(--surface-panel)",
          color: "var(--text-primary)",
          border: "1px solid var(--border-strong)",
          borderRadius: "var(--radius-sm)",
          padding: "0.18rem 0.5rem",
          cursor: "pointer",
          fontFamily: "var(--font-ui)",
        },
        ".cm-button:hover": {
          backgroundColor: "var(--surface-hover)",
        },
        ".cm-tooltip": {
          backgroundColor: "var(--surface-elevated)",
          color: "var(--text-primary)",
          border: "1px solid var(--border-strong)",
          borderRadius: "var(--radius-md)",
          boxShadow: "var(--shadow-md)",
        },
        ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
          backgroundColor: "var(--accent)",
          color: "var(--accent-contrast)",
        },
      }),
    ];
    view = new EditorView({
      doc: source,
      extensions,
      parent: host,
    });
    const scrollDom = view.scrollDOM;
    const handleScroll = () => {
      if (!onScrollRatio || scrollFrame !== null) return;
      scrollFrame = requestAnimationFrame(() => {
        const max = scrollDom.scrollHeight - scrollDom.clientHeight;
        onScrollRatio(max > 0 ? Math.min(1, Math.max(0, scrollDom.scrollTop / max)) : 0);
        scrollFrame = null;
      });
    };
    scrollDom.addEventListener("scroll", handleScroll, { passive: true });
    stopScrollListener = () => scrollDom.removeEventListener("scroll", handleScroll);
    view.focus();
  });

  onDestroy(() => {
    stopScrollListener?.();
    if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
    if (view) {
      onSnapshot(view.state.doc.toString(), currentDraftRevision);
      view.destroy();
    }
  });

  function handleViewUpdate(update: ViewUpdate) {
    if (
      update.docChanged &&
      !update.transactions.some((transaction) => transaction.annotation(remoteUpdate))
    ) {
      onDirty();
      for (const transaction of update.transactions) {
        if (!transaction.docChanged) continue;
        const edits: TextEdit[] = [];
        transaction.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
          const fromLine = transaction.startState.doc.lineAt(fromA);
          const toLine = transaction.startState.doc.lineAt(toA);
          edits.push({
            from: { line: fromLine.number - 1, utf16Column: fromA - fromLine.from },
            to: { line: toLine.number - 1, utf16Column: toA - toLine.from },
            insert: inserted.toString(),
          });
        });
        syncQueue = syncQueue
          .then(async () => {
            const state = await onApplyEdits(currentDraftRevision, edits);
            currentDraftRevision = state.draftRevision;
            const visible = visibleLines();
            onSynced(state, visible.start, visible.end);
          })
          .catch(onError);
      }
    } else if (update.viewportChanged) {
      const visible = visibleLines();
      onSynced(
        {
          documentId: "",
          draftRevision: currentDraftRevision,
          totalChars: update.state.doc.length,
          lineCount: update.state.doc.lines,
          dirty: true,
        },
        visible.start,
        visible.end,
      );
    }
  }

  function visibleLines() {
    if (!view) return { start: 0, end: 1 };
    return {
      start: Math.max(0, view.state.doc.lineAt(view.viewport.from).number - 1),
      end: view.state.doc.lineAt(view.viewport.to).number,
    };
  }

  async function flushAndSave() {
    await syncQueue;
    await onSave();
  }

  function insertSnippet(text: string) {
    if (!view) return;
    view.dispatch(view.state.replaceSelection(text));
    view.focus();
  }

  function closePalette() {
    paletteOpen = false;
    paletteQuery = "";
    activeCommandIndex = 0;
    view?.focus();
  }

  function runCommand(command: CommandItem) {
    paletteOpen = false;
    paletteQuery = "";
    activeCommandIndex = 0;
    command.run();
    view?.focus();
  }

  function handlePaletteKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      closePalette();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (commands.length) activeCommandIndex = (activeCommandIndex + 1) % commands.length;
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (commands.length) {
        activeCommandIndex = (activeCommandIndex - 1 + commands.length) % commands.length;
      }
    } else if (event.key === "Home") {
      event.preventDefault();
      activeCommandIndex = 0;
    } else if (event.key === "End") {
      event.preventDefault();
      activeCommandIndex = Math.max(0, commands.length - 1);
    } else if (event.key === "Enter" && commands[activeCommandIndex]) {
      event.preventDefault();
      runCommand(commands[activeCommandIndex]);
    }
  }

  export function wrapSelection(before: string, after: string, placeholder: string) {
    if (!view) return;
    const { from, to } = view.state.selection.main;
    const selected = view.state.sliceDoc(from, to);
    const inner = selected || placeholder;
    view.dispatch({
      changes: { from, to, insert: `${before}${inner}${after}` },
      selection: EditorSelection.range(from + before.length, from + before.length + inner.length),
    });
    view.focus();
  }

  export function prefixCurrentLine(prefix: string) {
    if (!view) return;
    const line = view.state.doc.lineAt(view.state.selection.main.from);
    view.dispatch({
      changes: { from: line.from, to: line.from, insert: prefix },
      selection: EditorSelection.cursor(view.state.selection.main.from + prefix.length),
    });
    view.focus();
  }

  export function replaceDocument(content: string, revision: number) {
    if (!view) return;
    currentDraftRevision = revision;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: content },
      annotations: remoteUpdate.of(true),
      selection: EditorSelection.cursor(0),
    });
  }

  export function setDraftRevision(revision: number) {
    currentDraftRevision = revision;
  }

  export function hasConflictMarkers() {
    const content = view?.state.doc.toString() ?? source;
    return /^<<<<<<< |^\|\|\|\|\|\|\| |^=======\s*$|^>>>>>>> /m.test(content);
  }

  export function hasSelection() {
    return view ? !view.state.selection.main.empty : false;
  }

  export async function copySelection() {
    if (!view || view.state.selection.main.empty) return false;
    const { from, to } = view.state.selection.main;
    try {
      await writeClipboardText(view.state.sliceDoc(from, to));
      return true;
    } catch (error) {
      onError(error);
      return false;
    }
  }

  export async function cutSelection() {
    if (!view || !(await copySelection())) return;
    view.dispatch(view.state.replaceSelection(""));
    view.focus();
  }

  export async function pasteClipboard() {
    if (!view) return;
    try {
      const text = await readClipboardText();
      view.dispatch(view.state.replaceSelection(text));
      view.focus();
    } catch (error) {
      onError(error);
    }
  }

  export function selectAllText() {
    if (!view) return;
    selectAll(view);
    view.focus();
  }

  export function undoEdit() {
    if (!view) return;
    undo(view);
    view.focus();
  }

  export function redoEdit() {
    if (!view) return;
    redo(view);
    view.focus();
  }

  export function openFind() {
    if (view) openSearchPanel(view);
  }

  export function openCommandPalette() {
    paletteQuery = "";
    activeCommandIndex = 0;
    paletteOpen = true;
  }
</script>

<div class="editor-host" bind:this={host} aria-label={t("editor.aria.source")}></div>

{#if paletteOpen}
  <div class="command-backdrop" role="presentation" onclick={closePalette}>
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div
      class="command-palette"
      role="dialog"
      aria-modal="true"
      aria-label={t("editor.palette.title")}
      tabindex="-1"
      onclick={(event) => event.stopPropagation()}
    >
      <input
        use:focusInput
        aria-label={t("editor.palette.search")}
        placeholder={t("editor.palette.placeholder")}
        bind:value={paletteQuery}
        onkeydown={handlePaletteKeydown}
      />
      <div role="listbox" aria-label={t("editor.palette.commands")}>
        {#if commands.length}
          {#each commands as command, index (command.label)}
            <button
              type="button"
              role="option"
              class:active={index === activeCommandIndex}
              aria-selected={index === activeCommandIndex}
              onpointerenter={() => (activeCommandIndex = index)}
              onclick={() => runCommand(command)}
            >
              <span>{command.label}</span>
              {#if command.hint}<kbd>{command.hint}</kbd>{/if}
            </button>
          {/each}
        {:else}
          <p class="command-palette-empty">{t("editor.palette.empty")}</p>
        {/if}
      </div>
    </div>
  </div>
{/if}

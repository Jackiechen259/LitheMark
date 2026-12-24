<script lang="ts">
  import { tick } from "svelte";

  import type { SearchMatch } from "../../features/documents/document-types";
  import { t } from "../../features/i18n/i18n.svelte";

  let {
    query,
    matches,
    activeIndex,
    busy,
    indexing,
    truncated,
    caseSensitive,
    wholeWord,
    onQuery,
    onPrevious,
    onNext,
    onSelect,
    onToggleCase,
    onToggleWholeWord,
    onClose,
  }: {
    query: string;
    matches: SearchMatch[];
    activeIndex: number;
    busy: boolean;
    indexing: boolean;
    truncated: boolean;
    caseSensitive: boolean;
    wholeWord: boolean;
    onQuery: (query: string) => void;
    onPrevious: () => void;
    onNext: () => void;
    onSelect: (index: number) => void;
    onToggleCase: () => void;
    onToggleWholeWord: () => void;
    onClose: () => void;
  } = $props();

  let resultsExpanded = $state(true);

  function focusSearch(node: HTMLInputElement) {
    void tick().then(() => {
      node.focus();
      node.select();
    });
  }

  function handleWindowKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "F3") {
      event.preventDefault();
      if (event.shiftKey) onPrevious();
      else onNext();
    }
  }

  function handleInputKeydown(event: KeyboardEvent) {
    if (event.key === "Enter") {
      event.preventDefault();
      if (event.shiftKey) onPrevious();
      else onNext();
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<section class="search-panel" aria-label={t("search.aria")}>
  <div class="search-controls">
    <div class="search-input-wrap">
      <svg
        class="search-input-icon"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        aria-hidden="true"
      >
        <circle cx="7" cy="7" r="4.1" stroke-width="1.4" />
        <path d="m10.2 10.2 3.1 3.1" stroke-width="1.4" stroke-linecap="round" />
      </svg>
      <input
        use:focusSearch
        type="search"
        aria-label={t("search.inputAria")}
        placeholder={indexing ? t("search.indexingPlaceholder") : t("search.placeholder")}
        value={query}
        disabled={indexing}
        oninput={(event) => onQuery(event.currentTarget.value)}
        onkeydown={handleInputKeydown}
      />
    </div>
    <button
      type="button"
      class:active={caseSensitive}
      class="search-chip"
      aria-label={t("search.matchCase")}
      aria-pressed={caseSensitive}
      title={t("search.matchCase")}
      onclick={onToggleCase}>Aa</button
    >
    <button
      type="button"
      class:active={wholeWord}
      class="search-chip"
      aria-label={t("search.wholeWord")}
      aria-pressed={wholeWord}
      title={t("search.wholeWord")}
      onclick={onToggleWholeWord}>W</button
    >
    <span
      class="search-count"
      class:empty={Boolean(query && !busy && !indexing && matches.length === 0)}
      aria-live="polite"
    >
      {#if indexing}
        {t("search.indexing")}
      {:else if busy}
        {t("search.searching")}
      {:else if query}
        {#if matches.length}
          {activeIndex + 1}/{matches.length}{truncated ? "+" : ""}
        {:else}
          {t("search.noResults")}
        {/if}
      {/if}
    </span>
    <button
      type="button"
      aria-label={t("search.previous")}
      title={`${t("search.previous")} (Shift+Enter)`}
      disabled={!matches.length}
      onclick={onPrevious}
    >
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
        <path d="m4 10 4-4 4 4" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    <button
      type="button"
      aria-label={t("search.next")}
      title={`${t("search.next")} (Enter)`}
      disabled={!matches.length}
      onclick={onNext}
    >
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
        <path d="m4 6 4 4 4-4" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>
    {#if query && matches.length}
      <button
        type="button"
        class:active={resultsExpanded}
        aria-label={t("search.toggleResults")}
        aria-expanded={resultsExpanded}
        title={t("search.toggleResults")}
        onclick={() => (resultsExpanded = !resultsExpanded)}
      >
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
          <path d="M3 4.5h10M3 8h10M3 11.5h6.5" stroke-width="1.4" stroke-linecap="round" />
        </svg>
      </button>
    {/if}
    <button
      type="button"
      aria-label={t("search.close")}
      title={`${t("search.close")} (Esc)`}
      onclick={onClose}
    >
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
        <path d="m4 4 8 8m0-8-8 8" stroke-width="1.6" stroke-linecap="round" />
      </svg>
    </button>
  </div>

  {#if query && matches.length && resultsExpanded}
    <ol class="search-results" aria-label={t("search.ariaResults")}>
      {#each matches.slice(0, 100) as match, index (`${match.blockId}:${match.lineNumber}:${index}`)}
        <li>
          <button
            type="button"
            class:active={index === activeIndex}
            aria-current={index === activeIndex ? "true" : undefined}
            onclick={() => onSelect(index)}
          >
            <span class="search-line">{t("search.line", { number: match.lineNumber })}</span>
            <span class="search-preview"
              >{match.preview.slice(0, match.previewMatchStart)}<mark
                >{match.preview.slice(match.previewMatchStart, match.previewMatchEnd)}</mark
              >{match.preview.slice(match.previewMatchEnd)}</span
            >
          </button>
        </li>
      {/each}
    </ol>
  {/if}
</section>

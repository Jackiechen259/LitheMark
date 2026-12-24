<script lang="ts">
  import type { Heading } from "../../features/documents/document-types";
  import { t } from "../../features/i18n/i18n.svelte";
  import VirtualOutline from "./VirtualOutline.svelte";

  let {
    headings,
    activeBlockId = null,
    onSelect,
    onClose,
  }: {
    headings: Heading[];
    activeBlockId?: number | null;
    onSelect: (heading: Heading) => void;
    onClose?: () => void;
  } = $props();

  let filterQuery = $state("");
  let navElement = $state<HTMLElement | null>(null);

  const normalizedFilter = $derived(filterQuery.trim().toLowerCase());
  const filteredHeadings = $derived(
    normalizedFilter
      ? headings.filter((heading) => heading.text.toLowerCase().includes(normalizedFilter))
      : headings,
  );

  $effect(() => {
    if (headings.length < 8 && filterQuery !== "") {
      filterQuery = "";
    }
  });

  $effect(() => {
    if (activeBlockId === null || !navElement) return;
    const activeButton = navElement.querySelector<HTMLButtonElement>("button.active");
    activeButton?.scrollIntoView?.({ block: "nearest" });
  });
</script>

<aside class="outline-panel" aria-label={t("outline.aria")}>
  <div class="outline-header">
    <div class="outline-heading-group">
      <span class="outline-heading">{t("outline.heading")}</span>
      {#if headings.length}
        <span class="outline-count">{headings.length}</span>
      {/if}
    </div>
    {#if onClose}
      <button
        type="button"
        class="outline-close"
        aria-label={t("outline.close")}
        title={t("outline.close")}
        onclick={onClose}
      >
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
          <path d="m4.5 4.5 7 7m0-7-7 7" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </button>
    {/if}
  </div>

  {#if headings.length >= 8}
    <div class="outline-filter-wrap">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
        <circle cx="7" cy="7" r="4.1" stroke-width="1.35" />
        <path d="m10.2 10.2 3 3" stroke-width="1.35" stroke-linecap="round" />
      </svg>
      <input
        type="search"
        class="outline-filter"
        aria-label={t("outline.filterAria")}
        placeholder={t("outline.filterPlaceholder")}
        bind:value={filterQuery}
      />
    </div>
  {/if}

  {#if headings.length}
    {#if filteredHeadings.length === 0}
      <p class="outline-empty">{t("outline.filterEmpty")}</p>
    {:else if filteredHeadings.length > 250}
      <VirtualOutline headings={filteredHeadings} {activeBlockId} {onSelect} />
    {:else}
      <nav aria-label={t("outline.ariaHeadings")} bind:this={navElement}>
        {#each filteredHeadings as heading (heading.blockId)}
          <button
            type="button"
            class:active={heading.blockId === activeBlockId}
            aria-current={heading.blockId === activeBlockId ? "location" : undefined}
            title={heading.text}
            data-level={heading.level}
            style={`--outline-depth: ${heading.level - 1}`}
            onclick={() => onSelect(heading)}
          >
            {heading.text}
          </button>
        {/each}
      </nav>
    {/if}
  {:else}
    <p class="outline-empty">{t("outline.empty")}</p>
  {/if}
</aside>

<script lang="ts">
  import type { RecentFile } from "../../features/documents/document-types";
  import { activeLocale, t } from "../../features/i18n/i18n.svelte";
  import { formatRelativeTime } from "../../lib/format";
  import AppIcon from "../common/AppIcon.svelte";

  let {
    recentFiles = [],
    onOpen,
    onOpenRecent,
    onRemoveRecent,
    onClearRecent,
  }: {
    recentFiles?: RecentFile[];
    onOpen?: () => void | Promise<void>;
    onOpenRecent?: (path: string) => void | Promise<void>;
    onRemoveRecent?: (path: string) => void;
    onClearRecent?: () => void;
  } = $props();

  let recentQuery = $state("");

  const locale = $derived(activeLocale());

  const normalizedQuery = $derived(recentQuery.trim().toLowerCase());
  const filteredRecentFiles = $derived(
    normalizedQuery
      ? recentFiles.filter(
          (file) =>
            file.name.toLowerCase().includes(normalizedQuery) ||
            file.path.toLowerCase().includes(normalizedQuery),
        )
      : recentFiles,
  );

  // Reset the filter when the list becomes empty so returning users never get
  // stuck on the "no matching files" message with the search input unmounted.
  $effect(() => {
    if (recentFiles.length === 0 && recentQuery !== "") {
      recentQuery = "";
    }
  });

  function handleSearchKeydown(event: KeyboardEvent) {
    if (event.key === "Enter" && filteredRecentFiles.length > 0 && onOpenRecent) {
      event.preventDefault();
      void onOpenRecent(filteredRecentFiles[0].path);
    }
  }

  const shortcuts = $derived([
    { label: t("home.shortcuts.open"), keys: "Ctrl+O" },
    { label: t("home.shortcuts.close"), keys: "Ctrl+W" },
    { label: t("home.shortcuts.find"), keys: "Ctrl+F" },
    { label: t("home.shortcuts.save"), keys: "Ctrl+S" },
    { label: t("home.shortcuts.edit"), keys: "Ctrl+E" },
    { label: t("home.shortcuts.outline"), keys: "Ctrl+\\" },
    { label: t("home.shortcuts.nextTab"), keys: "Ctrl+Tab" },
  ]);
</script>

<section class="home-view" aria-labelledby="home-title">
  <div class="home-grid">
    <div class="home-brand">
      <div class="home-brand-mark" aria-hidden="true">
        <AppIcon size={52} />
      </div>
      <h1 id="home-title">{t("app.name")}</h1>
      <p class="home-tagline">{t("home.description")}</p>
      {#if onOpen}
        <div class="home-cta-row">
          <button type="button" class="primary-button home-primary" onclick={onOpen}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
              <path
                d="M1.8 4a1.2 1.2 0 0 1 1.2-1.2h3l1.4 1.6h5.6A1.2 1.2 0 0 1 14.2 5.6v6.4a1.2 1.2 0 0 1-1.2 1.2H3a1.2 1.2 0 0 1-1.2-1.2z"
                stroke-width="1.4"
                stroke-linejoin="round"
              />
            </svg>
            {t("home.chooseFiles")}
          </button>
          <kbd class="home-hint">{t("home.openHint")}</kbd>
        </div>
      {/if}

      <div class="home-shortcuts">
        <h2>{t("home.shortcuts")}</h2>
        {#each shortcuts as shortcut (shortcut.label)}
          <div class="home-shortcut">
            <span>{shortcut.label}</span>
            <kbd>{shortcut.keys}</kbd>
          </div>
        {/each}
      </div>
    </div>

    <div class="home-recent">
      <div class="home-recent-header">
        <h2>{t("home.recent.title")}</h2>
        {#if recentFiles.length && onClearRecent}
          <button
            type="button"
            class="home-link-button"
            onclick={() => {
              recentQuery = "";
              onClearRecent();
            }}
          >
            {t("home.recent.clear")}
          </button>
        {/if}
      </div>
      {#if recentFiles.length}
        <div class="home-recent-search-wrap">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
            <circle cx="7" cy="7" r="4.1" stroke-width="1.4" />
            <path d="m10.2 10.2 3 3" stroke-width="1.4" stroke-linecap="round" />
          </svg>
          <input
            class="home-recent-search"
            type="search"
            bind:value={recentQuery}
            placeholder={t("home.recent.searchPlaceholder")}
            aria-label={t("home.recent.search")}
            onkeydown={handleSearchKeydown}
          />
        </div>
      {/if}
      {#if filteredRecentFiles.length}
        <ul class="home-recent-list" class:filtering={Boolean(normalizedQuery)}>
          {#each filteredRecentFiles as file, index (file.path)}
            <li class="home-recent-item" style="--item-index: {index}">
              <button
                type="button"
                class="home-recent-open"
                title={file.path}
                onclick={() => onOpenRecent?.(file.path)}
              >
                <span class="home-recent-icon" aria-hidden="true">
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor">
                    <path
                      d="M3.5 2.8A1.3 1.3 0 0 1 4.8 1.5h4.7l3 3v9.7a1.3 1.3 0 0 1-1.3 1.3H4.8a1.3 1.3 0 0 1-1.3-1.3z"
                      stroke-width="1.3"
                      stroke-linejoin="round"
                    />
                    <path d="M9.5 1.5v3h3" stroke-width="1.3" stroke-linejoin="round" />
                  </svg>
                </span>
                <span class="home-recent-text">
                  <span class="home-recent-title">
                    <strong>{file.name}</strong>
                    <span class="home-recent-time"
                      >{formatRelativeTime(file.lastOpenedMs, locale)}</span
                    >
                  </span>
                  <span class="home-recent-path">{file.path}</span>
                </span>
              </button>
              {#if onRemoveRecent}
                <button
                  type="button"
                  class="home-recent-remove"
                  aria-label={t("home.recent.remove")}
                  title={t("home.recent.remove")}
                  onclick={() => onRemoveRecent(file.path)}
                >
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
                    <path d="m4 4 8 8m0-8-8 8" stroke-width="1.6" stroke-linecap="round" />
                  </svg>
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      {:else if recentFiles.length && normalizedQuery}
        <p class="home-recent-empty">{t("home.recent.searchEmpty")}</p>
      {:else}
        <div class="home-recent-empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
            <path
              d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19.5H5A1.5 1.5 0 0 1 3.5 18z"
              stroke-width="1.4"
              stroke-linejoin="round"
            />
          </svg>
          <p>{t("home.recent.empty")}</p>
          <span>{t("home.dropHint")}</span>
        </div>
      {/if}
    </div>
  </div>
</section>

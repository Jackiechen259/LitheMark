<script lang="ts">
  import type { Snippet } from "svelte";
  import { t } from "../../features/i18n/i18n.svelte";
  import TitleBar from "./TitleBar.svelte";

  let {
    compactBrand = false,
    titleSubtitle,
    inHome = false,
    onHome,
    tabs,
    actions,
    notice,
    children,
    status,
    statusExtra,
    statusActions,
  }: {
    compactBrand?: boolean;
    titleSubtitle?: string;
    inHome?: boolean;
    onHome?: () => void;
    tabs?: Snippet;
    actions?: Snippet;
    notice?: Snippet;
    children: Snippet;
    status: string;
    statusExtra?: Snippet;
    statusActions?: Snippet;
  } = $props();
</script>

<div class="app-shell">
  <a class="skip-link" href="#app-main">{t("shell.skipToDocument")}</a>
  <header class="app-header">
    <TitleBar {compactBrand} subtitle={titleSubtitle} {inHome} {onHome} {tabs} {actions} />
    {#if notice}
      {@render notice()}
    {/if}
  </header>

  <main class="app-main" id="app-main" tabindex="-1">
    {@render children()}
  </main>

  <footer class="app-status">
    <span role="status" aria-live="polite">{status}</span>
    {#if statusExtra}
      {@render statusExtra()}
    {/if}
    {#if statusActions}
      <div class="app-status-actions">{@render statusActions()}</div>
    {/if}
  </footer>
</div>

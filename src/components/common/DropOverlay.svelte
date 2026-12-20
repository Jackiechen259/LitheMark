<script lang="ts">
  import { t } from "../../features/i18n/i18n.svelte";

  let { open = false }: { open?: boolean } = $props();
</script>

{#if open}
  <div class="drop-overlay" role="presentation" aria-hidden="true">
    <div class="drop-overlay-frame">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
        <path
          d="M12 3.5v11m0 0 4-4m-4 4-4-4"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          d="M4 16.5v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
          stroke-width="1.6"
          stroke-linecap="round"
        />
      </svg>
      <p>{t("app.dropToOpen")}</p>
    </div>
  </div>
{/if}

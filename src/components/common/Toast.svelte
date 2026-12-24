<script lang="ts">
  let {
    message = null,
    tone = "info",
  }: {
    message?: string | null;
    tone?: "info" | "success";
  } = $props();
</script>

{#if message}
  <div class="toast-region" role="status" aria-live="polite" aria-atomic="true">
    <div class="toast-pill" class:success={tone === "success"}>
      {#if tone === "success"}
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
          <path
            d="m3.5 8.5 3 3 6-6.5"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      {:else}
        <span class="toast-dot" aria-hidden="true"></span>
      {/if}
      <span>{message}</span>
    </div>
  </div>
{/if}

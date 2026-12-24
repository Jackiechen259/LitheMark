<script lang="ts">
  import { localAssetCache } from "../../features/documents/asset-cache";
  import type { MarkdownBlock } from "../../features/documents/document-types";
  import { t } from "../../features/i18n/i18n.svelte";
  import { writeClipboardText } from "../../lib/clipboard";

  let {
    block,
    documentId,
    onCopyCode,
  }: {
    block: MarkdownBlock;
    documentId: string;
    onCopyCode?: () => void;
  } = $props();

  function hydrateLocalImages(node: HTMLElement) {
    let disposed = false;
    for (const image of node.querySelectorAll<HTMLImageElement>("img[src]")) {
      const reference = image.getAttribute("src");
      if (!reference) continue;
      image.removeAttribute("src");
      image.classList.add("local-image-loading");
      void localAssetCache
        .load(documentId, reference)
        .then((asset) => {
          if (disposed) return;
          image.src = asset.dataUrl;
          image.classList.remove("local-image-loading");
          image.classList.add("local-image-ready");
        })
        .catch(() => {
          if (disposed) return;
          image.classList.remove("local-image-loading");
          image.classList.add("local-image-failed");
          image.title = `Unable to load local image: ${reference}`;
        });
    }

    return {
      destroy() {
        disposed = true;
      },
    };
  }

  function enhanceCodeBlocks(node: HTMLElement) {
    const cleanups: (() => void)[] = [];
    const timers: number[] = [];

    for (const pre of node.querySelectorAll<HTMLPreElement>("pre")) {
      if (pre.dataset.enhanced === "true") continue;
      const code = pre.querySelector<HTMLElement>("code");
      if (!code) continue;

      pre.dataset.enhanced = "true";
      pre.classList.add("has-code-bar");

      const bar = globalThis.document.createElement("div");
      bar.className = "code-block-bar";

      const match = /\blanguage-([a-z0-9_+-]+)\b/i.exec(code.className);
      if (match) {
        const lang = globalThis.document.createElement("span");
        lang.className = "code-lang";
        lang.textContent = match[1];
        bar.append(lang);
      }

      const button = globalThis.document.createElement("button");
      button.type = "button";
      button.className = "code-copy-button";
      button.textContent = t("code.copy");
      button.setAttribute("aria-label", t("code.copy"));

      const onClick = () => {
        const text = code.textContent ?? "";
        void writeClipboardText(text)
          .then(() => {
            button.dataset.copied = "true";
            button.textContent = t("code.copied");
            button.setAttribute("aria-label", t("code.copied"));
            onCopyCode?.();
            const timer = window.setTimeout(() => {
              delete button.dataset.copied;
              button.textContent = t("code.copy");
              button.setAttribute("aria-label", t("code.copy"));
            }, 1800);
            timers.push(timer);
          })
          .catch(() => {
            // Leave the button ready to retry if clipboard write is blocked.
          });
      };

      button.addEventListener("click", onClick);
      cleanups.push(() => button.removeEventListener("click", onClick));
      bar.append(button);
      pre.prepend(bar);
    }

    return {
      destroy() {
        cleanups.forEach((fn) => fn());
        timers.forEach((id) => window.clearTimeout(id));
      },
    };
  }
</script>

<section
  id={`block-${block.id}`}
  class="markdown-block"
  data-block-id={block.id}
  data-block-kind={block.kind}
  style={`--estimated-block-height: ${block.estimatedHeight}px`}
  use:hydrateLocalImages
  use:enhanceCodeBlocks
>
  {#if block.html}
    {@html block.html}
  {/if}
</section>

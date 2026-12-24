import type {
  DocumentChange,
  DocumentIndexReady,
  DocumentTab,
  OpenDocumentResult,
} from "./document-types";

export class AppState {
  tabs = $state<DocumentTab[]>([]);
  activeDocumentId = $state<string | null>(null);
  #pendingIndexes = new Map<string, DocumentIndexReady>();
  #viewBeforeSettings: "documents" | "home" = "documents";

  activeTab = $derived(this.tabs.find((tab) => tab.documentId === this.activeDocumentId) ?? null);

  open(result: OpenDocumentResult) {
    const existing = this.tabs.find((tab) => tab.documentId === result.document.id);
    if (existing) {
      existing.metadata = result.document;
      existing.blocks = result.initialBlocks;
      existing.headings = result.headings;
      existing.indexComplete = result.indexComplete;
      existing.status = "ready";
      existing.externalChange = undefined;
      existing.ignoredChangeFingerprint = undefined;
    } else {
      this.tabs.push({
        documentId: result.document.id,
        metadata: result.document,
        blocks: result.initialBlocks,
        headings: result.headings,
        indexComplete: result.indexComplete,
        status: "ready",
        scrollTop: 0,
        outlineExpanded: true,
      });
    }
    this.activeDocumentId = result.document.id;
    this.view = "documents";
    const pending = this.#pendingIndexes.get(result.document.id);
    if (pending) {
      this.#pendingIndexes.delete(result.document.id);
      this.completeIndex(pending);
    }
  }

  completeIndex(payload: DocumentIndexReady) {
    const tab = this.tabs.find((candidate) => candidate.documentId === payload.document.id);
    if (!tab) {
      this.#pendingIndexes.set(payload.document.id, payload);
      return;
    }
    if (tab.metadata.revision !== payload.document.revision) return;

    tab.metadata = payload.document;
    tab.headings = payload.headings;
    tab.indexComplete = true;
  }

  activate(documentId: string) {
    if (this.tabs.some((tab) => tab.documentId === documentId)) {
      this.activeDocumentId = documentId;
      this.view = "documents";
    }
  }

  /**
   * Activate the tab already showing `path`, if any. Returns `true` when a tab
   * matched, so callers can skip re-opening a file that is already open.
   * Windows paths compare case-insensitively, and both plain (`C:\notes\a.md`)
   * and verbatim (`\\?\C:\notes\a.md`) forms are normalized.
   */
  activateByPath(path: string): boolean {
    const key = comparablePathKey(path);
    const tab = this.tabs.find(
      (candidate) => comparablePathKey(candidate.metadata.displayPath) === key,
    );
    if (tab) {
      this.activeDocumentId = tab.documentId;
      this.view = "documents";
      return true;
    }
    return false;
  }

  close(documentId: string) {
    const index = this.tabs.findIndex((tab) => tab.documentId === documentId);
    if (index < 0) return;

    const wasActive = this.activeDocumentId === documentId;
    this.tabs.splice(index, 1);
    if (wasActive) {
      const replacement = this.tabs[Math.min(index, this.tabs.length - 1)];
      this.activeDocumentId = replacement?.documentId ?? null;
    }
    if (this.tabs.length === 0 && this.view === "home") {
      this.view = "documents";
    }
  }

  cycle(direction: 1 | -1) {
    if (this.tabs.length === 0) return;
    if (this.view === "home" && this.tabs.length === 1) {
      this.view = "documents";
      return;
    }
    if (this.tabs.length < 2) return;
    const current = this.tabs.findIndex((tab) => tab.documentId === this.activeDocumentId);
    const next = (current + direction + this.tabs.length) % this.tabs.length;
    this.activeDocumentId = this.tabs[next].documentId;
    this.view = "documents";
  }

  updateScroll(documentId: string, scrollTop: number) {
    const tab = this.tabs.find((candidate) => candidate.documentId === documentId);
    if (tab) tab.scrollTop = scrollTop;
  }

  reportExternalChange(change: DocumentChange) {
    const tab = this.tabs.find((candidate) => candidate.documentId === change.documentId);
    if (!tab) return;
    if (!change.changed) {
      tab.externalChange = undefined;
      tab.ignoredChangeFingerprint = undefined;
    } else if (change.fingerprint !== tab.ignoredChangeFingerprint) {
      tab.externalChange = change;
    }
  }

  dismissExternalChange(documentId: string) {
    const tab = this.tabs.find((candidate) => candidate.documentId === documentId);
    if (!tab?.externalChange) return;
    tab.ignoredChangeFingerprint = tab.externalChange.fingerprint;
    tab.externalChange = undefined;
  }

  sidebarOpen = $state(true);

  toggleSidebar() {
    this.sidebarOpen = !this.sidebarOpen;
  }

  view = $state<"documents" | "home" | "settings">("documents");

  openHome() {
    this.view = "home";
  }

  openSettings() {
    if (this.view !== "settings") {
      this.#viewBeforeSettings = this.view;
    }
    this.view = "settings";
  }

  closeSettings() {
    this.view = this.#viewBeforeSettings;
  }
}

/**
 * Normalizes a path for equality comparison. On Windows `std::fs::canonicalize`
 * returns `\\?\` verbatim paths, so a tab's `displayPath` can carry the prefix
 * while an Explorer activation does not; both spellings must match. Windows
 * paths are case-insensitive and accept `/` and `\` interchangeably, so
 * drive-letter and UNC forms are case-folded with separators normalized.
 */
function comparablePathKey(path: string): string {
  let value = path;
  if (value.startsWith("\\\\?\\UNC\\")) value = "\\\\" + value.slice(8);
  else if (value.startsWith("\\\\?\\")) value = value.slice(4);
  return /^[a-zA-Z]:[\\/]/.test(value) || value.startsWith("\\\\")
    ? value.toLocaleLowerCase().replaceAll("/", "\\")
    : value;
}

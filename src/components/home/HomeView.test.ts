import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";

import HomeView from "./HomeView.svelte";

describe("HomeView", () => {
  it("describes the local-first reader and editor", () => {
    render(HomeView, { props: { onOpen: vi.fn() } });

    expect(screen.getByRole("heading", { name: "LitheMark" })).toBeVisible();
    expect(screen.getByText(/reading and editing/i)).toBeVisible();
    expect(screen.getByText(/stay on this machine/i)).toBeVisible();
    expect(screen.getByRole("button", { name: "Choose Markdown files" })).toBeVisible();
  });

  it("shows keyboard shortcuts without a toggle", () => {
    render(HomeView, { props: { onOpen: vi.fn() } });

    expect(screen.getByRole("heading", { name: "Keyboard shortcuts" })).toBeVisible();
    expect(screen.getByText("Ctrl+S")).toBeVisible();
    expect(screen.getByText("Ctrl+Tab")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Keyboard shortcuts" })).not.toBeInTheDocument();
  });

  it("does not offer a settings control of its own", () => {
    render(HomeView, { props: { onOpen: vi.fn() } });

    expect(screen.queryByRole("button", { name: "Settings" })).not.toBeInTheDocument();
  });

  it("opens a recent file without assuming it still exists", async () => {
    const onOpenRecent = vi.fn();
    render(HomeView, {
      props: {
        recentFiles: [
          {
            name: "notes.md",
            path: "C:\\docs\\notes.md",
            lastOpenedMs: Date.now() - 60_000,
          },
        ],
        onOpenRecent,
      },
    });

    await fireEvent.click(screen.getByRole("button", { name: /notes\.md/i }));
    expect(onOpenRecent).toHaveBeenCalledWith("C:\\docs\\notes.md");
  });

  it("shows a placeholder when there are no recent files", () => {
    render(HomeView, { props: { recentFiles: [] } });

    expect(screen.getByText(/No recent files yet/i)).toBeVisible();
    expect(screen.getByText(/Drag Markdown files here/i)).toBeVisible();
  });

  it("filters recent files by name or path", async () => {
    render(HomeView, {
      props: {
        recentFiles: [
          { name: "notes.md", path: "C:\\docs\\notes.md", lastOpenedMs: 1 },
          { name: "todo.md", path: "C:\\work\\todo.md", lastOpenedMs: 2 },
        ],
      },
    });
    const search = screen.getByRole("searchbox", { name: "Search recent files" });

    await fireEvent.input(search, { target: { value: "todo" } });

    expect(screen.getByRole("button", { name: /todo\.md/i })).toBeVisible();
    expect(screen.queryByRole("button", { name: /notes\.md/i })).not.toBeInTheDocument();

    // Matching is case-insensitive and also looks at the full path.
    await fireEvent.input(search, { target: { value: "DOCS" } });

    expect(screen.getByRole("button", { name: /notes\.md/i })).toBeVisible();
    expect(screen.queryByRole("button", { name: /todo\.md/i })).not.toBeInTheDocument();
  });

  it("shows a no-match message when the filter matches nothing", async () => {
    render(HomeView, {
      props: {
        recentFiles: [{ name: "notes.md", path: "C:\\docs\\notes.md", lastOpenedMs: 1 }],
      },
    });

    await fireEvent.input(screen.getByRole("searchbox", { name: "Search recent files" }), {
      target: { value: "zzz" },
    });

    expect(screen.getByText(/No matching files/i)).toBeVisible();
    expect(screen.queryByRole("button", { name: /notes\.md/i })).not.toBeInTheDocument();
  });

  it("removes a recent file from the list", async () => {
    const onRemoveRecent = vi.fn();
    render(HomeView, {
      props: {
        recentFiles: [{ name: "gone.md", path: "C:\\docs\\gone.md", lastOpenedMs: 1 }],
        onRemoveRecent,
      },
    });

    await fireEvent.click(screen.getByRole("button", { name: /Remove from recent/i }));
    expect(onRemoveRecent).toHaveBeenCalledWith("C:\\docs\\gone.md");
  });

  it("resets the search query and shows the empty state when recent files are cleared", async () => {
    const { rerender } = render(HomeView, {
      props: {
        recentFiles: [{ name: "notes.md", path: "C:\\docs\\notes.md", lastOpenedMs: 1 }],
        onClearRecent: vi.fn(),
      },
    });

    await fireEvent.input(screen.getByRole("searchbox", { name: "Search recent files" }), {
      target: { value: "zzz" },
    });
    expect(screen.getByText(/No matching files/i)).toBeVisible();

    await rerender({ recentFiles: [], onClearRecent: vi.fn() });

    expect(screen.getByText(/No recent files yet/i)).toBeVisible();
    expect(screen.queryByText(/No matching files/i)).not.toBeInTheDocument();
  });

  it("opens the first matching recent file when Enter is pressed in the filter", async () => {
    const onOpenRecent = vi.fn();
    render(HomeView, {
      props: {
        recentFiles: [
          { name: "alpha.md", path: "C:\\docs\\alpha.md", lastOpenedMs: 1 },
          { name: "beta.md", path: "C:\\docs\\beta.md", lastOpenedMs: 2 },
        ],
        onOpenRecent,
      },
    });
    const search = screen.getByRole("searchbox", { name: "Search recent files" });

    await fireEvent.input(search, { target: { value: "beta" } });
    await fireEvent.keyDown(search, { key: "Enter" });

    expect(onOpenRecent).toHaveBeenCalledWith("C:\\docs\\beta.md");
  });
});

import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, it, vi } from "vitest";

import OutlinePanel from "./OutlinePanel.svelte";

describe("OutlinePanel", () => {
  it("renders heading levels and selects distant headings by identity", async () => {
    const onSelect = vi.fn();
    const heading = {
      blockId: 420,
      level: 3,
      text: "Distant section",
      slug: "distant-section",
    };

    render(OutlinePanel, {
      props: {
        headings: [{ blockId: 0, level: 1, text: "Start", slug: "start" }, heading],
        onSelect,
      },
    });

    await fireEvent.click(screen.getByRole("button", { name: "Distant section" }));
    expect(onSelect).toHaveBeenCalledWith(heading);
  });

  it("shows an explicit empty state", () => {
    render(OutlinePanel, { props: { headings: [], onSelect: vi.fn() } });
    expect(screen.getByText("No headings in this document.")).toBeVisible();
  });

  it("marks the active heading and filters large heading lists", async () => {
    const headings = Array.from({ length: 8 }, (_, index) => ({
      blockId: index * 10,
      level: index === 0 ? 1 : 2,
      text: index === 5 ? "Architecture overview" : `Section ${index + 1}`,
      slug: `section-${index + 1}`,
    }));

    render(OutlinePanel, {
      props: { headings, activeBlockId: 50, onSelect: vi.fn() },
    });

    expect(screen.getByRole("button", { name: "Architecture overview" })).toHaveAttribute(
      "aria-current",
      "location",
    );

    const filter = screen.getByRole("searchbox", { name: "Filter outline headings" });
    await fireEvent.input(filter, { target: { value: "arch" } });

    expect(screen.getByRole("button", { name: "Architecture overview" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Section 1" })).not.toBeInTheDocument();

    await fireEvent.input(filter, { target: { value: "zzzz" } });
    expect(screen.getByText("No matching headings.")).toBeVisible();
  });
});

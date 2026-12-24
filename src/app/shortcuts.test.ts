import { describe, expect, it, vi } from "vitest";

import { handleShortcut, type ShortcutActions } from "./shortcuts";

function actions(): ShortcutActions {
  return {
    open: vi.fn(),
    closeActive: vi.fn(),
    nextTab: vi.fn(),
    previousTab: vi.fn(),
    find: vi.fn(),
    save: vi.fn(),
    openSettings: vi.fn(),
    toggleOutline: vi.fn(),
    toggleEditing: vi.fn(),
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    zoomReset: vi.fn(),
  };
}

describe("handleShortcut", () => {
  it("handles open and close shortcuts", () => {
    const handlers = actions();
    handleShortcut(new KeyboardEvent("keydown", { key: "o", ctrlKey: true }), handlers);
    handleShortcut(new KeyboardEvent("keydown", { key: "w", ctrlKey: true }), handlers);

    expect(handlers.open).toHaveBeenCalledOnce();
    expect(handlers.closeActive).toHaveBeenCalledOnce();
  });

  it("opens document search", () => {
    const handlers = actions();
    handleShortcut(new KeyboardEvent("keydown", { key: "f", ctrlKey: true }), handlers);

    expect(handlers.find).toHaveBeenCalledOnce();
  });

  it("saves the active editor", () => {
    const handlers = actions();
    handleShortcut(new KeyboardEvent("keydown", { key: "s", ctrlKey: true }), handlers);

    expect(handlers.save).toHaveBeenCalledOnce();
  });

  it("opens the settings view", () => {
    const handlers = actions();
    handleShortcut(new KeyboardEvent("keydown", { key: ",", ctrlKey: true }), handlers);

    expect(handlers.openSettings).toHaveBeenCalledOnce();
  });

  it("cycles tabs in both directions", () => {
    const handlers = actions();
    handleShortcut(new KeyboardEvent("keydown", { key: "Tab", ctrlKey: true }), handlers);
    handleShortcut(
      new KeyboardEvent("keydown", { key: "Tab", ctrlKey: true, shiftKey: true }),
      handlers,
    );

    expect(handlers.nextTab).toHaveBeenCalledOnce();
    expect(handlers.previousTab).toHaveBeenCalledOnce();
  });

  it("toggles outline and edit mode", () => {
    const handlers = actions();
    handleShortcut(new KeyboardEvent("keydown", { key: "\\", ctrlKey: true }), handlers);
    handleShortcut(new KeyboardEvent("keydown", { key: "e", ctrlKey: true }), handlers);

    expect(handlers.toggleOutline).toHaveBeenCalledOnce();
    expect(handlers.toggleEditing).toHaveBeenCalledOnce();
  });

  it("ignores Ctrl+E when focus is inside a plain input field", () => {
    const handlers = actions();
    const input = document.createElement("input");
    document.body.append(input);
    const event = new KeyboardEvent("keydown", { key: "e", ctrlKey: true, bubbles: true });
    input.dispatchEvent(event);
    handleShortcut(event, handlers);
    input.remove();

    expect(handlers.toggleEditing).not.toHaveBeenCalled();
  });

  it("handles reading zoom shortcuts", () => {
    const handlers = actions();
    handleShortcut(new KeyboardEvent("keydown", { key: "=", ctrlKey: true }), handlers);
    handleShortcut(new KeyboardEvent("keydown", { key: "-", ctrlKey: true }), handlers);
    handleShortcut(new KeyboardEvent("keydown", { key: "0", ctrlKey: true }), handlers);

    expect(handlers.zoomIn).toHaveBeenCalledOnce();
    expect(handlers.zoomOut).toHaveBeenCalledOnce();
    expect(handlers.zoomReset).toHaveBeenCalledOnce();
  });
});

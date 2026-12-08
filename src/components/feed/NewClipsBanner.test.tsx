import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NewClipsBanner } from "./NewClipsBanner";
import { NOTICE_LEFT_VAR, NOTICE_RIGHT_VAR } from "@/lib/feed-notice-row";
import { publishSplitFrame } from "@/lib/split-screen";

const held = (v: string) => document.documentElement.style.getPropertyValue(v);
const bannerText = /3 new clips since your last visit/;

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(null, { status: 204 }))));
});

afterEach(() => {
  act(() => publishSplitFrame({ open: false }));
  vi.unstubAllGlobals();
});

describe("NewClipsBanner", () => {
  it("sits under the header, not in its band, and holds the whole row", () => {
    render(<NewClipsBanner count={3} />);
    const text = screen.getByText(bannerText);
    const row = text.closest("div.absolute") as HTMLElement;
    // jsdom reorders calc(env()), so match the offset that puts it under the header.
    expect(row.style.top).toContain("3.75rem");
    expect(held(NOTICE_LEFT_VAR)).toBe("3.5rem");
    expect(held(NOTICE_RIGHT_VAR)).toBe("3.5rem");
  });

  it("steps aside while the Spot It panel is open, without being dismissed", () => {
    const onDismiss = vi.fn();
    render(<NewClipsBanner count={3} onDismiss={onDismiss} />);
    act(() => publishSplitFrame({ open: true, docked: false, widthPct: 36, heightPct: 56 }));
    expect(held(NOTICE_LEFT_VAR)).toBe("");
    expect(held(NOTICE_RIGHT_VAR)).toBe("");
    act(() => publishSplitFrame({ open: false }));
    expect(screen.getByText(bannerText)).toBeInTheDocument();
    expect(held(NOTICE_RIGHT_VAR)).toBe("3.5rem");
    expect(onDismiss).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("gives the row back when dismissed", () => {
    const onDismiss = vi.fn();
    render(<NewClipsBanner count={3} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss new clips notice" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(held(NOTICE_LEFT_VAR)).toBe("");
    expect(held(NOTICE_RIGHT_VAR)).toBe("");
  });

  it("holds nothing when there is nothing new", () => {
    render(<NewClipsBanner count={0} />);
    expect(screen.queryByText(/since your last visit/)).toBeNull();
    expect(held(NOTICE_LEFT_VAR)).toBe("");
  });
});

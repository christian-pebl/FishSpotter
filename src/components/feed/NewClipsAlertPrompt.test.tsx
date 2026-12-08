import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NewClipsAlertPrompt } from "./NewClipsAlertPrompt";
import {
  ID_SAVED_EVENT,
  NEW_CLIPS_PROMPT_DELAY_MS,
  promptStorageKey,
  type IdSavedDetail,
} from "@/lib/new-clips-prompt";

function saveId(detail: IdSavedDetail) {
  act(() => {
    window.dispatchEvent(new CustomEvent(ID_SAVED_EVENT, { detail }));
  });
  act(() => {
    vi.advanceTimersByTime(NEW_CLIPS_PROMPT_DELAY_MS + 10);
  });
}

const fetchMock = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("NewClipsAlertPrompt", () => {
  it("opens at a First Sighting with the box unticked, and saves nothing until it is ticked", () => {
    render(<NewClipsAlertPrompt eligible userId="u1" />);
    saveId({ answerCount: 1, firstSighting: true });

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("You got there first")).toBeInTheDocument();
    const box = screen.getByRole("checkbox", { name: /email me when new clips are added/i });
    expect(box).not.toBeChecked();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("opts in only when the spotter ticks the box", async () => {
    render(<NewClipsAlertPrompt eligible userId="u1" />);
    saveId({ answerCount: 5, firstSighting: false });

    await act(async () => {
      fireEvent.click(screen.getByRole("checkbox"));
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/account/new-clips",
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ newClipsOptIn: true }) }),
    );
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByRole("button", { name: "Keep spotting" })).toBeInTheDocument();
  });

  it("unticks again and says so when the server refuses", async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    render(<NewClipsAlertPrompt eligible userId="u1" />);
    saveId({ answerCount: 5, firstSighting: false });

    await act(async () => {
      fireEvent.click(screen.getByRole("checkbox"));
    });
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("alert")).toHaveTextContent(/did not save/i);
  });

  it("does not open before a win", () => {
    render(<NewClipsAlertPrompt eligible userId="u1" />);
    saveId({ answerCount: 3, firstSighting: false });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("is never offered to an ineligible spotter (guest, unverified, under 13 or age unknown)", () => {
    render(<NewClipsAlertPrompt eligible={false} userId="u1" />);
    saveId({ answerCount: 9, firstSighting: true });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks once per account on a device, even after a reload", () => {
    const { unmount } = render(<NewClipsAlertPrompt eligible userId="u1" />);
    saveId({ answerCount: 5, firstSighting: false });
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    unmount();

    expect(localStorage.getItem(promptStorageKey("u1"))).not.toBeNull();
    render(<NewClipsAlertPrompt eligible userId="u1" />);
    saveId({ answerCount: 6, firstSighting: true });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("waits rather than stacking on another open dialog", () => {
    const other = document.createElement("div");
    other.setAttribute("aria-modal", "true");
    document.body.appendChild(other);
    render(<NewClipsAlertPrompt eligible userId="u1" />);
    saveId({ answerCount: 5, firstSighting: false });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(promptStorageKey("u1"))).toBeNull();

    other.remove();
    saveId({ answerCount: 6, firstSighting: false });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

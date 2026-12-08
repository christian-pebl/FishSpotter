import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({
  current: { data: { user: { id: "u1", isGuest: false, ageBand: "18_plus" } }, status: "authenticated" } as {
    data: { user: { id: string; isGuest: boolean; ageBand?: string } } | null;
    status: string;
  },
}));
vi.mock("next-auth/react", () => ({ useSession: () => session.current }));

import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PrizeWonNotice, PRIZE_PING_SEEN_KEY } from "./PrizeWonNotice";
import { GUEST_PRIZE_DISMISS_KEY } from "@/lib/guest";
import { emitPebbles } from "@/lib/pebble-bus";
import { AGE_DECLARED_EVENT } from "@/lib/age-events";
import type { PrizePing } from "@/lib/prize-ping";

const READY: PrizePing = {
  show: true,
  contact: "you",
  steps: [
    { id: "age", met: true, label: "Age given" },
    { id: "account", met: false, label: "Confirm your email address" },
  ],
};

function mockFetch(body: PrizePing) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("PrizeWonNotice", () => {
  beforeEach(() => {
    sessionStorage.clear();
    session.current = { data: { user: { id: "u1", isGuest: false, ageBand: "18_plus" } }, status: "authenticated" };
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("congratulates a spotter over the target and lists what the prize needs", async () => {
    mockFetch(READY);
    render(<PrizeWonNotice />);

    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/Congratulations, you've won a prize/)).toBeTruthy();
    expect(screen.getByText("Age given")).toBeTruthy();
    expect(screen.getByText("Confirm your email address")).toBeTruthy();
    expect(screen.getByText(/we'll email you to ask for a postal address/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Claim my prize" }).getAttribute("href")).toBe("/pebbles");
    expect(sessionStorage.getItem(PRIZE_PING_SEEN_KEY)).toBe("1");
  });

  it("asks for the message with a POST, since handing it over marks it delivered", async () => {
    const fetchFn = mockFetch(READY);
    render(<PrizeWonNotice />);
    await screen.findByRole("dialog");
    expect(fetchFn.mock.calls[0]).toEqual(["/api/me/prize", { method: "POST", cache: "no-store" }]);
  });

  it("tells a spotter with nothing left to do that we will email them, with no claim link", async () => {
    mockFetch({ ...READY, steps: READY.steps.map((s) => ({ ...s, met: true })) });
    render(<PrizeWonNotice />);
    expect(await screen.findByText(/You've given us everything we need/)).toBeTruthy();
    expect(screen.getByText(/Next, we'll email you to ask for a postal address/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Claim my prize" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("tells an under-18 that we will write to their parent or carer", async () => {
    mockFetch({ ...READY, contact: "parent" });
    render(<PrizeWonNotice />);
    expect(await screen.findByText(/email your parent or carer/)).toBeTruthy();
  });

  it("shows nothing when there is no prize to claim", async () => {
    const fetchFn = mockFetch({ show: false, steps: [], contact: "you" });
    render(<PrizeWonNotice />);
    await waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sessionStorage.getItem(PRIZE_PING_SEEN_KEY)).toBeNull();
  });

  it("closes, and does not ask again in the same tab", async () => {
    const fetchFn = mockFetch(READY);
    const { unmount } = render(<PrizeWonNotice />);
    await userEvent.click(await screen.findByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    unmount();

    render(<PrizeWonNotice />);
    await act(async () => {});
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("stays quiet for a guest already shown the guest prize prompt this tab, and marks it for a new guest", async () => {
    session.current = { data: { user: { id: "g1", isGuest: true, ageBand: "13_17" } }, status: "authenticated" };
    sessionStorage.setItem(GUEST_PRIZE_DISMISS_KEY, "1");
    const fetchFn = mockFetch(READY);
    const { unmount } = render(<PrizeWonNotice />);
    await act(async () => {});
    expect(fetchFn).not.toHaveBeenCalled();
    unmount();

    sessionStorage.clear();
    render(<PrizeWonNotice />);
    await screen.findByRole("dialog");
    expect(sessionStorage.getItem(GUEST_PRIZE_DISMISS_KEY)).toBe("1");
  });

  it("does not ask a signed-out visitor", async () => {
    session.current = { data: null, status: "unauthenticated" };
    const fetchFn = mockFetch(READY);
    render(<PrizeWonNotice />);
    await act(async () => {});
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("waits for the age question, then opens once the age is saved", async () => {
    session.current = { data: { user: { id: "u1", isGuest: false, ageBand: "unknown" } }, status: "authenticated" };
    const fetchFn = mockFetch(READY);
    const { rerender } = render(<PrizeWonNotice />);
    await act(async () => {});
    expect(fetchFn).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();

    // AgeCheck saves the band and refreshes the session.
    session.current = { data: { user: { id: "u1", isGuest: false, ageBand: "18_plus" } }, status: "authenticated" };
    rerender(<PrizeWonNotice />);
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("holds back after an under-13 answer, while the age question shows its own follow-up", async () => {
    session.current = { data: { user: { id: "u1", isGuest: false, ageBand: "unknown" } }, status: "authenticated" };
    const fetchFn = mockFetch({ ...READY, contact: "parent" });
    const { rerender, unmount } = render(<PrizeWonNotice />);
    await act(async () => {});

    act(() => {
      window.dispatchEvent(
        new CustomEvent(AGE_DECLARED_EVENT, { detail: { ageBand: "under_13", removedEmail: true, newNickname: null } }),
      );
    });
    session.current = { data: { user: { id: "u1", isGuest: false, ageBand: "under_13" } }, status: "authenticated" };
    rerender(<PrizeWonNotice />);
    await act(async () => {});
    expect(fetchFn).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();

    // The next feed page asks as usual.
    unmount();
    render(<PrizeWonNotice />);
    expect(await screen.findByText(/email your parent or carer/)).toBeTruthy();
  });

  it("opens at the moment an answer takes a signed-up spotter over the target", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ show: false, steps: [], contact: "you" })))
      .mockResolvedValueOnce(new Response(JSON.stringify(READY)));
    vi.stubGlobal("fetch", fetchFn);
    render(<PrizeWonNotice />);
    await waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));

    // An answer that stays under the target asks nothing.
    act(() => emitPebbles({ earned: 20, total: 1990 }));
    expect(fetchFn).toHaveBeenCalledTimes(1);

    act(() => emitPebbles({ earned: 25, total: 2015 }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});

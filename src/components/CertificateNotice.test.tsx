import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({
  current: { data: { user: { id: "u7", ageBand: "18_plus" } }, status: "authenticated" } as {
    data: { user: { id: string; ageBand?: string } } | null;
    status: string;
  },
}));
vi.mock("next-auth/react", () => ({ useSession: () => session.current }));

import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CertificateNotice, CERTIFICATE_PING_SEEN_KEY, CERTIFICATE_SETTLE_MS } from "./CertificateNotice";
import type { CertificatePing } from "@/lib/certificate-ping";

const HOLDER: CertificatePing = {
  show: true,
  number: 7,
  scientificName: "Aurelia aurita",
  commonName: "Moon Jellyfish",
  profileUrl: "/u/u7",
};

function mockFetch(body: CertificatePing) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

async function settle() {
  await act(async () => {
    vi.advanceTimersByTime(CERTIFICATE_SETTLE_MS + 10);
  });
}

describe("CertificateNotice", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    sessionStorage.clear();
    session.current = { data: { user: { id: "u7", ageBand: "18_plus" } }, status: "authenticated" };
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("tells a holder their number and species, and links to their certificate", async () => {
    mockFetch(HOLDER);
    render(<CertificateNotice />);
    await settle();

    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByText("You're a certified fish spotter")).toBeTruthy();
    expect(screen.getByText("Certificate No. 007")).toBeTruthy();
    expect(screen.getByText(/yours is the Moon Jellyfish/)).toBeTruthy();
    expect(screen.getByRole("img", { name: /certificate number 7, Moon Jellyfish/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "See my certificate" }).getAttribute("href")).toBe("/u/u7");
    expect(sessionStorage.getItem(CERTIFICATE_PING_SEEN_KEY)).toBe("1");

    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks with a POST, since handing it over marks it delivered", async () => {
    const fetchFn = mockFetch(HOLDER);
    render(<CertificateNotice />);
    await settle();
    await screen.findByRole("dialog");
    expect(fetchFn.mock.calls[0]).toEqual(["/api/me/certificate", { method: "POST", cache: "no-store" }]);
  });

  it("waits its turn instead of asking while another message is open", async () => {
    const fetchFn = mockFetch(HOLDER);
    const other = document.createElement("div");
    other.setAttribute("role", "dialog");
    other.setAttribute("aria-modal", "true");
    document.body.appendChild(other);

    render(<CertificateNotice />);
    await settle();
    expect(fetchFn).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(CERTIFICATE_PING_SEEN_KEY)).toBeNull();
  });

  it("does not ask again in a tab that has already shown it", async () => {
    sessionStorage.setItem(CERTIFICATE_PING_SEEN_KEY, "1");
    const fetchFn = mockFetch(HOLDER);
    render(<CertificateNotice />);
    await settle();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("waits for the age question, and never asks for a signed-out visitor", async () => {
    const fetchFn = mockFetch(HOLDER);
    session.current = { data: { user: { id: "u7" } }, status: "authenticated" };
    const { unmount } = render(<CertificateNotice />);
    await settle();
    unmount();
    session.current = { data: null, status: "unauthenticated" };
    render(<CertificateNotice />);
    await settle();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("shows nothing to a spotter with no message", async () => {
    mockFetch({ show: false });
    render(<CertificateNotice />);
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sessionStorage.getItem(CERTIFICATE_PING_SEEN_KEY)).toBeNull();
  });
});

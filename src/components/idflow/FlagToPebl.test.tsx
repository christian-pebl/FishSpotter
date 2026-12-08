import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FlagToPebl } from "./FlagToPebl";
import { CommentBox } from "./CommentBox";
import { FLAG_LABELS } from "@/lib/clip-flags";

vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

function stubFetch(status = 201, body: unknown = { ok: true }) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("FlagToPebl", () => {
  it("is a set of reasons with no text box", () => {
    render(<FlagToPebl snippetId="s1" />);
    for (const label of Object.values(FLAG_LABELS)) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText(/doesn't include your name/)).toBeInTheDocument();
  });

  it("sends the clip and the reason only, then marks it sent", async () => {
    const fetchMock = stubFetch();
    render(<FlagToPebl snippetId="s1" />);
    fireEvent.click(screen.getByRole("button", { name: FLAG_LABELS["wrong-track"] }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Sent to PEBL"),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/clip-flags");
    expect(JSON.parse(init.body as string)).toEqual({ snippetId: "s1", reason: "wrong-track" });
    const chip = screen.getByRole("button", { name: FLAG_LABELS["wrong-track"] });
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(chip).toBeDisabled();
    // A second tap on the same reason sends nothing more.
    fireEvent.click(chip);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("says what went wrong and leaves the reason unsent", async () => {
    stubFetch(403, { error: "Make your own call on this clip first." });
    render(<FlagToPebl snippetId="s1" />);
    fireEvent.click(screen.getByRole("button", { name: FLAG_LABELS.unclear }));
    await waitFor(() =>
      expect(screen.getByText("Make your own call on this clip first.")).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: FLAG_LABELS.unclear })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
});

describe("CommentBox offers the private flag where comments are closed", () => {
  const flagHeading = () => screen.queryByText("Tell PEBL privately");

  it("to an under-13", () => {
    render(<CommentBox snippetId="s1" isGuest ageBand="under_13" />);
    expect(screen.getByText(/aged 13 and over/)).toBeInTheDocument();
    expect(flagHeading()).toBeInTheDocument();
  });

  it("to someone not yet asked their age", () => {
    render(<CommentBox snippetId="s1" isGuest={false} ageBand="unknown" />);
    expect(screen.getByRole("button", { name: "Tell us your age" })).toBeInTheDocument();
    expect(flagHeading()).toBeInTheDocument();
  });

  it("to a guest", () => {
    render(<CommentBox snippetId="s1" isGuest ageBand="18_plus" />);
    expect(screen.getByRole("link", { name: /sign up free/i })).toBeInTheDocument();
    expect(flagHeading()).toBeInTheDocument();
  });

  it("not to someone who can comment", () => {
    render(<CommentBox snippetId="s1" isGuest={false} ageBand="18_plus" />);
    expect(screen.getByRole("textbox")).toBeInTheDocument();
    expect(flagHeading()).not.toBeInTheDocument();
  });

  it("not under a reply", () => {
    render(<CommentBox snippetId="s1" parentId="c1" isGuest ageBand="under_13" />);
    expect(flagHeading()).not.toBeInTheDocument();
  });
});

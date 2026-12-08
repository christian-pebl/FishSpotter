"use client";

/**
 * "Tell PEBL privately": one tap per reason, for a spotter who cannot comment
 * (src/lib/clip-flags.ts). Shown in place of the composer's blocked state, so a
 * guest, an under-13 or someone not yet asked their age can still say the
 * animal is not in the list or the trail is on the wrong animal.
 *
 * No text box, by design: the reason is the whole message, and the server
 * stores it without the sender.
 */

import { useState } from "react";
import { FLAG_LABELS, FLAG_REASONS, type FlagReason } from "@/lib/clip-flags";

export function FlagToPebl({ snippetId }: { snippetId: string }) {
  const [sent, setSent] = useState<ReadonlySet<FlagReason>>(new Set());
  const [busy, setBusy] = useState<FlagReason | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(reason: FlagReason) {
    if (busy || sent.has(reason)) return;
    setBusy(reason);
    setError(null);
    try {
      const res = await fetch("/api/clip-flags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snippetId, reason }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Couldn't send that. Try again in a moment.");
        return;
      }
      setSent((prev) => new Set(prev).add(reason));
    } catch {
      setError("Couldn't reach the server. Check your connection.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-modal border border-white/10 bg-white/[0.06] p-3">
      <p className="text-xs font-semibold text-white/85">Tell PEBL privately</p>
      <p className="mt-0.5 text-[11px] leading-snug text-white/60">
        Only the PEBL team sees this, and it doesn&apos;t include your name.
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {FLAG_REASONS.map((reason) => {
          const done = sent.has(reason);
          return (
            <button
              key={reason}
              type="button"
              onClick={() => send(reason)}
              disabled={done || busy !== null}
              aria-pressed={done}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[11px] transition-colors disabled:cursor-default ${
                done
                  ? "bg-teal-500 font-semibold text-navy-900"
                  : "bg-white/15 text-white/85 hover:bg-white/25 disabled:opacity-60"
              }`}
            >
              {done && (
                <svg viewBox="0 0 14 14" className="h-3.5 w-3.5 shrink-0" fill="none" aria-hidden="true">
                  <path
                    d="M2.5 7.5l3 3L11.5 4"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              {FLAG_LABELS[reason]}
            </button>
          );
        })}
      </div>
      <p role="status" className="mt-1.5 min-h-[1rem] text-[11px] text-white/70">
        {sent.size > 0 ? "Sent to PEBL. Thank you." : ""}
      </p>
      {error && <p className="text-[11px] text-incorrect">{error}</p>}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useModalFocus } from "@/lib/useModalFocus";
import { isAgeKnown } from "@/lib/age";
import { formatCertificateNumber } from "@/lib/certificate-art";
import type { CertificatePing } from "@/lib/certificate-ping";
import { MarinePattern } from "@/components/MarinePattern";
import { CertificateSeal } from "@/components/profile/CertificateSeal";

/**
 * "You're a certified fish spotter": shown on the feed to a certificate holder
 * who has not been told yet (src/lib/certificate-ping-server.ts). Each holder
 * gets it once, ever: POST /api/me/certificate stamps it as delivered.
 *
 * It never stacks on another message. It waits for the age question like
 * PrizeWonNotice does, then gives the arrival messages a moment to open, and
 * if any dialog is up it does not ask at all, so the stamp is not spent and
 * the message comes on a later page instead.
 */

export const CERTIFICATE_PING_SEEN_KEY = "fishspotter:certificatePingSeen";
/** How long after arrival to wait before asking, so other messages go first. */
export const CERTIFICATE_SETTLE_MS = 1500;

function seen(): boolean {
  try {
    return sessionStorage.getItem(CERTIFICATE_PING_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    sessionStorage.setItem(CERTIFICATE_PING_SEEN_KEY, "1");
  } catch {
    /* ignore */
  }
}

const PRIMARY =
  "pebl-button-primary inline-flex min-h-[44px] w-full items-center justify-center rounded-full px-6 py-3 text-sm font-semibold shadow-glow transition-shadow hover:shadow-glow-strong";

type Shown = Extract<CertificatePing, { show: true }>;

export function CertificateNotice() {
  const { data: session, status } = useSession();
  const user = session?.user as { ageBand?: string } | undefined;
  const ageKnown = isAgeKnown(user?.ageBand);
  const [ping, setPing] = useState<Shown | null>(null);
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (status !== "authenticated" || !ageKnown || seen()) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled || document.querySelector('[aria-modal="true"]')) return;
      try {
        const res = await fetch("/api/me/certificate", { method: "POST", cache: "no-store" });
        if (!res.ok) return;
        const body = (await res.json()) as CertificatePing;
        if (cancelled || !body.show) return;
        markSeen();
        setPing(body);
        setOpen(true);
      } catch {
        /* a failed check just means no message this time */
      }
    }, CERTIFICATE_SETTLE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [status, ageKnown]);

  const close = useCallback(() => setOpen(false), []);
  useModalFocus(open, dialogRef, close);

  if (!open || !ping) return null;
  const no = formatCertificateNumber(ping.number);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy-900/60 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="certificate-won-title"
    >
      <div ref={dialogRef} className="pebl-surface w-full max-w-sm overflow-hidden rounded-card shadow-panel">
        <div className="relative overflow-hidden bg-teal-500 px-6 pb-4 pt-6">
          <MarinePattern className="text-teal-600/30" />
          <CertificateSeal
            number={ping.number}
            scientificName={ping.scientificName}
            commonName={ping.commonName}
            idPrefix="certificate-notice"
            className="relative mx-auto w-52 max-w-full"
          />
        </div>
        <div className="p-6">
          <p className="pebl-eyebrow text-xs">Certificate No. {no}</p>
          <h2 id="certificate-won-title" className="mt-1 font-brand-heading text-2xl font-bold text-navy-900">
            You&apos;re a certified fish spotter
          </h2>
          <p className="mt-1.5 text-sm text-navy-900/70">
            The community keeps arriving at the animals you name. Every certificate carries its own
            species, and yours is the {ping.commonName}.
          </p>
          <Link href={ping.profileUrl} onClick={close} className={`${PRIMARY} mt-4`}>
            See my certificate
          </Link>
          <button
            type="button"
            onClick={close}
            className="mt-2 min-h-[44px] w-full text-xs text-navy-900/60 underline underline-offset-2 hover:text-navy-900"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

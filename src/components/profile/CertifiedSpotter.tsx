import type { CertifiedStatus } from "@/lib/certified-spotter";
import { formatCertificateNumber } from "@/lib/certificates";

/**
 * The certified fish spotter badge on a profile (src/lib/certified-spotter.ts).
 *
 * `CertifiedBadge` is the pill beside the spotter's name, shown to anyone who
 * can see the profile once the badge is held. `CertifiedProgress` is the
 * checklist toward it, shown only to the spotter themselves (and staff), since
 * it carries their agreement rate.
 *
 * A spotter who holds a numbered certificate (src/lib/certificates.ts) keeps
 * the pill even if their live agreement later dips: the certificate is theirs.
 */

function SealIcon({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="9" r="6" />
      <path d="M9.5 9l1.8 1.8 3.4-3.5" />
      <path d="M8.6 14l-1.4 7 4.8-2.4 4.8 2.4-1.4-7" />
    </svg>
  );
}

export function CertifiedBadge({
  status,
  certificateNumber = null,
}: {
  status: CertifiedStatus;
  certificateNumber?: number | null;
}) {
  if (!status.certified && certificateNumber === null) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-600 px-3 py-1 text-xs font-semibold text-white">
      <SealIcon className="h-4 w-4 shrink-0" />
      Certified fish spotter
      {certificateNumber !== null && (
        <span className="font-normal text-white/80">No. {formatCertificateNumber(certificateNumber)}</span>
      )}
    </span>
  );
}

export function CertifiedProgress({
  status,
  certificateNumber = null,
}: {
  status: CertifiedStatus;
  certificateNumber?: number | null;
}) {
  const summary =
    certificateNumber !== null
      ? `You hold certificate No. ${formatCertificateNumber(certificateNumber)}. It is yours to keep.`
      : status.certified
        ? "You have met the bar. Your numbered certificate arrives with the next daily update."
        : "A badge for spotters whose calls the community keeps arriving at on its own.";
  return (
    <section className="pebl-surface rounded-card p-6" aria-labelledby="certified-heading">
      <div className="flex items-center gap-2">
        <SealIcon className="h-5 w-5 shrink-0 text-teal-600" />
        <h2 id="certified-heading" className="pebl-eyebrow">
          Certified fish spotter
        </h2>
      </div>
      <p className="mt-2 text-sm leading-6 text-navy-900/70">
        {summary}
      </p>
      <ul className="mt-4 space-y-2">
        {status.steps.map((step) => (
          <li
            key={step.id}
            className="flex min-h-[44px] items-center gap-3 rounded-card border border-navy-900/12 px-3 py-2"
          >
            <svg
              viewBox="0 0 24 24"
              className={`h-5 w-5 shrink-0 ${step.met ? "text-teal-600" : "text-navy-900/30"}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              {step.met && <path d="M8 12.5l2.5 2.5L16 9.5" />}
            </svg>
            <span className="flex-1 text-sm text-navy-900">
              {step.label}
              <span className="sr-only">{step.met ? ", done" : ", not yet"}</span>
            </span>
            <span className="text-xs font-medium tabular-nums text-navy-900/60">
              {step.progress}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-5 text-navy-900/55">
        A clip counts here only if the community would have settled it without
        your answer, so the badge measures others agreeing with you, not you
        agreeing with yourself.
      </p>
    </section>
  );
}

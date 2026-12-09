import Link from "next/link";
import { FLAG_LABELS, type FlagGroup } from "@/lib/clip-flags";
import { settleFlags } from "./actions";

/**
 * Private flags from spotters who cannot comment (src/lib/clip-flags.ts),
 * grouped by clip and reason. There is no sender and no text to show: the
 * clip and the reason are the whole report.
 */

export type FlagInboxGroup = FlagGroup & {
  snippetLabel: string;
  snippetSite: string;
  thumbnailUrl: string;
};

/** Where each reason is fixed, matching the comment reasons' routing. */
const ROUTE_HINT: Record<FlagGroup["reason"], string> = {
  "not-listed": "Catalogue onboarding",
  unclear: "Exclude the clip or re-score its difficulty",
  "wrong-track": "Track editor",
  "life-stage": "Life-stage photos",
};

export function FlagInbox({
  groups,
  counts,
}: {
  groups: FlagInboxGroup[];
  counts: { new: number; resolved: number; dismissed: number };
}) {
  return (
    <section aria-labelledby="flags-heading" className="rounded-card border border-navy-200/60 bg-white">
      <div className="border-b border-navy-200/60 p-3">
        <h2 id="flags-heading" className="font-brand text-h3 text-navy-900">
          Private flags
        </h2>
        <p className="pt-1 text-[12px] text-navy-600">
          From spotters who cannot comment (guests, under-13s, and accounts not yet asked their
          age). A fixed reason only: no text, and nothing about who sent it.
        </p>
        <p className="pt-1 text-[12px] text-navy-500">
          {counts.new} open · {counts.resolved} resolved · {counts.dismissed} dismissed
        </p>
      </div>
      {groups.length === 0 ? (
        <p className="p-3 text-sm text-navy-500">No open flags.</p>
      ) : (
        <ul className="divide-y divide-navy-200/60">
          {groups.map((g) => (
            <li key={`${g.snippetId}:${g.reason}`} className="flex flex-wrap items-center gap-3 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- remote storage URL */}
              <img
                src={g.thumbnailUrl}
                alt=""
                loading="lazy"
                className="h-14 w-14 shrink-0 rounded-modal object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-medium text-teal-800">
                    {FLAG_LABELS[g.reason]}
                  </span>
                  <span className="text-sm font-semibold text-navy-900">
                    {g.count} {g.count === 1 ? "flag" : "flags"}
                  </span>
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-navy-500">
                  <Link
                    href={`/admin/snippets/${g.snippetId}`}
                    title={g.snippetLabel}
                    className="inline-block max-w-[14rem] truncate align-bottom hover:underline"
                  >
                    {g.snippetLabel}
                  </Link>
                  <span>·</span>
                  <span>{g.snippetSite}</span>
                  <span>·</span>
                  <span>latest {g.latest.toLocaleString("en-GB")}</span>
                </p>
                <p className="mt-0.5 text-[11px] text-navy-500">Fix with: {ROUTE_HINT[g.reason]}</p>
              </div>
              <div className="flex gap-2">
                <form action={settleFlags.bind(null, g.snippetId, g.reason, "resolved")}>
                  <button
                    type="submit"
                    className="inline-flex h-11 items-center rounded-full bg-teal-600 px-4 text-sm font-medium text-white hover:bg-teal-700"
                  >
                    Resolved
                  </button>
                </form>
                <form action={settleFlags.bind(null, g.snippetId, g.reason, "dismissed")}>
                  <button
                    type="submit"
                    className="inline-flex h-11 items-center rounded-full bg-navy-100 px-4 text-sm font-medium text-navy-700 hover:bg-navy-200"
                  >
                    Dismiss
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

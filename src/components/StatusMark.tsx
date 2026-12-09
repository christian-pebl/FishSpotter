/** Done is a filled tick, not done an empty ring: the shape carries it, not the colour. */
export function StatusMark({ met }: { met: boolean }) {
  return met ? (
    <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-teal-600" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="7" fill="currentColor" />
      <path d="M4.8 8.3l2.1 2.1 4.3-4.6" stroke="white" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-navy-900/40" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6.3" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

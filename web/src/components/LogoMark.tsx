/**
 * "Handoff" mark: one path enters and forks — a solid line continues straight
 * through (the AI closes the deal on its own), a dashed line breaks away to a
 * dot (paused, handed to the manager). It encodes the product's core mechanic
 * rather than standing in as a generic monogram.
 *
 * Colours are CSS custom properties, not hex, so the mark stays correct if the
 * theme's accent/warning values ever change.
 */
export function LogoMark({ className = 'size-6' }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 24 24">
      <circle cx="4" cy="19" fill="var(--accent)" r="1.6" />
      <path
        d="M4 19 C4 15 7 13 10 12"
        stroke="var(--accent)"
        strokeLinecap="round"
        strokeWidth="2"
      />
      <path
        d="M10 12 C13 11 16 8 19 5"
        stroke="var(--accent)"
        strokeLinecap="round"
        strokeWidth="2"
      />
      <path
        d="M10 12 C12.4 13.4 14.4 14.5 16.2 15.5"
        stroke="var(--warning)"
        strokeDasharray="0.1 2.3"
        strokeLinecap="round"
        strokeWidth="2"
      />
      <circle cx="17.2" cy="16.1" fill="var(--warning)" r="1.8" />
    </svg>
  )
}

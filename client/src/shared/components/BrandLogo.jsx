export default function BrandLogo({ compact = false }) {
  return (
    <span className="brand" aria-label="Krikbuzz Live">
      <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true" focusable="false">
        <circle cx="20" cy="20" r="19" fill="var(--brand-mark-bg, var(--color-primary))" />
        <path
          d="M7.5 13.5c9 2.6 16.5 6.4 24.5 12.5M12.5 8.5c7.4 2.8 13.6 5.9 19.5 10.5M8.5 24.5c6.4-1.8 12.3-1.9 18.5-.4"
          fill="none"
          stroke="var(--brand-mark-line, var(--color-soft))"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <circle cx="24.5" cy="21" r="4.6" fill="var(--color-attention)" />
      </svg>
      {!compact && (
        <span className="brand__text">
          <span className="brand__name">Krikbuzz</span>
          <span className="brand__sub">Live</span>
        </span>
      )}
    </span>
  );
}

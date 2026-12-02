/*
  The TwoFold mark: one square sheet folded along its diagonal. Two halves of one page, with a crease between them:
  two people, one shared life. The wordmark sets "two" upright and "fold" in italic, two voices in one word.
*/

export function Mark({ size = 28, className = "", ink = "currentColor", fold = "var(--color-fern)" }: { size?: number; className?: string; ink?: string; fold?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M4 4h24L4 28z" fill={ink} />
      <path d="M28 7.6V28H7.6z" fill={fold} />
    </svg>
  );
}

export function Wordmark({ className = "", size = 22 }: { className?: string; size?: number }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} aria-label="TwoFold">
      <Mark size={Math.round(size * 0.95)} />
      <span className="display font-medium" style={{ fontSize: size, letterSpacing: "-0.02em" }} aria-hidden="true">
        two<span className="italic text-fern">fold</span>
      </span>
    </span>
  );
}

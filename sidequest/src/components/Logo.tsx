/*
  The Sidequest mark: a stitched patch with a straight road that peels off to the side and ends at a star.
  The main road is the plan you had. The side road is the good part.
*/
export function Mark({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="31" fill="#ff5a2c" stroke="#14342b" strokeWidth="2" />
      <circle cx="32" cy="32" r="26" fill="none" stroke="#fffaf2" strokeWidth="1.6" strokeDasharray="3.2 3" opacity="0.9" />
      <path d="M32 52V14" stroke="#fffaf2" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M32 40c0-8 4-12 13-14" stroke="#ffb627" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <path d="M47.5 19.5l1.6 3.4 3.7.5-2.7 2.6.7 3.7-3.3-1.8-3.3 1.8.7-3.7-2.7-2.6 3.7-.5z" fill="#ffb627" stroke="#14342b" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Mark size={30} />
      <span className="font-display text-[22px] leading-none text-pine">sidequest</span>
    </span>
  );
}

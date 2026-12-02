import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

/** App icon: the Sidequest patch (the road that peels off to a star). */
export function MarkImage({ px }: { px: number }) {
  return (
    <div style={{ width: px, height: px, display: "flex", background: "#f7efe3" }}>
      <svg width={px} height={px} viewBox="0 0 64 64">
        <rect width="64" height="64" fill="#ff5a2c" />
        <circle cx="32" cy="32" r="25" fill="none" stroke="#fffaf2" strokeWidth="1.6" strokeDasharray="3.2 3" />
        <path d="M32 52V14" stroke="#fffaf2" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M32 40c0-8 4-12 13-14" stroke="#ffb627" strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <path d="M47.5 19.5l1.6 3.4 3.7.5-2.7 2.6.7 3.7-3.3-1.8-3.3 1.8.7-3.7-2.7-2.6 3.7-.5z" fill="#ffb627" stroke="#14342b" strokeWidth="1.2" />
      </svg>
    </div>
  );
}

export default function Icon() {
  return new ImageResponse(<MarkImage px={512} />, size);
}

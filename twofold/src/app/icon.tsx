import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

/** App icon: the folded sheet (ink and fern halves) on linen. Safe inside a maskable circle. */
export function FoldIcon({ px }: { px: number }) {
  return (
    <div style={{ width: px, height: px, display: "flex", background: "#f7f3ec" }}>
      <svg width={px} height={px} viewBox="0 0 64 64">
        <rect width="64" height="64" fill="#f7f3ec" />
        <path d="M17 17h30L17 47z" fill="#23241f" />
        <path d="M47 21.4V47H21.4z" fill="#2f5240" />
      </svg>
    </div>
  );
}

export default function Icon() {
  return new ImageResponse(<FoldIcon px={512} />, size);
}

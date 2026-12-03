/*
  TwoFold's own small icon set: drawn here, one stroke weight, rounded ends. Used sparingly — labels carry meaning,
  icons only help the eye.
*/

const PATHS: Record<string, React.ReactNode> = {
  // Navigation
  home: (
    <>
      <path d="M4 10.5 12 4l8 6.5V20H4z" />
      <path d="M12 4v16" strokeOpacity=".45" />
    </>
  ),
  brain: (
    <>
      <path d="M5 5h14v14H5z" strokeOpacity=".45" />
      <path d="M5 5l14 14" />
      <path d="M9 15h-4M15 9h4" />
    </>
  ),
  house: (
    <>
      <path d="M3.5 11 12 4.5l8.5 6.5" />
      <path d="M6 9.5V20h12V9.5" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
  time: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
      <path d="M4 10h16M9 3.5v4M15 3.5v4" />
      <path d="M12 13v3l2 1.2" />
    </>
  ),
  kids: (
    <>
      <circle cx="9" cy="6.5" r="2.4" />
      <path d="M4.8 20v-4.6a4.2 4.2 0 0 1 8.4 0V20" />
      <circle cx="16.8" cy="10" r="1.9" strokeOpacity=".55" />
      <path d="M14.6 20v-2.9a2.6 2.6 0 0 1 5 0V20" strokeOpacity=".55" />
    </>
  ),
  us: (
    <>
      <path d="M9.5 6.5a5.5 5.5 0 1 0 0 11" />
      <path d="M14.5 17.5a5.5 5.5 0 1 0 0-11" />
      <path d="M12 8.3v7.4" strokeOpacity=".45" />
    </>
  ),
  // Redesign: tabs and quick actions
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v1.8M12 19.2V21M3 12h1.8M19.2 12H21M5.6 5.6l1.3 1.3M17.1 17.1l1.3 1.3M5.6 18.4l1.3-1.3M17.1 6.9l1.3-1.3" />
    </>
  ),
  heart: <path d="M12 19.5s-7.5-4.4-7.5-10a4.2 4.2 0 0 1 7.5-2.6 4.2 4.2 0 0 1 7.5 2.6c0 5.6-7.5 10-7.5 10z" />,
  checklist: (
    <>
      <path d="M4.5 7.2 6 8.7l2.7-2.9M4.5 13.2 6 14.7l2.7-2.9" />
      <path d="M11.5 7.5h8M11.5 13.5h8M5 18.5h14.5" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3.5" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" />
    </>
  ),
  chat: <path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-8l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z" />,
  fold: (
    <>
      <path d="M5 5h14v14H5z" />
      <path d="M5 5l14 14" />
    </>
  ),
  // Shopping aisles
  leaf: (
    <>
      <path d="M5 19c0-8 5-13.5 14-14-.5 9-6 14-14 14z" />
      <path d="M5 19 13 11" />
    </>
  ),
  bread: (
    <>
      <path d="M6 11.5A3.5 3.5 0 0 1 7.5 5h9a3.5 3.5 0 0 1 1.5 6.5V19H6z" />
      <path d="M10 9.5v2M14 9.5v2" strokeOpacity=".5" />
    </>
  ),
  milk: (
    <>
      <path d="M8.5 3.5h7M9 3.5v3L7 9.5V20.5h10V9.5l-2-3v-3" />
      <path d="M7 13h10" strokeOpacity=".5" />
    </>
  ),
  fish: (
    <>
      <path d="M3.5 12c3-4.5 9-5.5 13.5-1.5L20.5 7v10L17 13.5C12.5 17.5 6.5 16.5 3.5 12z" />
      <circle cx="8" cy="11.3" r=".6" fill="currentColor" />
    </>
  ),
  jar: (
    <>
      <path d="M8 3.5h8v3H8z" />
      <path d="M7 6.5h10a1 1 0 0 1 1 1V19a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V7.5a1 1 0 0 1 1-1z" />
      <path d="M6 11h12" strokeOpacity=".5" />
    </>
  ),
  snow: <path d="M12 3.5v17M4.6 7.8l14.8 8.4M4.6 16.2l14.8-8.4M9.5 4.8 12 6.5l2.5-1.7M9.5 19.2 12 17.5l2.5 1.7" />,
  cup: (
    <>
      <path d="M5 8h11v6.5a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 14.5z" />
      <path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2M11.5 3.5v2" />
    </>
  ),
  baby: (
    <>
      <circle cx="12" cy="13" r="6.5" />
      <path d="M9.5 12h.01M14.5 12h.01M10 15.5c1.2.9 2.8.9 4 0M12 6.5c0-1.5 1-2.5 2.5-2.5" />
    </>
  ),
  spray: (
    <>
      <path d="M8 8.5h6v12H8z" />
      <path d="M9 8.5V5.5h5l2 1.5M14 5.5h3M18.5 4v.01M18.5 7v.01M20 5.5v.01" />
    </>
  ),
  drop: <path d="M12 3.5s6 6.4 6 10.8a6 6 0 0 1-12 0C6 9.9 12 3.5 12 3.5z" />,
  paw: (
    <>
      <path d="M8 16.5c0-2.6 1.8-4.5 4-4.5s4 1.9 4 4.5c0 1.8-1.6 3-4 3s-4-1.2-4-3z" />
      <circle cx="6.5" cy="10.5" r="1.5" />
      <circle cx="9.5" cy="6.8" r="1.5" />
      <circle cx="14.5" cy="6.8" r="1.5" />
      <circle cx="17.5" cy="10.5" r="1.5" />
    </>
  ),
  tag: (
    <>
      <path d="M3.5 12.5V4.5h8l9 9-8 8z" />
      <circle cx="8" cy="9" r="1.4" />
    </>
  ),
  money: (
    <>
      <rect x="3.5" y="6.5" width="17" height="11" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6.5 9.5v.01M17.5 14.5v.01" />
    </>
  ),
  // Actions
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12.5 10 17.5 19 7" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  chevron: <path d="M9 6l6 6-6 6" />,
  back: <path d="M15 6l-6 6 6 6" />,
  down: <path d="M6 9l6 6 6-6" />,
  send: (
    <>
      <path d="M5 12h13" />
      <path d="M13 6l6 6-6 6" />
    </>
  ),
  undo: (
    <>
      <path d="M8 8H15a4.5 4.5 0 0 1 0 9H9" />
      <path d="M11 5 8 8l3 3" />
    </>
  ),
  edit: (
    <>
      <path d="M5 19l1-4L16 5l3 3L9 18z" />
      <path d="M14 7l3 3" />
    </>
  ),
  trash: (
    <>
      <path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6" />
    </>
  ),
  repeat: (
    <>
      <path d="M5 11V9.5A3.5 3.5 0 0 1 8.5 6H18" />
      <path d="M15.5 3.5 18 6l-2.5 2.5" />
      <path d="M19 13v1.5a3.5 3.5 0 0 1-3.5 3.5H6" />
      <path d="M8.5 20.5 6 18l2.5-2.5" />
    </>
  ),
  cart: (
    <>
      <path d="M3.5 5h2.2l2 10.5h10l1.8-7.5H7" />
      <circle cx="9.5" cy="19" r="1.2" />
      <circle cx="16.5" cy="19" r="1.2" />
    </>
  ),
  list: <path d="M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
      <path d="M4 10h16M9 3.5v4M15 3.5v4" />
    </>
  ),
  spark: <path d="M12 3.5c.6 4.2 2.3 5.9 6.5 6.5-4.2.6-5.9 2.3-6.5 6.5-.6-4.2-2.3-5.9-6.5-6.5 4.2-.6 5.9-2.3 6.5-6.5z" />,
  person: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
    </>
  ),
  link: (
    <>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </>
  ),
  mail: (
    <>
      <rect x="3.5" y="6" width="17" height="12.5" rx="2" />
      <path d="M4 7l8 6 8-6" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4 21 19.5H3z" />
      <path d="M12 10v4M12 17h.01" />
    </>
  ),
  history: (
    <>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
      <path d="M4 4.5v3.5h3.5" />
      <path d="M12 8v4l2.5 1.5" />
    </>
  ),
  cloud: <path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 11.1 3.5 3.5 0 0 0 7 18z" />,
  install: (
    <>
      <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" />
      <path d="M5 19.5h14" />
    </>
  ),
  share: (
    <>
      <path d="M12 15V4M8 7.5 12 3.5l4 4" />
      <path d="M6 11v8.5h12V11" />
    </>
  ),
  dot: <circle cx="12" cy="12" r="1.6" fill="currentColor" />,
  wrench: (
    <>
      <path d="M14.5 5.5a4 4 0 0 0 4.9 4.9L11 18.8a2 2 0 0 1-2.8-2.8l8.4-8.4" />
      <path d="M14.5 5.5 17 3l1 3 3 1-2.5 2.5" strokeOpacity=".45" />
    </>
  ),
  folder: (
    <>
      <path d="M3.5 7.5V18a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V9.5A1.5 1.5 0 0 0 19 8h-7l-2-2.5H5A1.5 1.5 0 0 0 3.5 7z" />
    </>
  ),
  note: (
    <>
      <path d="M6 3.5h8l4 4V20.5H6z" />
      <path d="M14 3.5v4h4" strokeOpacity=".45" />
      <path d="M9 12h6M9 15.5h6" />
    </>
  ),
  receipt: (
    <>
      <path d="M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5z" />
      <path d="M9 9h6M9 12.5h6" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z" />
      <circle cx="12" cy="10" r="2.2" />
    </>
  ),
  clip: <path d="M15.5 7.5 8.6 14.4a2 2 0 0 0 2.8 2.8l7.4-7.4a4 4 0 0 0-5.6-5.6l-7.6 7.6a6 6 0 0 0 8.5 8.5L20 14.5" />,
  photo: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="m20.5 16-5-5-8 8" />
    </>
  ),
  lockopen: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 6.8-1.2" />
    </>
  ),
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className = "", strokeWidth = 1.6, title }: { name: IconName; size?: number; className?: string; strokeWidth?: number; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
    >
      {title ? <title>{title}</title> : null}
      {PATHS[name]}
    </svg>
  );
}

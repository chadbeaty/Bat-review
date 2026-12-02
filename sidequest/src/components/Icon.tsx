/* Sidequest's own small icon set: 24px grid, 1.8 stroke, round caps. Drawn for this app (no stock icon pack). */

const PATHS: Record<string, string> = {
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v4.5l3 2",
  coin: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm2.6-11.8c-.5-.8-1.5-1.2-2.6-1.2-1.6 0-2.7.8-2.7 2s1 1.6 2.7 2 2.8.9 2.8 2.1-1.2 2-2.8 2c-1.2 0-2.3-.5-2.8-1.3M12 6.5v1.5m0 8v1.5",
  people: "M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11Zm-6 9c.4-3.3 2.8-5.5 6-5.5s5.6 2.2 6 5.5M16.5 10.5a2.6 2.6 0 1 0-.4-5.2M17.5 14.6c2 .5 3.3 2.3 3.5 4.9",
  pin: "M12 21s-6.5-6-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 15 12 21 12 21Zm0-8.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z",
  bookmark: "M6.5 3.5h11v17L12 16.6l-5.5 3.9v-17Z",
  bookmarkOn: "M6.5 3.5h11v17L12 16.6l-5.5 3.9v-17Z",
  share: "M12 15V3.5m0 0L7.8 7.7M12 3.5l4.2 4.2M5 12.5v6.2c0 1 .8 1.8 1.8 1.8h10.4c1 0 1.8-.8 1.8-1.8v-6.2",
  x: "M6 6l12 12M18 6 6 18",
  check: "M4.5 12.5 9.5 17.5 19.5 6.5",
  arrow: "M4 12h15m0 0-5.5-5.5M19 12l-5.5 5.5",
  back: "M20 12H5m0 0 5.5-5.5M5 12l5.5 5.5",
  dice: "M5.5 3.5h13a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2ZM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01",
  shuffle: "M3.5 7h3.2c2 0 3.2 1 4.3 2.7l2 3.6c1 1.7 2.3 2.7 4.3 2.7h3.2M17.5 13.5 20.5 16l-3 2.5M3.5 17h3.2c1.2 0 2.1-.4 2.9-1.1M14.1 8.1c.8-.7 1.7-1.1 2.9-1.1h3.5M17.5 4.5 20.5 7l-3 2.5",
  sun: "M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4",
  rain: "M7 15.5a4.5 4.5 0 1 1 .9-8.9A5.5 5.5 0 0 1 18.5 8a3.8 3.8 0 0 1-.5 7.5H7ZM8 18.5l-1 2M12 18.5l-1 2M16 18.5l-1 2",
  cloud: "M7 18a4.5 4.5 0 1 1 .9-8.9A5.5 5.5 0 0 1 18.5 10.5 3.8 3.8 0 0 1 18 18H7Z",
  snow: "M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 6l2.5-1.5M9.5 19.5 12 18l2.5 1.5",
  moon: "M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z",
  home: "M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.5A1.5 1.5 0 0 1 4 19v-8.5Z",
  jacket: "M9 3.5 12 6l3-2.5 4.5 2.5 1 6-3 1V21h-11v-8l-3-1 1-6L9 3.5ZM12 6v15",
  magnifier: "M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM15.5 15.5 21 21",
  family: "M8 8a2.7 2.7 0 1 0 0-5.4A2.7 2.7 0 0 0 8 8Zm8.5 3a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4ZM3 20.5c0-4.4 2.2-9.5 5-9.5s5 5.1 5 9.5M12.8 20.5c.3-3.4 1.7-6.5 3.7-6.5s3.4 3.1 3.7 6.5",
  calendar: "M4.5 6.5h15v13h-15v-13ZM4.5 10.5h15M8.5 3.5v4M15.5 3.5v4",
  sparkle: "M12 3c.6 3.9 2.1 5.4 6 6-3.9.6-5.4 2.1-6 6-.6-3.9-2.1-5.4-6-6 3.9-.6 5.4-2.1 6-6ZM18.5 15c.3 1.7.8 2.2 2.5 2.5-1.7.3-2.2.8-2.5 2.5-.3-1.7-.8-2.2-2.5-2.5 1.7-.3 2.2-.8 2.5-2.5Z",
  flag: "M5 21V4m0 0h11.5l-2 4 2 4H5",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  shield: "M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6L12 3Zm0 6v4m0 3h.01",
  sliders: "M4 7h9m4 0h3M4 17h3m4 0h9M15 4.5v5M9 14.5v5",
  play: "M7 4.5v15l12-7.5-12-7.5Z",
  bolt: "M13 2.5 5 13.5h6l-1 8 8-11h-6l1-8Z",
  leaf: "M5 19c0-8 5-14 15-14 0 10-6 15-14 15M5 19l7-7",
  route: "M6 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 8.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 15.5V12c0-2 1.5-3.5 3.5-3.5H16",
  lock: "M6.5 10.5h11v10h-11v-10ZM8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3",
  print: "M7 9V3.5h10V9M7 17H4.5v-8h15v8H17M7 14h10v6.5H7V14Z",
  heart: "M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20Z",
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className = "", filled = false, title }: { name: IconName; size?: number; className?: string; filled?: boolean; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled || name === "bookmarkOn" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
    >
      {title ? <title>{title}</title> : null}
      <path d={PATHS[name]} />
    </svg>
  );
}

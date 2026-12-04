/** Only same-site paths, so a crafted link can't bounce someone to another site after sign-in. */
export function safeNext(next: string | null | undefined, fallback = "/home") {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : fallback;
}

/** Supabase auth and RPC errors, in words a person can act on. */
export function friendlyAuthError(message: string | undefined | null): string {
  const m = (message ?? "").toLowerCase();
  if (m.includes("invalid login")) return "That email and password don't match. Check both, or reset your password.";
  if (m.includes("already registered") || m.includes("already been registered")) return "There's already an account with that email. Sign in instead.";
  if (m.includes("password should be") || m.includes("weak password")) return "Pick a longer password: at least 8 characters.";
  if (m.includes("email not confirmed")) return "Confirm your email first. The link is in your inbox.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many tries. Wait a minute and try again.";
  if (m.includes("valid email") || m.includes("invalid email")) return "That email address doesn't look right.";
  if (m.includes("different email")) return "This invitation was sent to a different email address. Sign in with that one.";
  if (m.includes("already belong")) return "You're already in a household. Leave it in Settings first if you want to join this one.";
  if (m.includes("household is full")) return "This household already has two people in it.";
  if (m.includes("no longer valid")) return "This invitation has expired or was already used. Ask for a new link.";
  if (m.includes("fetch") || m.includes("network")) return "Can't reach TwoFold right now. Check your connection and try again.";
  return message || "Something went wrong. Try again.";
}

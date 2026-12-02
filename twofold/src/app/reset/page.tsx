"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { setMode } from "@/components/household";
import { FormError, PaperPage } from "@/components/PaperPage";
import { Button, Label } from "@/components/ui";
import { friendlyAuthError } from "@/lib/authErrors";
import { supabase } from "@/lib/supabase/client";

export default function ResetPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const sb = supabase();
    if (!sb) return;
    setBusy(true);
    setError(null);
    const { error } = await sb.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setError(error.message.toLowerCase().includes("session") ? "This reset link has expired. Ask for a new one from the sign-in page." : friendlyAuthError(error.message));
      return;
    }
    setMode("cloud");
    router.replace("/home");
  }

  return (
    <PaperPage aside={<p className="display text-[28px] leading-[1.2]">A fresh page, <span className="italic text-fern">same household.</span></p>}>
      <h1 className="display mb-6 text-[30px]">Choose a new password</h1>
      <form onSubmit={save} className="space-y-4">
        <div>
          <Label htmlFor="pw" hint="8 or more characters">New password</Label>
          <input id="pw" className="field" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" busy={busy} disabled={password.length < 8}>
          Save and open TwoFold
        </Button>
      </form>
    </PaperPage>
  );
}

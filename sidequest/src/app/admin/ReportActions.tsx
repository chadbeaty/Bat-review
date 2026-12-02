"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabase } from "@/lib/supabase/client";

export function ReportActions({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const act = async (hide: boolean) => {
    setBusy(true);
    await supabase()?.rpc("admin_resolve_report", { report_id: id, hide });
    setBusy(false);
    router.refresh();
  };
  return (
    <div className="flex gap-2 text-[13px] font-bold">
      <button type="button" disabled={busy} onClick={() => act(false)} className="chip rounded-full px-3 py-1.5">
        Dismiss
      </button>
      <button type="button" disabled={busy} onClick={() => act(true)} className="rounded-full bg-persimmon px-3 py-1.5 text-cream">
        Hide quest for everyone
      </button>
    </div>
  );
}

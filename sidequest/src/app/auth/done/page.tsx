"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { pullFromCloud } from "@/lib/sync";
import { getState, replaceFromCloud } from "@/lib/store/store";
import { Mark } from "@/components/Logo";

export default function AuthDone() {
  const router = useRouter();
  const [msg, setMsg] = useState("Bringing your crew over…");
  useEffect(() => {
    void (async () => {
      const snap = await pullFromCloud();
      if (snap?.household) {
        replaceFromCloud({ household: snap.household, events: snap.events, ratings: snap.ratings, saved: snap.saved, quests: { ...getState().quests, ...snap.quests } });
        router.replace("/");
      } else if (getState().household) {
        setMsg("Email confirmed. Your family is saved.");
        setTimeout(() => router.replace("/family"), 1200);
      } else router.replace("/welcome");
    })();
  }, [router]);
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <div className="stamp-in mx-auto w-fit">
          <Mark size={72} />
        </div>
        <p className="font-display mt-6 text-[28px]">{msg}</p>
      </div>
    </main>
  );
}

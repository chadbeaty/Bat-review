"use client";

import { useEffect } from "react";
import { flush, track } from "@/lib/analytics";
import { flushSync, pullFromCloud } from "@/lib/sync";
import { getState, replaceFromCloud, setHiddenKeys, setPlan } from "@/lib/store/store";
import { cloudEnabled, ensureUser, supabase } from "@/lib/supabase/client";

/*
  Runs once per app open: counts the visit, sends anything queued while offline, and (with cloud on) signs the device
  in anonymously, restores a family's data on a new phone, picks up their plan and the list of quests admins hid.
*/
export function Boot() {
  useEffect(() => {
    let cancelled = false;
    const firstThisSession = !sessionStorage.getItem("sq:open");
    sessionStorage.setItem("sq:open", "1");
    if (firstThisSession) track("app_open", { onboarded: Boolean(getState().household?.onboardedAt) });

    const ref = new URLSearchParams(location.search).get("ref");
    if (ref && /^[0-9a-f]{6,16}$/.test(ref)) localStorage.setItem("sq:ref", ref);

    (async () => {
      if (!cloudEnabled) return;
      const uid = await ensureUser();
      if (!uid || cancelled) return;
      const sb = supabase()!;
      if (!getState().household) {
        const snap = await pullFromCloud();
        if (snap?.household && !cancelled) replaceFromCloud({ household: snap.household, events: snap.events, ratings: snap.ratings, saved: snap.saved, quests: { ...getState().quests, ...snap.quests } });
      }
      const [{ data: sub }, { data: hidden }] = await Promise.all([
        sb.from("subscriptions").select("plan, status").maybeSingle(),
        sb.from("hidden_quests").select("quest_key"),
      ]);
      if (cancelled) return;
      if (sub) setPlan(sub.plan === "premium" && ["active", "trialing"].includes(sub.status) ? "premium" : "free");
      if (hidden) setHiddenKeys(hidden.map((h) => h.quest_key));
      const storedRef = localStorage.getItem("sq:ref");
      if (storedRef) {
        await sb.rpc("claim_referral", { code: storedRef });
        localStorage.removeItem("sq:ref");
      }
      await flushSync();
      await flush();
    })();

    const online = () => {
      void flushSync();
      void flush();
    };
    window.addEventListener("online", online);
    return () => {
      cancelled = true;
      window.removeEventListener("online", online);
    };
  }, []);
  return null;
}

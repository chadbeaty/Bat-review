"use client";

import { baseKey } from "./history";
import { LIBRARY_BY_KEY } from "./quests/library";
import type { Quest } from "./quests/types";
import { useHydrated, useStore } from "./store/store";

/** Finds a quest by key: the device cache first (dealt, AI, hunt and place-filled quests), then the library. */
export function useQuest(key: string): { quest?: Quest; ready: boolean } {
  const cached = useStore((s) => s.quests[key]);
  const ready = useHydrated();
  return { quest: cached ?? LIBRARY_BY_KEY.get(baseKey(key)), ready };
}

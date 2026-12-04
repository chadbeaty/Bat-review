"use client";
import { useSyncExternalStore } from "react";

const never = () => () => {};

/** A value that only exists in the browser (storage, media queries, permissions). Server render gets `server`. */
export function useClientValue<T>(get: () => T, server: T): T {
  return useSyncExternalStore(never, get, () => server);
}

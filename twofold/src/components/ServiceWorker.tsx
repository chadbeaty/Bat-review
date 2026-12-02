"use client";
import { useEffect } from "react";

/** Registers the offline shell so TwoFold opens like an app from the home screen, even with a weak signal. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* not fatal: the app works without it */
    });
  }, []);
  return null;
}

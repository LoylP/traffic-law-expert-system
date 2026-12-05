"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { API_BASE_URL, fetchConfig } from "@/lib/api";

/** Server switch ALLOW_HISTORY_DELETE; delete controls stay hidden until it says yes. */
export function useAllowDelete(): boolean {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    let active = true;
    fetchConfig()
      .then((config) => {
        console.info(`[config] ${API_BASE_URL}/config allow_history_delete =`, config.allow_history_delete);
        if (active) setAllowed(config.allow_history_delete);
      })
      .catch((error) => console.warn(`[config] cannot read ${API_BASE_URL}/config`, error));
    return () => {
      active = false;
    };
  }, []);
  return allowed;
}

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

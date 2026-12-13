"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api-client";

/**
 * Small data hook with three protections:
 * - one in-flight request per URL, so a re-render cannot duplicate a call;
 * - AbortController cleanup when the URL changes or the component unmounts;
 * - polling pauses while the tab is hidden and refreshes once on return.
 */
export function useApi<T>(url: string | null, options?: { pollMs?: number }) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(Boolean(url));
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const inFlight = useRef<AbortController | null>(null);
  const lastUrl = useRef<string | null>(url);

  const load = useCallback(
    async (silent = false) => {
      if (!url) return;
      if (inFlight.current) return;
      const controller = new AbortController();
      inFlight.current = controller;
      if (!silent) setLoading(true);
      try {
        const result = await api.get<T>(url, { signal: controller.signal });
        if (mounted.current && !controller.signal.aborted) {
          setData(result);
          setError(null);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        if (mounted.current) {
          setError(err instanceof ApiError ? err.message : "Could not load this data.");
        }
      } finally {
        if (inFlight.current === controller) inFlight.current = null;
        if (mounted.current) setLoading(false);
      }
    },
    [url]
  );

  useEffect(() => {
    mounted.current = true;
    if (lastUrl.current !== url) {
      lastUrl.current = url;
      setData(null);
    }
    load();
    return () => {
      mounted.current = false;
      inFlight.current?.abort();
      inFlight.current = null;
    };
  }, [load, url]);

  useEffect(() => {
    if (!options?.pollMs || !url) return;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      load(true);
    }, options.pollMs);
    const onVisible = () => {
      if (!document.hidden) load(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, options?.pollMs, url]);

  return { data, loading, error, reload: load, setData };
}

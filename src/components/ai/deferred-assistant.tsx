"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

// The assistant (and its framer-motion dependency) is not needed for the
// first paint. Load it in its own chunk once the browser is idle.
const AiAssistant = dynamic(() => import("@/components/ai/ai-assistant"), { ssr: false });

type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
};

export default function DeferredAssistant() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const idleWindow = window as IdleWindow;
    if (typeof idleWindow.requestIdleCallback === "function") {
      const handle = idleWindow.requestIdleCallback(() => setReady(true), { timeout: 2500 });
      return () => idleWindow.cancelIdleCallback?.(handle);
    }
    const timer = window.setTimeout(() => setReady(true), 1500);
    return () => window.clearTimeout(timer);
  }, []);

  return ready ? <AiAssistant /> : null;
}

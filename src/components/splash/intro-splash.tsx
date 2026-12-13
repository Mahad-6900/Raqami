"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import RaqamiSplashEmblem from "@/components/brand/raqami-splash-emblem";
import { markIntroSeen } from "@/components/splash/intro-gate";
import { resolveSplashRelease } from "@/lib/splash-gesture";

export default function IntroSplash({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const reducedMotion = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startY = useRef(0);
  const lastY = useRef(0);
  const lastTime = useRef(0);
  const velocityY = useRef(0);
  const moved = useRef(0);
  const finished = useRef(false);
  const viewport = useRef(1);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    viewport.current = Math.max(1, window.innerHeight);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Prevent scroll on touch devices while splash is shown.
    const prevent = (e: Event) => e.preventDefault();
    window.addEventListener("touchmove", prevent, { passive: false });
    const onResize = () => {
      viewport.current = Math.max(1, window.innerHeight);
    };
    window.addEventListener("resize", onResize);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("touchmove", prevent);
      window.removeEventListener("resize", onResize);
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  function finish() {
    if (finished.current) return;
    finished.current = true;
    markIntroSeen();
    setLeaving(true);
    setOffset(-viewport.current);
    // Stay on the current page. Only a first visit to the landing page moves on
    // to sign in, and it does so with client routing: no reload, so the opening
    // screen cannot be served again.
    if (pathname === "/") router.replace("/login");
    timer.current = window.setTimeout(onDone, reducedMotion ? 200 : 460);
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (finished.current || event.button !== 0) return;
    try {
      (event.currentTarget as HTMLDivElement).setPointerCapture(event.pointerId);
    } catch {
      /* capture may fail on some browsers */
    }
    startY.current = event.clientY;
    lastY.current = event.clientY;
    lastTime.current = event.timeStamp;
    velocityY.current = 0;
    moved.current = 0;
    setDragging(true);
    setOffset(0);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || finished.current) return;
    const raw = event.clientY - startY.current;
    const elapsed = Math.max(1, event.timeStamp - lastTime.current);
    velocityY.current = (event.clientY - lastY.current) / elapsed;
    moved.current = Math.max(moved.current, Math.abs(raw));
    lastY.current = event.clientY;
    lastTime.current = event.timeStamp;
    const height = viewport.current;
    const next = raw < 0 ? Math.max(raw, -height * 0.78) : Math.min(raw * 0.18, 36);
    setOffset(next);
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || finished.current) return;
    setDragging(false);
    const result = resolveSplashRelease({
      deltaY: event.clientY - startY.current,
      velocityY: velocityY.current,
      viewportHeight: viewport.current,
    });
    if (result === "continue") {
      finish();
    } else {
      setOffset(0);
    }
  }

  return (
    <AnimatePresence>
      {!leaving && (
        <motion.div
          key="raqami-opening"
          className="fixed inset-0 z-[120] touch-none select-none overflow-hidden overscroll-none bg-[#07100c] text-mist"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.18 : 0.42, ease: "easeOut" }}
          role="dialog"
          aria-modal="true"
          aria-label="RAQAMI. Swipe up or click to continue."
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            setDragging(false);
            setOffset(0);
          }}
          onClick={() => {
            // A plain tap continues. A real drag was already handled on release.
            if (moved.current < 10) finish();
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " " || event.key === "ArrowUp") {
              event.preventDefault();
              finish();
            }
          }}
          tabIndex={0}
        >
          {/* Slow emerald aura. Two soft lights drift behind the emblem. */}
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="raqami-aura raqami-aura-a" />
            <div className="raqami-aura raqami-aura-b" />
          </div>

          <div
            className="relative flex h-full w-full flex-col items-center justify-center px-6"
            style={{
              transform: `translate3d(0, ${offset}px, 0)`,
              transition: dragging || reducedMotion ? "none" : "transform 460ms cubic-bezier(0.22, 1, 0.36, 1)",
              willChange: "transform",
            }}
          >
            <motion.div
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: reducedMotion ? 0.2 : 0.9, ease: [0.22, 1, 0.36, 1] }}
              className="flex w-full items-center justify-center"
            >
              <RaqamiSplashEmblem />
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

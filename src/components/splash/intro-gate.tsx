
"use client";

import { useEffect, useState } from "react";
import IntroSplash from "./intro-splash";

const COOKIE_KEY = "raqami_intro_seen";

/** Intro stays dismissed only for the current browser session. */
function alreadySeen() {
  try {
    return document.cookie
      .split("; ")
      .includes(`${COOKIE_KEY}=1`);
  } catch {
    return false;
  }
}

/** Session cookie: expires when the browser session ends. */
export function markIntroSeen() {
  try {
    document.cookie = `${COOKIE_KEY}=1; path=/; samesite=lax`;
  } catch {
    /* cookies may be blocked */
  }
}

export default function IntroGate({ serverSeen }: { serverSeen: boolean }) {
  const [visible, setVisible] = useState(!serverSeen);

  useEffect(() => {
    if (alreadySeen()) setVisible(false);
  }, []);

  if (!visible) return null;

  return <IntroSplash onDone={() => setVisible(false)} />;
}

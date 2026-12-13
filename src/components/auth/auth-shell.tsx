"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { useI18n } from "@/components/i18n/language-provider";
import { cn } from "@/lib/utils";

/**
 * Shared sign-in / registration frame. Swipe the card left or right, or use the
 * tabs, to move between the two forms.
 */
export default function AuthShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();
  const onRegister = pathname.startsWith("/register");
  const next = onRegister ? "/login" : "/register";

  return (
    <motion.div
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.12}
      onDragEnd={(_, info) => {
        if (Math.abs(info.offset.x) > 80) router.push(next);
      }}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="w-full cursor-grab active:cursor-grabbing"
    >
      <div className="mb-6 inline-flex rounded-xl border border-white/8 bg-ink-2/70 p-1">
        <Link
          href="/login"
          className={cn(
            "rounded-lg px-4 py-1.5 text-[12px] font-medium transition",
            !onRegister ? "bg-emerald/12 text-mint" : "text-white/89 hover:text-white"
          )}
        >
          {t("Sign in")}
        </Link>
        <Link
          href="/register"
          className={cn(
            "rounded-lg px-4 py-1.5 text-[12px] font-medium transition",
            onRegister ? "bg-emerald/12 text-mint" : "text-white/89 hover:text-white"
          )}
        >
          {t("Create account")}
        </Link>
      </div>
      <motion.div
        key={pathname}
        initial={{ opacity: 0, x: onRegister ? 24 : -24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
      >
        {children}
      </motion.div>
      <p className="mt-6 text-center text-[10px] text-white/80">
        {t("Swipe the card or use the tabs to switch between sign in and registration.")}
      </p>
    </motion.div>
  );
}

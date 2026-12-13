
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Bot,
  ChevronLeft,
  CreditCard,
  FileText,
  HandCoins,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  PiggyBank,
  QrCode,
  ReceiptText,
  Send,
  Settings,
  ShieldCheck,
  Store,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { LogoMark } from "@/components/brand/logo";
import LanguageSwitcher from "@/components/i18n/language-switcher";
import { useI18n } from "@/components/i18n/language-provider";
import { Badge, statusTone } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";
import type { TranslationKey } from "@/lib/i18n";
import { cn, formatPKR, formatDateTime, initials } from "@/lib/utils";

export type ShellUser = {
  id: string;
  fullName: string;
  email: string;
  role: "CUSTOMER" | "ADMIN" | "AGENT";
  avatarUrl?: string | null;
  balanceMinor?: string;
  accountNumber?: string | null;
};

type NotificationsResponse = {
  unread: number;
  notifications: Array<{
    id: string;
    type: string;
    title: string;
    body: string;
    read: boolean;
    createdAt: string;
  }>;
};

type NavItem = {
  href: string;
  labelKey: TranslationKey;
  icon: React.ComponentType<{ className?: string }>;
};

const customerNav: NavItem[] = [
  { href: "/dashboard", labelKey: "nav.overview", icon: LayoutDashboard },
  { href: "/dashboard/transfer", labelKey: "nav.send", icon: Send },
  { href: "/dashboard/qr", labelKey: "nav.qr", icon: QrCode },
  { href: "/dashboard/cash", labelKey: "nav.cash", icon: HandCoins },
  { href: "/dashboard/savings", labelKey: "nav.savings", icon: PiggyBank },
  { href: "/dashboard/rewards", labelKey: "nav.rewards", icon: Bot },
  { href: "/dashboard/bills", labelKey: "nav.bills", icon: Wallet },
  { href: "/dashboard/cards", labelKey: "nav.cards", icon: CreditCard },
  { href: "/dashboard/transactions", labelKey: "nav.transactions", icon: ReceiptText },
  { href: "/dashboard/scheduled", labelKey: "nav.scheduled", icon: FileText },
  { href: "/dashboard/budget", labelKey: "nav.budget", icon: ShieldCheck },
  { href: "/dashboard/statements", labelKey: "nav.statements", icon: FileText },
  { href: "/dashboard/beneficiaries", labelKey: "nav.beneficiaries", icon: Users },
  { href: "/dashboard/support", labelKey: "nav.support", icon: LifeBuoy },
  { href: "/dashboard/profile", labelKey: "nav.profile", icon: Settings },
];

export default function DashboardShell({
  user,
  children,
  variant = "customer",
}: {
  user: ShellUser;
  children: React.ReactNode;
  variant?: "customer" | "admin" | "agent";
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const touchStartX = useRef<number | null>(null);

  const { data: notifications, setData: setNotifications } =
    useApi<NotificationsResponse>("/api/notifications", {
      pollMs: 20000,
    });

  const adminNav: NavItem[] = [
    { href: "/admin", labelKey: "nav.overview", icon: LayoutDashboard },
    { href: "/admin/customers", labelKey: "nav.customers", icon: Users },
    { href: "/admin/kyc", labelKey: "nav.kyc", icon: ShieldCheck },
    { href: "/admin/cards", labelKey: "nav.cardRequests", icon: CreditCard },
    { href: "/admin/transactions", labelKey: "nav.transactions", icon: ReceiptText },
    { href: "/admin/operations", labelKey: "nav.operations", icon: ShieldCheck },
    { href: "/admin/services", labelKey: "nav.services", icon: Store },
  ];

  const agentNav: NavItem[] = [
    { href: "/agent", labelKey: "agent.title", icon: HandCoins },
  ];

  const nav =
    variant === "admin"
      ? adminNav
      : variant === "agent"
        ? agentNav
        : customerNav;

  const unread = notifications?.unread ?? 0;

  const homeHref =
    variant === "admin"
      ? "/admin"
      : variant === "agent"
        ? "/agent"
        : "/dashboard";

  const accountDigits = user.accountNumber?.replace(/\D/g, "") ?? "";
  const maskedAccount = accountDigits
    ? `•••• ${accountDigits.slice(-4)}`
    : user.email;

  useEffect(() => {
    setSidebarOpen(false);
    setNotifOpen(false);
  }, [pathname]);

  useEffect(() => {
    const timer = setInterval(() => {
      api.post("/api/auth/refresh").catch(() => undefined);
    }, 40 * 60 * 1000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sidebarOpen]);

  async function signOut() {
    setSigningOut(true);

    try {
      await api.post("/api/auth/logout");
      toast.success(t("Signed out"));
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  async function markAllRead() {
    const result = await api.patch<{ unread: number }>(
      "/api/notifications",
      { markAll: true }
    );

    setNotifications((current) =>
      current
        ? {
            unread: result.unread,
            notifications: current.notifications.map((item) => ({
              ...item,
              read: true,
            })),
          }
        : current
    );
  }

  function closeSidebar() {
    setSidebarOpen(false);
  }

  function handleTouchStart(
    event: React.TouchEvent<HTMLElement>
  ) {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(
    event: React.TouchEvent<HTMLElement>
  ) {
    if (touchStartX.current === null) return;

    const endX = event.changedTouches[0]?.clientX ?? 0;
    const distance = endX - touchStartX.current;

    if (distance < -75) {
      closeSidebar();
    }

    touchStartX.current = null;
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-ink text-white">

      {/* Background lighting */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -left-40 top-0 h-80 w-80 rounded-full bg-emerald/[0.06] blur-[120px]" />
        <div className="absolute right-0 top-1/3 h-96 w-96 rounded-full bg-mint/[0.05] blur-[140px]" />
      </div>

      {/* Sidebar drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            {/* Dark backdrop */}
            <motion.button
              type="button"
              aria-label={t("Close menu")}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="fixed inset-0 z-40 cursor-default bg-black/65 backdrop-blur-[3px]"
              onClick={closeSidebar}
            />

            {/* Drawer panel */}
            <motion.aside
              initial={{
                x: "-100%",
              }}
              animate={{ x: 0 }}
              exit={{
                x: "-100%",
              }}
              transition={{
                type: "spring",
                stiffness: 320,
                damping: 32,
                mass: 0.85,
              }}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className={cn(
                "fixed inset-y-0 start-0 z-50",
                "flex w-[min(88vw,360px)] flex-col",
                "overflow-hidden border-e border-emerald/15",
                "bg-ink-2 shadow-[20px_0_70px_rgba(0,0,0,0.45)]"
              )}
            >
              {/* Profile cover */}
              <div className="relative shrink-0">
                <div className="relative h-[178px] overflow-hidden bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-500">
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_20%,rgba(255,255,255,0.22),transparent_45%)]" />

                  {/* Decorative curves */}
                  <svg
                    viewBox="0 0 360 180"
                    preserveAspectRatio="none"
                    className="absolute inset-0 h-full w-full opacity-25"
                    aria-hidden="true"
                  >
                    {Array.from({ length: 9 }).map((_, index) => (
                      <path
                        key={index}
                        d={`M ${-100 + index * 24} 190 C ${30 + index * 12} ${-20 + index * 5}, ${180 + index * 9} ${-25 + index * 7}, 390 ${30 + index * 9}`}
                        fill="none"
                        stroke="white"
                        strokeWidth="1"
                      />
                    ))}
                  </svg>

                  <div className="absolute -right-16 -top-24 h-64 w-64 rounded-full border border-white/15" />
                  <div className="absolute -right-8 -top-16 h-48 w-48 rounded-full border border-white/15" />

                  {/* Brand and close button */}
                  <div className="relative z-10 flex items-center justify-between px-5 pt-5">
                    <button
                      type="button"
                      onClick={closeSidebar}
                      className="flex items-center gap-2 rounded-xl p-1.5 text-white transition hover:bg-white/15"
                      aria-label="Close RAQAMI sidebar"
                    >
                      <LogoMark size={31} />
                      <span className="text-[17px] font-bold tracking-[0.16em]">
                        RAQAMI
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={closeSidebar}
                      aria-label={t("Close menu")}
                      className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/10 text-white transition hover:bg-white/15 active:scale-95"
                    >
                      <ChevronLeft
                        className={cn(
                          "h-4 w-5",
                          false
                        )}
                      />
                    </button>
                  </div>

                  <p className="absolute bottom-23 left-7 text-[11px] font-semibold uppercase tracking-[0.24em] text-white/100">
                    {t("Banking Made Smarter")}
                  </p>
                </div>

                {/* User profile */}
                <div className="relative bg-ink-2 px-6 pb-5 pt-[58px]">
                  <div className="absolute -top-[48px] left-6">
                    <div className="h-[96px] w-[96px] overflow-hidden rounded-full border-[5px] border-[#10B981] bg-emerald/15 shadow-[0_0_15px_rgba(16,185,129,0.35)]">
                      {user.avatarUrl ? (
                        <img
                          src={user.avatarUrl}
                          alt={`${user.fullName} profile picture`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-mint">
                          {initials(user.fullName)}
                        </div>
                      )}
                    </div>
                  </div>

                  <Link
                    href="/dashboard/profile"
                    onClick={closeSidebar}
                    className="absolute right-5 top-4 rounded-full border border-emerald/35 px-4 py-2 text-[11px] font-semibold text-mint transition hover:bg-emerald/10 active:scale-95"
                  >
                    {t("Edit profile")}
                  </Link>

                  <h2 className="max-w-full break-words pr-2 text-[19px] font-bold leading-tight tracking-wide text-white">
                    {user.fullName}
                  </h2>

                  <p className="mt-2 text-[13px] tracking-wider text-white/45">
                    {maskedAccount}
                  </p>

                  {variant === "admin" && (
                    <span className="mt-3 inline-flex rounded-full border border-emerald/25 bg-emerald/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-mint">
                      {t("Admin console")}
                    </span>
                  )}

                  {variant === "agent" && (
                    <span className="mt-3 inline-flex rounded-full border border-emerald/25 bg-emerald/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-mint">
                      {t("agent.title")}
                    </span>
                  )}
                </div>
              </div>

              {/* Navigation */}
              <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5">
                <div className="mb-3 h-px bg-white/[0.08]" />

                <p className="mb-2 px-3 text-[9px] font-semibold uppercase tracking-[0.2em] text-white/30">
                  {t("Menu")}
                </p>

                <div className="space-y-1">
                  {nav.map((item) => {
                    const active =
                      pathname === item.href ||
                      (
                        item.href !== "/dashboard" &&
                        item.href !== "/admin" &&
                        pathname.startsWith(item.href)
                      );

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={closeSidebar}
                        className={cn(
                          "group flex min-h-[49px] items-center gap-3",
                          "rounded-xl border px-3.5 py-3",
                          "transition-all duration-200 active:scale-[0.98]",
                          active
                            ? "border-emerald/25 bg-emerald/[0.12] text-mint shadow-[inset_3px_0_0_rgba(52,211,153,0.8)]"
                            : "border-transparent text-white/65 hover:border-emerald/20 hover:bg-emerald/[0.08] hover:text-mint"
                        )}
                      >
                        <item.icon
                          className={cn(
                            "h-[19px] w-[19px] shrink-0 transition-transform duration-200",
                            active
                              ? "text-mint"
                              : "text-white/45 group-hover:scale-110 group-hover:text-mint"
                          )}
                        />

                        <span className="min-w-0 flex-1 text-[13px] font-medium">
                          {t(item.labelKey)}
                        </span>

                        {active && (
                          <span className="h-1.5 w-1.5 rounded-full bg-mint shadow-[0_0_9px_rgba(52,211,153,0.8)]" />
                        )}
                      </Link>
                    );
                  })}
                </div>

                {/* Additional role links */}
                {variant === "customer" && user.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    onClick={closeSidebar}
                    className="mt-3 flex min-h-[46px] items-center gap-3 rounded-xl border border-white/[0.08] px-3.5 text-[13px] text-white/60 transition hover:border-emerald/25 hover:bg-emerald/[0.08] hover:text-mint"
                  >
                    <ShieldCheck className="h-[19px] w-[19px]" />
                    {t("nav.admin")}
                  </Link>
                )}

                {variant === "customer" && user.role === "AGENT" && (
                  <Link
                    href="/agent"
                    onClick={closeSidebar}
                    className="mt-3 flex min-h-[46px] items-center gap-3 rounded-xl border border-white/[0.08] px-3.5 text-[13px] text-white/60 transition hover:border-emerald/25 hover:bg-emerald/[0.08] hover:text-mint"
                  >
                    <HandCoins className="h-[19px] w-[19px]" />
                    {t("agent.title")}
                  </Link>
                )}

                {variant === "customer" && user.role === "CUSTOMER" && (
                  <Link
                    href="/dashboard/qr?tab=merchant"
                    onClick={closeSidebar}
                    className="mt-3 flex min-h-[46px] items-center gap-3 rounded-xl border border-white/[0.08] px-3.5 text-[13px] text-white/60 transition hover:border-emerald/25 hover:bg-emerald/[0.08] hover:text-mint"
                  >
                    <Store className="h-[19px] w-[19px]" />
                    {t("qr.merchant")}
                  </Link>
                )}
              </nav>

              {/* Drawer bottom actions */}
              <div className="shrink-0 border-t border-white/[0.08] bg-ink-2 px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-white/40">
                      {t("Language")}
                    </p>
                    <p className="mt-1 text-[11px] text-white/65">
                      RAQAMI
                    </p>
                  </div>
                  <LanguageSwitcher compact />
                </div>

                <button
                  type="button"
                  onClick={signOut}
                  disabled={signingOut}
                  className="mt-4 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-red-400/15 bg-red-500/[0.04] text-[12px] font-medium text-red-300/80 transition hover:border-red-400/30 hover:bg-red-500/[0.09] hover:text-red-300 disabled:opacity-50"
                >
                  <LogOut className="h-4 w-4" />
                  {signingOut ? t("Signing out...") : t("Sign out")}
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main application */}
      <div className="relative min-h-screen">

        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-ink/85 backdrop-blur-xl">
          <div className="flex h-[68px] items-center gap-3 px-3 sm:h-[72px] sm:px-6">

            {/* RAQAMI logo opens the drawer */}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open RAQAMI menu"
              className="group flex shrink-0 items-center gap-2 rounded-xl px-2 py-1.5 transition hover:bg-emerald/[0.08] active:scale-95"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald/20 bg-emerald/[0.08] transition group-hover:border-emerald/40 group-hover:bg-emerald/15">
                <LogoMark size={25} />
              </span>

              <span className="hidden text-[15px] font-bold tracking-[0.15em] text-white sm:block">
                RAQAMI
              </span>
            </button>

            <div className="h-7 w-px shrink-0 bg-white/10" />

            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-white sm:text-sm">
                {variant === "admin"
                  ? t("Operations console")
                  : variant === "agent"
                    ? t("agent.title")
                    : user.fullName.split(" ")[0]}
              </p>

              <p className="truncate text-[10px] text-white/40 sm:text-[11px]">
                {variant === "admin"
                  ? t("Monitoring and approvals")
                  : variant === "agent"
                    ? t("agent.subtitle")
                    : user.accountNumber
                      ? `${t("Account")} ${user.accountNumber}`
                      : t("RAQAMI wallet")}
              </p>
            </div>

            {variant === "customer" && user.balanceMinor && (
              <div className="hidden shrink-0 items-center gap-2 rounded-xl border border-emerald/20 bg-emerald/[0.08] px-3 py-1.5 sm:flex">
                <Wallet className="h-3.5 w-3.5 text-mint" />
                <div>
                  <p className="text-[9px] uppercase tracking-wider text-white/40">
                    {t("Available")}
                  </p>
                  <p className="text-xs font-semibold text-white">
                    {formatPKR(user.balanceMinor)}
                  </p>
                </div>
              </div>
            )}

            {/* Notifications */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-xl border border-white/10 p-2.5 text-white/65 transition hover:border-emerald/30 hover:bg-emerald/10 hover:text-mint active:scale-95"
                aria-label={t("Notifications")}
              >
                <Bell className="h-4 w-4" />

                {unread > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald px-1 text-[9px] font-bold text-ink">
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 7, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 5, scale: 0.98 }}
                    className="fixed inset-x-3 top-[74px] z-[60] max-h-[70vh] overflow-y-auto rounded-2xl border border-white/10 bg-ink-2 p-3 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[340px]"
                  >
                    <div className="flex items-center justify-between px-1 pb-2">
                      <p className="text-xs font-semibold text-white">
                        {t("Notifications")}
                      </p>

                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-[10px] text-mint hover:underline"
                      >
                        {t("Mark all read")}
                      </button>
                    </div>

                    {!notifications?.notifications.length ? (
                      <p className="px-1 py-6 text-center text-xs text-white/40">
                        {t("No notifications yet.")}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {notifications.notifications.map((n) => (
                          <div
                            key={n.id}
                            className={cn(
                              "rounded-xl border px-3 py-2.5",
                              n.read
                                ? "border-white/[0.06] bg-ink/50"
                                : "border-emerald/20 bg-emerald/[0.06]"
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-[12px] font-medium text-white">
                                {t(n.title)}
                              </p>
                              <Badge tone={statusTone(n.type)}>
                                {t(n.type)}
                              </Badge>
                            </div>

                            <p className="mt-1 text-[11px] leading-relaxed text-white/45">
                              {t(n.body)}
                            </p>

                            <p className="mt-1 text-[10px] text-white/25">
                              {formatDateTime(n.createdAt)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    <p className="px-1 pt-2 text-[10px] text-white/25">
                      {t("Live updates refresh every 20 seconds.")}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* User avatar */}
            <Link
              href="/dashboard/profile"
              aria-label={t("Edit profile")}
              className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-emerald/25 bg-emerald/15 text-[11px] font-bold text-mint transition hover:border-emerald/50"
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                initials(user.fullName)
              )}
            </Link>
          </div>
        </header>

        <main className="relative min-h-[calc(100vh-140px)] px-3 pb-20 pt-5 sm:px-6 sm:pb-10">
          {children}
        </main>

        <footer className="relative border-t border-white/[0.06] px-4 py-4 text-center text-[10px] text-white/25 sm:px-6">
          {t("RAQAMI · protected by rotating sessions and a balanced ledger")}
        </footer>
      </div>
    </div>
  );
}

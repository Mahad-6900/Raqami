"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { X } from "lucide-react";
import { useI18n } from "@/components/i18n/language-provider";
import { cn } from "@/lib/utils";

/* ------------------------------- Card ---------------------------------- */
export function Card({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("surface min-w-0 rounded-2xl", className)} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 px-5 pt-5", className)}>
      <div>
        <h3 className="text-[15px] font-semibold text-white">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-white/88">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------- Badge --------------------------------- */
/* One badge look everywhere: emerald fill (same as primary buttons) + white text. */
const badgeTones: Record<string, string> = {
  emerald: "bg-emerald text-white border-emerald/50",
  amber: "bg-emerald text-white border-emerald/50",
  red: "bg-emerald text-white border-emerald/50",
  slate: "bg-emerald text-white border-emerald/50",
  blue: "bg-emerald text-white border-emerald/50",
};

export function Badge({
  children,
  tone = "slate",
  className,
}: {
  children: React.ReactNode;
  tone?: keyof typeof badgeTones;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
        badgeTones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function statusTone(status: string): keyof typeof badgeTones {
  const s = status.toUpperCase();
  if (["COMPLETED", "ACTIVE", "VERIFIED", "APPROVED", "DELIVERED", "CONNECTED", "PROCESSED"].includes(s))
    return "emerald";
  if (["PENDING", "SUBMITTED", "UNDER_REVIEW", "DISPATCHED", "DEGRADED", "RECEIVED"].includes(s))
    return "amber";
  if (["FAILED", "REJECTED", "BLOCKED", "OFFLINE", "SUSPENDED"].includes(s)) return "red";
  if (["FROZEN"].includes(s)) return "slate";
  return "slate";
}

/* ------------------------------ Dialog --------------------------------- */
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({
  children,
  className,
  title,
  description,
}: {
  children: React.ReactNode;
  className?: string;
  title: string;
  description?: string;
}) {
  const { t } = useI18n();
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in" />
      <DialogPrimitive.Content
        className={cn(
          "fixed left-1/2 top-1/2 z-50 max-h-[92vh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-white/10 bg-ink-2 p-6 shadow-2xl focus:outline-none",
          className
        )}
      >
        <div className="mb-5 pr-8">
          <DialogPrimitive.Title className="text-lg font-semibold text-white">{title}</DialogPrimitive.Title>
          {description ? (
            <DialogPrimitive.Description className="mt-1 text-sm text-white/89">
              {description}
            </DialogPrimitive.Description>
          ) : (
            <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
          )}
        </div>
        {children}
        <DialogPrimitive.Close className="absolute right-4 top-4 rounded-lg p-1.5 text-white/89 transition hover:bg-white/10 hover:text-white">
          <X className="h-4 w-4" />
          <span className="sr-only">{t("Close")}</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

/* ------------------------------ Switch --------------------------------- */
export function Switch({
  checked,
  onCheckedChange,
  disabled,
  label,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      {label && <span className="text-sm text-white/94">{label}</span>}
      <SwitchPrimitive.Root
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full border border-white/10 transition-colors",
          checked ? "bg-emerald" : "bg-white/12",
          disabled && "opacity-50"
        )}
      >
        <SwitchPrimitive.Thumb
          className={cn(
            "block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-[22px]" : "translate-x-[3px]"
          )}
          style={{ height: 18, width: 18 }}
        />
      </SwitchPrimitive.Root>
    </div>
  );
}

/* ------------------------------- Tabs ---------------------------------- */
export const Tabs = TabsPrimitive.Root;

export function TabsList({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <TabsPrimitive.List
      className={cn(
        "inline-flex w-full gap-1 overflow-x-auto rounded-xl border border-white/8 bg-ink-2/60 p-1 no-scrollbar",
        className
      )}
    >
      {children}
    </TabsPrimitive.List>
  );
}

export function TabsTrigger({ value, children }: { value: string; children: React.ReactNode }) {
  return (
    <TabsPrimitive.Trigger
      value={value}
      className={cn(
        "flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-[13px] font-medium text-white/90 transition",
        "data-[state=active]:bg-emerald/12 data-[state=active]:text-mint"
      )}
    >
      {children}
    </TabsPrimitive.Trigger>
  );
}

export const TabsContent = TabsPrimitive.Content;

/* ------------------------------ Skeleton ------------------------------- */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-lg", className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/8 bg-white/5 text-mint">
        {icon}
      </div>
      <div>
        <p className="text-sm font-semibold text-white">{title}</p>
        {description && <p className="mt-1 max-w-sm text-xs text-white/88">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function DemoNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-emerald/35 bg-emerald/15 px-3.5 py-2.5 text-xs text-white">
      {children}
    </div>
  );
}

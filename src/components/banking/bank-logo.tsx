import { cn } from "@/lib/utils";

/**
 * Bank mark. Uses the institution's abbreviated wordmark on a neutral tile.
 * Tones come from the RAQAMI palette, so the interface stays on-brand.
 */
export function BankLogo({
  code,
  name,
  size = "md",
  className,
}: {
  code: string;
  name?: string;
  color?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dims = size === "sm" ? "h-8 w-8 text-[9px]" : size === "lg" ? "h-11 w-11 text-[12px]" : "h-10 w-10 text-[10px]";
  const palette = ["#16865D", "#A5D9BE", "#7FC6A4", "#2F7E67"];
  const tone = palette[code.charCodeAt(0) % palette.length] ?? "#16865D";
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl border bg-ink-3 font-bold tracking-tight",
        dims,
        className
      )}
      style={{ color: tone, borderColor: `${tone}55` }}
      aria-label={name ? `${name} mark` : `${code} mark`}
      title={name ?? code}
    >
      {code.slice(0, 3).toUpperCase()}
    </span>
  );
}

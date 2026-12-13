export type SplashReleaseInput = {
  deltaY: number;
  velocityY: number;
  viewportHeight: number;
};

/**
 * Decides what a pointer release means on the opening screen.
 * A tap continues, a deliberate upward drag continues, and a downward or
 * sideways wobble snaps back to the centre.
 */
export function resolveSplashRelease({ deltaY, velocityY, viewportHeight }: SplashReleaseInput): "continue" | "reset" {
  if (!Number.isFinite(deltaY) || !Number.isFinite(velocityY)) return "reset";
  if (Math.abs(deltaY) < 6) return "continue";
  const threshold = Math.min(120, Math.max(72, viewportHeight * 0.12));
  if (deltaY <= -threshold) return "continue";
  if (velocityY <= -0.55 && deltaY < -24) return "continue";
  return "reset";
}

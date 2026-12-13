import { resolveSplashRelease } from "@/lib/splash-gesture";

describe("opening screen gesture", () => {
  it("continues on a tap or click", () => {
    expect(resolveSplashRelease({ deltaY: 0, velocityY: 0, viewportHeight: 800 })).toBe("continue");
    expect(resolveSplashRelease({ deltaY: 4, velocityY: 0.2, viewportHeight: 800 })).toBe("continue");
  });

  it("continues after a deliberate swipe up", () => {
    expect(resolveSplashRelease({ deltaY: -140, velocityY: -0.2, viewportHeight: 800 })).toBe("continue");
    expect(resolveSplashRelease({ deltaY: -60, velocityY: -1.2, viewportHeight: 800 })).toBe("continue");
  });

  it("snaps back after a short or downward move", () => {
    expect(resolveSplashRelease({ deltaY: -40, velocityY: -0.1, viewportHeight: 800 })).toBe("reset");
    expect(resolveSplashRelease({ deltaY: 90, velocityY: 0.8, viewportHeight: 800 })).toBe("reset");
    expect(resolveSplashRelease({ deltaY: Number.NaN, velocityY: 0, viewportHeight: 800 })).toBe("reset");
  });

  it("uses a smaller threshold on short screens", () => {
    expect(resolveSplashRelease({ deltaY: -75, velocityY: 0, viewportHeight: 390 })).toBe("continue");
  });
});

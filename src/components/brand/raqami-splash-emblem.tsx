/**
 * Opening screen emblem.
 *
 * The RAQAMI name sits in the exact centre in a wide, modern display face.
 * Exactly two rings of small RAQAMI text turn around it in opposite directions.
 * No circle, no badge and no other shape. One SVG animated with CSS transforms,
 * so the main thread stays free and nothing is cropped.
 */
const RINGS = [
  { id: "splash-ring-inner", radius: 330, size: 26, opacity: 0.34, duration: 70, reverse: false },
  { id: "splash-ring-outer", radius: 455, size: 34, opacity: 0.26, duration: 105, reverse: true },
];

export default function RaqamiSplashEmblem({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1200 1200"
      className={`h-auto max-h-[86vh] w-[min(92vw,640px)] ${className ?? ""}`}
      role="img"
      aria-label="RAQAMI"
      focusable="false"
      direction="ltr"
    >
      {RINGS.map((ring) => (
        <g key={ring.id} transform="translate(600 600)">
          <g
            className={`raqami-ring${ring.reverse ? " raqami-ring-reverse" : ""}`}
            style={{ animationDuration: `${ring.duration}s` }}
          >
            <defs>
              <path
                id={ring.id}
                d={`M ${-ring.radius} 0 a ${ring.radius} ${ring.radius} 0 1 1 ${ring.radius * 2} 0 a ${ring.radius} ${ring.radius} 0 1 1 ${-ring.radius * 2} 0`}
                fill="none"
              />
            </defs>
            <text
              fill="#A5D9BE"
              fillOpacity={ring.opacity}
              fontSize={ring.size}
              style={{ fontFamily: "var(--font-display)", fontWeight: 500, direction: "ltr" }}
            >
              <textPath href={`#${ring.id}`}>{ringText(ring.radius, ring.size)}</textPath>
            </text>
          </g>
        </g>
      ))}

      <text
        x="600"
        y="600"
        textAnchor="middle"
        dominantBaseline="central"
        fill="#F7FBF8"
        fontSize="96"
        fontWeight="600"
        letterSpacing="18"
        style={{ fontFamily: "var(--font-brand)" }}
      >
        RAQAMI
      </text>
    </svg>
  );
}

/** Enough repeats to fill the ring. The path clips any overflow. */
function ringText(radius: number, fontSize: number) {
  const circumference = 2 * Math.PI * radius;
  const characters = circumference / (fontSize * 0.62);
  const repeats = Math.max(4, Math.ceil(characters / 9));
  return `RAQAMI${" · RAQAMI".repeat(repeats)} ·`;
}

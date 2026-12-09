import React from "react";
import { random } from "remotion";
import { SIGN_TEXT, palette, timing } from "../config";

export const SIGN = { cx: 890, baseline: 268, fontSize: 132 };

/** Brightness 0..1 of letter i at a frame, including the ignition flicker. */
export const letterLevel = (frame: number, i: number) => {
  const [start, end] = timing.neonIgnite;
  const span = end - start;
  const s = start + i * (span * 0.42) / SIGN_TEXT.length;
  const flickerEnd = s + 9;
  if (frame < s) return 0;
  if (frame < flickerEnd) {
    const r = random(`neon-${i}-${Math.floor(frame)}`);
    return r > 0.45 ? 0.35 + r * 0.65 : 0.05;
  }
  const settle = Math.min(1, (frame - flickerEnd) / 8);
  // gentle "breathing" once lit
  const breathe = 0.965 + 0.035 * Math.sin(frame * 0.13 + i * 0.6);
  return (0.75 + 0.25 * settle) * breathe;
};

/** Overall neon intensity (for washes/rim light). */
export const neonLevel = (frame: number) => {
  let sum = 0;
  for (let i = 0; i < SIGN_TEXT.length; i++) sum += letterLevel(frame, i);
  return sum / SIGN_TEXT.length;
};

const Letters: React.FC<{ frame: number; fill: string; mode: "glow" | "core" | "off" }> = ({ frame, fill, mode }) => (
  <text
    x={SIGN.cx}
    y={SIGN.baseline}
    textAnchor="middle"
    fontFamily="Quicksand"
    fontWeight={500}
    fontSize={SIGN.fontSize}
    letterSpacing={22}
    fill={fill}
  >
    {SIGN_TEXT.split("").map((ch, i) => {
      const l = letterLevel(frame, i);
      const o = mode === "off" ? 1 - l * 0.6 : l;
      return (
        <tspan key={i} fillOpacity={o}>
          {ch}
        </tspan>
      );
    })}
  </text>
);

/** Premium acrylic-mounted neon sign reading exactly "MUBASHIR". */
export const NeonSign: React.FC<{ frame: number; light: number }> = ({ frame, light }) => {
  const lvl = neonLevel(frame);
  const underline = Math.max(0, Math.min(1, (lvl - 0.5) * 2));
  return (
    <g>
      {/* Acrylic backplate */}
      <rect x={SIGN.cx - 420} y={128} width={840} height={196} rx={26}
        fill="#ffffff" fillOpacity={0.025 + 0.02 * lvl} stroke="#ffffff" strokeOpacity={0.07 + 0.08 * lvl} strokeWidth={2} />
      {[[-396, 152], [396, 152], [-396, 300], [396, 300]].map(([dx, y]) => (
        <g key={`${dx}-${y}`}>
          <circle cx={SIGN.cx + dx} cy={y} r={7} fill="#9aa0b8" opacity={0.35 + 0.4 * light} />
          <circle cx={SIGN.cx + dx - 2} cy={y - 2} r={2.5} fill="#ffffff" opacity={0.5 * light} />
        </g>
      ))}
      {/* Unlit glass tubes */}
      <Letters frame={frame} fill="#2c2944" mode="off" />

      {/* Wide halo */}
      <g filter="url(#blur24)" opacity={0.9}>
        <Letters frame={frame} fill="url(#neonGrad)" mode="glow" />
      </g>
      <g filter="url(#blur8)" opacity={0.95}>
        <Letters frame={frame} fill="url(#neonGrad)" mode="glow" />
      </g>
      {/* Tube colour */}
      <g filter="url(#blur2)">
        <Letters frame={frame} fill="url(#neonGrad)" mode="glow" />
      </g>
      {/* Hot white core */}
      <g opacity={0.55}>
        <Letters frame={frame} fill={palette.neonCore} mode="glow" />
      </g>

      {/* Underline accent tube */}
      <g opacity={underline}>
        <line x1={SIGN.cx - 150} x2={SIGN.cx + 150} y1={300} y2={300} stroke="url(#neonGrad)" strokeWidth={10}
          strokeLinecap="round" filter="url(#blur8)" />
        <line x1={SIGN.cx - 150} x2={SIGN.cx + 150} y1={300} y2={300} stroke="url(#neonGrad)" strokeWidth={4} strokeLinecap="round" />
        <line x1={SIGN.cx - 150} x2={SIGN.cx + 150} y1={300} y2={300} stroke={palette.neonCore} strokeOpacity={0.6} strokeWidth={1.5} strokeLinecap="round" />
      </g>
    </g>
  );
};

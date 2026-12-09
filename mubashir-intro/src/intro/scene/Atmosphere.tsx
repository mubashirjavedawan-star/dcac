import React from "react";
import { random } from "remotion";
import { palette } from "../config";

/** Slow floating dust motes catching the neon/monitor light. */
export const Dust: React.FC<{ frame: number; light: number }> = ({ frame, light }) => (
  <g>
    {Array.from({ length: 40 }, (_, i) => {
      const x0 = 300 + random(`dx${i}`) * 1400;
      const y0 = 120 + random(`dy${i}`) * 700;
      const sp = 0.15 + random(`ds${i}`) * 0.35;
      const x = x0 + Math.sin(frame * 0.02 + i) * 18 + frame * sp * 0.4;
      const y = y0 - frame * sp;
      const r = 1 + random(`dr${i}`) * 2.2;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(frame * 0.05 + i * 1.3));
      const col = i % 2 ? palette.neonBlue : palette.neonPurple;
      return <circle key={i} cx={x} cy={y} r={r} fill={col} opacity={0.35 * tw * light} />;
    })}
  </g>
);

/** Out-of-focus foreground plant leaves and bokeh — sells the 2.5D depth. */
export const Foreground: React.FC<{ light: number; neon: number }> = ({ light, neon }) => (
  <g filter="url(#blur8)">
    <g transform="translate(-40 1110)">
      <path d="M 0 0 C 30 -160 120 -260 230 -300 C 200 -190 130 -80 0 0 Z" fill="#0a1714" />
      <path d="M 40 0 C 110 -110 230 -170 330 -170 C 270 -90 170 -30 40 0 Z" fill="#0c1d19" />
      <path d="M 0 -20 C -20 -150 10 -280 80 -380 C 100 -260 80 -130 0 -20 Z" fill="#081310" />
      <path d="M 230 -300 C 200 -190 130 -80 0 0" stroke={palette.neonPurple} strokeOpacity={0.25 * neon + 0.05} strokeWidth={4} fill="none" />
    </g>
    <circle cx={1800} cy={1010} r={60} fill={palette.neonPurple} opacity={0.12 * light} filter="url(#blur24)" />
    <circle cx={1680} cy={1060} r={40} fill={palette.neonBlue} opacity={0.1 * light} filter="url(#blur14)" />
  </g>
);

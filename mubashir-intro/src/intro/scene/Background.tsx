import React from "react";
import { palette } from "../config";

type Props = { light: number; neon: number; frame: number };

/** Back wall, slat panel, shelf, floor and rug (far depth layer). */
export const Background: React.FC<Props> = ({ light, neon, frame }) => {
  const slats = Array.from({ length: 22 }, (_, i) => 1190 + i * 27);
  return (
    <g>
      {/* Wall */}
      <rect x={-400} y={-300} width={2720} height={1110} fill="url(#wallGrad)" />
      {/* Ceiling cove light — very soft */}
      <rect x={-400} y={-300} width={2720} height={330} fill={palette.accentPurple} opacity={0.05 * light} filter="url(#blur40)" />

      {/* Wood slat acoustic panel behind the desk */}
      <g>
        <rect x={1176} y={60} width={600} height={750} fill="#0d0b15" />
        {slats.map((x) => (
          <rect key={x} x={x} y={66} width={19} height={744} rx={2} fill="url(#slatGrad)" />
        ))}
        {/* Light grazing the slats from the monitor + neon */}
        <rect x={1176} y={60} width={600} height={750} fill={palette.monitorGlow} opacity={0.06 * light} />
        <ellipse cx={1400} cy={520} rx={360} ry={260} fill="url(#softBlue)" opacity={0.16 * light} />
      </g>

      {/* Neon wash on the wall */}
      <ellipse cx={890} cy={240} rx={640} ry={260} fill="url(#softPurple)" opacity={0.28 * neon} />
      <ellipse cx={700} cy={230} rx={380} ry={180} fill="url(#softBlue)" opacity={0.22 * neon} />
      <ellipse cx={890} cy={300} rx={900} ry={420} fill="url(#softPurple)" opacity={0.08 * light} />

      {/* Floating shelf (left) */}
      <g>
        <rect x={150} y={500} width={300} height={14} rx={3} fill={palette.woodLight} />
        <rect x={150} y={514} width={300} height={6} fill="#0a0910" opacity={0.6} />
        <rect x={150} y={498} width={300} height={2} fill={palette.neonPurple} opacity={0.25 * neon + 0.05} />
        {/* books */}
        <rect x={180} y={420} width={18} height={80} rx={2} fill="#2b2747" />
        <rect x={200} y={430} width={16} height={70} rx={2} fill="#3a2f5c" />
        <rect x={218} y={424} width={20} height={76} rx={2} fill="#1f2a4a" />
        <rect x={241} y={436} width={14} height={64} rx={2} fill="#4a3a6e" transform="rotate(12 248 500)" />
        {/* small plant */}
        <path d="M330 500 L338 466 L368 466 L376 500 Z" fill="#2a2638" />
        <path d="M352 468 C330 440 326 420 338 404 C348 424 354 444 352 468 Z" fill="#1f3a34" />
        <path d="M354 468 C362 434 380 420 396 420 C388 440 374 458 354 468 Z" fill="#24443c" />
        <path d="M352 468 C344 448 316 438 304 444 C318 458 336 466 352 468 Z" fill="#1a322d" />
        {/* LED cube */}
        <rect x={400} y={470} width={30} height={30} rx={5} fill="#1a1530" />
        <rect x={400} y={470} width={30} height={30} rx={5} fill={palette.accentPurple}
          opacity={(0.35 + 0.15 * Math.sin(frame * 0.08)) * light} />
        <rect x={392} y={462} width={46} height={46} rx={10} fill={palette.accentPurple}
          opacity={0.25 * light} filter="url(#blur8)" />
      </g>

      {/* Minimal framed art (right of shelf) — abstract */}
      <g opacity={0.9}>
        <rect x={250} y={170} width={170} height={220} rx={4} fill="#0e0d1a" stroke="#2a2740" strokeWidth={6} />
        <circle cx={335} cy={260} r={46} fill="none" stroke={palette.neonPurple} strokeOpacity={0.35} strokeWidth={3} />
        <path d="M270 360 C310 320 360 340 400 300" stroke={palette.neonBlue} strokeOpacity={0.3} strokeWidth={3} fill="none" />
      </g>

      {/* Baseboard */}
      <rect x={-400} y={796} width={2720} height={10} fill="#0e0e1d" />
      {/* Floor */}
      <rect x={-400} y={806} width={2720} height={600} fill="url(#floorGrad)" />
      {/* subtle floor planks */}
      {Array.from({ length: 7 }, (_, i) => (
        <line key={i} x1={-400} x2={2320} y1={830 + i * i * 9 + i * 14} y2={830 + i * i * 9 + i * 14}
          stroke="#ffffff" strokeOpacity={0.025} strokeWidth={2} />
      ))}
      {/* RGB reflection under desk + neon reflection */}
      <ellipse cx={1450} cy={840} rx={520} ry={60} fill="url(#softPurple)" opacity={0.35 * light} />
      <ellipse cx={1300} cy={830} rx={300} ry={36} fill="url(#softBlue)" opacity={0.3 * light} />
      <ellipse cx={880} cy={830} rx={520} ry={40} fill="url(#softPurple)" opacity={0.12 * neon} />

      {/* Rug */}
      <ellipse cx={900} cy={930} rx={470} ry={92} fill="#14132a" />
      <ellipse cx={900} cy={930} rx={470} ry={92} fill="none" stroke="#2a2550" strokeWidth={4} />
      <ellipse cx={900} cy={930} rx={430} ry={78} fill="none" stroke="#211d40" strokeWidth={2} strokeDasharray="2 10" />
    </g>
  );
};

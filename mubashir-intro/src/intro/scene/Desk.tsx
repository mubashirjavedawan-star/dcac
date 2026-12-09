import React from "react";
import { palette } from "../config";

type Props = { frame: number; light: number; neon: number; mouse: { x: number; y: number } };

const SCREEN = "1168,330 1612,306 1612,592 1168,574";
const SCREEN_INNER = "1178,339 1602,316 1602,582 1178,565";

/** Synthwave-style abstract game scene on the monitor (no text). */
const ScreenContent: React.FC<{ frame: number }> = ({ frame }) => {
  const gridShift = (frame * 1.4) % 24;
  return (
    <g>
      <clipPath id="screenClip">
        <polygon points={SCREEN_INNER} />
      </clipPath>
      <g clipPath="url(#screenClip)">
        <rect x={1170} y={300} width={440} height={300} fill="url(#screenSky)" />
        {/* stars */}
        {[[1220, 360], [1300, 345], [1450, 352], [1540, 370], [1260, 400], [1580, 340], [1380, 380]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={1.6} fill="#fff" opacity={0.4 + 0.4 * Math.sin(frame * 0.2 + i)} />
        ))}
        {/* sun */}
        <circle cx={1395} cy={470} r={70} fill="url(#sunGrad)" opacity={0.95} />
        <circle cx={1395} cy={470} r={95} fill="#ff9be6" opacity={0.18} filter="url(#blur14)" />
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} x={1320} y={462 + i * 12} width={150} height={3 + i} fill="#3a1a6e" />
        ))}
        {/* mountains */}
        <path d="M1170 520 L1240 462 L1290 500 L1350 452 L1420 508 L1480 470 L1540 500 L1612 448 L1612 600 L1170 600 Z" fill="#1d0f3e" />
        <path d="M1170 540 L1260 500 L1330 532 L1420 494 L1510 536 L1612 506 L1612 600 L1170 600 Z" fill="#140a2c" />
        {/* perspective grid floor */}
        <rect x={1170} y={540} width={440} height={60} fill="#0c0620" />
        {Array.from({ length: 5 }, (_, i) => {
          const y = 542 + ((i * 24 + gridShift) % 120) * 0.35;
          return <line key={i} x1={1170} x2={1612} y1={y} y2={y} stroke="#c07bff" strokeOpacity={0.6} strokeWidth={1.2} />;
        })}
        {Array.from({ length: 13 }, (_, i) => (
          <line key={i} x1={1395} y1={540} x2={1170 + i * 37 - (1395 - (1170 + i * 37)) * 1.5} y2={600}
            stroke="#c07bff" strokeOpacity={0.5} strokeWidth={1} />
        ))}
        {/* soft UI frame hint */}
        <rect x={1192} y={352} width={70} height={8} rx={4} fill="#ffffff" opacity={0.12} />
        <rect x={1192} y={366} width={44} height={6} rx={3} fill="#ffffff" opacity={0.08} />
        {/* glass reflection */}
        <path d="M1178 339 L1330 331 L1240 565 L1178 565 Z" fill="#ffffff" opacity={0.04} />
      </g>
    </g>
  );
};

/** Desk, monitor, peripherals, mic arm, mug, PC tower (mid layer, behind character). */
export const Desk: React.FC<Props> = ({ frame, light, neon, mouse }) => {
  const steam = (i: number) => {
    const t = ((frame + i * 26) % 78) / 78;
    return { y: -t * 60, o: Math.sin(t * Math.PI) * 0.22, x: Math.sin(t * 6 + i) * 6 };
  };
  const fanHue = (i: number) => (Math.sin(frame * 0.05 + i) + 1) / 2;
  return (
    <g>
      {/* Monitor glow on wall */}
      <ellipse cx={1390} cy={450} rx={330} ry={210} fill="url(#softBlue)" opacity={0.28 * light} />

      {/* PC tower */}
      <g>
        <rect x={1690} y={412} width={150} height={228} rx={8} fill="#0f0f18" stroke="#2a2b3c" strokeWidth={3} />
        <rect x={1700} y={424} width={118} height={204} rx={4} fill="#0b0b14" />
        {[0, 1, 2].map((i) => {
          const h = fanHue(i);
          const col = h > 0.5 ? palette.neonPurple : palette.neonBlue;
          return (
            <g key={i}>
              <circle cx={1759} cy={462 + i * 64} r={26} fill={col} opacity={0.25 * light} filter="url(#blur8)" />
              <circle cx={1759} cy={462 + i * 64} r={24} fill="none" stroke={col} strokeWidth={3} opacity={0.8 * light} />
              <g transform={`rotate(${frame * 9 + i * 40} 1759 ${462 + i * 64})`} opacity={0.5}>
                {[0, 72, 144, 216, 288].map((a) => (
                  <path key={a} d={`M1759 ${462 + i * 64} q 6 -12 0 -20`} stroke="#3a3b52" strokeWidth={6} strokeLinecap="round"
                    transform={`rotate(${a} 1759 ${462 + i * 64})`} fill="none" />
                ))}
              </g>
            </g>
          );
        })}
        <rect x={1830} y={420} width={4} height={210} fill={palette.accentPurple} opacity={0.6 * light} />
      </g>

      {/* Mic boom arm */}
      <g stroke="#2c2d3e" strokeWidth={7} strokeLinecap="round" fill="none">
        <path d="M1668 620 L1690 470 L1612 410" />
      </g>
      <g>
        <rect x={1588} y={386} width={34} height={74} rx={16} fill="#1b1b27" transform="rotate(-22 1605 423)" />
        <rect x={1592} y={394} width={26} height={40} rx={12} fill="#2a2a38" transform="rotate(-22 1605 423)" />
        <circle cx={1690} cy={470} r={6} fill="#3a3b50" />
      </g>

      {/* Desk top */}
      <path d="M1040 616 L2000 612 L2000 660 L998 664 Z" fill={palette.woodLight} />
      <path d="M1040 616 L2000 612 L2000 622 L1034 626 Z" fill="#ffffff" opacity={0.04} />
      {/* Front edge */}
      <path d="M998 664 L2000 660 L2000 688 L998 690 Z" fill={palette.wood} />
      {/* Under-desk RGB strip */}
      <rect x={1004} y={688} width={1000} height={4} fill="url(#rgbStrip)" opacity={0.9 * light} />
      <rect x={1004} y={684} width={1000} height={30} fill="url(#rgbStrip)" opacity={0.4 * light} filter="url(#blur14)" />
      {/* Legs */}
      <rect x={1012} y={690} width={34} height={214} fill="#121220" />
      <rect x={1012} y={690} width={4} height={214} fill={palette.accentPurple} opacity={0.25 * light} />
      <rect x={1790} y={690} width={34} height={214} fill="#121220" />

      {/* Monitor light bar cone */}
      <path d="M1200 318 L1580 300 L1700 640 L1090 650 Z" fill="#cfe4ff" opacity={0.035 * light} />
      {/* Desk mat */}
      <path d="M1056 624 L1520 620 L1530 656 L1040 660 Z" fill="#171528" stroke={palette.accentPurple} strokeOpacity={0.35 * light} strokeWidth={1.5} />

      {/* Monitor stand */}
      <path d="M1360 628 L1440 626 L1446 636 L1352 638 Z" fill="#2a2b3a" />
      <rect x={1388} y={560} width={22} height={70} fill="#24253a" />
      {/* Monitor */}
      <polygon points={SCREEN} fill="#0c0c14" stroke="#2c2d40" strokeWidth={3} strokeLinejoin="round" />
      <ScreenContent frame={frame} />
      <polygon points={SCREEN_INNER} fill="#000" opacity={1 - light} />
      {/* Screen bloom */}
      <polygon points={SCREEN_INNER} fill="#9a7bff" opacity={0.25 * light} filter="url(#blur24)" />
      {/* Light bar on top of monitor */}
      <path d="M1270 322 L1530 309" stroke="#30324a" strokeWidth={9} strokeLinecap="round" />
      <path d="M1276 326 L1524 313" stroke="#dfeaff" strokeWidth={2} opacity={0.7 * light} />

      {/* Keyboard */}
      <g>
        <path d="M1150 636 L1360 632 L1370 654 L1140 658 Z" fill="url(#rgbStrip)" opacity={0.35 * light} filter="url(#blur8)" />
        <path d="M1150 634 L1360 630 L1368 650 L1142 654 Z" fill="#1d1d2c" stroke="#33344a" strokeWidth={1.5} />
        {Array.from({ length: 4 }, (_, r) => (
          <line key={r} x1={1152 - r * 2} x2={1360 + r * 2} y1={637 + r * 4} y2={633 + r * 4}
            stroke="#3b3d57" strokeWidth={2.4} strokeDasharray="9 3" />
        ))}
      </g>

      {/* Mouse (moved by the character's hand) */}
      <g transform={`translate(${mouse.x} ${mouse.y})`}>
        <ellipse cx={0} cy={4} rx={16} ry={5} fill={palette.accentPurple} opacity={0.45 * light} filter="url(#blur4)" />
        <ellipse cx={0} cy={0} rx={15} ry={7} fill="#20202e" />
        <ellipse cx={-2} cy={-2} rx={6} ry={2} fill="#ffffff" opacity={0.15} />
      </g>

      {/* Mug + steam */}
      <g>
        <path d="M1478 600 L1508 600 L1506 638 L1480 638 Z" fill="#e7e3ef" />
        <path d="M1478 600 L1508 600 L1506 638 L1480 638 Z" fill={palette.accentPurple} opacity={0.25 + 0.2 * neon} />
        <path d="M1507 608 C1520 608 1520 628 1506 628" stroke="#d9d4e4" strokeWidth={4} fill="none" />
        {[0, 1, 2].map((i) => {
          const s = steam(i);
          return (
            <path key={i} d={`M${1490 + s.x} ${594 + s.y} c -8 -10 8 -18 0 -28`} stroke="#ffffff" strokeOpacity={s.o * light}
              strokeWidth={4} strokeLinecap="round" fill="none" filter="url(#blur2)" />
          );
        })}
      </g>

      {/* Drawing tablet (creative workspace) */}
      <path d="M1560 628 L1660 626 L1668 646 L1556 648 Z" fill="#1a1a26" stroke="#2d2e44" strokeWidth={1.5} />
      <path d="M1574 632 L1640 631 L1645 642 L1570 643 Z" fill="#232336" />
      <path d="M1600 622 L1650 610" stroke="#c9c6d6" strokeWidth={3} strokeLinecap="round" />
    </g>
  );
};

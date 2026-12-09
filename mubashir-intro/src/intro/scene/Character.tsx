import React from "react";
import { Easing } from "remotion";
import { palette as P, timing } from "../config";
import { ik2, lerp, prog, rot, wobble } from "../lib/anim";

/* ---------------------------------------------------------------------------
 * Character rig. All poses are derived from the frame so the animation is
 * fully deterministic. Edit `timing` in config.ts to retime the performance.
 * ------------------------------------------------------------------------- */

const HIP = { x: 890, y: 705 };
const NEAR_SHOULDER = { x: 872, y: 540 };
const FAR_SHOULDER = { x: 948, y: 534 };
const HEAD = { x: 914, y: 434 };
const ARMREST_WRIST = { x: 968, y: 630 };
const FAR_REST_WRIST = { x: 1010, y: 688 };

const mouseAt = (f: number) => ({
  x: 1094 + wobble(f, 0.09, 1) * 5,
  y: 650 + wobble(f, 0.07, 3) * 1.5,
});

export const characterPose = (frame: number) => {
  const lean = prog(frame, timing.leanBack, Easing.bezier(0.5, 0, 0.25, 1));
  const breathe = Math.sin(frame * 0.11) * 0.6;
  const L = lerp(6, -3, lean) + breathe * 0.4;

  const handP = prog(frame, timing.handToArmrest, Easing.bezier(0.55, 0, 0.3, 1));
  const workFrame = Math.min(frame, timing.mouseWork[1]);
  const mouse = mouseAt(workFrame);
  const near = {
    x: lerp(mouse.x - 26, ARMREST_WRIST.x, handP),
    y: lerp(mouse.y - 5, ARMREST_WRIST.y, handP) - Math.sin(handP * Math.PI) * 16,
  };
  const farP = prog(frame, [timing.handToArmrest[0] + 6, timing.handToArmrest[1] + 10]);
  const typing = (1 - farP) * Math.max(0, Math.sin(frame * 0.9)) * 2;
  const far = {
    x: lerp(1150, FAR_REST_WRIST.x, farP),
    y: lerp(646 - typing, FAR_REST_WRIST.y, farP) - Math.sin(farP * Math.PI) * 10,
  };

  const turn = prog(frame, timing.headTurn, Easing.bezier(0.45, 0, 0.15, 1));
  const smile = prog(frame, timing.smile);
  const nodP = prog(frame, timing.nod, Easing.linear);
  const nod = Math.sin(nodP * Math.PI) * 5;

  // blinks: short 5-frame blinks at fixed moments
  const blinkAt = [62, 150, 206];
  let blink = 0;
  for (const b of blinkAt) {
    const d = frame - b;
    if (d >= 0 && d <= 5) blink = Math.max(blink, Math.sin((d / 5) * Math.PI));
  }

  const handRot = handP * 32;
  return { L, near, far, turn, smile, nod, blink, mouse, handRot };
};

type Pose = ReturnType<typeof characterPose>;

/** Tapered limb with rounded ends between two points. */
const limb = (ax: number, ay: number, bx: number, by: number, wa: number, wb: number) => {
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const nx = -(by - ay) / len;
  const ny = (bx - ax) / len;
  const ra = wa / 2;
  const rb = wb / 2;
  return `M ${ax + nx * ra} ${ay + ny * ra} L ${bx + nx * rb} ${by + ny * rb}
    A ${rb} ${rb} 0 0 0 ${bx - nx * rb} ${by - ny * rb} L ${ax - nx * ra} ${ay - ny * ra}
    A ${ra} ${ra} 0 0 0 ${ax + nx * ra} ${ay + ny * ra} Z`;
};

/* ------------------------------ Head (anime style) ----------------------- */
const Head: React.FC<{ pose: Pose; neon: number; light: number }> = ({ pose, neon, light }) => {
  const t = pose.turn;
  const fx = lerp(15, 3, t); // feature centre: 3/4 (towards monitor) -> camera
  const sh = (fx - 9) * 0.7; // bangs follow the turn
  const chinX = lerp(17, 4, t);
  const earX = lerp(-24, -42, t);
  const gaze = lerp(3.2, 0.3, t);
  const farEyeScale = lerp(0.68, 0.96, t);
  const eyeOpen = Math.max(0.06, 1 - pose.blink);
  const s = pose.smile;
  const cheekR = lerp(47, 43, t);

  const face = `M -44 -40 L ${cheekR} -40 L ${cheekR + 1} 2 C ${cheekR} 18 ${cheekR - 8} 32 ${cheekR - 16} 44
    L ${chinX} 70 C ${chinX - 6} 70 ${chinX - 14} 66 ${chinX - 20} 60 L ${-24 - t * 4} 46 C -36 34 -43 18 -44 -2 Z`;

  const Eye: React.FC<{ x: number; sx: number; far?: boolean }> = ({ x, sx, far }) => (
    <g transform={`translate(${x} 0) scale(${sx * 1.18} 1.18)`}>
      <g transform={`scale(1 ${eyeOpen})`}>
        <clipPath id={far ? "eyeClipFar" : "eyeClipNear"}>
          <path d="M -11 1 C -8 -7 6 -9 12 -3 C 9 5 -6 7 -11 1 Z" />
        </clipPath>
        <path d="M -11 1 C -8 -7 6 -9 12 -3 C 9 5 -6 7 -11 1 Z" fill="#fbf6f1" />
        <g clipPath={`url(#${far ? "eyeClipFar" : "eyeClipNear"})`}>
          <ellipse cx={gaze} cy={-0.5} rx={5.8} ry={7.6} fill="url(#irisGrad)" />
          <ellipse cx={gaze} cy={-0.5} rx={2.6} ry={4} fill="#0c0708" />
          <rect x={-12} y={-9} width={26} height={4} fill="#000" opacity={0.18} />
        </g>
        <circle cx={gaze + 2.2} cy={-3.4} r={1.9} fill="#fff" />
        <circle cx={gaze - 2} cy={2.8} r={0.9} fill="#fff" opacity={0.85} />
      </g>
      {/* upper lash line with a sharp outer wing */}
      <g transform={`translate(0 ${pose.blink * 4})`}>
        <path d="M -12 1.5 C -8 -8.5 7 -10.5 13 -4 L 16 -6.5 L 13.5 -1.5 C 8 -7.5 -6 -6.5 -12 1.5 Z" fill="#120b10" />
      </g>
      <path d="M -5 5.5 C -1 6.8 5 6.2 9 3.2" stroke="#7a4a3c" strokeWidth={1.2} fill="none" opacity={0.6 * eyeOpen} />
    </g>
  );

  const bangs = `M -48 -62 Q -50 -30 -42 -4 Q -36 -24 -28 -34 Q ${-24 + sh * 0.4} -14 ${-14 + sh * 0.6} -6
    Q ${-10 + sh * 0.5} -26 ${-4 + sh * 0.5} -36 Q ${4 + sh} -16 ${16 + sh} -10 Q ${14 + sh * 0.7} -28 ${20 + sh * 0.6} -38
    Q ${30 + sh} -22 ${44 + sh * 0.8} -18 Q ${40 + sh * 0.5} -34 42 -44 Q 52 -36 60 -28 Q 60 -56 52 -68 L -46 -72 Z`;

  return (
    <g>
      <defs>
        <linearGradient id="irisGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#140a08" />
          <stop offset="0.6" stopColor="#4a2a1c" />
          <stop offset="1" stopColor="#a8693a" />
        </linearGradient>
        <linearGradient id="hairGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={P.hairMid} />
          <stop offset="0.6" stopColor={P.hair} />
        </linearGradient>
      </defs>
      {/* back hair mass — voluminous anime silhouette swept back */}
      <path
        d="M -30 40 Q -44 30 -60 34 Q -54 20 -62 8 Q -72 4 -84 -2 Q -68 -14 -66 -24 Q -80 -34 -90 -50 Q -70 -50 -62 -58
           Q -70 -76 -70 -92 Q -52 -84 -40 -88 Q -34 -102 -20 -112 Q -10 -98 4 -100 Q 18 -112 38 -116 Q 34 -102 40 -94
           Q 58 -98 76 -92 Q 64 -82 62 -72 Q 74 -64 80 -52 Q 66 -52 58 -44 L 52 -10 L 20 -30 Z"
        fill="url(#hairGrad)"
      />
      {/* far ear */}
      <path d="M 42 -6 C 50 -8 52 10 44 16 Z" fill={P.skinShade} opacity={Math.max(0, (t - 0.55) * 2.2)} />
      {/* face */}
      <path d={face} fill={P.skin} />
      <clipPath id="faceClip">
        <path d={face} />
      </clipPath>
      <g clipPath="url(#faceClip)">
        {/* cel shadow on the back side + under the bangs */}
        <path d={`M -60 -60 L ${earX + 8 - t * 4} -60 C ${earX + 2} 0 ${earX + 10} 34 ${chinX - 22} 76 L -60 80 Z`} fill={P.skinShade} opacity={0.85} />
        <path d={`M -60 -60 L 70 -60 L 70 -12 L ${30 + sh} -14 L ${10 + sh} -6 L -10 -8 L -60 -2 Z`} fill={P.skinShade} opacity={0.75} />
        {/* soft blush + light */}
        <ellipse cx={fx - 18} cy={18} rx={9} ry={4} fill="#f08f86" opacity={0.25} filter="url(#blur4)" />
        <rect x={-60} y={-80} width={140} height={170} fill="url(#rimRight)" opacity={0.5 * light} />
        <rect x={-60} y={-80} width={140} height={170} fill="url(#rimTop)" opacity={0.7 * neon} />
      </g>
      {/* jaw edge highlight */}
      <path d={`M ${cheekR - 16} 44 L ${chinX} 70`} stroke={P.monitorGlow} strokeOpacity={0.35 * light} strokeWidth={1.6} />
      {/* near ear */}
      <path d={`M ${earX + 4} -8 C ${earX - 8} -12 ${earX - 10} 14 ${earX + 2} 20 Z`} fill={P.skin} />
      <path d={`M ${earX + 1} -4 C ${earX - 4} 0 ${earX - 4} 10 ${earX + 1} 14`} stroke={P.skinDeep} strokeWidth={1.6} fill="none" />
      {/* nose (minimal anime) */}
      <path d={`M ${fx + 7} 10 L ${fx + 10 + (1 - t) * 3} 21 L ${fx + 4} 22`} stroke={P.skinDeep} strokeWidth={1.8} fill="none"
        strokeLinecap="round" strokeLinejoin="round" />
      {/* mouth: neutral -> confident smirk */}
      <path d={`M ${fx - 6} ${36 + s * 0.5} Q ${fx + 2} ${37.5 + s * 1.5} ${fx + 9} ${35 - s * 3}`} stroke="#7d3f35" strokeWidth={2.2}
        fill="none" strokeLinecap="round" />
      {/* eyes */}
      <Eye x={fx - 17} sx={1} />
      <Eye x={fx + 20} sx={farEyeScale} far />
      {/* sharp brows */}
      <g transform={`translate(0 ${-s * 1.5})`}>
        <path d={`M ${fx - 28} -13 Q ${fx - 16} -20 ${fx - 5} -18 Q ${fx - 16} -16 ${fx - 28} -13 Z`} fill={P.hair} stroke={P.hair} strokeWidth={1.6} />
        <path d={`M ${fx + 9} -18 Q ${fx + 20} -20 ${fx + 29 - (1 - t) * 4} -14 Q ${fx + 20} -17 ${fx + 9} -18 Z`} fill={P.hair} stroke={P.hair} strokeWidth={1.4} />
      </g>
      {/* side lock over the ear */}
      <path d={`M ${earX - 8} -34 L ${earX + 2} 16 L ${earX + 8} -14 L ${earX + 14} -32 Z`} fill={P.hair} />
      {/* front bangs */}
      <path d={bangs} fill="url(#hairGrad)" />
      {/* hair shine + neon rim */}
      <path d="M -34 -74 Q -2 -90 36 -80 Q 0 -82 -34 -66 Z" fill={P.hairShine} opacity={0.45} />
      <path d="M -22 -52 Q -4 -60 14 -56 Q -4 -54 -20 -46 Z" fill={P.hairShine} opacity={0.3} />
      <path d="M -70 -92 Q -52 -84 -40 -88 Q -34 -102 -20 -112 Q -10 -98 4 -100 Q 18 -112 38 -116 Q 34 -102 40 -94 Q 58 -98 76 -92"
        stroke={P.neonPurple} strokeOpacity={0.2 + 0.6 * neon} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
    </g>
  );
};

/* ---------------------------- Limbs ------------------------------------ */
const Arm: React.FC<{
  s: { x: number; y: number };
  w: { x: number; y: number };
  l1: number;
  l2: number;
  light: number;
  neon: number;
  far?: boolean;
  handRot?: number;
}> = ({ s, w, l1, l2, light, neon, far, handRot = 0 }) => {
  const { ex, ey, wx, wy } = ik2(s.x, s.y, w.x, w.y, l1, l2, 1);
  const fa = (Math.atan2(wy - ey, wx - ex) * 180) / Math.PI;
  const base = far ? P.hoodieShade : P.hoodie;
  const shade = far ? P.hoodieDeep : P.hoodieShade;
  const skin = far ? P.skinShade : P.skin;
  return (
    <g>
      <path d={limb(s.x, s.y, ex, ey, far ? 40 : 46, far ? 34 : 38)} fill={base} />
      <path d={limb(ex, ey, wx, wy, far ? 34 : 38, far ? 28 : 31)} fill={base} />
      {!far && (
        <>
          {/* cel shadow along the underside */}
          <path d={limb(s.x + 2, s.y + 9, ex + 2, ey + 8, 22, 18)} fill={shade} opacity={0.55} />
          <path d={limb(ex + 1, ey + 8, wx, wy + 7, 18, 12)} fill={shade} opacity={0.5} />
          {/* fabric folds at the elbow */}
          <path d={`M ${ex - 10} ${ey - 8} q 8 4 14 -2 M ${ex - 6} ${ey + 2} q 7 3 12 -2`} stroke={P.hoodieDeep} strokeWidth={1.8} fill="none" opacity={0.7} />
          <path d={`M ${s.x} ${s.y - 18} L ${ex} ${ey - 16}`} stroke={P.neonPurple} strokeOpacity={0.35 * neon} strokeWidth={3} strokeLinecap="round" />
          <path d={`M ${ex + 4} ${ey - 14} L ${wx} ${wy - 13}`} stroke={P.monitorGlow} strokeOpacity={0.5 * light} strokeWidth={3} strokeLinecap="round" />
        </>
      )}
      <g transform={`translate(${wx} ${wy}) rotate(${fa})`}>
        {/* ribbed cuff */}
        <rect x={-16} y={far ? -15 : -17} width={16} height={far ? 30 : 34} rx={7} fill={shade} />
        <path d="M -12 -14 V 14 M -8 -15 V 15 M -4 -15 V 15" stroke={P.hoodieDeep} strokeWidth={1} opacity={0.6} />
        <g transform={`rotate(${handRot})`}>
          <path d="M -2 -11 C 8 -14 22 -13 30 -8 C 37 -4 38 4 33 8 C 25 12 10 12 -2 10 Z" fill={skin} />
          <path d="M 6 -12 C 10 -21 20 -20 21 -13 L 16 -10 Z" fill={skin} />
          <path d="M 2 4 C 12 9 24 9 33 7 L 33 8 C 25 12 10 12 -2 10 Z" fill={P.skinShade} opacity={far ? 0 : 0.8} />
          <path d="M 18 -4 L 31 -3 M 17 1 L 31 2" stroke={P.skinDeep} strokeWidth={1} opacity={0.6} />
        </g>
      </g>
    </g>
  );
};

const Sneaker: React.FC<{ x: number; y: number; dark?: boolean }> = ({ x, y, dark }) => (
  <g transform={`translate(${x} ${y})`} opacity={dark ? 0.8 : 1}>
    <path d="M -22 -18 C -10 -26 8 -24 20 -12 C 38 -8 60 -2 64 10 L 64 16 L -24 16 Z" fill={P.shoe} />
    <path d="M -22 -18 C -10 -26 8 -24 20 -12 L 18 -2 C 6 -6 -10 -6 -22 -4 Z" fill="#cfcddc" />
    <rect x={-26} y={10} width={92} height={11} rx={5} fill="#8e8ba0" />
    <rect x={-26} y={10} width={92} height={3} rx={1.5} fill="#ffffff" opacity={0.6} />
    <path d="M -4 2 C 12 3 30 6 46 8" stroke={P.accentPurple} strokeWidth={4.5} strokeLinecap="round" fill="none" />
    <path d="M 22 -10 L 28 -4 M 30 -8 L 34 -2" stroke="#9a97ab" strokeWidth={2} />
  </g>
);

/* ---------------------------- Gaming chair ------------------------------ */
const ChairBack: React.FC<{ neon: number; light: number }> = ({ neon, light }) => {
  const back =
    "M 774 336 C 772 298 804 284 846 284 C 888 284 916 298 914 336 L 912 452 C 926 466 926 506 914 520 L 910 694 C 910 716 880 726 846 726 C 812 726 782 716 780 694 L 778 520 C 766 506 766 466 778 452 Z";
  return (
    <g>
      <defs>
        <linearGradient id="leather" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0c0c12" />
          <stop offset="0.45" stopColor="#1d1d29" />
          <stop offset="1" stopColor="#101017" />
        </linearGradient>
        <linearGradient id="bolster" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6d45e0" />
          <stop offset="1" stopColor="#3a2380" />
        </linearGradient>
      </defs>
      <path d={back} fill="url(#leather)" />
      {/* side bolsters (purple leather panels) */}
      <path d="M 778 452 C 766 466 766 506 778 520 L 780 694 C 782 712 796 720 806 722 L 802 340 C 790 344 780 350 778 360 Z" fill="url(#bolster)" opacity={0.9} />
      <path d="M 912 452 C 926 466 926 506 914 520 L 910 694 C 908 712 896 720 886 722 L 888 340 C 900 344 910 350 912 360 Z" fill="url(#bolster)" opacity={0.75} />
      {/* centre panel with quilted stitching */}
      <path d="M 818 340 L 872 340 L 874 700 L 816 700 Z" fill="#17171f" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d={`M 820 ${430 + i * 22} L 872 ${430 + i * 22}`} stroke="#2c2c3a" strokeWidth={1.5} strokeDasharray="3 3" />
      ))}
      <path d="M 818 340 L 816 700 M 872 340 L 874 700" stroke={P.neonPurple} strokeWidth={1.4} strokeDasharray="4 3" opacity={0.6} />
      {/* shoulder harness slots */}
      <rect x={808} y={394} width={9} height={26} rx={4.5} fill="#050508" />
      {/* headrest pillow */}
      <rect x={810} y={344} width={70} height={42} rx={18} fill="#22222e" />
      <rect x={810} y={344} width={70} height={42} rx={18} fill="none" stroke={P.accentPurple} strokeWidth={2} opacity={0.8} />
      <rect x={818} y={350} width={54} height={6} rx={3} fill="#ffffff" opacity={0.07} />
      {/* lumbar pillow */}
      <rect x={812} y={590} width={66} height={56} rx={20} fill="#22222e" />
      <rect x={812} y={590} width={66} height={56} rx={20} fill="none" stroke={P.accentPurple} strokeWidth={2} opacity={0.7} />
      {/* top edge sheen + neon rim */}
      <path d="M 774 336 C 772 298 804 284 846 284 C 888 284 916 298 914 336" stroke="#3a3a4c" strokeWidth={3} fill="none" />
      <path d="M 774 336 C 772 298 804 284 846 284 C 888 284 916 298 914 336" stroke={P.neonPurple} strokeOpacity={0.6 * neon} strokeWidth={3} fill="none" />
      <path d="M 768 470 L 768 506" stroke={P.neonBlue} strokeOpacity={0.4 * neon + 0.1 * light} strokeWidth={3} strokeLinecap="round" />
    </g>
  );
};

/* ---------------------------- Character --------------------------------- */
export const Character: React.FC<{ frame: number; light: number; neon: number }> = ({ frame, light, neon }) => {
  const pose = characterPose(frame);
  const L = pose.L;
  const recline = Math.min(0, L) * 0.8;
  const nearS = rot(NEAR_SHOULDER.x, NEAR_SHOULDER.y, HIP.x, HIP.y, L);
  const farS = rot(FAR_SHOULDER.x, FAR_SHOULDER.y, HIP.x, HIP.y, L);
  const headTilt = lerp(5, -1, pose.turn) + pose.nod;

  const torso =
    "M 836 524 C 860 502 936 500 960 516 C 982 534 984 574 977 614 C 972 652 968 684 964 708 L 840 710 C 824 662 816 602 820 562 C 822 542 826 532 836 524 Z";

  return (
    <g>
      {/* Contact shadow */}
      <ellipse cx={920} cy={905} rx={220} ry={28} fill="#000" opacity={0.6} filter="url(#blur14)" />

      {/* Chair base: aluminium 5-star + gas lift */}
      <g>
        <defs>
          <linearGradient id="alu" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8b8ea3" />
            <stop offset="1" stopColor="#3c3e50" />
          </linearGradient>
        </defs>
        <rect x={890} y={742} width={22} height={70} rx={4} fill="#15151d" />
        <rect x={894} y={808} width={14} height={66} fill="url(#alu)" />
        {[[766, 904], [838, 928], [988, 926], [1052, 902], [908, 890]].map(([x, y]) => (
          <g key={x}>
            <path d={`M 901 874 L ${x} ${y - 12}`} stroke="url(#alu)" strokeWidth={13} strokeLinecap="round" />
            <path d={`M 901 870 L ${x} ${y - 16}`} stroke="#ffffff" strokeOpacity={0.18} strokeWidth={2} />
            <ellipse cx={x} cy={y} rx={13} ry={10} fill="#0d0d13" />
            <ellipse cx={x - 3} cy={y - 3} rx={4} ry={3} fill="#ffffff" opacity={0.12} />
          </g>
        ))}
        <ellipse cx={901} cy={874} rx={18} ry={8} fill="#2d2f40" />
        <rect x={852} y={728} width={98} height={20} rx={7} fill="#1a1b26" />
      </g>

      {/* Chair back (reclines slightly) */}
      <g transform={`rotate(${recline} 846 712)`}>
        <ChairBack neon={neon} light={light} />
      </g>

      {/* Bucket seat with raised side bolster */}
      <path d="M 796 700 C 796 684 818 678 852 678 L 1012 684 C 1036 686 1040 716 1020 728 L 810 732 C 796 730 790 714 796 700 Z" fill="#1d1d28" />
      <path d="M 808 732 L 1020 728 C 1034 722 1038 708 1032 696" stroke="#6d45e0" strokeWidth={5} fill="none" />
      <path d="M 796 700 C 796 684 818 678 852 678" stroke={P.neonPurple} strokeOpacity={0.3 + 0.3 * neon} strokeWidth={2} fill="none" />

      {/* Far leg */}
      <g opacity={0.9}>
        <path d={limb(932, 692, 1074, 700, 54, 44)} fill="#0f1017" />
        <path d={limb(1074, 700, 1098, 896, 44, 34)} fill="#0f1017" />
        <Sneaker x={1104} y={912} dark />
      </g>

      {/* Far arm (behind torso) */}
      <Arm s={farS} w={pose.far} l1={128} l2={122} light={light} neon={neon} far />

      {/* Torso + head (lean group) */}
      <g transform={`rotate(${L} ${HIP.x} ${HIP.y})`}>
        {/* hood bunched behind neck */}
        <path d="M 830 534 C 812 492 842 466 882 468 C 912 470 932 488 928 514 C 902 504 862 510 830 534 Z" fill={P.hoodieShade} />
        <path d="M 846 520 C 846 496 866 484 888 486 C 906 488 916 498 914 508 C 892 504 866 508 846 520 Z" fill={P.hoodieDeep} />
        {/* headphones band (behind neck) */}
        <path d="M 876 522 C 856 490 882 466 908 470 C 934 474 950 494 946 516" stroke="#15151d" strokeWidth={8} fill="none" />
        {/* neck with cel shadow */}
        <path d="M 896 474 L 926 470 L 930 518 L 896 520 Z" fill={P.skin} />
        <path d="M 896 474 L 926 470 L 928 496 C 916 502 904 500 896 494 Z" fill={P.skinShade} />
        {/* torso */}
        <path d={torso} fill={P.hoodie} transform={`translate(${HIP.x} ${HIP.y}) scale(1 ${1 + Math.sin(frame * 0.11) * 0.006}) translate(${-HIP.x} ${-HIP.y})`} />
        <clipPath id="torsoClip">
          <path d={torso} />
        </clipPath>
        <g clipPath="url(#torsoClip)">
          {/* cel shading: back side + under chest */}
          <path d="M 800 500 C 846 540 848 640 852 720 L 800 720 Z" fill={P.hoodieShade} />
          <path d="M 860 600 C 900 612 950 610 990 596 L 990 720 L 850 720 Z" fill={P.hoodieShade} opacity={0.45} />
          {/* folds */}
          <path d="M 870 560 q 20 14 40 6 M 900 600 q 24 10 50 0 M 862 680 q 30 -8 60 4" stroke={P.hoodieDeep} strokeWidth={2} fill="none" opacity={0.55} />
          <rect x={800} y={490} width={200} height={230} fill="url(#rimRight)" opacity={0.6 * light} />
          <rect x={800} y={490} width={200} height={230} fill="url(#rimTop)" opacity={0.9 * neon} />
          <ellipse cx={912} cy={518} rx={44} ry={12} fill={P.hoodieDeep} opacity={0.7} />
        </g>
        {/* kangaroo pocket + waistband */}
        <path d="M 884 640 C 900 632 942 630 964 634 L 968 690 L 876 694 C 878 676 880 656 884 640 Z" fill={P.hoodieShade} opacity={0.5} />
        <path d="M 884 640 C 900 632 942 630 964 634" stroke={P.hoodieLight} strokeWidth={2} fill="none" opacity={0.7} />
        <path d="M 840 694 L 965 690 L 964 710 L 840 712 Z" fill={P.hoodieShade} />
        {/* drawstrings */}
        <path d={`M 908 522 C 906 542 905 562 ${904 - pose.turn * 2} 584`} stroke="#2a2b3a" strokeWidth={3} strokeLinecap="round" fill="none" />
        <path d={`M 936 520 C 937 538 938 558 ${939 - pose.turn * 2} 576`} stroke="#2a2b3a" strokeWidth={3} strokeLinecap="round" fill="none" />
        <rect x={900 - pose.turn * 2} y={582} width={7} height={11} rx={2} fill="#6d45e0" />
        <rect x={936 - pose.turn * 2} y={574} width={7} height={11} rx={2} fill="#6d45e0" />
        {/* headphone cups on the collar */}
        <g>
          <ellipse cx={878} cy={524} rx={16} ry={21} fill="#17171f" transform="rotate(-14 878 524)" />
          <ellipse cx={878} cy={524} rx={16} ry={21} fill="none" stroke={P.neonPurple} strokeWidth={2.5}
            opacity={0.5 + 0.45 * neon} transform="rotate(-14 878 524)" />
          <ellipse cx={954} cy={518} rx={10} ry={17} fill="#121219" transform="rotate(12 954 518)" />
        </g>
        {/* head */}
        <g transform={`translate(${HEAD.x} ${HEAD.y}) rotate(${headTilt} 0 40)`}>
          <Head pose={pose} neon={neon} light={light} />
        </g>
      </g>

      {/* Near leg */}
      <g>
        <path d={limb(884, 698, 1046, 712, 62, 50)} fill={P.pants} />
        <path d={limb(1046, 712, 1060, 902, 50, 38)} fill={P.pants} />
        <path d={limb(890, 714, 1040, 726, 30, 24)} fill="#0e0f15" opacity={0.7} />
        <path d="M 892 670 L 1046 688" stroke="#34364a" strokeWidth={4} strokeLinecap="round" opacity={0.8} />
        <path d="M 1074 714 L 1080 896" stroke={P.monitorGlow} strokeOpacity={0.35 * light} strokeWidth={3} strokeLinecap="round" />
        <path d="M 1030 740 q 10 6 18 0 M 1040 820 q 8 4 14 0" stroke="#2c2e3e" strokeWidth={2} fill="none" />
        <rect x={1040} y={890} width={40} height={16} rx={6} fill="#22232f" />
        <Sneaker x={1066} y={926} />
      </g>

      {/* Near 4D armrest */}
      <g>
        <rect x={924} y={644} width={18} height={66} rx={3} fill="#15151d" />
        <rect x={928} y={648} width={3} height={58} fill="#ffffff" opacity={0.12} />
        <rect x={864} y={628} width={140} height={18} rx={9} fill="#20202b" />
        <rect x={868} y={629} width={130} height={3} rx={1.5} fill="#ffffff" opacity={0.12} />
        <rect x={864} y={642} width={140} height={4} rx={2} fill={P.accentPurple} opacity={0.6} />
      </g>

      {/* Near arm */}
      <Arm s={nearS} w={pose.near} l1={132} l2={124} light={light} neon={neon} handRot={pose.handRot} />
    </g>
  );
};

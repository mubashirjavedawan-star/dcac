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
const HEAD = { x: 914, y: 428 };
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

/* ------------------------------ Head ------------------------------------ */
const Head: React.FC<{ pose: Pose; neon: number; light: number }> = ({ pose, neon, light }) => {
  const t = pose.turn;
  const fx = lerp(17, 3, t); // feature centre shifts as the head turns to camera
  const chinX = lerp(18, 3, t);
  const earX = lerp(-22, -43, t);
  const gaze = lerp(3, 0, t);
  const farEyeScale = lerp(0.72, 1, t);
  const eyeOpen = 1 - pose.blink;
  const s = pose.smile;

  const face = `M -44 -8 C -46 -46 -18 -62 4 -62 C 32 -62 50 -42 49 -10 C 49 8 47 24 ${38 + chinX * 0.2} 40
    C ${30 + chinX * 0.3} 54 ${18 + chinX * 0.5} 63 ${chinX} 64 C -10 64 -28 56 -37 40 C -43 28 -45 14 -44 -8 Z`;
  const beard = `M ${earX + 3} 6 C ${earX + 2} 30 ${chinX - 30} 62 ${chinX} 68 C ${chinX + 26} 66 46 46 ${48 - t * 1} 18
    L ${44 - t * 2} 20 C 40 36 ${fx + 20} 50 ${fx + 2} 50 C ${fx - 14} 50 ${fx - 20} 42 ${fx - 19} 33
    C ${fx - 30} 32 ${earX + 12} 22 ${earX + 9} 6 Z`;

  const Eye: React.FC<{ x: number; sx: number }> = ({ x, sx }) => (
    <g transform={`translate(${x} -2) scale(${sx} 1)`}>
      <g transform={`scale(1 ${Math.max(0.08, eyeOpen)})`}>
        <path d="M -9 0 C -5 -6 5 -6 9 0 C 5 4 -5 4 -9 0 Z" fill="#f2ece6" />
        <circle cx={gaze} cy={0} r={4.4} fill="#3a2418" />
        <circle cx={gaze} cy={0} r={2.2} fill="#0d0806" />
        <circle cx={gaze + 1.4} cy={-1.4} r={1.1} fill="#fff" />
      </g>
      <path d="M -10 -1 C -5 -7.5 5 -7.5 10 -1" stroke="#1a1014" strokeWidth={2.6} fill="none" strokeLinecap="round"
        transform={`translate(0 ${pose.blink * 4})`} />
    </g>
  );

  return (
    <g>
      {/* back hair / fade behind ear */}
      <path d="M -47 -6 C -52 -40 -30 -70 4 -72 C 34 -72 54 -54 52 -26 L 30 -30 L -40 20 Z" fill={P.hair} />
      {/* far ear (appears as the head turns to camera) */}
      <ellipse cx={44} cy={4} rx={7} ry={12} fill={P.skinShade} opacity={Math.max(0, (t - 0.5) * 2)} />
      {/* face */}
      <path d={face} fill={P.skin} />
      {/* soft shading on the back side of the face */}
      <clipPath id="faceClip">
        <path d={face} />
      </clipPath>
      <g clipPath="url(#faceClip)">
        <ellipse cx={-40 + t * 6} cy={10} rx={30} ry={70} fill={P.skinShade} opacity={0.55} filter="url(#blur8)" />
        <rect x={-60} y={-80} width={140} height={160} fill="url(#rimRight)" opacity={0.6 * light} />
        <rect x={-60} y={-80} width={140} height={160} fill="url(#rimTop)" opacity={neon} />
        {/* side fade of the haircut */}
        <path d={`M -50 -40 L ${earX + 14} -40 L ${earX + 12} 4 L -50 18 Z`} fill={P.hair} opacity={0.55} />
      </g>
      {/* near ear */}
      <ellipse cx={earX} cy={4} rx={8} ry={13} fill={P.skin} />
      <path d={`M ${earX - 2} -4 C ${earX + 4} -2 ${earX + 4} 10 ${earX - 1} 12`} stroke={P.skinShade} strokeWidth={2.4} fill="none" />
      {/* beard + moustache (groomed) */}
      <path d={beard} fill={P.hair} opacity={0.9} />
      <path d={`M ${fx - 13} 31 C ${fx - 5} 26 ${fx + 8} 26 ${fx + 15} 31 C ${fx + 8} 32 ${fx - 5} 32 ${fx - 13} 31 Z`} fill={P.hair} />
      {/* mouth */}
      <path d={`M ${fx - 9} ${37 - s * 1.5} Q ${fx + 2} ${40 + s * 4} ${fx + 12} ${36 - s * 2.5}`} stroke="#5a2e24" strokeWidth={2.6}
        fill="none" strokeLinecap="round" />
      {/* nose */}
      <path d={`M ${fx + 5} 0 C ${fx + 8 + (1 - t) * 4} 12 ${fx + 12 + (1 - t) * 4} 18 ${fx + 6} 21 C ${fx + 2} 23 ${fx - 3} 21 ${fx - 4} 19`}
        stroke={P.skinShade} strokeWidth={2.6} fill="none" strokeLinecap="round" />
      {/* eyes + brows */}
      <Eye x={fx - 15} sx={1} />
      <Eye x={fx + 19} sx={farEyeScale} />
      <g transform={`translate(0 ${-s * 2})`}>
        <path d={`M ${fx - 26} -13 C ${fx - 20} -18 ${fx - 10} -18 ${fx - 5} -15`} stroke={P.hair} strokeWidth={4.6} strokeLinecap="round" fill="none" />
        <path d={`M ${fx + 9} -15 C ${fx + 14} -18 ${fx + 22} -18 ${fx + 28 - (1 - t) * 4} -13`} stroke={P.hair} strokeWidth={4.2} strokeLinecap="round" fill="none" />
      </g>
      {/* top hair: textured quiff swept up/right */}
      <path
        d={`M -46 -8 C -56 -46 -36 -84 -2 -88 C 12 -102 42 -104 60 -88 C 70 -78 66 -66 58 -56 C 62 -48 60 -40 54 -34
           C 46 -44 30 -46 ${fx + 6} -44 C ${fx - 12} -40 -24 -38 -34 -24 C -40 -16 -42 -10 -44 -2 Z`}
        fill={P.hair}
      />
      <path d="M -20 -70 C -4 -88 24 -96 48 -86" stroke="#2a2232" strokeWidth={3} fill="none" strokeLinecap="round" />
      <path d="M 4 -78 C 20 -92 40 -94 56 -84" stroke="#2a2232" strokeWidth={2.2} fill="none" strokeLinecap="round" />
      <path d="M -30 -50 C -14 -64 12 -70 34 -62" stroke="#2a2232" strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <path d="M -4 -90 C 20 -100 46 -96 60 -82" stroke={P.neonPurple} strokeOpacity={0.25 + 0.5 * neon} strokeWidth={3} fill="none" strokeLinecap="round" />
    </g>
  );
};

/* ---------------------------- Limbs ------------------------------------ */
const Arm: React.FC<{
  s: { x: number; y: number };
  w: { x: number; y: number };
  l1: number;
  l2: number;
  color: string;
  shade: string;
  light: number;
  far?: boolean;
  handRot?: number;
}> = ({ s, w, l1, l2, color, shade, light, far, handRot = 0 }) => {
  const { ex, ey, wx, wy } = ik2(s.x, s.y, w.x, w.y, l1, l2, 1);
  const fa = (Math.atan2(wy - ey, wx - ex) * 180) / Math.PI;
  return (
    <g>
      <path d={`M ${s.x} ${s.y} L ${ex} ${ey}`} stroke={color} strokeWidth={far ? 38 : 42} strokeLinecap="round" />
      <path d={`M ${ex} ${ey} L ${wx} ${wy}`} stroke={color} strokeWidth={far ? 32 : 36} strokeLinecap="round" />
      {!far && (
        <path d={`M ${s.x + 4} ${s.y - 14} L ${ex + 6} ${ey - 14}`} stroke={P.hoodieLight} strokeWidth={8} strokeLinecap="round" opacity={0.5} />
      )}
      {!far && <path d={`M ${ex} ${ey} L ${wx} ${wy}`} stroke="url(#rimTop)" strokeWidth={36} strokeLinecap="round" opacity={0.0} />}
      {/* cuff */}
      <g transform={`translate(${wx} ${wy}) rotate(${fa})`}>
        <rect x={-14} y={far ? -15 : -17} width={14} height={far ? 30 : 34} rx={6} fill={shade} />
        {/* hand */}
        <g transform={`rotate(${handRot})`}>
        <path d="M -2 -11 C 10 -14 24 -12 32 -6 C 38 -2 38 6 32 9 C 24 12 10 13 -2 10 Z" fill={far ? P.skinShade : P.skin} />
        <path d="M 8 -12 C 14 -20 22 -18 22 -12" fill={far ? P.skinShade : P.skin} />
        <path d="M 14 4 C 22 6 28 6 32 4" stroke={P.skinShade} strokeWidth={1.8} fill="none" opacity={0.8} />
        {!far && <path d="M -2 -11 C 10 -14 24 -12 32 -6" stroke={P.monitorGlow} strokeOpacity={0.35 * light} strokeWidth={2} fill="none" />}
        </g>
      </g>
    </g>
  );
};

const Sneaker: React.FC<{ x: number; y: number; dark?: boolean }> = ({ x, y, dark }) => (
  <g transform={`translate(${x} ${y})`} opacity={dark ? 0.85 : 1}>
    <path d="M -20 -14 C -6 -22 12 -18 22 -8 C 40 -4 60 2 62 12 L 62 18 L -22 18 Z" fill={P.shoe} />
    <rect x={-24} y={12} width={88} height={10} rx={4} fill="#9b98aa" />
    <path d="M 0 0 C 14 2 30 6 44 8" stroke={P.accentPurple} strokeWidth={4} strokeLinecap="round" fill="none" />
    <path d="M -20 -14 C -6 -22 12 -18 22 -8" stroke={P.monitorGlow} strokeOpacity={0.4} strokeWidth={2} fill="none" />
  </g>
);

/* ---------------------------- Character --------------------------------- */
export const Character: React.FC<{ frame: number; light: number; neon: number }> = ({ frame, light, neon }) => {
  const pose = characterPose(frame);
  const L = pose.L;
  const recline = Math.min(0, L) * 0.8;
  const nearS = rot(NEAR_SHOULDER.x, NEAR_SHOULDER.y, HIP.x, HIP.y, L);
  const farS = rot(FAR_SHOULDER.x, FAR_SHOULDER.y, HIP.x, HIP.y, L);
  const headTilt = lerp(5, -1, pose.turn) + pose.nod;

  const torso =
    "M 838 522 C 862 504 934 502 958 516 C 978 532 982 572 975 612 C 970 650 966 682 962 708 L 840 710 C 826 662 818 602 822 562 C 824 542 828 530 838 522 Z";

  return (
    <g>
      {/* Contact shadow */}
      <ellipse cx={920} cy={905} rx={210} ry={26} fill="#000" opacity={0.55} filter="url(#blur14)" />

      {/* Chair base */}
      <g>
        <rect x={893} y={740} width={16} height={130} fill="#3a3c4f" />
        <rect x={895} y={740} width={4} height={130} fill="#ffffff" opacity={0.15} />
        {[[770, 902], [840, 924], [985, 922], [1048, 900], [905, 888]].map(([x, y]) => (
          <g key={x}>
            <path d={`M 901 872 L ${x} ${y - 10}`} stroke="#1b1c28" strokeWidth={13} strokeLinecap="round" />
            <circle cx={x} cy={y} r={11} fill="#111119" />
          </g>
        ))}
        <rect x={860} y={728} width={84} height={18} rx={6} fill="#1d1e2b" />
      </g>

      {/* Chair back (reclines slightly when he leans back) */}
      <g transform={`rotate(${recline} 846 712)`}>
        <path d="M 784 384 C 782 330 806 310 843 310 C 880 310 900 330 898 384 L 904 690 C 904 712 880 722 846 722 C 812 722 784 712 784 690 Z"
          fill={P.chair} />
        <path d="M 784 384 C 782 330 806 310 843 310 C 880 310 900 330 898 384" stroke={P.chairLight} strokeWidth={3} fill="none" />
        <path d="M 800 350 L 804 700" stroke={P.accentPurple} strokeWidth={5} opacity={0.8} />
        <path d="M 886 350 L 890 700" stroke={P.accentPurple} strokeWidth={5} opacity={0.8} />
        <path d="M 800 350 L 804 700" stroke={P.neonPurple} strokeWidth={10} opacity={0.25 * neon + 0.1} filter="url(#blur4)" />
        <rect x={806} y={352} width={76} height={50} rx={20} fill={P.chairLight} />
        <rect x={812} y={356} width={64} height={6} rx={3} fill="#ffffff" opacity={0.06} />
        <path d="M 806 560 C 820 548 866 548 882 560 L 884 640 C 866 650 822 650 806 640 Z" fill={P.chairLight} opacity={0.7} />
        <path d="M 784 384 L 784 690" stroke={P.neonPurple} strokeOpacity={0.35 * neon} strokeWidth={3} />
      </g>

      {/* Seat */}
      <path d="M 800 700 C 800 688 820 682 852 682 L 1010 688 C 1032 690 1036 716 1018 726 L 812 730 C 798 728 794 712 800 700 Z" fill={P.chairLight} />
      <path d="M 812 730 L 1018 726" stroke={P.accentPurple} strokeWidth={3} opacity={0.7} />

      {/* Far leg */}
      <g opacity={0.92}>
        <path d="M 930 692 L 1074 698 L 1098 900" stroke="#101118" strokeWidth={50} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Sneaker x={1102} y={914} dark />
      </g>

      {/* Far arm (behind torso) */}
      <Arm s={farS} w={pose.far} l1={128} l2={122} color={P.hoodieShade} shade="#141628" light={light} far />

      {/* Torso + head (lean group) */}
      <g transform={`rotate(${L} ${HIP.x} ${HIP.y})`}>
        {/* hood bunched behind neck */}
        <path d="M 836 530 C 820 496 846 474 880 476 C 906 478 924 492 922 512 C 900 504 864 510 836 530 Z" fill={P.hoodieShade} />
        {/* headphones band (around back of neck) */}
        <path d="M 878 520 C 858 488 884 468 908 472 C 932 476 948 494 944 514" stroke="#1a1a24" strokeWidth={8} fill="none" />
        {/* neck */}
        <path d="M 892 470 L 924 466 L 928 516 L 894 518 Z" fill={P.skinShade} />
        {/* torso */}
        <path d={torso} fill={P.hoodie} transform={`translate(${HIP.x} ${HIP.y}) scale(1 ${1 + Math.sin(frame * 0.11) * 0.006}) translate(${-HIP.x} ${-HIP.y})`} />
        <clipPath id="torsoClip">
          <path d={torso} />
        </clipPath>
        <g clipPath="url(#torsoClip)">
          <ellipse cx={826} cy={620} rx={40} ry={140} fill={P.hoodieShade} filter="url(#blur14)" />
          <rect x={800} y={490} width={190} height={230} fill="url(#rimRight)" opacity={0.55 * light} />
          <rect x={800} y={490} width={190} height={230} fill="url(#rimTop)" opacity={0.8 * neon} />
          {/* collar shadow */}
          <ellipse cx={912} cy={516} rx={44} ry={12} fill="#11131f" opacity={0.7} />
        </g>
        {/* kangaroo pocket + waistband */}
        <path d="M 884 640 C 900 634 940 632 962 636 L 966 690 L 876 694 C 878 676 880 656 884 640 Z" fill={P.hoodieShade} opacity={0.6} />
        <path d="M 884 640 C 900 634 940 632 962 636" stroke={P.hoodieLight} strokeWidth={2} fill="none" opacity={0.6} />
        <path d="M 840 696 L 963 692 L 962 710 L 840 712 Z" fill={P.hoodieShade} />
        {/* drawstrings */}
        <path d={`M 908 520 C 906 540 905 560 ${904 - pose.turn * 2} 582`} stroke="#e9e6f0" strokeWidth={3.2} strokeLinecap="round" fill="none" />
        <path d={`M 934 518 C 935 536 936 556 ${937 - pose.turn * 2} 574`} stroke="#d9d6e2" strokeWidth={3.2} strokeLinecap="round" fill="none" />
        <rect x={900 - pose.turn * 2} y={580} width={6} height={10} rx={2} fill="#9a97ab" />
        <rect x={934 - pose.turn * 2} y={572} width={6} height={10} rx={2} fill="#9a97ab" />
        {/* headphone cups resting on collar */}
        <g>
          <ellipse cx={880} cy={522} rx={15} ry={20} fill="#1c1c28" transform="rotate(-14 880 522)" />
          <ellipse cx={880} cy={522} rx={15} ry={20} fill="none" stroke={P.neonPurple} strokeWidth={2.5}
            opacity={0.5 + 0.4 * neon} transform="rotate(-14 880 522)" />
          <ellipse cx={952} cy={516} rx={10} ry={17} fill="#16161f" transform="rotate(12 952 516)" />
        </g>
        {/* head */}
        <g transform={`translate(${HEAD.x} ${HEAD.y}) rotate(${headTilt} 0 40)`}>
          <Head pose={pose} neon={neon} light={light} />
        </g>
      </g>

      {/* Near leg */}
      <g>
        <path d="M 884 700 L 1046 712 L 1060 916" stroke={P.pants} strokeWidth={56} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M 892 684 L 1046 694" stroke="#262836" strokeWidth={8} strokeLinecap="round" opacity={0.7} />
        <path d="M 1076 712 L 1084 900" stroke={P.monitorGlow} strokeOpacity={0.18 * light} strokeWidth={4} strokeLinecap="round" />
        <Sneaker x={1066} y={930} />
      </g>

      {/* Near armrest */}
      <g>
        <rect x={928} y={644} width={14} height={66} fill="#1a1b26" />
        <rect x={866} y={630} width={136} height={16} rx={8} fill={P.chairLight} />
        <rect x={870} y={631} width={126} height={3} rx={1.5} fill="#ffffff" opacity={0.1} />
      </g>

      {/* Near arm */}
      <Arm s={nearS} w={pose.near} l1={132} l2={124} color={P.hoodie} shade={P.hoodieShade} light={light} handRot={pose.handRot} />
    </g>
  );
};

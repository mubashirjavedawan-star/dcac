import { Easing, interpolate } from "remotion";

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Smooth 0→1 progress between two frames using a cinematic ease. */
export const prog = (
  frame: number,
  range: readonly [number, number],
  easing: (t: number) => number = Easing.bezier(0.45, 0, 0.2, 1),
) => interpolate(frame, [range[0], range[1]], [0, 1], { ...clamp, easing });

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Two-bone IK: returns elbow + wrist positions for a target. bend = 1 / -1 picks elbow side. */
export const ik2 = (
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  l1: number,
  l2: number,
  bend = 1,
) => {
  let dx = tx - sx;
  let dy = ty - sy;
  let d = Math.hypot(dx, dy);
  const max = l1 + l2 - 0.01;
  if (d > max) {
    dx = (dx / d) * max;
    dy = (dy / d) * max;
    d = max;
  }
  const a = Math.atan2(dy, dx);
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const off = Math.acos(Math.max(-1, Math.min(1, cos))) * bend;
  const ex = sx + Math.cos(a + off) * l1;
  const ey = sy + Math.sin(a + off) * l1;
  return { ex, ey, wx: sx + dx, wy: sy + dy };
};

/** Rotate point (x,y) around (cx,cy) by deg. */
export const rot = (x: number, y: number, cx: number, cy: number, deg: number) => {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: cx + (x - cx) * c - (y - cy) * s, y: cy + (x - cx) * s + (y - cy) * c };
};

/** Cheap smooth pseudo-noise for organic idle motion. */
export const wobble = (frame: number, speed: number, seed = 0) =>
  Math.sin(frame * speed + seed) * 0.6 + Math.sin(frame * speed * 2.31 + seed * 1.7) * 0.4;

/**
 * MUBASHIR intro — single source of truth for brand text, colours and timing.
 * Tweak values here to restyle or retime the whole intro.
 */

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;
export const DURATION_IN_FRAMES = 8 * FPS; // 8 seconds

/** The neon sign text. Must stay exactly "MUBASHIR". */
export const SIGN_TEXT = "MUBASHIR";

export const palette = {
  wallTop: "#0a0b17",
  wallBottom: "#121331",
  floorTop: "#0c0c1c",
  floorBottom: "#05050b",
  neonBlue: "#4fc3ff",
  neonPurple: "#b26bff",
  neonCore: "#f2ecff",
  accentPurple: "#7b4dff",
  accentBlue: "#2f7bff",
  monitorGlow: "#5aa8ff",
  wood: "#1b1726",
  woodLight: "#2a2338",
  metal: "#2b2d3d",
  skin: "#f1c6a3",
  skinShade: "#d89e7c",
  skinLight: "#fde0c8",
  hair: "#16121f",
  hoodie: "#b9bacb",
  hoodieShade: "#7d7f99",
  hoodieLight: "#e4e4ef",
  pants: "#1a1b24",
  shoe: "#ecebf2",
  chair: "#121219",
  chairLight: "#262633",
  skinDeep: "#b97e60",
  hairMid: "#2b2442",
  hairShine: "#7b68e8",
  hoodieDeep: "#5d5f7a",
};

/** Timeline (in frames @30fps). */
export const timing = {
  fadeIn: [0, 24] as const,
  focusPull: [0, 45] as const,
  lightsUp: [0, 70] as const,
  cameraPush: [0, 200] as const,
  mouseWork: [0, 105] as const,
  leanBack: [98, 140] as const,
  handToArmrest: [100, 138] as const,
  headTurn: [128, 166] as const,
  smile: [160, 186] as const,
  nod: [172, 198] as const,
  neonIgnite: [140, 186] as const,
  blinks: [62, 206] as const,
  fadeOut: [222, 240] as const,
};

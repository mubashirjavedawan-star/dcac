# MUBASHIR — Animated Intro (Remotion)

Reusable 8-second signature intro: 1920×1080, 30 fps, H.264, no audio.

- `renders/MUBASHIR_Intro_1080p30.mp4` — YouTube 1920×1080 (holds on the last frame for a clean cut)
- `renders/MUBASHIR_Intro_FadeOut_1080p30.mp4` — same, fades to black at the end
- `renders/MUBASHIR_Intro_Vertical_1080x1920_30fps.mp4` — mobile / Shorts / Reels 1080×1920

## Project layout
```
src/Root.tsx                    compositions: MubashirIntro, MubashirIntroFadeOut, MubashirIntroVertical
src/intro/config.ts             sign text, colour palette, timeline (frames)
src/intro/MubashirIntro.tsx     2.5D parallax camera, lighting, fades
src/intro/scene/Background.tsx  wall, slat panel, shelf, art, floor, rug
src/intro/scene/NeonSign.tsx    "MUBASHIR" neon sign + ignition flicker
src/intro/scene/Desk.tsx        desk, monitor, keyboard, mouse, mic, mug, PC, tablet
src/intro/scene/Character.tsx   character rig (IK arms, head turn, blink, smile)
src/intro/scene/Atmosphere.tsx  dust particles, blurred foreground
public/fonts/                   Quicksand (SIL OFL) used by the sign
```

## Commands
```bash
npm install
npm run dev                                   # preview / tweak in Remotion Studio
npx remotion render MubashirIntro renders/MUBASHIR_Intro_1080p30.mp4
npx remotion render MubashirIntroFadeOut renders/MUBASHIR_Intro_FadeOut_1080p30.mp4
npx remotion render MubashirIntroVertical renders/MUBASHIR_Intro_Vertical_1080x1920_30fps.mp4
```
Retime the animation via `timing` in `src/intro/config.ts`; restyle via `palette`.

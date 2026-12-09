import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { timing } from "./config";
import { clamp, lerp, prog } from "./lib/anim";
import { Defs } from "./scene/Defs";
import { Background } from "./scene/Background";
import { NeonSign, neonLevel } from "./scene/NeonSign";
import { Desk } from "./scene/Desk";
import { Character, characterPose } from "./scene/Character";
import { Dust, Foreground } from "./scene/Atmosphere";

export type MubashirIntroProps = {
  /** Fade to black on the last frames (false = hold the final frame for a clean cut into the video). */
  fadeOut: boolean;
  /** "landscape" = 1920x1080 YouTube framing, "portrait" = 1080x1920 mobile framing. */
  orientation?: "landscape" | "portrait";
};

/**
 * 2.5D camera: every layer is scaled around the camera focus point.
 * Layers with a higher depth factor move/zoom more -> parallax.
 */
const useCamera = (frame: number, portrait: boolean) => {
  const p = prog(frame, timing.cameraPush, Easing.bezier(0.33, 0, 0.12, 1));
  if (portrait) {
    // Vertical framing: sign in the upper third, character centred below it.
    return {
      zoom: lerp(1.3, 1.46, p),
      fx: lerp(905, 900, p),
      fy: lerp(610, 585, p),
      driftX: lerp(40, 0, p) + Math.sin(frame * 0.025) * 2,
      driftY: lerp(-30, 0, p) + Math.cos(frame * 0.02) * 2,
    };
  }
  return {
    zoom: lerp(1.0, 1.3, p),
    fx: lerp(960, 945, p),
    fy: lerp(540, 478, p),
    driftX: lerp(90, 0, p) + Math.sin(frame * 0.025) * 3,
    driftY: lerp(-20, 0, p) + Math.cos(frame * 0.02) * 2,
  };
};

const Layer: React.FC<{ depth: number; cam: ReturnType<typeof useCamera>; children: React.ReactNode }> = ({ depth, cam, children }) => {
  const { width: WIDTH, height: HEIGHT } = useVideoConfig();
  const s = 1 + (cam.zoom - 1) * depth;
  const tx = WIDTH / 2 - cam.fx * s + cam.driftX * depth;
  const ty = HEIGHT / 2 - cam.fy * s + cam.driftY * depth;
  return <g transform={`translate(${tx} ${ty}) scale(${s})`}>{children}</g>;
};

export const MubashirIntro: React.FC<MubashirIntroProps> = ({ fadeOut, orientation = "landscape" }) => {
  const frame = useCurrentFrame();
  const { width: WIDTH, height: HEIGHT } = useVideoConfig();
  const cam = useCamera(frame, orientation === "portrait");
  const light = interpolate(frame, timing.lightsUp, [0.25, 1], { ...clamp, easing: Easing.bezier(0.4, 0, 0.2, 1) });
  const neon = neonLevel(frame);
  const pose = characterPose(frame);
  const blur = interpolate(frame, timing.focusPull, [10, 0], { ...clamp, easing: Easing.bezier(0.3, 0, 0.2, 1) });
  const fadeInO = interpolate(frame, timing.fadeIn, [1, 0], clamp);
  const fadeOutO = fadeOut ? interpolate(frame, timing.fadeOut, [0, 1], clamp) : 0;
  // A gentle light "pulse" across the room when the sign settles
  const flash = interpolate(frame, [timing.neonIgnite[1] - 6, timing.neonIgnite[1] + 4, timing.neonIgnite[1] + 30], [0, 0.07, 0], clamp);

  return (
    <AbsoluteFill style={{ backgroundColor: "#04040a" }}>
      <AbsoluteFill style={{ filter: blur > 0.05 ? `blur(${blur}px)` : undefined }}>
        <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
          <Defs />
          <Layer depth={0.8} cam={cam}>
            <Background light={light} neon={neon} frame={frame} />
            {/* In portrait the sign is scaled so the full name fits the narrow frame */}
            <g transform={orientation === "portrait" ? "translate(890 226) scale(0.8) translate(-890 -226)" : undefined}>
              <NeonSign frame={frame} light={light} />
            </g>
          </Layer>
          <Layer depth={1} cam={cam}>
            <Desk frame={frame} light={light} neon={neon} mouse={pose.mouse} />
            <Character frame={frame} light={light} neon={neon} />
          </Layer>
          <Layer depth={1.12} cam={cam}>
            <Dust frame={frame} light={light} />
          </Layer>
          <Layer depth={1.45} cam={cam}>
            <Foreground light={light} neon={neon} />
          </Layer>
          {/* screen-space grading */}
          <rect width={WIDTH} height={HEIGHT} fill="#000" opacity={(1 - light) * 0.55} />
          <rect width={WIDTH} height={HEIGHT} fill="#b26bff" opacity={flash} style={{ mixBlendMode: "screen" }} />
          <rect width={WIDTH} height={HEIGHT} fill="url(#vignette)" />
        </svg>
      </AbsoluteFill>
      <AbsoluteFill style={{ backgroundColor: "#000", opacity: Math.max(fadeInO, fadeOutO) }} />
    </AbsoluteFill>
  );
};

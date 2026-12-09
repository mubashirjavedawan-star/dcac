import { Composition } from "remotion";
import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";
import { MubashirIntro } from "./intro/MubashirIntro";
import { DURATION_IN_FRAMES, FPS, HEIGHT, WIDTH } from "./intro/config";

loadFont({ family: "Quicksand", url: staticFile("fonts/Quicksand-500.woff2"), weight: "500" });

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* Holds the final frame — cut straight into your video. */}
      <Composition
        id="MubashirIntro"
        component={MubashirIntro}
        durationInFrames={DURATION_IN_FRAMES}
        fps={FPS}
        width={WIDTH}
        height={HEIGHT}
        defaultProps={{ fadeOut: false }}
      />
      {/* Same intro with a soft fade to black at the end. */}
      <Composition
        id="MubashirIntroFadeOut"
        component={MubashirIntro}
        durationInFrames={DURATION_IN_FRAMES}
        fps={FPS}
        width={WIDTH}
        height={HEIGHT}
        defaultProps={{ fadeOut: true }}
      />
      {/* Mobile / Shorts / Reels / TikTok — 1080x1920 vertical. */}
      <Composition
        id="MubashirIntroVertical"
        component={MubashirIntro}
        durationInFrames={DURATION_IN_FRAMES}
        fps={FPS}
        width={HEIGHT}
        height={WIDTH}
        defaultProps={{ fadeOut: false, orientation: "portrait" as const }}
      />
    </>
  );
};

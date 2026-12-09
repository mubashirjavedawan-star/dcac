import React from "react";
import { palette } from "../config";

/** Shared SVG filters + gradients used across the scene. */
export const Defs: React.FC = () => (
  <defs>
    {[2, 4, 8, 14, 24, 40, 70].map((s) => (
      <filter key={s} id={`blur${s}`} x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation={s} />
      </filter>
    ))}

    <linearGradient id="wallGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={palette.wallTop} />
      <stop offset="1" stopColor={palette.wallBottom} />
    </linearGradient>
    <linearGradient id="floorGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={palette.floorTop} />
      <stop offset="1" stopColor={palette.floorBottom} />
    </linearGradient>
    <linearGradient id="neonGrad" gradientUnits="userSpaceOnUse" x1="520" y1="0" x2="1260" y2="0">
      <stop offset="0" stopColor={palette.neonBlue} />
      <stop offset="0.55" stopColor="#8a8bff" />
      <stop offset="1" stopColor={palette.neonPurple} />
    </linearGradient>
    <linearGradient id="rgbStrip" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor={palette.accentBlue} />
      <stop offset="0.5" stopColor={palette.accentPurple} />
      <stop offset="1" stopColor={palette.accentBlue} />
    </linearGradient>
    <radialGradient id="softPurple">
      <stop offset="0" stopColor={palette.neonPurple} stopOpacity="0.9" />
      <stop offset="1" stopColor={palette.neonPurple} stopOpacity="0" />
    </radialGradient>
    <radialGradient id="softBlue">
      <stop offset="0" stopColor={palette.neonBlue} stopOpacity="0.9" />
      <stop offset="1" stopColor={palette.neonBlue} stopOpacity="0" />
    </radialGradient>
    <radialGradient id="softWhite">
      <stop offset="0" stopColor="#ffffff" stopOpacity="1" />
      <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="rimRight" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0.55" stopColor={palette.monitorGlow} stopOpacity="0" />
      <stop offset="1" stopColor={palette.monitorGlow} stopOpacity="0.75" />
    </linearGradient>
    <linearGradient id="rimTop" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={palette.neonPurple} stopOpacity="0.55" />
      <stop offset="0.35" stopColor={palette.neonPurple} stopOpacity="0" />
    </linearGradient>
    <linearGradient id="slatGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#15121f" />
      <stop offset="1" stopColor="#1d1828" />
    </linearGradient>
    <linearGradient id="screenSky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#0d0a2a" />
      <stop offset="0.6" stopColor="#3a1a6e" />
      <stop offset="1" stopColor="#7a3fb0" />
    </linearGradient>
    <linearGradient id="sunGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#ffd2f4" />
      <stop offset="1" stopColor="#b66bff" />
    </linearGradient>
    <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.75">
      <stop offset="0.55" stopColor="#000" stopOpacity="0" />
      <stop offset="1" stopColor="#000" stopOpacity="0.85" />
    </radialGradient>
  </defs>
);

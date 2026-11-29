import { ImageResponse } from "next/og";

// Home-screen / Apple touch icon: the BrainSpark mark on the warm canvas colour.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#fbf8f5",
        }}
      >
        <svg width="124" height="124" viewBox="0 0 32 32">
          <path d="M0 2h32L16 30Z" fill="#f97316" />
          <path d="M9 6h14l-7 12.25Z" fill="#ffffff" />
        </svg>
      </div>
    ),
    size,
  );
}

import { getPlatform } from "../../lib/platform";

const platform = getPlatform();

// iOS keeps Apple's own emoji. Android draws Noto 3D artwork behind the glyph
// (same as the design's e3d(): file name is the code points, minus FE0F, joined by "_").
function noto3dUrl(char: string) {
  const cps = Array.from(char)
    .map((c) => c.codePointAt(0)!)
    .filter((cp) => cp !== 0xfe0f)
    .map((cp) => cp.toString(16))
    .join("_");
  return `${import.meta.env.BASE_URL}assets/emoji3d/emoji_u${cps}.webp`;
}

export default function Emoji({
  char,
  className = "",
}: {
  char: string;
  className?: string;
}) {
  if (platform === "ios") {
    return (
      <span
        className={className}
        style={{ fontFamily: '"Apple Color Emoji","SF Pro Text",sans-serif' }}
      >
        {char}
      </span>
    );
  }
  return (
    <span
      className={className}
      style={{
        fontFamily: '"Noto Color Emoji","Noto Emoji",Roboto,sans-serif',
        backgroundImage: `url('${noto3dUrl(char)}')`,
        backgroundSize: "contain",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "center",
        color: "transparent",
      }}
    >
      {char}
    </span>
  );
}

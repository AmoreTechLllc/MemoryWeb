/**
 * Draws a story's picture. Every app that shows stories takes a JPEG of 1080 by 1920 under 1 MB, so the photo or the
 * colour and the words are drawn into one here, and what is seen while it is made is what is posted.
 */
import { fitWords } from "./storyWords";

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;
const MAX_BYTES = 1_000_000;
/** Apps put a name on the top and buttons at the bottom of a story: the words stay clear of both. */
const TOP = 270;
const BOTTOM = 330;
const SIDE = 90;

export type WordsPlace = "top" | "middle" | "bottom";
/** From colour to colour, behind words without a photo. Light enough apart from white words to read them (4.5 to 1). */
export const BACKGROUNDS: readonly (readonly [string, string])[] = [
  ["#4a3a33", "#1c1a22"], ["#6364ff", "#3a2a8c"], ["#a63a24", "#5a1a3c"], ["#1f6f5c", "#12324a"], ["#8a5a12", "#4a2410"], ["#2b5c9e", "#1a2350"],
];

export type StoryDrawing = { photo: CanvasImageSource & { width: number; height: number } | null; fill: boolean; background: number; words: string; place: WordsPlace };

/** Where a picture goes to cover the whole story, or to be seen whole in it. */
export function placePicture(width: number, height: number, fill: boolean) {
  const scale = (fill ? Math.max : Math.min)(STORY_WIDTH / width, STORY_HEIGHT / height);
  return { x: (STORY_WIDTH - width * scale) / 2, y: (STORY_HEIGHT - height * scale) / 2, width: width * scale, height: height * scale };
}

/** A photo about as tall as the screen fills it; others are first shown whole. */
export const fillsWell = (width: number, height: number) => width / height > 0.45 && width / height < 0.72;

const fontOf = (size: number) => `600 ${size}px "Newsreader Variable", Georgia, serif`;

export const loadStoryFont = () => document.fonts.load(fontOf(60)).then(() => undefined, () => undefined);

export function drawStory(canvas: HTMLCanvasElement, { photo, fill, background, words, place }: StoryDrawing): { fits: boolean } {
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  if (photo) {
    if (!fill) {
      // The same photo behind it, blurred by drawing it very small first.
      const small = document.createElement("canvas");
      small.width = 18;
      small.height = 32;
      const cover = placePicture(photo.width, photo.height, true);
      small.getContext("2d")!.drawImage(photo, cover.x / 60, cover.y / 60, cover.width / 60, cover.height / 60);
      context.drawImage(small, 0, 0, STORY_WIDTH, STORY_HEIGHT);
      context.fillStyle = "rgba(0,0,0,.35)";
      context.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
    }
    const at = placePicture(photo.width, photo.height, fill);
    context.drawImage(photo, at.x, at.y, at.width, at.height);
  } else {
    const [from, to] = BACKGROUNDS[background] ?? BACKGROUNDS[0];
    const colours = context.createLinearGradient(0, 0, STORY_WIDTH, STORY_HEIGHT);
    colours.addColorStop(0, from);
    colours.addColorStop(1, to);
    context.fillStyle = colours;
    context.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  }
  if (!words.trim()) return { fits: true };

  const lineHeight = 1.25;
  const box = { width: STORY_WIDTH - 2 * SIDE, height: photo ? 620 : STORY_HEIGHT - TOP - BOTTOM };
  const { size, lines, fits } = fitWords(words, box, { largest: photo ? 76 : 116, smallest: 40, lineHeight }, (at) => {
    context.font = fontOf(at);
    return (line) => context.measureText(line).width;
  });
  context.font = fontOf(size);
  context.textAlign = "center";
  context.textBaseline = "middle";
  const height = lines.length * size * lineHeight;
  const top = !photo || place === "middle" ? TOP + (STORY_HEIGHT - TOP - BOTTOM - height) / 2 : place === "top" ? TOP : STORY_HEIGHT - BOTTOM - height;
  if (photo) {
    // White words are read on any photo with this behind them.
    const widest = Math.max(...lines.map((line) => context.measureText(line).width));
    context.fillStyle = "rgba(12,11,9,.62)";
    context.beginPath();
    context.roundRect((STORY_WIDTH - widest) / 2 - 36, top - 26, widest + 72, height + 52, 32);
    context.fill();
  }
  context.fillStyle = "#fffefb";
  lines.forEach((line, index) => context.fillText(line, STORY_WIDTH / 2, top + (index + 0.5) * size * lineHeight));
  return { fits };
}

const encode = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

/** The JPEG to post, at the best quality that stays under the limit. */
export async function storyFile(canvas: HTMLCanvasElement): Promise<File> {
  for (const quality of [0.92, 0.86, 0.8, 0.7, 0.58, 0.45, 0.3]) {
    const blob = await encode(canvas, quality);
    if (blob && blob.size < MAX_BYTES) return new File([blob], "story.jpg", { type: "image/jpeg" });
  }
  throw new Error("The picture could not be made small enough");
}

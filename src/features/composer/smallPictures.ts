/** What the model that writes alt text looks at: small copies made on this device, so that the file itself stays here. */
const SIDE = 640;
/** Of a moment of a video: four of these take about as long as two pictures. */
const MOMENT_SIDE = 448;
const QUALITY = 0.85;
/** Moments of a video, as parts of its length: its first picture is often black, and its last one a title. */
const MOMENTS = [0.08, 0.36, 0.64, 0.9];
/** One is enough for a clip this short. */
const SHORT_SECONDS = 1;
const WAIT_MS = 15_000;

export function fitted(width: number, height: number, most: number): { width: number; height: number } {
  const scale = Math.min(1, most / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export const momentsOf = (seconds: number): number[] =>
  !Number.isFinite(seconds) || seconds <= SHORT_SECONDS ? [0] : MOMENTS.map((part) => part * seconds);

function jpegOf(source: CanvasImageSource, width: number, height: number, side: number): string {
  if (!width || !height) throw new Error("no picture");
  const size = fitted(width, height, side);
  const canvas = document.createElement("canvas");
  Object.assign(canvas, size);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  // JPEG has no see-through: that would come out black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, size.width, size.height);
  context.drawImage(source, 0, 0, size.width, size.height);
  const [, base64] = canvas.toDataURL("image/jpeg", QUALITY).split(",");
  // Safari keeps a canvas in memory for a while otherwise.
  canvas.width = canvas.height = 0;
  if (!base64) throw new Error("no picture");
  return base64;
}

function happens(target: HTMLElement, name: string, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const end = new AbortController();
    const give = (error: unknown) => { end.abort(); reject(error as Error); };
    const timer = setTimeout(() => give(new Error("took too long")), WAIT_MS);
    end.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    target.addEventListener(name, () => { end.abort(); resolve(); }, { once: true, signal: end.signal });
    target.addEventListener("error", () => give(new Error("can't be shown")), { once: true, signal: end.signal });
    if (signal.aborted) give(signal.reason);
    else signal.addEventListener("abort", () => give(signal.reason), { once: true, signal: end.signal });
  });
}

/** Small copies of a picture, or of some moments of a video, from its address on this device. */
export async function smallPictures(kind: "picture" | "video", url: string, signal: AbortSignal): Promise<string[]> {
  if (kind === "picture") {
    const image = new Image();
    const shown = happens(image, "load", signal);
    image.src = url;
    await shown;
    return [jpegOf(image, image.naturalWidth, image.naturalHeight, SIDE)];
  }
  const video = document.createElement("video");
  Object.assign(video, { muted: true, playsInline: true, preload: "auto" });
  try {
    const ready = happens(video, "loadeddata", signal);
    video.src = url;
    // An iPhone loads nothing of a video before it is told to.
    video.load();
    await ready;
    const pictures: string[] = [];
    for (const at of momentsOf(video.duration)) {
      if (Math.abs(video.currentTime - at) > 0.01) {
        const there = happens(video, "seeked", signal);
        video.currentTime = at;
        await there;
      }
      pictures.push(jpegOf(video, video.videoWidth, video.videoHeight, MOMENT_SIDE));
    }
    return pictures;
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

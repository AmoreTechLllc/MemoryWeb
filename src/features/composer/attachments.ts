/** What the media button takes: the same types and sizes as Memory's media/uploads. */
export type AttachmentKind = "picture" | "video" | "audio";

const MB = 1024 * 1024;
const ATTACHMENT_LIMIT = 4;
const MAX_MB: Record<AttachmentKind, number> = { picture: 50, video: 99, audio: 99 };

/** By file ending too: browsers leave the type of a less common format empty, HEIC above all. */
const ENDINGS: Record<AttachmentKind, RegExp> = {
  picture: /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i,
  video: /\.(mp4|m4v|mov|webm)$/i,
  audio: /\.(mp3|m4a|aac|oga|ogg|opus|wav|flac|aiff?)$/i,
};
const TYPES: Record<AttachmentKind, RegExp> = {
  picture: /^image\/(jpeg|png|webp|gif|avif|heic|heif)$/,
  video: /^video\/(mp4|x-m4v|quicktime|webm)$/,
  audio: /^audio\/(mpeg|mp3|mp4|m4a|x-m4a|aac|x-aac|ogg|opus|webm|wav|wave|x-wav|vnd\.wave|flac|x-flac|aiff|x-aiff)$/,
};

const PICKER_TYPES = [
  "image/jpeg,image/png,image/webp,image/gif,image/avif",
  "video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm",
  "audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav,audio/flac,audio/aiff,.mp3,.m4a,.aac,.ogg,.oga,.opus,.wav,.flac,.aif,.aiff",
].join(",");

/** An iPhone hands over a HEIC photo as JPEG when HEIC isn't asked for: smaller work for the server, and it shows here. */
export function pickerTypes(userAgent = navigator.userAgent): string {
  return /iPhone|iPad|iPod/.test(userAgent) ? PICKER_TYPES : `${PICKER_TYPES},image/heic,image/heif,.heic,.heif`;
}

export function attachmentKind(file: { name: string; type: string }): AttachmentKind | null {
  const kinds = Object.keys(TYPES) as AttachmentKind[];
  const type = file.type.split(";")[0].trim().toLowerCase();
  return kinds.find((kind) => TYPES[kind].test(type))
    ?? (type === "" || type === "application/octet-stream" ? kinds.find((kind) => ENDINGS[kind].test(file.name)) ?? null : null);
}

/** Why a file can't be added, or null when it can. */
export function attachmentProblem(file: { name: string; type: string; size: number }): string | null {
  const kind = attachmentKind(file);
  if (!kind) return "That kind of file can’t be added. Choose a picture, a video or audio";
  if (file.size > MAX_MB[kind] * MB) {
    return `${kind === "picture" ? "Pictures" : kind === "video" ? "Videos" : "Audio files"} can be up to ${MAX_MB[kind]} MB`;
  }
  return null;
}

/** Which of the chosen files a post that has `present` can still take, and why not the others. */
export function takeFiles<T extends { name: string; type: string; size: number }>(files: T[], present: AttachmentKind[]): { taken: Array<{ file: T; kind: AttachmentKind }>; problem: string | null } {
  const kinds = [...present];
  const taken: Array<{ file: T; kind: AttachmentKind }> = [];
  let problem: string | null = null;
  for (const file of files) {
    const kind = attachmentKind(file);
    // One video and one audio file: a post shows only the first of each (mediaOf in lib/api/feed.ts).
    const refusal = attachmentProblem(file)
      ?? (kind !== "picture" && kinds.includes(kind!) ? `A post can carry one ${kind === "video" ? "video" : "audio file"}` : null)
      ?? (kinds.length >= ATTACHMENT_LIMIT ? `A post can carry up to ${ATTACHMENT_LIMIT} files` : null);
    if (refusal || !kind) {
      problem ??= refusal;
      continue;
    }
    kinds.push(kind);
    taken.push({ file, kind });
  }
  return { taken, problem };
}

/** What Bluesky leaves out of a post with these: it shows one video or the pictures, and no audio. */
export function blueskyLeavesOut(kinds: AttachmentKind[]): string | null {
  if (kinds.includes("video") && kinds.length > 1) return "Bluesky shows only the video";
  return kinds.includes("audio") ? "Bluesky leaves out audio" : null;
}

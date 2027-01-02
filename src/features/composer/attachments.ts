/** What the media button takes: the same types and sizes as Memory's media/uploads. */
import { t } from "@lingui/core/macro";
export type AttachmentKind = "picture" | "video" | "audio";

const MB = 1024 * 1024;
/** What a Bluesky gallery holds too. */
export const ATTACHMENT_LIMIT = 10;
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

const PICTURES = "image/jpeg,image/png,image/webp,image/avif";
const PICKER_TYPES = [
  `${PICTURES},image/gif`,
  "video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm",
  "audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav,audio/flac,audio/aiff,.mp3,.m4a,.aac,.ogg,.oga,.opus,.wav,.flac,.aif,.aiff",
].join(",");

/** An iPhone hands over a HEIC photo as JPEG when HEIC isn't asked for: smaller work for the server, and it shows here. */
export function pickerTypes(userAgent = navigator.userAgent, picturesOnly = false): string {
  const types = picturesOnly ? PICTURES : PICKER_TYPES;
  return /iPhone|iPad|iPod/.test(userAgent) ? types : `${types},image/heic,image/heif,.heic,.heif`;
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
  if (!kind) return t`That kind of file can’t be added. Choose a picture, a video or audio`;
  if (file.size > MAX_MB[kind] * MB) {
    return kind === "picture" ? t`Pictures can be up to ${MAX_MB[kind]} MB` : kind === "video" ? t`Videos can be up to ${MAX_MB[kind]} MB` : t`Audio files can be up to ${MAX_MB[kind]} MB`;
  }
  return null;
}

/** Which of the chosen files a post that has `present` can still take, and why not the others. `pictures`: it takes only still ones, and so many. */
export function takeFiles<T extends { name: string; type: string; size: number }>(files: T[], present: AttachmentKind[], pictures?: number): { taken: Array<{ file: T; kind: AttachmentKind }>; problem: string | null } {
  const kinds = [...present];
  const taken: Array<{ file: T; kind: AttachmentKind }> = [];
  let problem: string | null = null;
  for (const file of files) {
    const kind = attachmentKind(file);
    const refusal = attachmentProblem(file)
      ?? (pictures === undefined ? null : kind !== "picture" || isGif(file) ? t`Comments in this community can only have pictures` : kinds.length >= pictures ? t`A comment here can have up to ${pictures} pictures` : null)
      ?? (kinds.length >= ATTACHMENT_LIMIT ? t`A post can carry up to ${ATTACHMENT_LIMIT} files` : null);
    if (refusal || !kind) {
      problem ??= refusal;
      continue;
    }
    kinds.push(kind);
    taken.push({ file, kind });
  }
  return { taken, problem };
}

/** An animated picture, which Bluesky shows as a video. */
export const isGif = (file: { name: string; type: string }) => file.type === "image/gif" || (file.type === "" && /\.gif$/i.test(file.name));

/** What Bluesky leaves out of a post with these: it shows one video or GIF, or the pictures, and no audio. */
export function blueskyLeavesOut(files: Array<{ kind: AttachmentKind; gif?: boolean }>): string | null {
  const videos = files.filter((file) => file.kind === "video").length;
  const gifs = files.filter((file) => file.gif).length;
  if (videos > 0 && files.length > 1) return videos > 1 ? t`Bluesky shows only the first video` : t`Bluesky shows only the video`;
  if (gifs > 0 && files.length > 1) return gifs > 1 ? t`Bluesky shows only the first GIF` : t`Bluesky shows only the GIF`;
  return files.some((file) => file.kind === "audio") ? t`Bluesky leaves out audio` : null;
}

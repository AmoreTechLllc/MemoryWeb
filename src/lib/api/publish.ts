import { apiRequest } from "./client";
import { refreshSavedPost } from "./bookmarks";
import { markFeedsStale, rereadPost } from "./feed";
import type { TextStyle } from "../postText";

export type Audience = "public" | "followers" | "mentioned";

/** Who may answer a post. People it mentions always can. */
export type ReplyLimit = "everyone" | "following" | "mentioned" | "nobody";

/** The composer's choices, which are kept in settings and drafts as they are shown in English. */
const REPLY_LIMITS: Record<string, ReplyLimit> = { Anyone: "everyone", "People you follow": "following", "Mentioned only": "mentioned", Nobody: "nobody" };
export const REPLY_CHOICES = Object.keys(REPLY_LIMITS);
/** A kept choice this app doesn't know is the strictest one: better too few answers than a limit that is silently gone. */
export const replyLimit = (choice: string): ReplyLimit => (Object.hasOwn(REPLY_LIMITS, choice) ? REPLY_LIMITS[choice] : "nobody");

export type OutgoingPost = {
  content: string;
  formats?: TextStyle[];
  audience: Audience;
  /** The content warning shown before the post. */
  summary?: string;
  sensitive?: boolean;
  /** The language it is written in, as a tag such as es or pt-BR. */
  language?: string;
  attachmentIds?: string[];
  /** The post being answered or quoted, by its own address on either network. */
  replyTo?: string;
  quoteOf?: string;
  /** Who may answer it; left out, everyone. Not for a reply, or a quote of a Bluesky post. */
  canReply?: ReplyLimit;
  /** The same for every try of one post, so a second try never posts twice. */
  idempotencyKey: string;
};

export type PublishedPost = { objectUri: string | null; atUri: string | null; pendingApproval: boolean };

/** Uploads a picture, video or audio file to the account's Pod; the answer is its id, for the post that carries it. */
export async function uploadMedia(file: File, alt: string): Promise<string> {
  const form = new FormData();
  form.set("file", file, file.name || "file");
  if (alt.trim()) form.set("altText", alt.trim());
  const { id } = await apiRequest<{ id: string }>("media/uploads", { method: "POST", body: form });
  return id;
}

/** Changes the description of a file that is there already, before its post goes out. */
export async function describeUpload(id: string, alt: string): Promise<void> {
  await apiRequest(`media/uploads/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ altText: alt }) });
}

/** A GIF from Klipy for a post, by its address: the file stays on Klipy. */
export async function attachGif(gif: { url: string; still?: string; width?: number; height?: number }, alt: string): Promise<string> {
  const { id } = await apiRequest<{ id: string }>("media/gifs", {
    method: "POST",
    body: JSON.stringify({ url: gif.url, still: gif.still, width: gif.width, height: gif.height, alt: alt.trim() || undefined }),
  });
  return id;
}

export async function publishPost(post: OutgoingPost): Promise<PublishedPost> {
  const published = await apiRequest<PublishedPost>("posts", { method: "POST", body: JSON.stringify(post) });
  markFeedsStale();
  return published;
}

/** One of the account's own posts as it was written, to be edited. Its pictures, audience and what it answers stay. */
export type PostSource = {
  uri: string;
  network: "activitypods" | "atproto";
  postType: "note" | "article";
  content: string;
  formats: TextStyle[];
  summary: string | null;
  sensitive: boolean;
  /** Left out by a Memory that doesn't keep it yet. */
  language?: string | null;
  audience: Audience;
  hasMedia: boolean;
  /** Its files, whose descriptions can be changed. Left out by a Memory from before 2026-12-27. */
  media?: PostedFile[];
};

/** A file of a post, as its editor shows it. `media` is null when nothing shows it right now. */
export type PostedFile = { id: string; type: "image" | "gif" | "video" | "audio"; alt: string; media: { url: string; poster?: string } | null };

export function fetchPostSource(uri: string, signal?: AbortSignal): Promise<PostSource> {
  return apiRequest<PostSource>(`posts/source?${new URLSearchParams({ uri })}`, { signal });
}

export type PostEdit = { content: string; formats: TextStyle[]; summary: string | null; sensitive: boolean; alts?: { id: string; alt: string }[]; language?: string | null };

/** Changes one of the account's own posts, on both networks. `shown`: the address it was opened by. */
export async function editPost(uri: string, edit: PostEdit, shown = uri): Promise<void> {
  await apiRequest("posts/edit", { method: "POST", body: JSON.stringify({ uri, ...edit }) });
  markFeedsStale();
  // Copies kept for opening the post at once, and in Saved, still have the earlier words.
  for (const address of new Set([uri, shown])) void rereadPost(address, edit.sensitive).then((post) => refreshSavedPost(address, post));
}

/** Deletes one of the account's own posts, on both networks. */
export async function deletePost(uri: string): Promise<void> {
  await apiRequest("posts/remove", { method: "POST", body: JSON.stringify({ uri }) });
  markFeedsStale();
}

import { apiRequest } from "./client";
import { markFeedsStale } from "./feed";
import type { TextStyle } from "../postText";

export type Audience = "public" | "followers" | "mentioned";

export type OutgoingPost = {
  content: string;
  formats?: TextStyle[];
  audience: Audience;
  /** The content warning shown before the post. */
  summary?: string;
  sensitive?: boolean;
  attachmentIds?: string[];
  /** The post being answered or quoted, by its own address on either network. */
  replyTo?: string;
  quoteOf?: string;
  /** The same for every try of one post, so a second try never posts twice. */
  idempotencyKey: string;
};

export type PublishedPost = { objectUri: string | null; atUri: string | null; pendingApproval: boolean };

/** The picture formats that Memory keeps. Asking for these has an iPhone hand over its photos as JPEG. */
export const PICTURE_TYPES = "image/jpeg,image/png,image/webp,image/gif,image/avif";

/** Uploads a picture to the account's Pod; the answer is its id, for the post that carries it. */
export async function uploadPicture(file: File, alt: string): Promise<string> {
  const form = new FormData();
  form.set("file", file, file.name || "picture");
  if (alt.trim()) form.set("altText", alt.trim());
  const { id } = await apiRequest<{ id: string }>("media/uploads", { method: "POST", body: form });
  return id;
}

export async function publishPost(post: OutgoingPost): Promise<PublishedPost> {
  const published = await apiRequest<PublishedPost>("posts", { method: "POST", body: JSON.stringify(post) });
  markFeedsStale();
  return published;
}

/** Deletes one of the account's own posts, on both networks. */
export async function deletePost(uri: string): Promise<void> {
  await apiRequest("posts/remove", { method: "POST", body: JSON.stringify({ uri }) });
  markFeedsStale();
}

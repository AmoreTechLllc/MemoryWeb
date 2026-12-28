import { t } from "@lingui/core/macro";
import type { ActivityPerson } from "./activity";
import { API_BASE_URL, apiRequest } from "./client";
import type { Mate, StoryFrame } from "./types";
import { whenOf } from "./alerts";
import { useStoredSetting } from "../settings";
import { shownName } from "../shownName";

/**
 * Stories people post: a picture or a short video, up for 24 hours. The account's Pod keeps them and sends them to both
 * networks; Paper gets them through Memory, with those of people on other apps and servers (Spark, Flashes, Pixelfed),
 * who are known by their address or, on ATProto only, their DID. Posts from people with the bell on are in Stories too: lib/api/alerts.ts.
 */
export type StoryWarning = "nudity" | "sexual" | "graphic-media";
export type PostedStory = {
  id: string;
  type: "image" | "video";
  url: string;
  alt: string;
  text: string;
  warning: StoryWarning | null;
  seconds: number;
  width: number;
  height: number;
  createdAt: string;
  expiresAt: string;
  unseen?: boolean;
};
export type NewStory = { mediaAttachmentId: string; alt: string; text?: string; warning?: StoryWarning; seconds?: number; width?: number; height?: number };

/** Sent when the account posted or deleted a story: the row is read again. */
export const STORIES_CHANGED_EVENT = "paper:stories-changed";
const changed = () => window.dispatchEvent(new Event(STORIES_CHANGED_EVENT));

/** Memory gives a path of its own for a file that only the account's Pod has. */
const fileUrl = (url: string) => (url.startsWith("/") ? `${API_BASE_URL}/v1${url}` : url);

export function storyFrame(story: PostedStory, own = false): StoryFrame {
  return {
    kind: story.type,
    when: whenOf(story.createdAt),
    at: story.createdAt,
    text: story.text,
    ...(story.type === "image" ? { image: fileUrl(story.url) } : { video: fileUrl(story.url) }),
    story: { id: story.id, own, alt: story.alt, warning: story.warning, seconds: story.seconds },
  };
}

/** Whose stories are on Home: the people the account is close to (their bell is on, or it interacts with them most), or all it follows. */
export type StoryPeople = "close" | "following";
export const STORY_PEOPLE_SETTING = "paper-story-people";
export const useStoryPeople = (): StoryPeople => (useStoredSetting(STORY_PEOPLE_SETTING, "close") === "following" ? "following" : "close");

/** Those people's live stories, oldest first within each person, and the account's own. */
export async function fetchPostedStories(whose: StoryPeople): Promise<{ own: StoryFrame[]; people: Mate[] }> {
  const { data } = await apiRequest<{ data: { own: PostedStory[]; people: { uri: string; person: ActivityPerson; unseen: boolean; items: PostedStory[] }[] } }>(`stories?people=${whose}`);
  return {
    own: data.own.map((story) => storyFrame(story, true)),
    people: data.people.map(({ uri, person, unseen, items }) => ({
      id: uri,
      author: uri,
      name: shownName(person.name),
      handle: person.handle ?? "",
      avatar: person.avatarUrl ?? undefined,
      fresh: unseen,
      frames: items.map((story) => storyFrame(story)),
    })),
  };
}

export type StoriesOf = { author: string | null; fresh: boolean; frames: StoryFrame[] };

/** One person's live stories, for their profile: oldest first, none for someone who has none that can be seen here. */
export async function fetchStoriesOf(who: { uri: string | null; did: string | null }, own = false): Promise<StoriesOf> {
  const query = new URLSearchParams([...(who.uri ? [["uri", who.uri]] : []), ...(who.did ? [["did", who.did]] : [])]);
  const { data } = await apiRequest<{ data: { uri: string | null; unseen: boolean; items: PostedStory[] } }>(`stories/account?${query}`);
  return { author: data.uri, fresh: data.unseen, frames: data.items.map((story) => storyFrame(story, own)) };
}

const newest = (mate: Mate) => mate.frames.at(-1)?.at ?? "";

/** One ring for each person: the stories they posted and their posts from the bell, in the order they came. */
export function mergeStories(posted: Mate[], fromBell: Mate[]): Mate[] {
  const people = new Map(fromBell.map((mate) => [mate.id, mate]));
  for (const mate of posted) {
    const same = people.get(mate.id);
    people.set(mate.id, same
      ? { ...mate, subject: same.subject, fresh: mate.fresh || same.fresh, frames: [...mate.frames, ...same.frames].sort((a, b) => (a.at ?? "").localeCompare(b.at ?? "")) }
      : mate);
  }
  return [...people.values()].sort((a, b) => newest(b).localeCompare(newest(a)));
}

export async function postStory(story: NewStory): Promise<void> {
  await apiRequest("stories", { method: "POST", body: JSON.stringify(story) });
  changed();
}

/** Marks a person's stories seen up to the one posted at `to`, on every device. They are not told. */
export async function markStoriesSeen(author: string, to: string): Promise<void> {
  await apiRequest("stories/seen", { method: "POST", body: JSON.stringify({ author, to }) });
}

/** The account's own stories that are over, newest first. */
export async function fetchPastStories(before?: string): Promise<{ frames: StoryFrame[]; next: string | null }> {
  const { data } = await apiRequest<{ data: { items: PostedStory[]; next: string | null } }>(`stories/past${before ? `?${new URLSearchParams({ before })}` : ""}`);
  return { frames: data.items.map((story) => storyFrame(story, true)), next: data.next };
}

export async function deleteStory(id: string): Promise<void> {
  await apiRequest(`stories/${encodeURIComponent(id)}`, { method: "DELETE" });
  changed();
}

export const warningName = (warning: StoryWarning) =>
  warning === "nudity" ? t`Nudity` : warning === "sexual" ? t`Sexually suggestive` : t`Graphic media`;

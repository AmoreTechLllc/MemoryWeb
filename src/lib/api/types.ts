export type MemoryApiUser = {
  id: number;
  name: string;
  email: string;
  webId: string;
  providerEndpoint: string;
  atprotoDid: string | null;
  atprotoHandle: string | null;
};

export type MemoryApiSession = {
  token: string;
  expiresAt: string;
  user: MemoryApiUser;
};

export type MemoryApiError = {
  code: string;
  message: string;
  details?: Array<{ path?: string; message: string }>;
};

export type Author = {
  name: string
  handle: string
  avatar?: string
  verified?: boolean
}

export type PostKind = 'text' | 'photo' | 'carousel' | 'video' | 'gif' | 'link' | 'audio' | 'poll' | 'embed'

export type LinkCard = {
  url: string;
  domain: string;
  title: string;
  description?: string;
  image?: string;
  authorName?: string;
  authorHandle?: string;
  authorConfirmed?: boolean;
  addedBy?: string;
}

export type AudioEmbed = {
  source: "apple" | "generic" | "spotify";
  title: string;
  artist: string;
  album: string;
  duration: string;
  art?: string;
}

export type PostImage = {
  src: string
  alt?: string
}

export type Reply = {
  who: string
  when: string
  text: string
  best?: boolean
  /** Live replies only: the reply's own address, its author's handle and picture, and sanitized HTML. */
  id?: string
  handle?: string
  avatar?: string
  html?: string
  /** Live replies only: a content warning; the reply's text stays hidden until revealed. */
  cw?: string
  cwKind?: string
  /** Live replies only: attached pictures (video and GIF posters), behind the sensitive-media veil when marked. */
  images?: PostImage[]
  sensitive?: boolean
  sensitiveReason?: string
}

export type Post = {
  id: string
  kind: PostKind
  author: Author
  repostBy?: Author & { you?: boolean }
  when: string
  text: string
  cw?: string
  cwKind?: string
  cwSubject?: string
  sensitive?: boolean
  sensitiveReason?: string
  images?: PostImage[]
  ratio?: string
  alt?: string
  duration?: string
  gifLabel?: string
  linkCard?: LinkCard
  audioEmbed?: AudioEmbed
  summary?: string
  thread: Reply[]
  reactions: [string, number][]
  replies: number
  /** Live posts only (from the Memory API). */
  live?: {
    /** The post's own address (at:// or the ActivityPub object id): what the thread screen opens. */
    uri: string
    source: 'activitypub' | 'atproto'
    /** Sanitized HTML body, when the post arrived as HTML. */
    html?: string
    likes: number
    reposts: number
    likedByYou: boolean
    repostedByYou: boolean
    /** True for a post by someone on another server, whose thread the API refreshes from its origin. */
    remote: boolean
  }
}

// ---- Home screen ----

export type HeroStory = {
  id: string;
  badge?: string;
  publisher?: string;
  postId?: string;
  hot?: boolean;
  why?: string;
  title: string;
  who: string;
  meta: string;
  image: string;
};

export type StoryKind = 'text' | 'image' | 'gif' | 'video'

export type StoryFrame = {
  kind: StoryKind
  when: string
  text: string
  image?: string
  duration?: string
}

export type Mate = {
  id: string
  name: string
  handle: string
  avatar?: string
  fresh: boolean
  frames: StoryFrame[]
}

export type FeedTab = {
  id: string
  label: string
  topic: boolean
}

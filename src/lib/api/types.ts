import type { FeedEntry } from "../feedRules";
import type { ShownWords } from "../replyContext";
import type { TextLink } from "../textLinks";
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
  /** Their actor URI (fediverse) or DID (Bluesky): where their profile opens. */
  id?: string
  name: string
  handle: string
  avatar?: string
  verified?: boolean
}

/** Captions of a video or a sound: WebVTT at a path on Memory's API. */
export type MediaCaptions = { language: string; url: string; automatic?: boolean }

export type PostAudio = { src: string; alt?: string; captions?: MediaCaptions[] }

/** A video that plays in the post. `loop`: a GIF, shown as a short silent loop. */
export type PostVideo = { src: string; poster?: string; alt?: string; loop?: boolean; width?: number; height?: number; captions?: MediaCaptions[] }

export type PostKind = 'text' | 'photo' | 'carousel' | 'video' | 'gif' | 'link' | 'audio' | 'poll' | 'embed'

export type LinkCard = {
  url: string;
  domain: string;
  title: string;
  description?: string;
  image?: string;
  /** The name the page gives, when no account of its author is confirmed. */
  authorName?: string;
  /** The accounts that made the page, each confirmed from both sides. */
  authors?: PageAuthor[];
  /** Where a short address leads, once Memory has followed it. */
  page?: string;
  /** The frame of a Pixelfed post or Loops video, whose servers can be on any domain. */
  player?: { site: "pixelfed" | "loops"; url: string; width?: number; height?: number };
  /** The page is the post itself (an article written in Paper), so its poster wrote it. */
  own?: true;
}

export type PageAuthor = {
  /** Their actor URI (fediverse) or DID (Bluesky): what to open and follow. */
  id: string;
  /** Every id their posts can carry, to recognise them in the replies. */
  ids: string[];
  name: string;
  handle: string;
  avatar?: string;
  /** Follows wait for their approval. */
  locked: boolean;
  isSelf: boolean;
  following: boolean;
  requested: boolean;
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
  /** An animated picture, which moves on its own only when video may. */
  gif?: boolean
  /** Its still frame, for when it may not. */
  still?: string
}

/** One file of a post with several. Pictures alone need none of these: `images` has them. */
export type MediaSlide =
  | { image: PostImage; video?: undefined; audio?: undefined }
  | { video: PostVideo; image?: undefined; audio?: undefined }
  | { audio: PostAudio; image?: undefined; video?: undefined }

/** The post another one quotes; `post` is null when it can't be shown to the reader. */
export type QuotedPostRef = { uri: string; post: Post | null }

/** Why the post a reply answers isn't shown; a block is only ever `unavailable`. `title` names the keyword filter. */
export type HiddenReason = { reason: 'muted' | 'filter' | 'settings' | 'unavailable'; title?: string }

/** The post a reply answers, or null with the reason when the reader can't be shown it. */
export type AnsweredPostRef = { uri: string; post: Post | null; hidden?: HiddenReason }

/** A label a labeler (or the author) put on a post or an account, as the Memory API gives it. */
export type PostLabel = { src: string; val: string; labelerName?: string; name?: string }

export type ModerationAction = 'none' | 'inform' | 'blur-media' | 'cover' | 'hide'

/** One cause of a post's moderation decision (Memory's ModerationReason). */
export type ModerationReason = {
  kind: 'label' | 'account-label' | 'self-label' | 'sensitive' | 'content-warning' | 'keyword-filter'
  /** What this cause alone does to the post. */
  action: Exclude<ModerationAction, 'none'>
  label?: string
  labeler?: string
  labelerName?: string
  severity?: 'alert' | 'inform' | 'none'
  visibility?: string
  title?: string
  adultOnly?: boolean
}

/** What to do with a post or an account, decided by Memory from the viewer's Pod settings. */
export type PostModeration = {
  action: ModerationAction
  reasons: ModerationReason[]
  /** An adult-only label while adult content is off: can't be opened here (it is turned on on the Pod's website). */
  adultLocked?: boolean
  /**
   * Something the post is covered or blurred by can't be opened (a moderators' !hide, or adultLocked), from every
   * reason, not only the strongest. Without mediaLocked: nothing on the post opens.
   */
  noOverride?: boolean
  /** With a cover: the media stays blurred once the cover is opened. */
  blurMedia?: boolean
  /**
   * With a cover, blurMedia and noOverride: only the media is locked. The cover (a content warning or a keyword
   * filter) opens to the text; the media stays blurred and can't be revealed.
   */
  mediaLocked?: boolean
  /** Some labelers couldn't be read for this post: labels may be missing. */
  labelsUnavailable?: boolean
}

/** Label and warning details shared by posts and replies (live ones only). */
export type ContentSafetyFields = {
  /** Memory's decision for the post; absent on older answers, which use cw and sensitive alone. */
  moderation?: PostModeration
  labels?: PostLabel[]
  /** Memory's decision for the post's author: blur-media blurs their picture. */
  authorModeration?: PostModeration
  authorLabels?: PostLabel[]
  /** Memory's answer for the content warning: true when the viewer's Pod opens warnings on arrival. */
  cwExpanded?: boolean
  /** Memory's answer for the media marked sensitive: true when the viewer's Pod veils it. */
  sensitiveVeiled?: boolean
}

export type Reply = ContentSafetyFields & {
  /** The language its author gave it, as a tag such as es. */
  language?: string
  who: string
  when: string
  text: string
  best?: boolean
  /** Live replies only: the reply's own address, its author's handle and picture, and sanitized HTML. */
  id?: string
  /** Live replies only: the address of the post it answers, the thread's first one or another reply. */
  parentUri?: string
  /** Live replies only: the reply as a post, for its buttons. */
  post?: Post
  handle?: string
  avatar?: string
  html?: string
  /** Live replies only: where the plain text leads, as the network gave it (Bluesky). */
  textLinks?: TextLink[]
  /** Live replies only: a content warning; the reply's text stays hidden until revealed. */
  cw?: string
  cwKind?: string
  /** Live replies only: attached pictures (video and GIF posters), behind the warning cover when marked. */
  images?: PostImage[]
  /** Live replies only: what the pictures are, when they stand for a video or GIF. */
  mediaKind?: PostKind
  audio?: PostAudio
  /** Every file in order, when there are several and not all are pictures; `images`, `video` and `audio` hold the first of each. */
  slides?: MediaSlide[]
  video?: PostVideo
  linkCard?: LinkCard
  quoted?: QuotedPostRef
  /** Live posts only: the address of the feed it shares. */
  sharedFeedUri?: string
  /** The page the reply links to, whose preview (or, for a card the post brought, whose authors) is read near the screen. */
  previewUrl?: string
  /** Never set on a reply; here so a reply reads like a post where its media is covered. */
  audioEmbed?: undefined
  duration?: undefined
  sensitive?: boolean
  sensitiveReason?: string
  mediaCheck?: string
}

export type Post = ContentSafetyFields & {
  id: string
  kind: PostKind
  author: Author
  repostBy?: Author & { you?: boolean }
  /** In For You only for this followed hashtag (without the #): nobody the account follows posted it. */
  viaTag?: string
  /** While a feed is being made: which of its entries this post is there for. */
  because?: string
  /** In a feed the account made: the entry this post is there for, told in the post's menu only. */
  hereFor?: FeedEntry
  /** In Clips: popular, so shown whatever its length. */
  popularVideo?: boolean
  when: string
  text: string
  cw?: string
  cwKind?: string
  cwSubject?: string
  sensitive?: boolean
  sensitiveReason?: string
  /** Live posts only: nobody has looked into its media yet. The address to ask about before it is shown (mediaChecks.ts). */
  mediaCheck?: string
  images?: PostImage[]
  ratio?: string
  alt?: string
  duration?: string
  gifLabel?: string
  linkCard?: LinkCard
  /** The page the post links to, whose preview (or, for a card the post brought, whose authors) is read near the screen. */
  previewUrl?: string
  audioEmbed?: AudioEmbed
  /** Live posts only: the first audio attachment. */
  audio?: PostAudio
  /** Every file in order, when there are several and not all are pictures; `images`, `video` and `audio` hold the first of each. */
  slides?: MediaSlide[]
  /** Live posts only: the first video (or GIF kept as one). `images` holds its still image when nothing else is attached. */
  video?: PostVideo
  /** Live posts only: the post it quotes. */
  quoted?: QuotedPostRef
  /** Live posts only: the address of the feed it shares. */
  sharedFeedUri?: string
  summary?: string
  thread: Reply[]
  reactions: [string, number][]
  replies: number
  /** Live posts only (from the Memory API). */
  live?: {
    /** The post's own address (at:// or the ActivityPub object id): what the thread screen opens. */
    uri: string
    source: 'activitypub' | 'atproto'
    /** The page of a post whose likes, reposts and comments are kept by another service, so none can be made here. */
    elsewhere?: string
    /** On a reply: the address of the post it answers. */
    parentUri?: string
    /** On a reply: whom it answers, when Memory has that post and may show it. */
    replyTo?: { name: string; id?: string }
    /** On a reply shown without its thread: the post it answers, one level deep. Not from an older Memory. */
    answered?: AnsweredPostRef
    /** The words without the names a conversation carries along, when that leaves any out (see wordsOf). */
    shown?: ShownWords
    /** What the feed it was read in wants back with feedback on it. */
    feedToken?: string
    /** In For You: what it is ordered by on this device. */
    taste?: { numbers: string | null; about: string[]; near?: [uri: string, closeness: number][] };
    /** When it was posted (ISO 8601), when the API gives it. */
    createdAt?: string
    /** The language its author gave it, as a tag such as es. */
    language?: string
    /** Sanitized HTML body, when the post arrived as HTML. */
    html?: string
    /** Where the plain text leads, as the network gave it (Bluesky). */
    textLinks?: TextLink[]
    likes: number
    reposts: number
    likedByYou: boolean
    repostedByYou: boolean
    /** By someone the account follows, on either network. Told only of a custom feed's posts. */
    byFollowed?: true
    /** A long-form article, which is written and edited elsewhere. */
    article?: boolean
    /** True for a post by someone on another server, whose thread the API refreshes from its origin. */
    remote: boolean
  }
}

// ---- Home screen ----

export type HeroKind = 'post' | 'article' | 'link' | 'video' | 'podcast'

/** One slide of the carousel at the top of Home. */
export type HeroSlide = {
  id: string;
  kind: HeroKind;
  /** Above the title: the site or show, a length, or why it is here. */
  why?: string;
  badge?: string;
  title: string;
  image: string;
  /** Who posted it. */
  who: string;
  handle?: string;
  avatar?: string;
  meta: string;
  /** The post behind it: a live one, or a sample one by its id. */
  post?: Post;
  postId?: string;
  /** The page it leads to. Without one, the slide opens its post. */
  link?: LinkCard;
  /** An episode's sound file. */
  audio?: string;
  /** A video its poster put in the post, rather than a link to one elsewhere. */
  ownVideo?: boolean;
  /** Someone the reader follows who reposted the post, and how many more of them did. */
  repostedBy?: { name: string; others: number };
  /** The video is known to have captions. */
  captioned?: boolean;
};

export type StoryKind = 'text' | 'image' | 'gif' | 'video'

export type StoryFrame = {
  kind: StoryKind
  when: string
  text: string
  /** The words without the names their conversation carries along; filters read `text`. */
  shown?: string
  /** On a reply: whom it answers. */
  replyTo?: string
  image?: string
  duration?: string
  /** A live post: tapping Open post goes to it. */
  uri?: string
  /** The Pod's id for this post in Stories, to mark it seen. */
  liveId?: string
  /** When it was posted, for a live one. */
  at?: string
  video?: string
  /** A story someone posted, rather than a post shown as one. */
  story?: { id: string; own: boolean; alt: string; warning: 'nudity' | 'sexual' | 'graphic-media' | null; seconds: number }
}

export type Mate = {
  id: string
  /** A live person's address in Stories (their fediverse address or Bluesky DID). */
  subject?: string
  /** Whose posted stories these are, by address, to mark them seen. */
  author?: string
  /** The signed-in account's own. */
  own?: boolean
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

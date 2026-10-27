export type Author = {
  name: string
  handle: string
  avatar?: string
  verified?: boolean
}

export type PostKind = 'text' | 'photo' | 'carousel' | 'video' | 'gif' | 'link' | 'poll' | 'embed'

export type PostImage = {
  src: string
  alt?: string
}

export type Reply = {
  who: string
  when: string
  text: string
  best?: boolean
}

export type Post = {
  id: string
  kind: PostKind
  author: Author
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
  summary?: string
  thread: Reply[]
  reactions: [string, number][]
  replies: number
}

// ---- Home screen ----

export type HeroStory = {
  id: string;
  badge?: string;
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

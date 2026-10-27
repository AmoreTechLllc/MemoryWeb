import type { FeedTab, HeroStory, Mate, Post } from '../lib/api/types'
import { designAvatar, designPhoto } from '../lib/designAssets'
import { posts } from './posts'

// Use the same subject photographs shown in the Paper v3 design.
export const pic = (seed: string, w = 900) => designPhoto(seed, w);

export const heroStories: HeroStory[] = [
  {
    id: "h1",
    postId: "p21",
    badge: "Top today",
    hot: true,
    why: "across your feeds",
    title: "Two stalls, four years: the harbour redevelopment in order",
    who: "Wayne Tsai",
    meta: "thelongshore.org · 41 replies",
    image: pic("paper-hero-1"),
  },
  {
    id: "h2",
    postId: "p7",
    badge: "Trending",
    hot: true,
    why: "Tide tables",
    title: "What the tide tables leave out",
    who: "Tomasz Reid",
    meta: "2.1k reads · 88 replies",
    image: pic("paper-hero-2"),
  },
  {
    id: "h3",
    postId: "p21",
    badge: "The Longshore Review",
    why: "11 min read",
    title: "The four years between the first stall and the second",
    who: "Wayne Tsai",
    meta: "14 Mar · 41 replies",
    image: pic("paper-hero-3"),
  },
  {
    id: "h4",
    postId: "p20",
    why: "Priya + 3 you follow",
    title: "Six months of proofs, finally on one wall",
    who: "Priya Raman",
    meta: "22m ago · 214 likes",
    image: pic("paper-hero-4"),
  },
  {
    id: "h5",
    postId: "p20",
    badge: "Popular in Quiet Posters",
    why: "Subscribed feed",
    title: "Four stops along the shingle before the light went",
    who: "Priya Raman",
    meta: "2h · 271 likes",
    image: pic("paper-hero-5"),
  },
];

export const mates: Mate[] = [
  {
    id: '@wayne',
    name: 'Wayne Tsai',
    handle: '@wayne',
    avatar: designAvatar('@waynetsai@thelongshore.org'),
    fresh: true,
    frames: [
      {
        kind: 'text',
        when: '22m',
        text: 'The revised spec landed three weeks after the tender closed. That single date explains most of the overrun. #dungeness',
      },
      {
        kind: 'image',
        when: '3h',
        text: 'Power station from the shingle, 6am, nobody else out there.',
        image: pic('story-wayne', 900),
      },
    ],
  },
  {
    id: '@priya',
    name: 'Priya Raman',
    handle: '@priya',
    avatar: designAvatar('@priyaraman.photo'),
    fresh: true,
    frames: [
      {
        kind: 'image',
        when: '40m',
        text: 'Six months of proofs pinned to one wall #expiredfilm',
        image: pic('story-priya', 900),
      },
    ],
  },
  {
    id: '@sam',
    name: 'Sam Idris',
    handle: '@sam',
    avatar: designAvatar('@sam.harbourreview.org'),
    fresh: true,
    frames: [
      {
        kind: 'gif',
        when: '1h',
        text: 'Three years of hearings, same 90 seconds on loop.',
        image: pic('story-sam', 900),
      },
    ],
  },
  {
    id: '@mara',
    name: 'Mara Osei',
    handle: '@mara',
    avatar: designAvatar('@mara.paper'),
    fresh: false,
    frames: [
      {
        kind: 'video',
        when: '5h',
        text: 'Tide coming over the shingle bank. Sound up.',
        image: pic('story-mara', 900),
        duration: '0:48',
      },
    ],
  },
  {
    id: '@dana',
    name: 'Dana Ferreira',
    handle: '@dana',
    avatar: designAvatar('@dana@writing.exposed'),
    fresh: false,
    frames: [
      {
        kind: 'text',
        when: 'Yesterday',
        text: 'Filed the full timeline here: harbourreview.org/harbour-timeline',
      },
    ],
  },
]

export const feedTabs: FeedTab[] = [
  { id: 'friends', label: 'Friends', topic: false },
  { id: 'foryou', label: 'For You', topic: false },
  { id: 'sport', label: 'Sport', topic: true },
  { id: 'screens', label: 'Screens', topic: true },
  { id: 'quiet', label: 'Quiet Posters', topic: true },
  { id: 'harbour', label: 'Harbour Watch', topic: true },
  { id: 'film', label: 'Expired Film', topic: true },
  { id: 'discover', label: 'Discover', topic: true },
]

const topicPostIds: Record<string, string[]> = {
  sport: ['p3', 'p5', 'p11', 'p17', 'p18', 'p33'],
  screens: ['p8', 'p12', 'p16', 'p30', 'p31'],
  quiet: ['p1', 'p4', 'p9', 'p10', 'p20', 'p22'],
  harbour: ['p21', 'p7', 'p35', 'p25', 'p18'],
  film: ['p2', 'p4', 'p10', 'p20', 'p22', 'p24'],
  discover: ['p21', 'p7', 'p20', 'p6', 'p18', 'p22', 'p25', 'p35'],
}

export function postsForFeed(id: string): Post[] {
  if (id === 'friends') return posts.slice(0, 14)
  if (id === 'foryou') return posts.slice(10, 24)
  const selectedIds = topicPostIds[id]
  if (!selectedIds) return []
  return selectedIds
    .map((postId) => posts.find((post) => post.id === postId))
    .filter((post): post is Post => post !== undefined)
}

export function feedLabel(tab: FeedTab): string {
  if (tab.id === 'friends') return 'Friends'
  if (tab.id === 'foryou') return 'For you · follows, hashtags, suggestions'
  return `${tab.label} · subscribed feed`
}

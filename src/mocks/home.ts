import type { FeedTab, HeroSlide, Mate, Post } from '../lib/api/types'
import { designAvatar, designPhoto } from '../lib/designAssets'
import { posts } from './posts'

// Use the same subject photographs shown in the Paper v3 design.
export const pic = (seed: string, w = 900) => designPhoto(seed, w);

export const heroStories: HeroSlide[] = [
  {
    id: "h-article-longshore",
    kind: "article",
    postId: "p21",
    why: "The Longshore Review · 11 min read",
    title: "The four years between the first stall and the second",
    who: "Wayne Tsai",
    meta: "14 Mar · 41 replies",
    image: pic("Dungeness Old Light and Power Station - geograph.org.uk - 731248.jpg"),
  },
  {
    id: "h-top-today",
    kind: "post",
    postId: "p21",
    badge: "Top today",
    why: "across your feeds",
    title: "Two stalls, four years: the harbour redevelopment in order",
    who: "Wayne Tsai",
    meta: "thelongshore.org · 41 replies",
    image: pic("Dungeness Old Light and Power Station - geograph.org.uk - 731248.jpg"),
  },
  {
    id: "h-tide-tables",
    kind: "post",
    postId: "p28",
    badge: "Trending",
    why: "Tide tables",
    title: "What the tide tables leave out",
    who: "Tomasz Reid",
    meta: "2.1k reads · 88 replies",
    image: pic("Shingle Beach at Dungeness - geograph.org.uk - 776778.jpg"),
  },
  {
    id: "h-article-darkroom",
    kind: "article",
    postId: "p4",
    why: "Grain & Fixer · 9 min read",
    title: "A darkroom in a rented flat, five years in",
    who: "Ines Whitlock",
    meta: "9 Mar · 61 replies",
    image: pic("Darkroom.jpg"),
  },
  {
    id: "h-priya-proofs",
    kind: "post",
    postId: "p20",
    why: "Priya + 3 you follow",
    title: "Six months of proofs, finally on one wall",
    who: "Priya Raman",
    meta: "22m ago · 214 likes",
    image: pic("Photographic printing BW 645.jpg"),
  },
  {
    id: "h-podcast-low-water",
    kind: "podcast",
    postId: "p20",
    why: "Low Water · 41 min",
    title: "The keepers who still write the tide down by hand",
    who: "Ana Roux",
    meta: "3h ago · 27 replies",
    image: pic("Old Dungeness Lighthouse.jpg"),
  },
  {
    id: "h-ines-darkroom",
    kind: "post",
    postId: "p4",
    title: "A darkroom in a rented flat",
    who: "Ines Whitlock",
    meta: "6 min · 61 boosts",
    image: pic("Darkroom.jpg"),
  },
  {
    id: "h-theo-bench",
    kind: "video",
    postId: "p2",
    badge: "Trending in Quiet Posters",
    why: "subscribed feed",
    title: "Rebuilding the bench from one slab",
    who: "Theo Ruiz",
    meta: "38 min watch · 1.4k views",
    image: pic("Workbench.jpg"),
  },
  {
    id: "h-leticia-marathon",
    kind: "post",
    postId: "p24",
    title: "Finished my first full marathon",
    who: "Leticia Gonzales",
    meta: "1h ago · 308 likes",
    image: pic("Shingle Beach at Dungeness - geograph.org.uk - 776778.jpg"),
  },
  {
    id: "h-della-film",
    kind: "post",
    postId: "p24",
    badge: "Popular in Expired Film",
    why: "subscribed feed",
    title: "Ask where the film slept, not how old it is",
    who: "Della Nwankwo",
    meta: "4d · 88 likes · 34 boosts",
    image: pic("MCTC Darkroom (243824167).jpg"),
  },
  {
    id: "h-article-gauge",
    kind: "article",
    postId: "p28",
    why: "Kent Shoreline · 7 min read",
    title: "The correction table the council only publishes as a PDF",
    who: "Kent Shoreline",
    meta: "11 Mar · 12 replies",
    image: pic("Shingle Beach at Dungeness - geograph.org.uk - 776778.jpg"),
  },
  {
    id: "h-gauge-table",
    kind: "post",
    postId: "p28",
    badge: "Top this week",
    why: "across your feeds",
    title: "The gauge correction table the council only posts as a PDF",
    who: "Kent Shoreline",
    meta: "3.8k reads · 12 sources",
    image: pic("Shingle Beach at Dungeness - geograph.org.uk - 776778.jpg"),
  },
  {
    id: "h-maddie-dog",
    kind: "post",
    postId: "p6",
    title: "Maddie gets a well-earned break",
    who: "Michael O'Neal",
    meta: "40m ago · 96 likes",
    image: pic("Boonie the dog, Albuquerque NM.jpg"),
  },
  {
    id: "h-theo-trays",
    kind: "post",
    postId: "p2",
    badge: "Trending",
    why: "Darkroom",
    title: "Build the trays a lid and stop the nightly teardown",
    who: "Theo Ruiz",
    meta: "Quiet Posters · 143 replies",
    image: pic("Kuruks Medium format Anlarger.jpg"),
  },
  {
    id: "h-gauge-offline",
    kind: "post",
    postId: "p21",
    badge: "Popular",
    why: "you follow · 8.4k",
    title: "The gauge has been offline since Thursday",
    who: "Harbour Review",
    meta: "402 likes · 96 boosts",
    image: pic("Old Dungeness Lighthouse.jpg"),
  },
  {
    id: "h-noise-hearing",
    kind: "post",
    postId: "p27",
    badge: "Trending in Harbour Watch",
    why: "subscribed feed",
    title: "The 2021 noise hearing nobody wrote up",
    who: "Sam Idris",
    meta: "1d · 176 replies",
    image: pic("Dark room.jpg"),
  },
  {
    id: "h-article-dredging",
    kind: "article",
    postId: "p15",
    why: "Harbour Review · 14 min read",
    title: "What the dredging survey photographed on the seabed",
    who: "Harbour Review",
    meta: "6 Mar · 176 replies",
    image: pic("Old Dungeness Lighthouse.jpg"),
  },
  {
    id: "h-priya-coast",
    kind: "post",
    postId: "p22",
    badge: "Popular in Quiet Posters",
    why: "subscribed feed",
    title: "Four stops along the shingle before the light went",
    who: "Priya Raman",
    meta: "2h · 271 likes",
    image: pic("Dungeness Old Lighthouse and power station.jpg"),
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
  const audioPost = posts.find((post) => post.kind === "audio");
  if (id === 'friends') return [...posts.slice(0, 14), ...(audioPost ? [audioPost] : [])]
  if (id === 'foryou') return [...posts.slice(10, 24), ...(audioPost ? [audioPost] : [])]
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

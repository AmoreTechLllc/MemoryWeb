# Handoff: Paper (iOS) on iPhone Duo

## Overview
Paper is a social reader and posting app for the open social web (ActivityPub and ATProto accounts). This package covers the native iOS app adapted to **iPhone Duo**, Apple's two-display, folding iPhone. It shows every device pose and the layout rules for each, and it matches Apple's *Designing for iPhone Duo* guidelines (HIG page published 9 Sep 2026). It also includes the Pixel Fold equivalents (Android) and the Safari web app on iPhone Duo for reference.

## About the design files
The files in this bundle are **design references built in HTML**: working prototypes that show the intended look and behaviour. They are not production code to copy. Recreate them in the target codebase: **SwiftUI/UIKit** for iOS (use the system `TabView`, `NavigationSplitView`, `ReservedRegion` and `ArrangementView` APIs, so the Duo side rail and fold handling come from the system), and Jetpack Compose for Android.

Open `iPhone Duo.dc.html` in a browser to see every pose live. Open `Paper iOS v3.dc.html` for the full app. Its toolbar has **Device → iPhone Duo**, plus **Pose** and **Inner** pickers. The `.dc.html` files need the folder structure as shipped (`assets/`, `memoji/`, `emoji/`, `brand/`, `support.js`, the helper `.js` files) and an internet connection the first time, because `support.js` loads React from unpkg. `Paper iOS v3 (offline).html` is a single self-contained file that runs with no network.

## Fidelity
**High fidelity.** Colours, type, spacing, radii, icon choices and interactions are final. Recreate them to the pixel, using the platform's native components where the prototype draws a stand-in (status bar, Dynamic Island, keyboard).

## Device geometry (points)
| Pose | Size | Controls |
|---|---|---|
| Closed, outer display, portrait | 466 × 678 | Right rail, 84 wide |
| Closed, outer display, landscape | 678 × 466 | Right rail, 84 wide, compact width |
| Open, inner display, landscape | 951 × 669 | Right rail, 84 wide |
| Open, inner display, portrait | 669 × 951 | Horizontal bars (tablet tab bar at the top) |
| Book (partially folded) | 951 × 669 | Right rail; folding region 26 wide at x = 475.5 |
| Tabletop (partially folded) | 669 × 951 | Horizontal; fold 26 tall at y = 475.5 |
| Split View, Paper on the left half | 471 × 669 | **Left** rail (controls move to the app's outer edge) |

Camera, clock and inset figures are the frames iOS 27.1 reports in the simulator ([safearea.info](https://safearea.info/iphone-duo)); they match screenshots from a real iPhone Duo in closed portrait. Read them from the system rather than hard-coding them.

## Screens / views

### Right rail (all rail poses)
- 84 pt wide: the strip iOS reserves for the camera, clock and battery. 84 is a published measurement, so take it from the system (`safeAreaInsets` / `ReservedRegion`) and never hard-code it. An earlier version of this design drew 60 pt, which left Activity and Post partly under the clock on the device. Full height, background `var(--bg)`, 0.5 px separator on its inner edge (`var(--sep)`).
- Order from top to bottom (HIG: navigation first, then prominent actions, then the tab bar):
  1. Camera (outer display only): a **circle**, 37 pt across, centred 48 pt from the top and from the rail's outer edge (frame 399.67, 29.33). It is hardware, so it never changes shape; only a Live Activity stretches the black area downward from it into the Dynamic Island (drawn here as 37 × 81, a stand-in, since Apple publishes no Duo size; `?live=1` shows it). Tap to expand to 378 × 172, radius 40. In closed landscape the camera is at the **bottom** of the rail (frame 611.67, 399.67) and the system keeps 82 pt there. The other rotation puts the rail and camera at the left, camera at the top; it isn't drawn.
  2. Status: time (15 pt semibold), then the battery ring with Wi-Fi inside and signal dots below, both centred under the camera. The system's block, camera included, is 174 pt tall closed and 124 pt open; the first control starts below it. With two Live Activities and a Focus on, a real iPhone Duo's block reaches **251 pt** down closed (screenshot, 2026-12-25), so no control starts above 256 pt. Closed landscape and the left half of Split View have no clock in the rail. Closed landscape is inferred from the 82 pt the system keeps, so confirm it on a device.
  3. Flexible spacer. Back and Compose sit with the tabs, not under the clock, because the status block grows.
  4. **Back** (only when a page is pushed at compact width): 44 pt circle, `var(--fill)` background, `chevron_left` at 20 pt.
  5. **Compose** (default placement): 44 pt circle, `var(--fabBg)` background, `var(--fabInk)` glyph, `square_pencil` at 19 pt, 0.5 px `var(--glassEdge)` border. In closed landscape, compose moves to overflow while Back is shown, so all tabs stay visible.
  6. Tabs: Home, Groups, Clips, Feeds, Chat, then the Profile avatar. 44 pt circles (40 pt in closed landscape). Selected: `var(--fill)` background, `var(--accentInk)` glyph. Unselected: transparent, `var(--ink2)`.
- Gap between items: 10 pt (8 pt closed, 6 pt in closed landscape). Items are centred 48 pt from the display's edge, in line with the camera, as in Apple's bars: 12 pt outer padding on the rail. Bottom padding 14 pt; in closed landscape 12 pt top and 82 pt bottom, clear of the camera.
- Alternative (not default): floating compose (frame 1i), 16 pt from the rail's inner edge and 16 pt from the bottom.

### Timeline (Home)
Large title "Home." 34 pt bold, -0.02 em. Feed pills: Friends, For You, Sport, Screens, Quiet. Posts render through `Post.dc.html`. In Paper's identity look, each post is a card: `--postBg`, a 1 px `--postBorder` and an 18 pt radius.

### Open landscape: three candidate layouts (default not yet chosen)
- **5c Sidebar**: a sidebar holds Paper's destinations. Tabs and compose stay in the right rail (the sidebar has **no** compose button). Folding switches to book layout.
- **5d Timeline + thread** (closest to the HIG's Mail and Notes pattern): the timeline pane is 44 % of 951 (418 pt) and the thread pane runs from 418 pt to the rail. Thread header: Back (44 pt circle) and the title "Post" (17 pt semibold).
- **5e Two columns**: the timeline reflows into a 2-column grid (`repeat(2, minmax(0,1fr))`), with 12 pt column padding.

### Thread pane states (5d, 5f)
- **Selected**: the post, the activity line ("N likes · N reposts…", chevron), an optional AI summary card ("What people are saying", `var(--fill)` with a 16 pt radius) and the reply count.
- **No post selected (5g)**: appears after Back. A centred `text_bubble` glyph at 34 pt (`--ink2`), "No post selected" (17 pt semibold) and "Choose a post in the timeline to read its thread here." (14.5 pt, `--ink2`, max-width 260). No Back button.
- **Pushed pages** (articles from the carousel, profiles, tags): open **in the right pane** at z-index 42 over the thread, with no scrim. A Back chevron returns to the previous pane content.

### Book pose (5f)
Equal halves: the timeline ends at 462.5 pt and the thread starts at 488.5 pt. Nothing interactive sits in the 26 pt folding region. Link peek and pushed pages also start past the fold.

### Tabletop (1h)
Reading stays above the fold. The thread pane, tab bar and compose move to the lower half (the HIG's split arrangement stacks vertically when the area is taller than wide).

### Split View (1g)
Paper sits at compact width on the left half (471 pt). Rail on the left edge, and it hides when the user scrolls down. Safari keeps its own rail on the right.

### Outer display overlays
Thread, chat, pushed pages, sheets, compose, stories, news pages, Clips and the clip camera stop at the rail and never slide under it, in every rail pose (inner display and Split View too). Compose draws no status bar of its own beside the rail. A link peek pulled to full height starts its controls below the camera and clock. Picture-in-picture stays clear of the rail. Link peek on the outer display in portrait moves its actions into its own vertical bar; in closed landscape it keeps its horizontal controls, because the camera sits at the bottom of the rail.

### Screens covered (Turn 5 switcher)
Home, Thread, Compose, Chat, Activity, Settings, Profile and Onboarding. On Duo, onboarding uses Paper's **in-app** onboarding, which stops at the rail and hides the tabs and compose until it finishes. *Onboarding Guided* (the default onboarding on other devices) has no Duo layout yet.

## Interactions and behaviour
- Rail tab tap: switches the tab with no animation (system behaviour).
- Split View rail hide on scroll: `transform: translateX(-100%)` over 0.45 s, `cubic-bezier(.32,.72,0,1)`. The content's left edge animates with the same timing.
- Back in the detail pane clears the selection (it does not fall back to the first post).
- Fold transitions: keep the same panes and only even out their widths (HIG: avoid extreme layout changes).

## State
`pose` (closed | closedL | openL | openP | book | table | split), `duoInner` (sidebar | split | twocol), `duoFab` (rail | float), `pdOpen` (selected post or null), `duoNoSel` (selection cleared), `pages` (pushed page stack), `tab`, `onb`.

## Design tokens (Paper identity, light / dark)
| Token | Light | Dark |
|---|---|---|
| --bg | #f2f0ea | #101114 |
| --surface / --sheet | #fffefb | #131418 |
| --ink | #16150f | #f2efe9 |
| --ink2 | #6f6a60 | #a4a6ad |
| --sep | #ddd8ce | #2e3038 |
| --fill | #e9e5dc | #1f2126 |
| --glass | rgba(252,251,247,.64) | rgba(28,29,34,.62) |
| Accent used in Duo frames | #FA243C | #FA243C |

- Radii: posts 18, AI card 16, sheets 22 (top corners), media cards 34 (iOS) / 32 (Android).
- Type: SF Pro (system) for UI; Newsreader for display; IBM Plex Mono for metadata (`--meta`), author pills (10 pt uppercase) and labels.
- Icons: SF Symbols on iOS (Framework7 Icons as the stand-in in the HTML), Material Symbols Rounded on Android. Always go through `ico(os, name, fill)` / `ICON_MAP` in `paper-icons.js`; never substitute another set.

## Project rules (from CLAUDE.md)
- Paper v3 is the main app. All new UI reuses its icon set, button shapes and state colours.
- Follow button: 38 pt circle, icon only. user-plus (not following) → hourglass, filled, amber (request pending, locked accounts) → user-check, filled, green (following) → users, filled, green (mutuals).
- Author pill: filled chip, 10 pt IBM Plex Mono uppercase, 1 pt outline in the user's accent colour.
- Media and link posts: Cards by default (native 2q iOS / 2r Android). See `Content Warnings Compare.dc.html`.
- Votes: Paper/Memory accounts only. Off by default; turns on automatically for accounts older than 30 days with at least 3 posts in the last 30 days. Group posts always keep voting.

## Assets
- `assets/media/`: Wikimedia Commons photos and clips (CC BY / CC BY-SA; credits in the code comments of `paper-data.js`). `.mp4` and `.webm` pairs for video.
- `memoji/`: avatars from outlaw-dame/Tapback-Memojis (see `github.md`); `emoji/`: blobcat custom emoji (licence file included).
- `assets/avatars/`: DiceBear SVG avatars. `assets/fedidb/`: public account avatars. `assets/favicons/`, `assets/banners/`, `assets/emoji3d/`: Noto emoji.
- `assets/fonts/`: self-hosted Google Fonts (Newsreader, IBM Plex Mono and others). `assets/icons/`: Framework7 Icons and other icon fonts.
- `brand/`: Bluesky and Mastodon marks.

## Screenshots
`screenshots/` holds 77 PNGs, named by frame id (as in `iPhone Duo.dc.html`):
- `turn5/<screen>/5a…5g.png`: 8 screens (home, thread, compose, chat, activity, settings, profile, onboarding) × 7 poses (5a closed, 5b closed landscape, 5c sidebar, 5d timeline + thread, 5g after Back, 5e two columns, 5f book). Thread has no 5g, since that state is the thread pane cleared.
- `turn1-ios/1a…1i.png`: the original native iOS poses (1i floating compose, 1e open portrait, 1g Split View, 1h tabletop).
- `turn2-pixel-fold/2a…2f.png`: Android on Pixel Fold.
- `turn4-safari/4a…4h.png`: the PWA in Safari. These were captured at the preview window's size, not the exact Safari viewport, so use the live frames in `iPhone Duo.dc.html` for exact dimensions.

The screenshots re-render the page, so some photos (the Home hero image, story avatars) show as solid fills. The live HTML is the source of truth.

## Files
- `iPhone Duo.dc.html`: every pose. Turn 5 (top) is the current state; Turns 1–4 cover earlier work, Pixel Fold and Safari.
- `Paper iOS v3.dc.html`: the native iOS app (Duo logic lives in `renderApp()` after the comment "iPhone Duo: controls in a side rail").
- `Paper v3.dc.html`: the main Paper app (web/PWA). `Paper Android.dc.html`: the Android app.
- `Post.dc.html`, `Composer.dc.html`, `Onboarding Guided.dc.html`: shared components.
- `paper-data.js`, `paper-icons.js`, `feed-samples.js`, `media-bias.js`: data and icon map.
- `Content Warnings Compare.dc.html`: media and link post cards.
- `Paper iOS v3 (offline).html`: a self-contained build (25 MB). Video clips are left out to stay under the size limit, and the profile banner is a still frame.

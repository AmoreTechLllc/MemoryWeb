# Framework7 build spec

Paper is a PWA that should feel native on iPhone and Android. Framework7 is how we get there. This spec says which Framework7 component to use for each part of the app, how to make it look like Paper, and what stays custom.

Written December 19, 2026 against commit `12361cd` and Framework7 9.4.0. File and line references are to that commit.

## The rule

1. **Framework7 provides the behaviour**: gestures, transitions, focus, and the differences between iOS and Android.
2. **Paper provides the look**: colours, type, spacing, corner sizes and icons.
3. **If Framework7 has a component for it, use that component.** Custom controls are only for the items listed under [What stays custom](#what-stays-custom).
4. **If the two disagree on a standard control, native behaviour wins** and Paper's styling goes on top.

The Paper design files are HTML mockups that draw every control by hand. Copy how they look, not how they are built.

## Where we are

Already right, so keep it: `App`, `Views`, `View` and `Page`, the route list, a separate history for each tab, and the iOS/Android icon mapping in `Icon.tsx`.

Everything else on screen is hand-built, including 313 plain `<button>` elements.

## Step 1: Set up Framework7 properly

**Done** in [#2](https://github.com/AmoreTechLllc/MemoryWeb/pull/2), except text size, which happens as each component moves over. This section explains what changed and why.

### Upgrade to 9.4.0

```bash
npm install framework7@9.4.0 framework7-react@9.4.0
```

The app type-checks and bundles the same on 9.4.0 as on 9.2.0.

`npm run build` and `npm run lint` both failed before this step. They pass now, so keep them passing.

### Fix the CSS layer order

This is probably why Framework7's components looked wrong when tried. `src/index.css` had Framework7 in the lowest layer, so Tailwind's reset removed the padding, margins and borders from every Framework7 component. Search bars overlapped, lists lost their insets and buttons touched the screen edge.

The order in `src/index.css` changed:

```css
/* Before */
@layer framework7, theme, base, components, utilities;

/* After */
@layer theme, base, framework7, components, utilities;
```

Tailwind utility classes still win over Framework7, because `utilities` is still last.

This replaced the whole `@layer base` block:

```css
@layer components {
  .page, .page-content, .views, .view { background: var(--bg); }
  .edge-to-edge-screen > .page-content { padding-top: 0; }
  .edge-to-edge-screen, .edge-to-edge-screen > .page-content { background-color: var(--surface); }
  button:not(.button) { width: auto; }
  p { margin: 0; }

  /* Tailwind's `block` and Framework7's `.block` share a name. Tailwind's meaning wins. */
  .block { position: static; z-index: auto; margin: 0; padding: 0; color: inherit; font-size: inherit; }
}
```

Because of that shared name, **don't use Framework7's `<Block>` component**. Use a `div` with Tailwind spacing.

With these changes, the tab screens, the other routes and their sheets and menus kept the same sizes and spacing on both platforms. Some Android text changed from Framework7's grey to Paper's ink colour, which is a fix.

### Add the Paper theme

`src/f7-paper.css` holds the theme. `main.tsx` imports it after `index.css`, and it isn't in a layer.

```css
.framework7-root {
  --f7-theme-color: var(--accent);
  --f7-text-color: var(--ink);
  --f7-bars-bg-color: var(--bg);
  --f7-bars-text-color: var(--ink);
  --f7-bars-link-color: var(--ink);
  --f7-bars-border-color: var(--rule);
  --f7-navbar-title-font-weight: 600;
  --f7-list-item-border-color: var(--hair);
  --f7-list-item-footer-text-color: var(--ink2);
  --f7-list-item-after-text-color: var(--ink2);
  --f7-toggle-active-bg-color: var(--accent);
  --f7-toggle-inactive-bg-color: var(--rule);
  --f7-sheet-bg-color: var(--surface);
  --f7-panel-bg-color: var(--surface);
  --f7-dialog-bg-color: var(--surface);
  --f7-dialog-text-color: var(--ink);
  --f7-actions-bg-color: var(--surface);
  --f7-actions-button-text-color: var(--ink);
  --f7-toast-bg-color: var(--ink);
  --f7-toast-text-color: var(--bg);
  --f7-searchbar-input-bg-color: var(--chip);
  --f7-searchbar-placeholder-color: var(--ink2);
  --f7-message-sent-bg-color: var(--accent);
  --f7-message-received-bg-color: var(--chip);
  --f7-message-received-text-color: var(--ink);
  --f7-badge-bg-color: #c8412a;
  --f7-fab-bg-color: var(--accent);
  --f7-fab-text-color: #fffefb;
  --f7-segmented-strong-bg-color: var(--chip);
}

.ios .framework7-root {
  --f7-sheet-border-radius: 34px;
  --f7-sheet-push-border-radius: 34px;
  --f7-glass-bg-color: var(--glass-bg);
  --f7-tabbar-link-active-color: var(--accent-ico);
  --f7-tabbar-link-inactive-color: var(--ink2);
}

.md .framework7-root {
  --f7-sheet-border-radius: 28px;
  --f7-sheet-push-border-radius: 28px;
  --f7-input-item-bg-color: var(--chip);
  --f7-tabbar-link-active-color: var(--ink);
  --f7-tabbar-link-inactive-color: var(--ink2);
  --f7-tabbar-link-active-icon-bg-color: var(--pill-md);
  --f7-tabbar-icons-height: 66px;
  --f7-toolbar-bg-color: var(--bar);
  --f7-toggle-active-border-color: var(--accent);
}
```

`App.tsx` also passes the accent to Framework7 as `colors.primary`, so its Android colours are built from it.

Change a component's look through these variables first. Use Tailwind classes for layout, and write CSS against Framework7's class names only as a last resort, because those break on upgrades.

### Themes

`ThemeProvider` should stay the only thing that changes the theme. Framework7 uses the same `dark` class on `<html>`, so don't also set its `darkMode` option.

Dim sets both classes, because Framework7's components would stay light without `dark`. In `ThemeProvider.tsx`:

```ts
classList.toggle('dark', effective !== 'light')
classList.toggle('dim', effective === 'dim')
```

Keep the `.dim` block below the `.dark` block in `index.css`, so Dim's colours win. Tailwind's `dark:` classes follow the same `dark` class, not the phone's setting.

### Text size

The text size setting only changes Tailwind classes such as `text-[14px]`. Framework7's components set their own sizes, so they won't follow it. As you move each component over, scale its font-size variable too:

```css
.framework7-root { --f7-list-font-size: calc(16px * var(--paper-type-scale, 1)); }
```

## Step 2: Replace the controls

In priority order. Each row can be its own pull request.

### First: things that don't work like a real phone

**Built, but not yet tried on a real phone.** Check these on an installed Android app and an iPhone before relying on them.

| Part | What it does now |
|---|---|
| Composer keyboard (`ComposePage.tsx`) | Always uses the device's own keyboard. The drawn one and its emoji panel are gone. The toolbar stays. |
| Android back button (`src/lib/backButton.ts`) | Closes the open sheet, menu or dialog first, then goes back a page, then returns to Home. From there the next press leaves the app. |
| Message header (`MessageNavbar.tsx`) | `Navbar`, which uses the phone's real safe area |
| Conversations, requests and new message (`src/features/messages/`) | Each has its own route, such as `/messages/:id/`, so back and swipe back return to the previous page |

**Leave Framework7's `browserHistory` off.** It doesn't record tab switches, so back could move a page in a tab you can't see. `backButton.ts` does this job instead.

**Anything that opens without a route needs `useBackLayer`**, or back will skip past it and leave the page:

```tsx
useBackLayer(open, () => setOpen(false));
```

Use this with Framework7's `Sheet`, `Popup`, `Actions` and `Panel` too, when they open from state.

An installed iPhone app doesn't add history entries. It has no back button, and the entries would turn on Safari's own edge swipe, which competes with Framework7's.

**Don't replace a page's `<Page>` or `<Screen>` element while it's open.** Framework7 loses track of the page and back stops working. Change what's inside it instead.

### Navigation

| Part | Now | Use |
|---|---|---|
| Tab bar (`TabBar.tsx`) | Custom `nav` | `Toolbar tabbar icons bottom`, with `ToolbarPane` and `Link tabLink` |
| Hide bars on scroll (`barScroll.ts`) | Custom scroll listener | `hideToolbarOnScroll` on `Page`. Keep a small listener only for the compose button, and keep respecting the "hide tab bar" setting. |
| Headers (`TopBar.tsx`, `Pageheader.tsx`, and the ones in Activity, Requests, Feeds, Messages, Search, Settings and Composer) | Many custom headers | `Navbar`, with `NavLeft`, `NavTitle` and `NavRight`. Use `backLink` for back buttons. |
| Side panel (`Drawer.tsx`) | Custom, with no swipe | `Panel left swipe`. On wide and foldable screens it stays open, so test `visibleBreakpoint` against the current layouts before replacing those. |
| Compose button (`ComposeFab.tsx`) | Custom button | `Fab slot="fixed" position="right-bottom"` |

The home screen keeps its see-through header over the hero photo. Use `Navbar transparent` for it.

### Sheets, menus and messages

| Part | Now | Use |
|---|---|---|
| Repost menu (`RepostButton.tsx`) | Custom overlay | `Actions`. "Repost" must also do something: today it only closes the menu. |
| Post "More" button (`PostCard.tsx`) | No handler | `Actions` |
| Profile menu (`ProfilePage.tsx:153`) | Custom overlay | `Popover` from the button |
| Clips feed picker (`ClipsPage.tsx:95`) | Custom overlay | `Popover` |
| Post settings (`ComposePage.tsx:702`) | Custom bottom sheet | `Sheet swipeToClose push backdrop` |
| Link authors editor (`ComposePage.tsx:754`) | Custom bottom sheet | `Sheet swipeToClose backdrop` |
| Leave and ALT text prompts (`ComposePage.tsx:755`) | Custom dialog | `f7.dialog.create` with their buttons |
| Reader preview (`LinkReaderSheet.tsx`) | Custom bottom sheet | `Sheet swipeToClose push backdrop` |
| LivePulse sources (`ProfilePage.tsx:276`) | Custom dialog | `Sheet swipeToClose backdrop` |
| Keyword filter editor (`KeywordFiltersPage.tsx:84`) | Custom dialog | `Sheet swipeToClose backdrop`, with `ListInput` fields |
| Labeler details (`MorePages.tsx:507`) | Custom dialog | `Sheet swipeToClose backdrop` |
| Onboarding dialogs (`OnboardingPage.tsx:752` to `773`) | Custom dialogs | `Sheet` for choices and `Popup` for anything full height. Ask for notifications with the system prompt, not a drawn copy of it. |
| Clip camera (`ClipsPage.tsx:97`) | Custom overlay | `Popup` |
| Discard draft, delete list, sign out | Missing or custom | `f7.dialog.confirm` |
| Short notices | Several custom versions | `f7.toast.show` |

### Forms and lists

| Part | Now | Use |
|---|---|---|
| Switches (`MorePages.tsx:274`, `750`, `802`, `826` and `966`, `ComposePage.tsx:676` and `740`, `OnboardingPage.tsx:726`) | Custom | `Toggle` in a `ListItem` |
| Settings rows (`MorePages.tsx`) | Custom rows | `List` and `ListItem` |
| Theme, text size and similar choices (`MorePages.tsx:320` and `752`) | Custom radio groups | `Segmented strong` |
| Text fields in sign-in, sign-up and profile | Plain inputs | `ListInput`. Keep `type`, `autocomplete` and `inputmode` correct so password managers and code autofill work. |
| Checkboxes (`OnboardingPage.tsx:706` to `711`, `KeywordFiltersPage.tsx:86` and `90`) | Plain inputs | `ListItem checkbox` |
| Poll length and filter options (`ComposePage.tsx:627`, `KeywordFiltersPage.tsx:91` and `92`) | Custom or plain selects | `ListInput type="select"` |
| Search (`SearchPage.tsx:56`, `MessagesPage.tsx:94`, `FeedsPage.tsx:94`) | Custom | `Searchbar` |
| Profile tabs (`ProfilePage.tsx:201`) | Custom | `Segmented strong` on iOS and an underlined `Toolbar tabbar scrollable` on Android, as in the design |

### Feeds and chat

| Part | Now | Use |
|---|---|---|
| Conversation | Custom bubbles and input | `Messages`, `Message` and `Messagebar` |
| Inbox rows | Custom | `ListItem swipeout`, with mute and delete |
| Refreshing a feed | Missing | `ptr` and `onPtrRefresh` on `Page` |
| Loading older posts | Missing | `infinite` and `onInfinite` on `Page` |
| Loading states | Missing | `SkeletonBlock` and `SkeletonText`. `SkeletonBlock`'s types require `tag`, `width`, `height`, `effect` and `borderRadius`. |
| Full-screen photos | Missing | `PhotoBrowser`, with pinch to zoom and ALT text as the caption |

Build pull to refresh and infinite loading with the API work, not before it.

### New screens

Build Groups with Framework7 from the start. It's still a placeholder today. For indented group threads, try `Treeview` first and go custom only if it can't match the design.

## How iOS and Android should differ

Framework7 handles most of this once its components are in place. These are Paper's own values from the design:

| | iOS | Android |
|---|---|---|
| Tab bar | Floating glass pill: 62px high, 14px side margins, 22px from the bottom | Full width, 66px high, solid `--bar` |
| Active tab | Accent icon, soft pill the full width of the tab | Ink icon in a 64 × 34px pill |
| Compose button | 50px glass circle | 56px square with 16px corners and a shadow |
| Sheet corners | 34px | 28px |
| Title | Centred | Left-aligned |
| Icons | Framework7 Icons | Material Symbols Rounded |
| Page change | Slide, with swipe back from the edge | Material transition, with system back |

Two decisions where native wins over the mockup:

- **Switches** use each platform's own shape. The mockup shows one 44 × 26px switch for both.
- **iOS sheets** have no dimmed background by default in Framework7. Paper's do, so always pass `backdrop`.

## What stays custom

These are what make Paper look like Paper, and Framework7 has no equivalent:

- Post cards, including content warnings, sensitive media and reactions
- Home hero, story rings and the Today deck
- Story viewer
- Full-screen clip player
- Composer text area, accessory toolbar, and the GIF, music and voice panels
- Home feed filter pills (`FeedTabs.tsx`)
- Onboarding artwork and its chapter progress

Inside these, use Framework7 for anything standard, such as a menu on a post card. Plain `<button>` is fine here for icon actions, as long as each has an `aria-label` and a touch area of at least 44px.

## Examples

These type-check on 9.4.0, and the same patterns worked in a desktop browser at phone size. They haven't been tried on a real phone.

**Tab bar.** The badge goes inside the icon so it sits in the right place. Add the other tabs to `tabs` in the same way, with the profile tab showing the avatar.

```tsx
<Views tabs>
  <Toolbar tabbar icons bottom>
    <ToolbarPane>
      {tabs.map((t, i) => (
        <Link key={t.id} tabLink={`#view-${t.id}`} tabLinkActive={i === 0} aria-label={t.label}>
          <i className="icon">
            <Icon name={t.icon} size={24} />
            {t.badge && <Badge>{t.badge}</Badge>}
          </i>
        </Link>
      ))}
    </ToolbarPane>
  </Toolbar>
  <View id="view-home" main tab tabActive url="/" />
  {/* the other views, unchanged */}
</Views>
```

**Repost menu**

```tsx
<Actions opened={open} onActionsClosed={() => setOpen(false)}>
  <ActionsGroup>
    <ActionsButton onClick={onRepost}>Repost</ActionsButton>
    <ActionsButton onClick={onQuote}>Quote</ActionsButton>
  </ActionsGroup>
  <ActionsGroup>
    <ActionsButton strong>Cancel</ActionsButton>
  </ActionsGroup>
</Actions>
```

**Settings**

```tsx
<List strongIos insetIos dividersIos>
  <ListItem title="Reduce motion" footer="Fewer animations">
    <Toggle slot="after" checked={reduceMotion} onToggleChange={setReduceMotion} />
  </ListItem>
  <ListItem title="Theme" after="System" link="#" onClick={() => setThemeOpen(true)} />
</List>
```

**Sheet**

```tsx
<Sheet opened={open} onSheetClosed={() => setOpen(false)} swipeToClose push backdrop style={{ height: "auto" }}>
  {children}
</Sheet>
```

Always set your own state back in the `onSheetClosed` or `onActionsClosed` handler. People close these by swiping or tapping outside, and without the handler the next open won't work.

## Making it a real PWA

Framework7 makes the app feel native once it's open. Installing it needs separate work:

- [ ] Configure `vite-plugin-pwa`, which is installed but unused, to add a service worker with an "update available" notice. The app has no offline support without it.
- [ ] Add PNG icons (192px, 512px and a maskable one) to the manifest, and an Apple touch icon to `index.html`. The only icon now is an SVG.
- [ ] Move the design assets out of `public/`. They add about 135 MB to every build.
- [ ] Respect `prefers-reduced-motion`. Framework7's stylesheet doesn't, so it needs our own rule.

## Checking the work

Check every pull request with `?os=ios` and `?os=android`, in Light, Dim and Dark. Then try it on a real iPhone and a real Android phone, installed to the home screen, because a desktop browser can't show keyboard, safe area or back gesture problems.

A screen is done when:

- [ ] Every standard control comes from `framework7-react`.
- [ ] It matches the Paper design in every theme and text size on both platforms.
- [ ] Sheets close by swiping down, tapping outside and Android back.
- [ ] Swipe back (iOS) and system back (Android) go to the expected place.
- [ ] The phone's own keyboard opens, and doesn't cover the field.
- [ ] Nothing sits under the notch, status bar or home indicator.
- [ ] VoiceOver and TalkBack can name and use every control.
- [ ] `npm run build` and `npm run lint` pass.

## Order of work

1. Setup: upgrade, CSS layers, theme file, and the failing build and lint checks. Done in #2.
2. Android back, a route for conversations, and removing the drawn keyboard. Built, and needs a check on real phones.
3. Tab bar, headers, side panel and compose button.
4. Sheets, menus, dialogs and notices.
5. Settings, forms and onboarding.
6. Chat.
7. Groups.
8. PWA install.
9. The rest of the API, adding pull to refresh, infinite loading and loading states as each feed goes live.

Steps 3 to 6 can overlap once step 1 has merged.

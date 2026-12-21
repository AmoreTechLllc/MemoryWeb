# Design

Reference designs for Paper, exported from Claude Design on December 14, 2026. These are HTML prototypes: rebuild what they show in `src/` with React and Framework7, and don't copy their code into the app. [The Framework7 spec](../docs/framework7-spec.md) says which component to use for each part.

The app's build ignores this folder.

| Folder | What it holds |
| --- | --- |
| `paper/` | The prototypes and the assets they load |
| `paper/CLAUDE.md` | The design decisions and defaults. Read it before building a screen |
| `handoff/iphone-duo/` | Layout spec and screenshots for the foldable iPhone. Its README lists files from the original package; the current pages are in `paper/` |

## Viewing

```bash
python3 -m http.server 4178 --directory design/paper
```

Then open <http://localhost:4178/> and pick a page. The pages load React from unpkg, so they need a network connection. Requests for `emoji3d/*.png` return 404; the export only ever contained the WebP files.

Start with:

- `Paper v3.dc.html`: the main app (web and PWA), iOS and Android side by side
- `Paper iOS v3.dc.html` and `Paper Android.dc.html`: the native apps
- `Onboarding Guided.dc.html`: the default onboarding
- `Post.dc.html` and `Composer.dc.html`: the shared post card and composer

## Left out of this folder

The export was 575 MB. Not copied:

- `uploads/`: personal screenshots and photos used as references. Keep these out of the repository.
- `backups/`, superseded versions (Paper v1 and v2, Paper iOS v1 and v2, Sensitive & Alt v1) and single-file offline builds
- `assets/originals/`, export job files and loose screenshots
- The handoff package's own copy of the pages and assets, which is older than the one here

## Credits

Asset sources are in `paper/assets/README.md`. The Wikimedia Commons photos and clips each have their own licence, and several need attribution, so check the file's Commons page before using one in the app. `assets/fedidb/` holds real public accounts' avatars and `data/threadiverse-snapshot.json` real public communities: design samples only, not app content.

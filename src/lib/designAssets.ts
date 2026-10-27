const photoFiles: Record<string, string> = {
  "paper-hero-1": "Dungeness Old Light and Power Station - geograph.org.uk - 731248.jpg",
  "paper-hero-2": "Shingle Beach at Dungeness - geograph.org.uk - 776778.jpg",
  "paper-hero-3": "Dungeness, old lighthouse interior - geograph.org.uk - 428394.jpg",
  "paper-hero-4": "Photographic printing BW 645.jpg",
  "paper-hero-5": "Dungeness Old Lighthouse and power station.jpg",
  "paper-bench": "Workbench.jpg",
  "paper-discover": "Shingle Beach at Dungeness - geograph.org.uk - 776778.jpg",
  "paper-catchup": "Denge Beach from Dungness Old Lighthouse.jpg",
  "paper-harbour": "Dungeness Old Light and Power Station - geograph.org.uk - 731248.jpg",
  "paper-enlarger": "Kuruks Medium format Anlarger.jpg",
  "paper-discourse": "Dungeness, old lighthouse interior - geograph.org.uk - 428394.jpg",
  "paper-newswire": "Dungeness Old Lighthouse and power station.jpg",
  "paper-mutuals": "Old Dungeness Lighthouse.jpg",
  "paper-film-pack": "Photographic printing BW 645.jpg",
  "paper-coast-pack": "Denge Beach from Dungness Old Lighthouse.jpg",
  "paper-harbour-pack": "Dungeness Old Light and Power Station - geograph.org.uk - 731248.jpg",
  "paper-sport-pack": "Dungeness Old Lighthouse and power station.jpg",
  "film-pack": "Photographic printing BW 645.jpg",
  "coast-pack": "Denge Beach from Dungness Old Lighthouse.jpg",
  "harbour-pack": "Dungeness Old Light and Power Station - geograph.org.uk - 731248.jpg",
  "sport-pack": "Dungeness Old Lighthouse and power station.jpg",
  "story-wayne": "Denge Beach from Dungness Old Lighthouse.jpg",
  "story-priya": "Photographic printing BW 645.jpg",
  "story-sam": "Darkroom.jpg",
  "story-mara": "Old Dungeness Lighthouse.jpg",
};

export function designPhoto(keyOrFilename: string, width = 900) {
  const filename = photoFiles[keyOrFilename] ?? keyOrFilename;
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(filename)}?width=${width}`;
}

const avatarStyles: Record<string, string> = {
  "@mara.paper": "notionists",
  "@waynetsai@thelongshore.org": "open-peeps",
  "@leticia.bsky.social": "personas",
  "@mikeoneal.blacksky.app": "avataaars",
  "@priyaraman.photo": "micah",
  "@ines@photog.social": "notionists",
  "@theoruiz.dev": "bottts",
  "@deshawn.bsky.social": "avataaars",
  "@rosab@hoops.social": "big-smile",
  "@katfeld.bsky.social": "lorelei",
  "@nnamdi@fieldnotes.science": "open-peeps",
  "@hana@anime.moe": "lorelei",
  "@guspyle.bsky.social": "fun-emoji",
  "@bex@parents.town": "big-smile",
  "@tomaszreid.bsky.social": "personas",
  "@della@photog.social": "notionists",
  "@sam.harbourreview.org": "avataaars",
  "@kentshoreline.org": "bottts",
  "@harbourreview.org": "pixel-art",
  "@dana@writing.exposed": "open-peeps",
  "@omarsaleh.travel": "micah",
  "@jules@tapedeck.fm": "pixel-art",
  "@ruthie@slam.social": "adventurer",
  "@kenji.bsky.social": "adventurer",
};

const aliases: Record<string, string> = {
  "@mara@coast.social": "@mara.paper",
  mara: "@mara.paper",
  "Mara Okonjo": "@mara.paper",
  "Kent Shoreline": "@kentshoreline.org",
  "Tomasz Reid": "@tomaszreid.bsky.social",
  "Della Nwankwo": "@della@photog.social",
  "Wayne Tsai": "@waynetsai@thelongshore.org",
  "Priya Raman": "@priyaraman.photo",
  "Leticia Gonzales": "@leticia.bsky.social",
  "Theo Ruiz": "@theoruiz.dev",
  "DeShawn Carter": "@deshawn.bsky.social",
  "Rosa Beltrán": "@rosab@hoops.social",
  "Kat Feld": "@katfeld.bsky.social",
  "Nnamdi Eze": "@nnamdi@fieldnotes.science",
  "Hana Ito": "@hana@anime.moe",
  "Gus Pyle": "@guspyle.bsky.social",
  "Bex Halloran": "@bex@parents.town",
  "Sam Idris": "@sam.harbourreview.org",
  "Ines Whitlock": "@ines@photog.social",
  "Dana Ferreira": "@dana@writing.exposed",
  "Michael O’Neal": "@mikeoneal.blacksky.app",
  "Michael O'Neal": "@mikeoneal.blacksky.app",
  "Omar Saleh": "@omarsaleh.travel",
  "Jules Mbeki": "@jules@tapedeck.fm",
  "Ruthie Dunlap": "@ruthie@slam.social",
  "Kenji Alvarez": "@kenji.bsky.social",
};

const avatarPool = ["notionists", "lorelei", "avataaars", "personas", "big-smile", "micah", "open-peeps", "adventurer", "fun-emoji", "pixel-art"];

export function designAvatar(identity: string, size = 160) {
  const seed = aliases[identity] ?? identity;
  let hash = 0;
  for (const character of seed) hash = (hash * 31 + character.charCodeAt(0)) % 9973;
  const style = avatarStyles[seed] ?? avatarPool[hash % avatarPool.length];
  return `https://api.dicebear.com/9.x/${style}/png?size=${size}&seed=${encodeURIComponent(seed)}&radius=50&backgroundColor=e8e2d6,dcd6c8,d9dfe2,e4dbe4,e2ded1`;
}

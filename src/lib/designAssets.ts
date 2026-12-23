const photoFiles: Record<string, string> = {
  "paper-hero-1": "Dungeness_Old_Light_and_Power_Station_-_geograph.org.uk_-_731248.avif",
  "paper-hero-2": "Shingle_Beach_at_Dungeness_-_geograph.org.uk_-_776778.avif",
  "paper-hero-3": "Dungeness_old_lighthouse_interior_-_geograph.org.uk_-_428394.avif",
  "paper-hero-4": "Photographic_printing_BW_645.avif",
  "paper-hero-5": "Dungeness_Old_Lighthouse_and_power_station.avif",
  "paper-bench": "Workbench.avif",
  "paper-discover": "Shingle_Beach_at_Dungeness_-_geograph.org.uk_-_776778.avif",
  "paper-catchup": "Denge_Beach_from_Dungness_Old_Lighthouse.avif",
  "paper-harbour": "Dungeness_Old_Light_and_Power_Station_-_geograph.org.uk_-_731248.avif",
  "paper-enlarger": "Kuruks_Medium_format_Anlarger.avif",
  "paper-discourse": "Dungeness_old_lighthouse_interior_-_geograph.org.uk_-_428394.avif",
  "Darkroom.jpg": "Darkroom.avif",
  "Dark room.jpg": "Dark_room.avif",
  "paper-newswire": "Dungeness_Old_Lighthouse_and_power_station.avif",
  "paper-mutuals": "Old_Dungeness_Lighthouse.avif",
  "Basketball through hoop.jpg": "Basketball_through_hoop.avif",
  "Wembley Stadium interior.jpg": "Wembley_Stadium_interior.avif",
  "Football pitch.jpg": "Football_pitch.avif",
  "USWNT.jpg": "USWNT.avif",
  "Sourdough bread.jpg": "Sourdough_bread.avif",
  "Vegetable garden.jpg": "Vegetable_garden.avif",
  "Shilin Night Market.jpg": "Shilin_Night_Market.avif",
  "Network cables.jpg": "Network_cables.avif",
  "Royal Courts of Justice.jpg": "Royal_Courts_of_Justice.avif",
  "Prince Charles Cinema.jpg": "Prince_Charles_Cinema.avif",
  "Clapperboard.jpg": "Clapperboard.avif",
  "Old television.jpg": "Old_television.avif",
  "Milky Way Arch.jpg": "Milky_Way_Arch.avif",
  "Erithacus rubecula with cocked head.jpg": "Erithacus_rubecula_with_cocked_head.avif",
  "paper-film-pack": "Photographic_printing_BW_645.avif",
  "paper-coast-pack": "Denge_Beach_from_Dungness_Old_Lighthouse.avif",
  "paper-harbour-pack": "Dungeness_Old_Light_and_Power_Station_-_geograph.org.uk_-_731248.avif",
  "paper-sport-pack": "Dungeness_Old_Lighthouse_and_power_station.avif",
  "film-pack": "Photographic_printing_BW_645.avif",
  "coast-pack": "Denge_Beach_from_Dungness_Old_Lighthouse.avif",
  "harbour-pack": "Dungeness_Old_Light_and_Power_Station_-_geograph.org.uk_-_731248.avif",
  "sport-pack": "Dungeness_Old_Lighthouse_and_power_station.avif",
  "story-wayne": "Denge_Beach_from_Dungness_Old_Lighthouse.avif",
  "story-priya": "Photographic_printing_BW_645.avif",
  "story-sam": "Darkroom.avif",
  "story-mara": "Old_Dungeness_Lighthouse.avif",
  "Denge Beach from Dungness Old Lighthouse.jpg": "Denge_Beach_from_Dungness_Old_Lighthouse.avif",
  "Dungeness Old Lighthouse and power station.jpg": "Dungeness_Old_Lighthouse_and_power_station.avif",
  "Dungeness Old Light and Power Station - geograph.org.uk - 731248.jpg": "Dungeness_Old_Light_and_Power_Station_-_geograph.org.uk_-_731248.avif",
  "Shingle Beach at Dungeness - geograph.org.uk - 776778.jpg": "Shingle_Beach_at_Dungeness_-_geograph.org.uk_-_776778.avif",
  "Dungeness, old lighthouse interior - geograph.org.uk - 428394.jpg": "Dungeness_old_lighthouse_interior_-_geograph.org.uk_-_428394.avif",
  "Photographic printing BW 645.jpg": "Photographic_printing_BW_645.avif",
  "Workbench.jpg": "Workbench.avif",
  "Kuruks Medium format Anlarger.jpg": "Kuruks_Medium_format_Anlarger.avif",
  "MCTC Darkroom (243824167).jpg": "MCTC_Darkroom_243824167_.avif",
  "Old Dungeness Lighthouse.jpg": "Old_Dungeness_Lighthouse.avif",
  "Beach sea wave.gif": "Beach_sea_wave.webp",
  "Boonie the dog, Albuquerque NM.jpg": "Boonie_the_dog_Albuquerque_NM.avif",
};

export function designPhoto(keyOrFilename: string, width = 900) {
  void width;
  const filename = photoFiles[keyOrFilename];
  if (filename) return `/assets/media/${encodeURIComponent(filename)}`;
  if (/^https?:\/\//i.test(keyOrFilename)) return keyOrFilename;
  return "/assets/media/Dungeness_Old_Light_and_Power_Station_-_geograph.org.uk_-_731248.avif";
}

const aliases: Record<string, string> = {
  "Damon Outlaw": "@dame.papersns.social",
  "@dame": "@dame.papersns.social",
  "@mara@coast.social": "@mara.paper",
  mara: "@mara.paper",
  "Mara Okonjo": "@mara.paper",
  "Kent Shoreline": "@kentshoreline.org",
  "Tomasz Reid": "@tomaszreid.bsky.social",
  "Della Nwankwo": "@della@photog.social",
  "Harbour Review": "@harbourreview.org",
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

const avatarFiles: Record<string, string> = {
  // The design refers to memoji/dame.png, which is not in the shipped asset folder.
  // Use the bundled Paper avatar until that portrait is available locally.
  "@dame.papersns.social": "avataaars/_paper.svg",
  "@mara.paper": "notionists/_mara.paper.svg",
  "@waynetsai@thelongshore.org": "open-peeps/_waynetsai_thelongshore.org.svg",
  "@leticia.bsky.social": "personas/_leticia.bsky.social.svg",
  "@mikeoneal.blacksky.app": "avataaars/_mikeoneal.blacksky.app.svg",
  "@priyaraman.photo": "micah/_priyaraman.photo.svg",
  "@ines@photog.social": "notionists/_ines_photog.social.svg",
  "@theoruiz.dev": "bottts/_theoruiz.dev.svg",
  "@deshawn.bsky.social": "avataaars/_deshawn.bsky.social.svg",
  "@rosab@hoops.social": "big-smile/_rosab_hoops.social.svg",
  "@katfeld.bsky.social": "lorelei/_katfeld.bsky.social.svg",
  "@nnamdi@fieldnotes.science": "open-peeps/_nnamdi_fieldnotes.science.svg",
  "@hana@anime.moe": "lorelei/_hana_anime.moe.svg",
  "@guspyle.bsky.social": "fun-emoji/_guspyle.bsky.social.svg",
  "@bex@parents.town": "big-smile/_bex_parents.town.svg",
  "@tomaszreid.bsky.social": "personas/_tomaszreid.bsky.social.svg",
  "@della@photog.social": "notionists/_della_photog.social.svg",
  "@sam.harbourreview.org": "avataaars/_sam.harbourreview.org.svg",
  "@kentshoreline.org": "bottts/_kentshoreline.org.svg",
  "@harbourreview.org": "pixel-art/_harbourreview.org.svg",
  "@dana@writing.exposed": "open-peeps/_dana_writing.exposed.svg",
  "@omarsaleh.travel": "micah/_omarsaleh.travel.svg",
  "@jules@tapedeck.fm": "pixel-art/_jules_tapedeck.fm.svg",
  "@ruthie@slam.social": "adventurer/_ruthie_slam.social.svg",
  "@kenji.bsky.social": "adventurer/_kenji.bsky.social.svg",
  "@mio@misskey.io": "notionists/_mio_misskey.io.svg",
  "@sela.bsky.social": "micah/_sela.bsky.social.svg",
  "Nnamdi Eze": "notionists/Nnamdi_Eze.svg",
  "Ines Whitlock": "notionists/Ines_Whitlock.svg",
  "Priya Raman": "avataaars/Priya_Raman.svg",
};

export function designAvatar(identity: string, size = 160) {
  const seed = aliases[identity] ?? identity;
  void size;
  const asset = avatarFiles[seed] ?? avatarFiles[identity];
  return asset ? `/assets/avatars/${asset}` : "";
}

export function designFavicon(domain: string) {
  const localFiles: Record<string, string> = {
    "buttondown.email": "lowtide.buttondown.email.png",
  };
  return `/assets/favicons/${localFiles[domain] ?? `${domain}.png`}`;
}

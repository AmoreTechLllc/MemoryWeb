import type { Post } from '../lib/api/types'
import { designAvatar } from '../lib/designAssets'

// Fake posts taken from the Paper design (Paper v3). Photos are placeholders.
// Replace with real API data when the backend is ready.
export const posts: Post[] = [
  {
    "id": "p1",
    "kind": "text",
    "author": {
      "name": "Kat Feld",
      "handle": "@katfeld.bsky.social"
    },
    "when": "9m",
    "text": "He kept every negative he ever shot in a biscuit tin. We found forty years of the same back garden in there, in order, labelled by season.",
    "cw": "Long thread about my grandfather’s funeral",
    "summary": "Replies are other people finding their own family negatives in tins, boxes and one freezer.",
    "thread": [
      {
        "who": "Priya Raman",
        "when": "4m",
        "text": "The labelling is the part that gets me. He knew someone would look one day.",
        "best": true
      },
      {
        "who": "Jules Mbeki",
        "when": "7m",
        "text": "Found my aunt’s in a freezer. Still printable, somehow."
      }
    ],
    "reactions": [
      [
        "🥹",
        31
      ],
      [
        "👏",
        8
      ]
    ],
    "replies": 6
  },
  {
    "id": "p2",
    "kind": "photo",
    "author": {
      "name": "Theo Ruiz",
      "handle": "@theoruiz.dev"
    },
    "when": "22m",
    "text": "Second-degree from the fixer tray. Healing fine, don’t panic.",
    "sensitive": true,
    "sensitiveReason": "injury",
    "images": [
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Kuruks%20Medium%20format%20Anlarger.jpg?width=800"
      }
    ],
    "ratio": "4 / 3",
    "alt": "A bandaged left forearm resting on a darkroom bench beside a stainless developing tank.",
    "summary": "Replies are safety advice, two similar scars and one argument about tray tongs.",
    "thread": [
      {
        "who": "Mara Okonjo",
        "when": "11m",
        "text": "Tongs. Every time. I learned this the same way you just did.",
        "best": true
      },
      {
        "who": "Kenji Alvarez",
        "when": "18m",
        "text": "Glad it is healing. That tray is hotter than people think."
      }
    ],
    "reactions": [
      [
        "🥹",
        22
      ],
      [
        "👏",
        5
      ]
    ],
    "replies": 9
  },
  {
    "id": "p3",
    "kind": "photo",
    "author": {
      "name": "Ruthie Dunlap",
      "handle": "@ruthie@slam.social"
    },
    "when": "48m",
    "text": "Larson held the bottom groove for twelve laps and nobody had an answer for it.",
    "cw": "Darlington, final ten laps",
    "cwKind": "spoiler",
    "cwSubject": "NASCAR",
    "sensitive": true,
    "sensitiveReason": "finish photo",
    "images": [
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Shingle%20Beach%20at%20Dungeness%20-%20geograph.org.uk%20-%20776778.jpg?width=800"
      }
    ],
    "ratio": "4 / 3",
    "alt": "Two stock cars side by side at the start-finish line, the leader half a car length ahead.",
    "summary": "Replies argue about the restart and whether the bottom groove was ever losing.",
    "thread": [
      {
        "who": "Deshawn Price",
        "when": "20m",
        "text": "That bottom lane was never giving it up. The restart decided it.",
        "best": true
      },
      {
        "who": "Gus Pyle",
        "when": "35m",
        "text": "Watched it twice. Still do not know how he held that line."
      }
    ],
    "reactions": [
      [
        "🔥",
        36
      ],
      [
        "👏",
        7
      ]
    ],
    "replies": 12
  },
  {
    "id": "p4",
    "kind": "text",
    "author": {
      "name": "Mio Takeda",
      "handle": "@mio@misskey.io"
    },
    "when": "6m",
    "text": "Darkroom open day\nThis Saturday, 10am. Bring nothing one roll and we will develop it with you.\n> Last time three people brought slide film. Please do not bring slide film.\nChemistry is C-41, timings are on the wall, coffee is on us 🎞️\nexpired film storage search",
    "summary": "Replies ask about parking and whether black-and-white is welcome.",
    "thread": [
      {
        "who": "Priya Raman",
        "when": "4m",
        "text": "Is black-and-white welcome or is it colour only this time?"
      },
      {
        "who": "Mio Takeda",
        "when": "2m",
        "text": "Both. We have a separate tank for HC-110."
      }
    ],
    "reactions": [
      [
        "👏",
        14
      ],
      [
        "🥹",
        3
      ]
    ],
    "replies": 4
  },
  {
    "id": "p5",
    "kind": "text",
    "author": {
      "name": "DeShawn Carter",
      "handle": "@deshawn.bsky.social"
    },
    "when": "4m",
    "text": "First Sunday of the season and the whole day is gone. Four games on, none of them finished, and I have opinions about all of them. #NFL",
    "summary": "Replies are early-season takes and one argument about whether week one tells you anything at all.",
    "thread": [
      {
        "who": "Ruthie Dunlap",
        "when": "2m",
        "text": "Week one is a coin flip with a broadcast deal. Ask me again in October."
      },
      {
        "who": "Kenji Alvarez",
        "when": "18m",
        "text": "The offensive line held for once, and that is the only thing from today I would bet on repeating.",
        "best": true
      }
    ],
    "reactions": [
      [
        "🔥",
        24
      ],
      [
        "👏",
        6
      ]
    ],
    "replies": 18
  },
  {
    "id": "p6",
    "kind": "photo",
    "author": {
      "name": "Gus Pyle",
      "handle": "@guspyle.bsky.social"
    },
    "when": "8m",
    "text": "Asked him to guard the sandwich. He guarded it so hard it is gone.",
    "images": [
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Boonie%20the%20dog%2C%20Albuquerque%20NM.jpg?width=800"
      }
    ],
    "ratio": "4 / 3",
    "alt": "A tan terrier sitting beside an empty plate on a kitchen floor, looking up at the camera.",
    "summary": "Replies are photos of other unreliable dogs. Nobody defends him.",
    "thread": [
      {
        "who": "Bex Halloran",
        "when": "3m",
        "text": "That is not a guilty face. That is a face with a plan for the next sandwich.",
        "best": true
      },
      {
        "who": "Kenji Alvarez",
        "when": "6m",
        "text": "Mine once guarded a whole roast chicken. Same expression exactly."
      }
    ],
    "reactions": [
      [
        "🥹",
        58
      ],
      [
        "🔥",
        11
      ]
    ],
    "replies": 12
  },
  {
    "id": "p7",
    "kind": "video",
    "author": {
      "name": "Omar Saleh",
      "handle": "@omarsaleh.travel"
    },
    "when": "35m",
    "text": "Forty minutes of walking for this. Sound on, and pop it out if you are scrolling.",
    "images": [
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Old%20Dungeness%20Lighthouse.jpg?width=800"
      }
    ],
    "alt": "A handheld shot walking along a shingle ridge, waves breaking to the right of frame.",
    "duration": "0:43",
    "summary": "Replies ask where it was shot and whether the wind ruined the audio. It did not.",
    "thread": [
      {
        "who": "Mara Okonjo",
        "when": "12m",
        "text": "This is the stretch past the old light. Best hour of the day for it.",
        "best": true
      },
      {
        "who": "Jules Mbeki",
        "when": "28m",
        "text": "The wind is doing more for this than any soundtrack would."
      }
    ],
    "reactions": [
      [
        "🌊",
        42
      ],
      [
        "👏",
        9
      ]
    ],
    "replies": 11
  },
  {
    "id": "p8",
    "kind": "text",
    "author": {
      "name": "Hana Ito",
      "handle": "@hana@anime.moe"
    },
    "when": "26m",
    "text": "Saw the restoration print last night. The keeper is ||Marguerite||, and she ||rigged the lamp herself||. Nothing else about it is a surprise.",
    "summary": "Replies keep the same courtesy and hide their own names and endings behind pipes.",
    "thread": [
      {
        "who": "Kat Feld",
        "when": "9m",
        "text": "Thank you for piping that. I am three episodes behind.",
        "best": true
      },
      {
        "who": "Omar Saleh",
        "when": "15m",
        "text": "The lamp detail is the best part of the whole thing."
      }
    ],
    "reactions": [
      [
        "🔥",
        14
      ],
      [
        "🥹",
        3
      ]
    ],
    "replies": 8
  },
  {
    "id": "p9",
    "kind": "gif",
    "author": {
      "name": "Hana Ito",
      "handle": "@hana@anime.moe"
    },
    "when": "1h",
    "text": "Me, every time someone says the season is filler.",
    "images": [
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Beach%20sea%20wave.gif?width=800"
      }
    ],
    "ratio": "4 / 3",
    "alt": "A looping clip of a wave curling over and falling back, two seconds long.",
    "gifLabel": "reaction · 2s loop",
    "summary": "Replies are counter-gifs. The thread turns into a loop war almost immediately.",
    "thread": [
      {
        "who": "Kenji Alvarez",
        "when": "20m",
        "text": "Filler is where the character work hides. I will die on this."
      },
      {
        "who": "Kat Feld",
        "when": "50m",
        "text": "Three of the best episodes ever made were officially filler. Case closed.",
        "best": true
      }
    ],
    "reactions": [
      [
        "🔥",
        19
      ],
      [
        "🥹",
        4
      ]
    ],
    "replies": 5
  },
  {
    "id": "p10",
    "kind": "carousel",
    "author": {
      "name": "Jules Mbeki",
      "handle": "@jules@tapedeck.fm"
    },
    "when": "2h",
    "text": "Sleeve art proofs for the reissue. Four passes, and the third one is the keeper.",
    "images": [
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Photographic%20printing%20BW%20645.jpg?width=800"
      },
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Workbench.jpg?width=800"
      },
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/MCTC%20Darkroom%20%28243824167%29.jpg?width=800"
      },
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Kuruks%20Medium%20format%20Anlarger.jpg?width=800"
      }
    ],
    "ratio": "4 / 3",
    "alt": "Four sleeve-art proofs side by side, each a slightly different ink density.",
    "summary": "Replies vote between passes three and four. Pass three wins comfortably.",
    "thread": [
      {
        "who": "Priya Raman",
        "when": "40m",
        "text": "Three. The ink sits differently and you can see the grain in the shadows.",
        "best": true
      },
      {
        "who": "Theo Ruiz",
        "when": "1h",
        "text": "Four is cleaner but three is the one you would pick up in a shop."
      }
    ],
    "reactions": [
      [
        "👏",
        26
      ],
      [
        "🤔",
        5
      ]
    ],
    "replies": 7
  },
  {
    "id": "p11",
    "kind": "text",
    "author": {
      "name": "Rosa Beltrán",
      "handle": "@rosab@hoops.social"
    },
    "when": "12m",
    "text": "France v USA in the Women’s World Cup and the third quarter settled it again. The bench run was the whole game. #FIBA",
    "summary": "Replies agree the bench decided it and argue about the officiating in the second half.",
    "thread": [
      {
        "who": "DeShawn Carter",
        "when": "5m",
        "text": "France were level at the half and then never got a clean look again."
      },
      {
        "who": "Bex Halloran",
        "when": "9m",
        "text": "Eleven points off turnovers in six minutes. That is the run, everything else is noise.",
        "best": true
      }
    ],
    "reactions": [
      [
        "🔥",
        31
      ],
      [
        "🫡",
        4
      ]
    ],
    "replies": 9
  },
  {
    "id": "p12",
    "kind": "text",
    "author": {
      "name": "Kat Feld",
      "handle": "@katfeld.bsky.social"
    },
    "when": "26m",
    "text": "The Harry Potter series footage is out and my timeline is two conversations at once: people who grew up with the books and cannot wait, and trans people and their friends who will not hand Rowling another payday while she spends her days campaigning against them. Both of those are on the same page now. #HarryPotter",
    "summary": "The replies split the way the post describes. A few people are working out whether watching and not paying is a position, and one reply asks people to stop arguing in the quote posts.",
    "thread": [
      {
        "who": "Hana Ito",
        "when": "10m",
        "text": "I am trans and I loved those books at eleven. Both things stay true, and I am still not watching it.",
        "best": true
      },
      {
        "who": "Gus Pyle",
        "when": "18m",
        "text": "The cast are doing the press round for a show whose author is a whole separate news cycle. Rough job."
      },
      {
        "who": "Jules Mbeki",
        "when": "22m",
        "text": "Everyone has already decided. Please take it to the quote posts, not this thread."
      }
    ],
    "reactions": [
      [
        "🤔",
        41
      ],
      [
        "🥹",
        12
      ]
    ],
    "replies": 64
  },
  {
    "id": "p13",
    "kind": "text",
    "author": {
      "name": "Gus Pyle",
      "handle": "@guspyle.bsky.social"
    },
    "when": "44m",
    "text": "Told the dentist I floss conceptually. He wrote something down.",
    "summary": "Replies are jokes. One dental hygienist turns up and is very calm about it.",
    "thread": [
      {
        "who": "Bex Halloran",
        "when": "20m",
        "text": "Conceptual flossing is what I do the three days before an appointment."
      },
      {
        "who": "Omar Saleh",
        "when": "38m",
        "text": "Hygienist here. We always know, and we have decided not to make it weird.",
        "best": true
      }
    ],
    "reactions": [
      [
        "🥹",
        22
      ],
      [
        "👏",
        5
      ]
    ],
    "replies": 7
  },
  {
    "id": "p14",
    "kind": "carousel",
    "author": {
      "name": "Omar Saleh",
      "handle": "@omarsaleh.travel"
    },
    "when": "8m",
    "text": "Three mornings, one stretch of coast, no plan beyond walking east.",
    "images": [
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Dungeness%20Old%20Lighthouse%20and%20power%20station.jpg?width=800"
      },
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Shingle%20Beach%20at%20Dungeness%20-%20geograph.org.uk%20-%20776778.jpg?width=800"
      },
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Denge%20Beach%20from%20Dungness%20Old%20Lighthouse.jpg?width=800"
      }
    ],
    "ratio": "4 / 3",
    "alt": "Three coastal mornings in sequence: low mist, then flat light, then sun on wet shingle.",
    "summary": "Replies ask about the route and one person recognises the second frame.",
    "thread": [
      {
        "who": "Mara Okonjo",
        "when": "4m",
        "text": "Second frame is the bank that shifted over winter. It did not look like that in March.",
        "best": true
      },
      {
        "who": "Nnamdi Eze",
        "when": "6m",
        "text": "If you walk it again, note where the shingle steepens. That is the bit we are measuring."
      }
    ],
    "reactions": [
      [
        "🌊",
        23
      ],
      [
        "👏",
        7
      ]
    ],
    "replies": 9
  },
  {
    "id": "p15",
    "kind": "link",
    "author": {
      "name": "Nnamdi Eze",
      "handle": "@nnamdi@fieldnotes.science"
    },
    "when": "1h",
    "text": "Someone finally measured the sediment shift instead of estimating it. Forty metres east over one winter, with the survey lines to show it.",
    "summary": "Replies are about method: two ask how the survey lines were fixed, one notes the gauge outage leaves a gap in the same period.",
    "thread": [
      {
        "who": "Tomasz Reid",
        "when": "25m",
        "text": "They re-shot the same twelve transects from 2019, which is why this is worth more than the drone comparisons.",
        "best": true
      },
      {
        "who": "Kent Shoreline",
        "when": "48m",
        "text": "Direction matches what everyone on the beach says. Scale is larger than I would have guessed."
      }
    ],
    "reactions": [
      [
        "🤔",
        18
      ],
      [
        "🫡",
        7
      ]
    ],
    "replies": 11
  },
  {
    "id": "p16",
    "kind": "text",
    "author": {
      "name": "Hana Ito",
      "handle": "@hana@anime.moe"
    },
    "when": "2h",
    "text": "Three episodes into the new season and the background art is carrying the entire thing. Nobody screenshots the backgrounds.",
    "summary": "Replies name the background studio and argue about whether the fight choreography is holding up.",
    "thread": [
      {
        "who": "Kenji Alvarez",
        "when": "35m",
        "text": "Same background team as the 2019 film, which explains why every interior looks lived in.",
        "best": true
      },
      {
        "who": "Kat Feld",
        "when": "1h",
        "text": "Episode two has a thirty-second shot of a kitchen that is better than most of what I watched last year."
      }
    ],
    "reactions": [
      [
        "🌊",
        15
      ],
      [
        "👏",
        9
      ]
    ],
    "replies": 13
  },
  {
    "id": "p17",
    "kind": "poll",
    "author": {
      "name": "Kenji Alvarez",
      "handle": "@kenji.bsky.social"
    },
    "when": "3h",
    "text": "Be honest: which one are you actually finishing this month?",
    "summary": "The backlog camp is large and unrepentant. One reply makes a case for finishing nothing on purpose.",
    "thread": [
      {
        "who": "Gus Pyle",
        "when": "40m",
        "text": "I have four in progress and I am starting a fifth tonight. This is who I am."
      },
      {
        "who": "Hana Ito",
        "when": "2h",
        "text": "Finishing a game is a scheduling problem, not a taste problem. Nobody wants to hear that.",
        "best": true
      }
    ],
    "reactions": [
      [
        "🔥",
        12
      ]
    ],
    "replies": 26
  },
  {
    "id": "p18",
    "kind": "video",
    "author": {
      "name": "Ruthie Dunlap",
      "handle": "@ruthie@slam.social"
    },
    "when": "2h",
    "text": "The crowd noise on the walk-out, unedited. Watch it small while you scroll, it still works.",
    "images": [
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Dungeness%20Old%20Light%20and%20Power%20Station%20-%20geograph.org.uk%20-%20731248.jpg?width=800"
      }
    ],
    "alt": "A packed arena tunnel from the floor, phone lights up, no commentary over the crowd.",
    "duration": "1:24",
    "summary": "Replies are about the entrance timing and how much of it is the sound mix.",
    "thread": [
      {
        "who": "DeShawn Carter",
        "when": "30m",
        "text": "The pause on the ramp is the whole entrance. Everything after is choreography.",
        "best": true
      },
      {
        "who": "Gus Pyle",
        "when": "1h",
        "text": "Half of that reaction is the building and half is the mix. Both count."
      }
    ],
    "reactions": [
      [
        "🔥",
        31
      ],
      [
        "🫡",
        5
      ]
    ],
    "replies": 6
  },
  {
    "id": "p19",
    "kind": "text",
    "author": {
      "name": "Bex Halloran",
      "handle": "@bex@parents.town"
    },
    "when": "4h",
    "text": "Four is old enough to pack her own bag for the weekend and young enough to pack six rocks and no socks.",
    "summary": "Replies are other parents reporting comparable inventories. One suggests letting the consequences do the teaching.",
    "thread": [
      {
        "who": "Michael O’Neal",
        "when": "1h",
        "text": "Let her wear the rocks. One cold morning teaches more than a week of reminding.",
        "best": true
      },
      {
        "who": "Leticia Gonzales",
        "when": "3h",
        "text": "Mine packed a torch, a whistle and one shoe. He was ready for an emergency, not a weekend."
      }
    ],
    "reactions": [
      [
        "🥹",
        34
      ],
      [
        "👏",
        8
      ]
    ],
    "replies": 15
  },
  {
    "id": "p20",
    "kind": "photo",
    "author": {
      "name": "Priya Raman",
      "handle": "@priyaraman.photo",
      "verified": true
    },
    "when": "18m",
    "text": "Six months of proofs finally off the floor and onto the wall. #expiredfilm",
    "images": [
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Photographic%20printing%20BW%20645.jpg?width=800"
      }
    ],
    "ratio": "4 / 5",
    "alt": "Dozens of small prints pinned in a grid across a white wall, edges slightly curled.",
    "summary": "Replies are about the expired stock and the development times, plus one argument about whether a wall of proofs counts as an edit.",
    "thread": [
      {
        "who": "Della Nwankwo",
        "when": "12m",
        "text": "Expired film is not one thing. Cold-stored stock from 2011 behaves; a roll that sat in a car for one summer does not.",
        "best": true
      },
      {
        "who": "Mara Okonjo",
        "when": "1h",
        "text": "Did you push any of it? The shadows are holding better than mine ever do."
      },
      {
        "who": "Wayne Tsai",
        "when": "3h",
        "text": "Pinning everything up is not an edit, it is an inventory. The edit is what you take down."
      }
    ],
    "reactions": [
      [
        "🌊",
        12
      ],
      [
        "👏",
        4
      ]
    ],
    "replies": 6
  },
  {
    "id": "p21",
    "kind": "text",
    "author": {
      "name": "Wayne Tsai",
      "handle": "@waynetsai@thelongshore.org"
    },
    "when": "41m",
    "text": "The council posted the revised seawall spec at 11pm on a Friday, which is how you know somebody read the comments.",
    "summary": "Two replies dig out the filing and date it; a third points out the late posting is normal practice rather than a signal.",
    "thread": [
      {
        "who": "Dana Ferreira",
        "when": "18m",
        "text": "Amended schedule went in 11 November, after the tender window closed. That is the part that moved the cost.",
        "best": true
      },
      {
        "who": "Ines Whitlock",
        "when": "30m",
        "text": "Friday night is when their system publishes the queue. It is not a decision, it is a cron job."
      }
    ],
    "reactions": [
      [
        "🤔",
        9
      ]
    ],
    "replies": 12
  },
  {
    "id": "p22",
    "kind": "carousel",
    "author": {
      "name": "Michael O’Neal",
      "handle": "@mikeoneal.blacksky.app"
    },
    "when": "1h",
    "text": "Four stops along the shingle before the light went. The last one is the only sharp frame.",
    "images": [
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Shingle%20Beach%20at%20Dungeness%20-%20geograph.org.uk%20-%20776778.jpg?width=800"
      },
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Denge%20Beach%20from%20Dungness%20Old%20Lighthouse.jpg?width=800"
      },
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Shingle%20Beach%20at%20Dungeness%20-%20geograph.org.uk%20-%20776778.jpg?width=800"
      },
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Dungeness%20Old%20Lighthouse%20and%20power%20station.jpg?width=800"
      }
    ],
    "ratio": "4 / 3",
    "alt": "Four frames of the same shingle bank as the light drops, the last one sharp.",
    "summary": "Replies ask about the walk and the light. One argues the third frame is the better photograph.",
    "thread": [
      {
        "who": "Mara Okonjo",
        "when": "22m",
        "text": "Third one. The last is sharp but the third is the photograph."
      },
      {
        "who": "Priya Raman",
        "when": "2h",
        "text": "How long is that walk end to end? I keep running out of light halfway."
      }
    ],
    "reactions": [
      [
        "🌊",
        7
      ],
      [
        "🔥",
        2
      ]
    ],
    "replies": 3
  },
  {
    "id": "p23",
    "kind": "link",
    "author": {
      "name": "Ines Whitlock",
      "handle": "@ines@photog.social"
    },
    "when": "2h",
    "text": "Someone finally wrote the whole thing down in order.",
    "summary": "Replies are grateful and pedantic in equal measure: two corrections to the timeline, one note that the 2021 hearing is missing.",
    "thread": [
      {
        "who": "Wayne Tsai",
        "when": "35m",
        "text": "Good piece, one gap: the 2021 noise hearing is not in the timeline and it is why the second stall lasted as long as it did.",
        "best": true
      },
      {
        "who": "Sam Idris",
        "when": "1h",
        "text": "Finally. I have been sending people four separate PDFs for two years."
      }
    ],
    "reactions": [
      [
        "👏",
        14
      ],
      [
        "🤔",
        3
      ]
    ],
    "replies": 5
  },
  {
    "id": "p24",
    "kind": "poll",
    "author": {
      "name": "Leticia Gonzales",
      "handle": "@leticia.bsky.social"
    },
    "when": "3h",
    "text": "Settle this for me: what do you carry expired film in?",
    "summary": "The fridge-bag camp is winning and unbearable about it. One reply argues the container matters less than the temperature swing.",
    "thread": [
      {
        "who": "Della Nwankwo",
        "when": "40m",
        "text": "The bag is not doing the work, the temperature is. Consistent and cool beats sealed and warm every time.",
        "best": true
      },
      {
        "who": "Michael O’Neal",
        "when": "1h",
        "text": "Loose in the pocket, and I have never had a problem, which I assume means I have had many problems."
      },
      {
        "who": "Priya Raman",
        "when": "2h",
        "text": "Original canister or you will not remember what it is in four years."
      }
    ],
    "reactions": [
      [
        "🥹",
        5
      ]
    ],
    "replies": 22
  },
  {
    "id": "p25",
    "kind": "video",
    "author": {
      "name": "Theo Ruiz",
      "handle": "@theoruiz.dev"
    },
    "when": "5h",
    "text": "Walked down to the light before the tide turned. Sound on.",
    "images": [
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Shingle%20Beach%20at%20Dungeness%20-%20geograph.org.uk%20-%20776778.jpg?width=800"
      }
    ],
    "alt": "Walking toward the old lighthouse at low tide, water drawing back across the stones.",
    "duration": "0:18",
    "summary": "Replies are about the wind noise and the tide timing.",
    "thread": [
      {
        "who": "Mara Okonjo",
        "when": "48m",
        "text": "The wind is doing all the work here. I would not cut a second of it."
      },
      {
        "who": "Tomasz Reid",
        "when": "2h",
        "text": "You caught it about twenty minutes before the tables say you should have, which is the offset on that stretch.",
        "best": true
      }
    ],
    "reactions": [
      [
        "🔥",
        31
      ],
      [
        "👏",
        12
      ]
    ],
    "replies": 9
  },
  {
    "id": "p26",
    "kind": "embed",
    "author": {
      "name": "Wayne Tsai",
      "handle": "@waynetsai@thelongshore.org"
    },
    "when": "7h",
    "text": "On repeat while scanning last night.",
    "summary": "Two replies about the record, one about scanning at night.",
    "thread": [
      {
        "who": "Ines Whitlock",
        "when": "30m",
        "text": "Track four is the one. It sounds like the power station hum from the beach."
      },
      {
        "who": "Mara Okonjo",
        "when": "4h",
        "text": "Scanning after midnight is how you end up with forty frames you do not remember choosing."
      }
    ],
    "reactions": [
      [
        "🌊",
        6
      ]
    ],
    "replies": 2
  },
  {
    "id": "p27",
    "kind": "embed",
    "author": {
      "name": "Ines Whitlock",
      "handle": "@ines@photog.social"
    },
    "when": "9h",
    "text": "Someone put the whole hearing online, unedited, all four hours of it.",
    "summary": "Replies point at the useful timestamps so nobody has to watch four hours, and one asks who recorded it.",
    "thread": [
      {
        "who": "Wayne Tsai",
        "when": "25m",
        "text": "Skip to 200. That is where the spec change gets discussed and immediately dropped.",
        "best": true
      },
      {
        "who": "Dana Ferreira",
        "when": "1h",
        "text": "Who filmed this? The council minutes for that session are two paragraphs long."
      },
      {
        "who": "Sam Idris",
        "when": "3h",
        "text": "Four hours and the only decision happens in the last twenty minutes."
      }
    ],
    "reactions": [
      [
        "🤔",
        11
      ],
      [
        "🫡",
        2
      ]
    ],
    "replies": 6
  },
  {
    "id": "p28",
    "kind": "embed",
    "author": {
      "name": "Leticia Gonzales",
      "handle": "@leticia.bsky.social"
    },
    "when": "11h",
    "text": "This is the tide-offset thread everyone keeps linking.",
    "summary": "Replies confirm the offset from experience; one asks whether it holds at spring tides.",
    "thread": [
      {
        "who": "Mara Okonjo",
        "when": "1h",
        "text": "Twenty minutes matches what I get, every time, all year."
      },
      {
        "who": "Kent Shoreline",
        "when": "5h",
        "text": "It holds at neaps. At springs it is closer to half an hour and the water comes in faster than you expect.",
        "best": true
      }
    ],
    "reactions": [
      [
        "👏",
        19
      ]
    ],
    "replies": 4
  },
  {
    "id": "p29",
    "kind": "text",
    "author": {
      "name": "Kenji Alvarez",
      "handle": "@kenji.bsky.social"
    },
    "when": "14m",
    "text": "Rebuilt the bike wheel myself for the first time. It is slightly out of true and I love it more than the one the shop built.",
    "summary": "Replies are encouragement and one offer to lend a truing stand.",
    "thread": [
      {
        "who": "Theo Ruiz",
        "when": "9m",
        "text": "Slightly out of true is how you know it was built by a person.",
        "best": true
      },
      {
        "who": "Gus Pyle",
        "when": "12m",
        "text": "I have a truing stand gathering dust. Yours if you want it."
      }
    ],
    "reactions": [
      [
        "👏",
        18
      ]
    ],
    "replies": 0
  },
  {
    "id": "p30",
    "kind": "text",
    "author": {
      "name": "Hana Ito",
      "handle": "@hana@anime.moe"
    },
    "when": "35m",
    "text": "Rewatched the first season before the new one drops and the pacing is so much slower than I remembered. It works better that way. #anime",
    "summary": "Replies compare first seasons that aged well and a few that did not.",
    "thread": [
      {
        "who": "Kenji Alvarez",
        "when": "20m",
        "text": "Slow first seasons are the ones that hold up. The fast ones feel thin on a rewatch.",
        "best": true
      },
      {
        "who": "Jules Mbeki",
        "when": "28m",
        "text": "The soundtrack is doing half the work in those long scenes and nobody talks about it."
      }
    ],
    "reactions": [
      [
        "🔥",
        24
      ],
      [
        "🥹",
        5
      ]
    ],
    "replies": 0
  },
  {
    "id": "p31",
    "kind": "text",
    "author": {
      "name": "Bex Halloran",
      "handle": "@bex@parents.town"
    },
    "when": "1h",
    "text": "Toddler has decided the word for every animal is “dog”. Including the cat. Especially the cat.",
    "summary": "Replies are other first-word stories. The cat is not consulted.",
    "thread": [
      {
        "who": "Leticia Gonzales",
        "when": "40m",
        "text": "Mine called every vehicle a bus for about six months. Including a boat.",
        "best": true
      },
      {
        "who": "Omar Saleh",
        "when": "52m",
        "text": "The cat knows. The cat is keeping a list."
      }
    ],
    "reactions": [
      [
        "🥹",
        41
      ],
      [
        "👏",
        6
      ]
    ],
    "replies": 0
  },
  {
    "id": "p32",
    "kind": "photo",
    "author": {
      "name": "Gus Pyle",
      "handle": "@guspyle.bsky.social"
    },
    "when": "2h",
    "text": "Allotment update: the courgettes have won. I have given up trying to stay ahead of them.",
    "images": [
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Workbench.jpg?width=800"
      }
    ],
    "ratio": "4 / 3",
    "alt": "Three oversized courgettes lying on a wooden potting bench.",
    "summary": "Replies are recipes, mostly for courgettes, and a few people offering to take some.",
    "thread": [
      {
        "who": "Bex Halloran",
        "when": "1h",
        "text": "Grate them and freeze in portions. Future you will be grateful in January.",
        "best": true
      },
      {
        "who": "Kat Feld",
        "when": "1h",
        "text": "Leave some on the doorstep with a sign. They go by lunchtime round here."
      }
    ],
    "reactions": [
      [
        "🌊",
        9
      ],
      [
        "👏",
        12
      ]
    ],
    "replies": 0
  },
  {
    "id": "p33",
    "kind": "text",
    "author": {
      "name": "Rosa Beltrán",
      "handle": "@rosab@hoops.social"
    },
    "when": "3h",
    "text": "Ref crew called that game tight both ways. Nobody will talk about it because nobody lost on a bad call. #NBA",
    "summary": "Replies agree the officiating was consistent and argue about the last possession.",
    "thread": [
      {
        "who": "DeShawn Carter",
        "when": "2h",
        "text": "Consistent is all anyone wants. Tight or loose, just pick one and keep it.",
        "best": true
      },
      {
        "who": "Ruthie Dunlap",
        "when": "2h",
        "text": "The last possession was a foul in any other building. Still fine with it."
      }
    ],
    "reactions": [
      [
        "🫡",
        15
      ],
      [
        "🤔",
        4
      ]
    ],
    "replies": 0
  },
  {
    "id": "p34",
    "kind": "text",
    "author": {
      "name": "Nnamdi Eze",
      "handle": "@nnamdi@fieldnotes.science"
    },
    "when": "4h",
    "text": "Field season is over. Forty-one days, three flat tyres, one very patient landowner and a spreadsheet I am scared to open.",
    "summary": "Replies are congratulations and advice on opening the spreadsheet.",
    "thread": [
      {
        "who": "Tomasz Reid",
        "when": "3h",
        "text": "Open it tomorrow morning with coffee. Never at night.",
        "best": true
      },
      {
        "who": "Ines Whitlock",
        "when": "3h",
        "text": "The patient landowner deserves a named acknowledgement in the paper."
      }
    ],
    "reactions": [
      [
        "👏",
        27
      ]
    ],
    "replies": 0
  },
  {
    "id": "p35",
    "kind": "photo",
    "author": {
      "name": "Sela Hartono",
      "handle": "@sela.bsky.social"
    },
    "when": "31m",
    "text": "First time out to the shingle. Nobody warned me how quiet it is once the wind drops. #dungeness",
    "images": [
      {
        "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Shingle%20Beach%20at%20Dungeness%20-%20geograph.org.uk%20-%20776778.jpg?width=800"
      }
    ],
    "ratio": "4 / 3",
    "alt": "A black wooden fisherman’s hut on flat shingle under a low grey sky, a lighthouse small in the distance.",
    "summary": "Replies suggest going at low tide and where to park.",
    "thread": [
      {
        "who": "Wayne Tsai",
        "when": "20m",
        "text": "Go an hour before low water and walk towards the old lighthouse. The shingle is firmer there.",
        "best": true
      },
      {
        "who": "Gus Hale",
        "when": "25m",
        "text": "Park at the station end. The café by the railway is the only one open in winter."
      }
    ],
    "reactions": [
      [
        "🌊",
        5
      ]
    ],
    "replies": 3
  },
  {
    "id": "mara-profile-1",
    "kind": "photo",
    "author": { "name": "Mara Okonjo", "handle": "@mara@coast.social", "avatar": designAvatar("@mara@coast.social") },
    "when": "Tue",
    "text": "Four rolls back from the lab and one frame worth the trip. The usual ratio.",
    "images": [{ "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Denge%20Beach%20from%20Dungness%20Old%20Lighthouse.jpg?width=900", "alt": "A wide shingle beach under flat grey cloud, the old lighthouse small on the horizon." }],
    "ratio": "4 / 5",
    "summary": "Replies are about the light and which stock. One asks where to park.",
    "thread": [
      { "who": "Tomasz Reid", "when": "26m", "best": true, "text": "That is about twenty minutes after the tables would have sent you home." },
      { "who": "Ines Whitlock", "when": "1h", "text": "Which stock? The greys are doing something I cannot get out of fresh film." }
    ],
    "reactions": [["♥", 34], ["♥", 9]],
    "replies": 3
  },
  {
    "id": "mara-profile-2",
    "kind": "photo",
    "author": { "name": "Mara Okonjo", "handle": "@mara@coast.social", "avatar": designAvatar("@mara@coast.social") },
    "when": "Tue",
    "text": "Same lighthouse, three hours apart. #dungeness",
    "images": [{ "src": "https://commons.wikimedia.org/wiki/Special:FilePath/Dungeness%20Old%20Lighthouse%20and%20power%20station.jpg?width=900", "alt": "Dungeness lighthouse in soft coastal light." }],
    "ratio": "4 / 3",
    "alt": "The same lighthouse in three lights: mid-morning, late afternoon and dusk.",
    "summary": "Replies pick a favourite of the three and disagree about which hour was best.",
    "thread": [
      { "who": "Priya Raman", "when": "1h", "text": "The middle one. The flat light is doing more than the golden hour is." },
      { "who": "Michael O’Neal", "when": "3h", "text": "Three hours apart and the third looks like a different county." }
    ],
    "reactions": [["♥", 17]],
    "replies": 6
  },
  {
    "id": "mara-profile-3",
    "kind": "text",
    "author": { "name": "Mara Okonjo", "handle": "@mara@coast.social", "avatar": designAvatar("@mara@coast.social") },
    "when": "Mon",
    "text": "Went out at 5:40 for the tide and stayed until the light gave up. Nothing to show for it, which is also a result.",
    "summary": "Replies are consoling and practical: two on the tide offset, one on going back at the same hour tomorrow.",
    "thread": [
      { "who": "Tomasz Reid", "when": "30m", "best": true, "text": "5:40 is the harbour gauge. Where you were standing runs about twenty minutes behind it, so you arrived late without knowing." },
      { "who": "Leticia Gonzales", "when": "2h", "text": "A blank roll is still a morning at the beach. I am choosing to see it that way." }
    ],
    "reactions": [["♥", 8]],
    "replies": 12
  }
]

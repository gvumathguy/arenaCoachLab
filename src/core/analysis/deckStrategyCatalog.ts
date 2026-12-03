/** The live app's catalog of well-known synergy cards (deck_strategy.dart): the bundled card list has no rules text. Built by scripts/build-deck-catalog.mts (`npm run deck-catalog -- /path/to/mtgArenaCoach`); don't edit by hand. */
export interface Theme { id: string; label: string; enablers: readonly string[]; payoffs: readonly string[]; /** What to add or do when one of its pieces underperforms. */ support: string }

export const THEMES: readonly Theme[] = [
  {
    "id": "graveyard",
    "label": "graveyard",
    "enablers": [
      "Stitcher's Supplier",
      "Satyr Wayfinder",
      "Grisly Salvage",
      "Mulch",
      "Otherworldly Gaze",
      "Merfolk Looter",
      "Faithless Looting",
      "Cathartic Reunion",
      "Thrilling Discovery",
      "Tormenting Voice",
      "Collective Brutality",
      "Glimpse the Unthinkable",
      "Fauna Shaman",
      "Insidious Roots",
      "Lier, Disciple of the Drowned",
      "Buried Alive",
      "Entomb",
      "Unmarked Grave",
      "Stinkweed Imp",
      "Life from the Loam",
      "Cemetery Tender"
    ],
    "payoffs": [
      "Tarmogoyf",
      "Bloodghast",
      "Prized Amalgam",
      "Arclight Phoenix",
      "Deathrite Shaman",
      "Unholy Heat",
      "Hogaak, Arisen Necropolis",
      "Golgari Grave-Troll",
      "Gravecrawler",
      "Silversmote Ghoul",
      "Narcomoeba",
      "Creeping Chill",
      "Dread Return",
      "Kroxa, Titan of Death's Hunger",
      "Uro, Titan of Nature's Wrath",
      "Tasigur, the Golden Fang",
      "Murktide Regent",
      "Dragon's Rage Channeler",
      "Syr Konrad, the Grim",
      "Muldrotha, the Gravetide",
      "Meren of Clan Nel Toth",
      "The Gitrog Monster",
      "Lord of Extinction",
      "Gurmag Angler",
      "Treasure Cruise",
      "Spider Spawning",
      "Six",
      "Ichorid",
      "Persist",
      "Reanimate",
      "Animate Dead",
      "Can't Stay Away",
      "Lurrus of the Dream-Den",
      "Sedgemoor Witch",
      "Ox of Agonas",
      "Escape to the Wilds"
    ],
    "support": "add more ways to fill the graveyard early"
  },
  {
    "id": "sacrifice",
    "label": "sacrifice",
    "enablers": [
      "Witch's Oven",
      "Village Rites",
      "Carrion Feeder",
      "Viscera Seer",
      "Woe Strider",
      "Ashnod's Altar",
      "Phyrexian Altar",
      "Spawning Pit",
      "Bartolomé del Presidio",
      "Yawgmoth, Thran Physician",
      "Goblin Bombardment",
      "Cauldron Familiar",
      "Claim the Firstborn",
      "Deadly Dispute",
      "Priest of Forgotten Gods"
    ],
    "payoffs": [
      "Mayhem Devil",
      "Blood Artist",
      "Zulaport Cutthroat",
      "Cruel Celebrant",
      "Bastion of Remembrance",
      "Korvold, Fae-Cursed King",
      "Teysa Karlov",
      "Judith, the Scourge Diva",
      "Midnight Reaper",
      "Juri, Master of the Revue",
      "Gix, Yawgmoth Praetor",
      "Vindictive Vampire",
      "Marionette Master"
    ],
    "support": "add more fodder and outlets so it always has something to work with"
  },
  {
    "id": "landfall",
    "label": "landfall",
    "enablers": [
      "Growth Spiral",
      "Explore",
      "Azusa, Lost but Seeking",
      "Oracle of Mul Daya",
      "Dryad of the Ilysian Grove",
      "Exploration",
      "Fastbond",
      "Arboreal Grazer",
      "Spelunking",
      "Cultivate",
      "Kodama's Reach",
      "Sakura-Tribe Elder",
      "Wayward Swordtooth",
      "Burgeoning",
      "Uro, Titan of Nature's Wrath"
    ],
    "payoffs": [
      "Lotus Cobra",
      "Omnath, Locus of Creation",
      "Felidar Retreat",
      "Tireless Tracker",
      "Scute Swarm",
      "Tatyova, Benthic Druid",
      "Avenger of Zendikar",
      "Roil Elemental",
      "Rampaging Baloths",
      "Akoum Hellhound",
      "Steppe Lynx",
      "Plated Crusher",
      "Aesi, Tyrant of Gyre Strait",
      "Nissa, Resurgent Animist",
      "Moraug, Fury of Akoum",
      "Druid Class",
      "Ob Nixilis, the Fallen",
      "Omnath, Locus of Rage",
      "Lotus Field",
      "Field of the Dead",
      "Doe of the Dryad",
      "Sazh's Chocobo"
    ],
    "support": "hold land drops for the turns it is out and keep enough lands to trigger it"
  },
  {
    "id": "spells",
    "label": "spells",
    "enablers": [],
    "payoffs": [
      "Monastery Swiftspear",
      "Young Pyromancer",
      "Sprite Dragon",
      "Third Path Iconoclast",
      "Arclight Phoenix",
      "Monastery Mentor",
      "Thing in the Ice",
      "Haughty Djinn",
      "Ral, Monsoon Mage",
      "Veyran, Voice of Duality",
      "Kessig Flamebreather",
      "Bria, Riptide Rogue",
      "Slickshot Show-Off",
      "Balmor, Battlemage Captain",
      "Stormkiln Artist",
      "Elsha of the Infinite",
      "Talrand, Sky Summoner",
      "Stormchaser's Talent",
      "Dreadhorde Arcanist",
      "Electrostatic Infantry",
      "Crackling Drake",
      "Saheeli, Sublime Artificer",
      "Sedgemoor Witch"
    ],
    "support": "add more cheap instants and sorceries to trigger it"
  },
  {
    "id": "tokens",
    "label": "tokens",
    "enablers": [],
    "payoffs": [
      "Anointed Procession",
      "Intangible Virtue",
      "Divine Visitation",
      "Parallel Lives",
      "Adeline, Resplendent Cathar",
      "Chatterfang, Squirrel General",
      "Jetmir, Nexus of Revels",
      "Rhys the Redeemed",
      "Cathars' Crusade",
      "Doubling Season",
      "Mondrak, Glory Dominus",
      "Elspeth, Sun's Champion",
      "Skullclamp",
      "Welcoming Vampire"
    ],
    "support": "add more token makers to feed it"
  },
  {
    "id": "equipment",
    "label": "equipment",
    "enablers": [
      "Stoneforge Mystic",
      "Sigarda's Aid",
      "Puresteel Paladin",
      "Armored Skyhunter",
      "Akiri, Fearless Voyager",
      "Nahiri, the Lithomancer",
      "Fighter Class",
      "Forge Anew",
      "Open the Armory",
      "Wyleth, Soul of Steel",
      "Sram, Senior Edificer",
      "Reyav, Master Smith",
      "Halvar, God of Battle",
      "Kemba, Kha Enduring",
      "Lion Sash",
      "Esquire of the King",
      "Balan, Wandering Knight",
      "Bruenor Battlehammer"
    ],
    "payoffs": [],
    "support": "play it after a creature to carry it, and run enough creatures to equip"
  },
  {
    "id": "mana",
    "label": "ramp",
    "enablers": [
      "Sol Ring",
      "Arcane Signet",
      "Mind Stone",
      "Mana Vault",
      "Grim Monolith",
      "Basalt Monolith",
      "Hedron Archive",
      "Fellwar Stone",
      "Thran Dynamo",
      "Worn Powerstone",
      "Coalition Relic",
      "Chromatic Lantern",
      "Gilded Lotus",
      "Mana Crypt",
      "Chrome Mox",
      "Mox Amber",
      "Mox Opal",
      "Lotus Petal",
      "Prophetic Prism",
      "Everflowing Chalice",
      "Llanowar Elves",
      "Elvish Mystic",
      "Birds of Paradise",
      "Paradise Druid",
      "Delighted Halfling",
      "Gilded Goose",
      "Noble Hierarch",
      "Ignoble Hierarch",
      "Fyndhorn Elves",
      "Devoted Druid",
      "Elvish Archdruid",
      "Incubation Druid",
      "Utopia Sprawl",
      "Arbor Elf",
      "Deathrite Shaman",
      "Lotus Cobra",
      "Elves of Deep Shadow",
      "Joraga Treespeaker",
      "Priest of Titania",
      "Bloom Tender",
      "Circle of Dreams Druid",
      "Avacyn's Pilgrim",
      "Sylvan Caryatid",
      "Leaf-Crowned Visionary",
      "Tyvar's Stand",
      "Gyre Sage",
      "Fanatic of Rhonas",
      "Ilysian Caryatid",
      "Overgrown Battlement",
      "Wall of Roots",
      "Sakura-Tribe Elder",
      "Krosan Wayfarer"
    ],
    "payoffs": [
      "Kinnan, Bonder Prodigy",
      "Selvala, Heart of the Wilds",
      "Marwyn, the Nurturer",
      "Hullbreaker Horror"
    ],
    "support": "keep hands with it: it ramps into your top end"
  }
]

/** Combos that only work with every piece: all of them are key when all are in the deck. */
export const COMBOS: readonly (readonly string[])[] = [
  [
    "Witch's Oven",
    "Cauldron Familiar"
  ],
  [
    "Heliod, Sun-Crowned",
    "Walking Ballista"
  ],
  [
    "Saheeli Rai",
    "Felidar Guardian"
  ],
  [
    "Thassa's Oracle",
    "Tainted Pact"
  ],
  [
    "Thassa's Oracle",
    "Demonic Consultation"
  ],
  [
    "Exquisite Blood",
    "Sanguine Bond"
  ],
  [
    "Exquisite Blood",
    "Vito, Thorn of the Dusk Rose"
  ],
  [
    "Bloodthirsty Conqueror",
    "Sanguine Bond"
  ],
  [
    "Bloodthirsty Conqueror",
    "Vito, Thorn of the Dusk Rose"
  ],
  [
    "Splinter Twin",
    "Pestermite"
  ],
  [
    "Kiki-Jiki, Mirror Breaker",
    "Pestermite"
  ],
  [
    "Kiki-Jiki, Mirror Breaker",
    "Zealous Conscripts"
  ],
  [
    "Devoted Druid",
    "Vizier of Remedies"
  ],
  [
    "Kinnan, Bonder Prodigy",
    "Basalt Monolith"
  ],
  [
    "Lotus Field",
    "Hidden Strings"
  ],
  [
    "Dualcaster Mage",
    "Twinflame"
  ],
  [
    "Dualcaster Mage",
    "Heat Shimmer"
  ],
  [
    "Underworld Breach",
    "Brain Freeze"
  ],
  [
    "Indomitable Creativity",
    "Worldspine Wurm"
  ],
  [
    "Isochron Scepter",
    "Dramatic Reversal"
  ],
  [
    "Ashnod's Altar",
    "Nim Deathmantle"
  ]
]

export const GUILDS: Record<string, string> = {
  "W": "Mono-white",
  "U": "Mono-blue",
  "B": "Mono-black",
  "R": "Mono-red",
  "G": "Mono-green",
  "WU": "Azorius",
  "UB": "Dimir",
  "BR": "Rakdos",
  "RG": "Gruul",
  "WG": "Selesnya",
  "WB": "Orzhov",
  "UR": "Izzet",
  "BG": "Golgari",
  "WR": "Boros",
  "UG": "Simic",
  "WUB": "Esper",
  "UBR": "Grixis",
  "BRG": "Jund",
  "WRG": "Naya",
  "WUG": "Bant",
  "WBG": "Abzan",
  "WUR": "Jeskai",
  "UBG": "Sultai",
  "WBR": "Mardu",
  "URG": "Temur"
}

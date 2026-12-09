/**
 * StoryData
 *
 * Data-driven definitions for THE LAST LIGHT's 12 Main Chapters,
 * 8 interconnected Regions, Mother's evolving mystery, and the 4-Scene
 * Opening Cinematic script.
 */

export const WORLD_REGIONS = [
  {
    id: 'greenwood_valley',
    name: 'Greenwood Valley',
    chapterStart: 1,
    atmosphere: 'Moonlit grasslands, stone ruins, pine forests, and ancient paths.',
  },
  {
    id: 'elderwood_forest',
    name: 'Elderwood Forest',
    chapterStart: 3,
    atmosphere: 'Colossal ancient trees, hidden sanctuaries, and spirit guardians.',
  },
  {
    id: 'kingdom_of_ash',
    name: 'Kingdom of Ash',
    chapterStart: 4,
    atmosphere: 'Shattered citadels, volcanic ridges, and ember-lit ruins.',
  },
  {
    id: 'frozen_expanse',
    name: 'Frozen Expanse',
    chapterStart: 6,
    atmosphere: 'Snowbound peaks, frozen lakes, and frost-covered shrines.',
  },
  {
    id: 'cursed_lands',
    name: 'Cursed Lands',
    chapterStart: 7,
    atmosphere: 'Haunted marshes, abandoned hamlets, and lingering shadows.',
  },
  {
    id: 'sunken_kingdom',
    name: 'Sunken Kingdom',
    chapterStart: 8,
    atmosphere: 'Misty coasts, submerged temples, and forgotten sea relics.',
  },
  {
    id: 'skybound_realm',
    name: 'Skybound Realm',
    chapterStart: 9,
    atmosphere: 'Floating stone isles, wind bridges, and celestial waterfalls.',
  },
  {
    id: 'void_kingdom',
    name: 'Void Kingdom',
    chapterStart: 11,
    atmosphere: 'Corrupted horizons, obsidian fortresses, and the Void King’s throne.',
  },
];

export const CHAPTERS = [
  {
    number: 1,
    id: 'lost_homeland',
    title: 'The Lost Homeland',
    regionId: 'greenwood_valley',
    regionName: 'Greenwood Valley',
    objective: 'Explore the ruined Greenwood clearing and seek clues near the Ancient Pillar.',
    summary:
      'After the Void King shatters Greenwood Village and kidnaps your mother, you awaken in the rain clutching her glowing pendant.',
  },
  {
    number: 2,
    id: 'first_light',
    title: 'The First Light',
    regionId: 'greenwood_valley',
    regionName: 'Greenwood Valley',
    objective: 'Awaken the latent spark inside the Ancient Pendant.',
    summary:
      'Survivors whisper that your mother once walked alongside the Light Guardians before settling in the quiet valley.',
  },
  {
    number: 3,
    id: 'forgotten_forest',
    title: 'The Forgotten Forest',
    regionId: 'elderwood_forest',
    regionName: 'Elderwood Forest',
    objective: 'Cross into Elderwood Forest and find the hidden Sanctuary of Roots.',
    summary:
      'Ancient inscriptions beneath giant trees reveal a forgotten war between the Light Guardians and the Void King.',
  },
  {
    number: 4,
    id: 'kingdom_of_ash',
    title: 'The Kingdom of Ash',
    regionId: 'kingdom_of_ash',
    regionName: 'Kingdom of Ash',
    objective: 'Journey through the volcanic ruins to locate the Ashbound Seal.',
    summary:
      'A shattered realm where remnants of royal knights guard the secret of how the Void King broke free.',
  },
  {
    number: 5,
    id: 'broken_oath',
    title: 'The Broken Oath',
    regionId: 'kingdom_of_ash',
    regionName: 'Kingdom of Ash',
    objective: 'Uncover the truth behind the Guardian betrayal in the Citadel.',
    summary:
      'A vision from your mother warns that the Void King once stood among those sworn to protect the Light.',
  },
  {
    number: 6,
    id: 'frozen_expanse',
    title: 'The Frozen Expanse',
    regionId: 'frozen_expanse',
    regionName: 'Frozen Expanse',
    objective: 'Brave the snowstorms to recover the Frost Shrine memory.',
    summary:
      'Frozen villages preserve letters your mother hid decades ago before fleeing to Greenwood Valley.',
  },
  {
    number: 7,
    id: 'lost_civilisation',
    title: 'The Lost Civilisation',
    regionId: 'cursed_lands',
    regionName: 'Cursed Lands',
    objective: 'Cleanse the cursed temple and unseal the ancient Light mural.',
    summary:
      'Murals depict your mother sealing the Void Core—and why only her bloodline can undo or restore it.',
  },
  {
    number: 8,
    id: 'rise_of_darkness',
    title: 'The Rise of Darkness',
    regionId: 'sunken_kingdom',
    regionName: 'Sunken Kingdom',
    objective: 'Navigate the sunken ruins before the Void tide swallows the coast.',
    summary:
      'As Void rifts multiply across the world, your mother resists from afar, sending faint pulses through the pendant.',
  },
  {
    number: 9,
    id: 'skybound_realm',
    title: 'The Skybound Realm',
    regionId: 'skybound_realm',
    regionName: 'Skybound Realm',
    objective: 'Ascend the floating islands to claim the Celestial Relic.',
    summary:
      'High above the clouds, the last living Light Elder teaches you the truth of your heritage.',
  },
  {
    number: 10,
    id: 'final_alliance',
    title: 'The Final Alliance',
    regionId: 'skybound_realm',
    regionName: 'Skybound Realm',
    objective: 'Unite the liberated settlements before marching toward the Void Gate.',
    summary:
      'Allies from every region gather beneath the ancient banner to open the path into darkness.',
  },
  {
    number: 11,
    id: 'void_kingdom',
    title: 'The Void Kingdom',
    regionId: 'void_kingdom',
    regionName: 'Void Kingdom',
    objective: 'Breach the Void Fortress and reach the Throne of Shadows.',
    summary:
      'Corrupted forests and obsidian spires stand between you and your mother’s prison.',
  },
  {
    number: 12,
    id: 'last_light',
    title: 'The Last Light',
    regionId: 'void_kingdom',
    regionName: 'Void Kingdom',
    objective: 'Defeat the Void King, rescue your mother, and restore the Light.',
    summary:
      'Together with your mother’s enduring light, face the Void King’s true form and bring dawn back to the world.',
  },
];

export const MOTHER_MEMORIES = [
  {
    id: 'pendant_promise',
    title: 'The Ancient Pendant',
    kind: 'Memory',
    chapter: 1,
    excerpt:
      '"Whatever happens, find the light within you." — Even in the pouring rain after the Void King vanished, the pendant hummed warmly against your palm.',
  },
  {
    id: 'hearthstone_letter',
    title: 'Folded Letter Under the Eaves',
    kind: 'Letter',
    chapter: 1,
    excerpt:
      '"If the sky ever turns dark again, leave Greenwood by the northern stone arch. Never tell anyone our true family name—the Guardians sealed that memory for your safety."',
  },
  {
    id: 'guardian_vision_1',
    title: 'Vision of the Northern Pillar',
    kind: 'Vision',
    chapter: 1,
    excerpt:
      'As you near the ancient stone monolith, a faint voice echoes inside the pendant: "I am still here, my child. Do not let fear dim the spark."',
  },
];

export const OPENING_SCENES = [
  {
    id: 'scene_1_peace',
    label: 'SCENE 1 OF 4 · A PEACEFUL LIFE',
    duration: 16.0,
    lines: [
      {
        at: 0.6,
        speaker: 'Narrator',
        text: 'Greenwood Valley was peaceful... until the day the darkness arrived.',
      },
      {
        at: 5.4,
        speaker: 'Mother',
        text: 'Take this ancient pendant. Keep it safe when you walk the woods.',
      },
      {
        at: 10.6,
        speaker: 'Mother',
        text: '"Whatever happens, find the light within you."',
      },
    ],
  },
  {
    id: 'scene_2_darkness',
    label: 'SCENE 2 OF 4 · THE DARKNESS ARRIVES',
    duration: 14.0,
    lines: [
      {
        at: 0.6,
        speaker: 'Narrator',
        text: 'Suddenly, the sky turned black. Fierce storm winds tore across Greenwood.',
      },
      {
        at: 5.0,
        speaker: 'Villager',
        text: 'Run! Shadow creatures are attacking the village!',
      },
      {
        at: 9.2,
        speaker: 'Narrator',
        text: 'Cottages burned in the rain as villagers fled into the trees.',
      },
    ],
  },
  {
    id: 'scene_3_void_king',
    label: 'SCENE 3 OF 4 · THE VOID KING',
    duration: 17.0,
    lines: [
      {
        at: 0.8,
        speaker: 'Narrator',
        text: 'From a dark portal stepped a towering figure—THE VOID KING.',
      },
      {
        at: 5.0,
        speaker: 'The Void King',
        text: '"After all these years... I have finally found you."',
      },
      {
        at: 9.2,
        speaker: 'Hero',
        text: 'Stay back! Let my mother go!',
      },
      {
        at: 12.6,
        speaker: 'Narrator',
        text: 'A dark blast threw you back as the Void King vanished with your mother.',
      },
    ],
  },
  {
    id: 'scene_4_promise',
    label: 'SCENE 4 OF 4 · THE PROMISE',
    duration: 13.5,
    lines: [
      {
        at: 0.8,
        speaker: 'Narrator',
        text: 'Alone in the cold rain, only her pendant still glowed in your hand.',
      },
      {
        at: 5.4,
        speaker: 'Hero',
        text: '"I will find you, Mother. I promise."',
      },
      {
        at: 9.2,
        speaker: 'Title',
        text: 'Chapter 1: The Lost Homeland — Begin your search in Greenwood Valley.',
      },
    ],
  },
];

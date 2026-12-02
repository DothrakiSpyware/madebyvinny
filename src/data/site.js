// ─────────────────────────────────────────────────────────────
//  SITE SETTINGS — edit the words on the site here.
//  Everything in this file is plain text; change it freely.
// ─────────────────────────────────────────────────────────────

export const site = {
  name: 'Made by Vinny',
  owner: 'Vinny',
  tagline: 'Soccer, the outdoors, good food, and whatever I’m making next.',

  // Shown in the big welcome section on the home page.
  intro: [
    'Hey — I’m Vinny. I’m 25, and this is my corner of the internet.',
    'It’s where I keep track of the things I do and make: days on the water, miles on the trail, meals I’ve cooked, paintings I’ve started (and sometimes finished), and the albums, books and films that stuck with me.',
  ],

  // The "a bit more about me" section. Each item is one short paragraph.
  about: [
    {
      title: 'What drives me',
      text: 'Soccer has been a constant my whole life — it taught me how to show up for a team, take feedback, and keep going after a bad half.',
    },
    {
      title: 'How I recharge',
      text: 'Outside. Running, hiking, kayaking, lifting — anything that gets me moving and somewhere new.',
    },
    {
      title: 'What I make',
      text: 'Food, oil paintings, and whatever project I’m into at the moment. This site is one of them.',
    },
  ],

  // Little words that scroll across the home page.
  ticker: ['Soccer', 'Running', 'Hiking', 'Kayaking', 'Lifting', 'Cooking', 'Oil painting', 'Albums', 'Books', 'Film'],

  // Contact links. Leave a value as '' to hide it.
  contact: {
    email: '', // e.g. 'hello@madebyvinny.com'
    linkedin: '', // e.g. 'https://www.linkedin.com/in/your-name'
    instagram: '',
    github: '',
    resume: '', // e.g. '/resume.pdf' (put the PDF in the /public folder)
  },

  // Photos with GPS info show a "where this was" map. Set to false to hide all maps.
  showPhotoLocations: true,
};

// ─────────────────────────────────────────────────────────────
//  HOBBIES — the main navigation.
//  `type: 'photos'` → stacks of photo cards (from src/content/gallery)
//  `type: 'media'`  → ratings + notes list (from src/data/media.yaml)
//  Leave `subs` empty for a hobby with no sub-tabs (like Soccer).
// ─────────────────────────────────────────────────────────────

export const categories = [
  {
    slug: 'outdoors',
    name: 'Outdoors',
    type: 'photos',
    blurb: 'Trails, water, and long runs.',
    accent: '#3f7d5a',
    subs: [
      { slug: 'hiking', name: 'Hiking' },
      { slug: 'kayaking', name: 'Kayaking' },
      { slug: 'running', name: 'Running' },
      { slug: 'general', name: 'General' },
    ],
  },
  {
    slug: 'food',
    name: 'Food',
    type: 'photos',
    blurb: 'What I cook, and where I eat.',
    accent: '#e07a3f',
    subs: [
      { slug: 'made-by-vinny', name: 'Made by Vinny' },
      { slug: 'eating-out', name: 'Eating Out' },
    ],
  },
  {
    slug: 'media',
    name: 'Media',
    type: 'media',
    blurb: 'Things I’ve listened to, read and watched — rated.',
    accent: '#6a5acd',
    subs: [
      { slug: 'albums', name: 'Albums' },
      { slug: 'music', name: 'Music' },
      { slug: 'art', name: 'Art' },
      { slug: 'books', name: 'Books' },
      { slug: 'movies', name: 'Movies' },
      { slug: 'tv', name: 'TV' },
    ],
  },
  {
    slug: 'art',
    name: 'Art',
    type: 'photos',
    blurb: 'Oil paintings and other experiments.',
    accent: '#c2475a',
    subs: [
      { slug: 'oil-painting', name: 'Oil Painting' },
      { slug: 'other', name: 'Other' },
    ],
  },
  {
    slug: 'soccer',
    name: 'Soccer',
    type: 'photos',
    blurb: 'The game I grew up on.',
    accent: '#2b6cb0',
    subs: [],
  },
];

export const getCategory = (slug) => categories.find((c) => c.slug === slug);

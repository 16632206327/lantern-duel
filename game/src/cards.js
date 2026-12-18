// cards.js — the 36-card Lantern Duel deck: 4 suits × ranks 1–9,
// rival keepers, achievements. Pure data + card factory, no DOM.

const SUITS = {
  ember: { key: 'ember', name: 'Ember', icon: '▲', color: '#e4572e', soft: '#fde3d7',
           verb: 'Burn', blurb: 'burns the rival keeper' },
  tide:  { key: 'tide',  name: 'Tide',  icon: '●', color: '#1d7fa8', soft: '#d9eef7',
           verb: 'Mend', blurb: 'heals you, draws cards' },
  grove: { key: 'grove', name: 'Grove', icon: '◆', color: '#3d8b4f', soft: '#dff0e2',
           verb: 'Ward', blurb: 'shields you, reflects hits' },
  gale:  { key: 'gale',  name: 'Gale',  icon: '✦', color: '#7b4fa6', soft: '#ecdef7',
           verb: 'Swift', blurb: 'refunds energy, strikes twice' },
};

const NAMES = {
  ember: ['Spark', 'Cinder', 'Kindling', 'Lantern Fox', 'Coal Sprite', 'Brazier Ox', 'Ember Dancer', 'Forge Phoenix', 'Sun Keeper'],
  tide:  ['Droplet', 'Pond Koi', 'Rain Child', 'River Otter', 'Mist Heron', 'Tide Turtle', 'Moon Jelly', 'Storm Whale', 'Sea Keeper'],
  grove: ['Seedling', 'Moss Mouse', 'Fern Deer', 'Bamboo Bear', 'Willow Crane', 'Stone Boar', 'Elder Pine', 'Forest Giant', 'Grove Keeper'],
  gale:  ['Breeze', 'Paper Kite', 'Swift Sparrow', 'Cloud Cat', 'Wind Dancer', 'Storm Hawk', 'Sky Serpent', 'Tempest Roc', 'Gale Keeper'],
};

const ART = {
  ember: ['✧', '♨', '♧', '🦊', '✺', '🐂', '💃', '🦚', '☀'],
  tide:  ['💧', '🐠', '🌧', '🦦', '🦩', '🐢', '🪼', '🐋', '🌊'],
  grove: ['🌱', '🐭', '🦌', '🐼', '🦢', '🐗', '🌲', '🌳', '🍄'],
  gale:  ['🍃', '🪁', '🐦', '🐱', '🌀', '🦅', '🐉', '🦤', '🌪'],
};

function makeCard(suitKey, rank) {
  const suit = SUITS[suitKey];
  const cost = rank <= 3 ? 1 : rank <= 6 ? 2 : rank <= 8 ? 3 : 4;
  const atk = Math.ceil(rank * 0.75); // guardians persist, so attack scales under rank
  const hp = 3 + Math.ceil(rank * 0.9);
  const power = 1 + Math.floor(rank / 3); // 1..4 suit-effect strength
  const effect =
    suitKey === 'ember' ? `Burn ${power}: rival keeper takes ${power}` :
    suitKey === 'tide'  ? `Mend ${power + 1}: heal ${power + 1}${rank >= 6 ? ', draw 1' : ''}` :
    suitKey === 'grove' ? `Ward ${power + 1}: gain ${power + 1} shield, thorns 1` :
                          `Swift: refund 1 energy${rank >= 5 ? ', strikes twice' : ''}`;
  return {
    id: `${suitKey}-${rank}`, suit: suitKey, rank, cost, atk, hp, maxHp: hp, power,
    name: NAMES[suitKey][rank - 1], art: ART[suitKey][rank - 1], effect,
    swift: suitKey === 'gale' && rank >= 5,
    thorns: suitKey === 'grove' ? 1 : 0,
    label: `${suit.icon} ${rank}`,
  };
}

function buildDeck(rng) {
  const deck = [];
  for (const suitKey of Object.keys(SUITS))
    for (let rank = 1; rank <= 9; rank++) deck.push(makeCard(suitKey, rank));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

const RIVALS = [
  { name: 'Pip the Wick-Trimmer', face: '🧒', hp: 24, shield: 0, skill: 0.35, title: 'Rival 1 · learns the table' },
  { name: 'Mara of the Night Market', face: '🧕', hp: 28, shield: 2, skill: 0.55, title: 'Rival 2 · trades blow for blow' },
  { name: 'Old Chen, Bridge Keeper', face: '👴', hp: 32, shield: 4, skill: 0.7, title: 'Rival 3 · never wastes a lane' },
  { name: 'Sister Vey, Storm Reader', face: '🧙‍♀️', hp: 36, shield: 6, skill: 0.85, title: 'Rival 4 · reads your hand' },
  { name: 'The Grand Lantern Keeper', face: '👑', hp: 42, shield: 8, skill: 1.0, title: 'Rival 5 · keeper of every light' },
];

const ACHIEVEMENTS = [
  { id: 'first-win', name: 'First Light', desc: 'Win any duel' },
  { id: 'ladder-3', name: 'Halfway Up', desc: 'Beat Rival 3 on the ladder' },
  { id: 'champion', name: 'Grand Keeper', desc: 'Beat all 5 ladder rivals' },
  { id: 'blitz-win', name: 'Quick Hands', desc: 'Win a Blitz duel' },
  { id: 'collector', name: 'Full Atlas', desc: 'See all 36 cards' },
  { id: 'flawless', name: 'Untouched', desc: 'Win with 25+ life left' },
  { id: 'big-board', name: 'Three Lanterns Lit', desc: 'Hold all 3 lanes at once' },
  { id: 'burn', name: 'Slow Fire', desc: 'Deal 10 burn damage in one duel' },
];

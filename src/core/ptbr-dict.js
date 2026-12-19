'use strict';

/**
 * Bilingual PT-BR <-> EN dictionary for Path of Exile 2 items, classes,
 * affixes, skill/support gems, and zone codes.
 */

const ITEM_CLASS_MAP = {
  // Weapons
  'daggers': 'Daggers',
  'adagas': 'Daggers',
  'adaga': 'Daggers',
  'bows': 'Bows',
  'arcos': 'Bows',
  'arco': 'Bows',
  'crossbows': 'Crossbows',
  'bestas': 'Crossbows',
  'besta': 'Crossbows',
  'quarterstaves': 'Quarterstaves',
  'bastões': 'Quarterstaves',
  'bastoes': 'Quarterstaves',
  'bastão': 'Quarterstaves',
  'bastao': 'Quarterstaves',
  'staves': 'Staves',
  'cajados': 'Staves',
  'cajado': 'Staves',
  'equipe': 'Staves',
  'wands': 'Wands',
  'varinhas': 'Wands',
  'varinha': 'Wands',
  'sceptres': 'Sceptres',
  'cetros': 'Sceptres',
  'cetro': 'Sceptres',
  'spears': 'Spears',
  'lanças': 'Spears',
  'lancas': 'Spears',
  'lança': 'Spears',
  'lanca': 'Spears',
  'one hand maces': 'One Hand Maces',
  'maças de uma mão': 'One Hand Maces',
  'maça de uma mão': 'One Hand Maces',
  'two hand maces': 'Two Hand Maces',
  'maças de duas mãos': 'Two Hand Maces',
  'maça de duas mãos': 'Two Hand Maces',
  'one hand swords': 'One Hand Swords',
  'espadas de uma mão': 'One Hand Swords',
  'espada de uma mão': 'One Hand Swords',
  'two hand swords': 'Two Hand Swords',
  'espadas de duas mãos': 'Two Hand Swords',
  'espada de duas mãos': 'Two Hand Swords',
  'one hand axes': 'One Hand Axes',
  'machados de uma mão': 'One Hand Axes',
  'machado de uma mão': 'One Hand Axes',
  'two hand axes': 'Two Hand Axes',
  'machados de duas mãos': 'Two Hand Axes',
  'machado de duas mãos': 'Two Hand Axes',
  'flails': 'Flails',
  'manguais': 'Flails',
  'mangual': 'Flails',
  'claws': 'Claws',
  'garras': 'Claws',
  'garra': 'Claws',

  // Offhands & Armour
  'quivers': 'Quivers',
  'aljavas': 'Quivers',
  'aljava': 'Quivers',
  'foci': 'Foci',
  'focos': 'Foci',
  'foco': 'Foci',
  'shields': 'Shields',
  'escudos': 'Shields',
  'escudo': 'Shields',
  'bucklers': 'Bucklers',
  'broquéis': 'Bucklers',
  'broquel': 'Bucklers',
  'body armours': 'Body Armours',
  'armaduras': 'Body Armours',
  'armadura': 'Body Armours',
  'armaduras peitorais': 'Body Armours',
  'armadura peitoral': 'Body Armours',
  'peitorais': 'Body Armours',
  'peitoral': 'Body Armours',
  'helmets': 'Helmets',
  'elmos': 'Helmets',
  'elmo': 'Helmets',
  'gloves': 'Gloves',
  'luvas': 'Gloves',
  'luva': 'Gloves',
  'boots': 'Boots',
  'botas': 'Boots',
  'bota': 'Boots',

  // Jewellery & Flasks
  'rings': 'Rings',
  'anéis': 'Rings',
  'aneis': 'Rings',
  'anel': 'Rings',
  'amulets': 'Amulets',
  'amuletos': 'Amulets',
  'amuleto': 'Amulets',
  'belts': 'Belts',
  'cintos': 'Belts',
  'cinto': 'Belts',
  'life flasks': 'Life Flasks',
  'frascos de vida': 'Life Flasks',
  'frasco de vida': 'Life Flasks',
  'mana flasks': 'Mana Flasks',
  'frascos de mana': 'Mana Flasks',
  'frasco de mana': 'Mana Flasks',
  'charms': 'Charms',
  'patuás': 'Charms',
  'patuas': 'Charms',
  'patuá': 'Charms',
  'patua': 'Charms',
  'talismãs': 'Charms',
  'encantos': 'Charms',

  // Gems
  'skill gems': 'Skill Gems',
  'gemas de habilidade': 'Skill Gems',
  'support gems': 'Support Gems',
  'gemas de suporte': 'Support Gems',
  'spirit gems': 'Spirit Gems',
  'gemas de espírito': 'Spirit Gems',
  'uncut skill gems': 'Uncut Skill Gems',
  'gemas de habilidade brutas': 'Uncut Skill Gems',
  'uncut support gems': 'Uncut Support Gems',
  'gemas de suporte brutas': 'Uncut Support Gems',
  'uncut spirit gems': 'Uncut Spirit Gems',
  'gemas de espírito brutas': 'Uncut Spirit Gems',

  // Currency, Socketables, Jewels, Maps/Waystones
  'stackable currency': 'Stackable Currency',
  'currency': 'Stackable Currency',
  'moeda empilhável': 'Stackable Currency',
  'moeda empilhavel': 'Stackable Currency',
  'moedas': 'Stackable Currency',
  'moeda': 'Stackable Currency',
  'socketable': 'Socketable',
  'encaixável': 'Socketable',
  'encaixavel': 'Socketable',
  'aprimoramento': 'Socketable',
  'aprimoramentos': 'Socketable',
  'runes': 'Runes',
  'runas': 'Runes',
  'runa': 'Runes',
  'soul cores': 'Soul Cores',
  'núcleos de alma': 'Soul Cores',
  'nucleos de alma': 'Soul Cores',
  "núcleo d'alma": 'Soul Cores',
  "núcleos d'alma": 'Soul Cores',
  "nucleo d'alma": 'Soul Cores',
  "nucleos d'alma": 'Soul Cores',
  'idols': 'Idols',
  'ídolos': 'Idols',
  'idolos': 'Idols',
  'ídolo': 'Idols',
  'idolo': 'Idols',
  'omens': 'Omens',
  'presságios': 'Omens',
  'pressagios': 'Omens',
  'presságio': 'Omens',
  'pressagio': 'Omens',
  'jewels': 'Jewels',
  'joias': 'Jewels',
  'jóias': 'Jewels',
  'joia': 'Jewels',
  'jóia': 'Jewels',
  'waystones': 'Waystones',
  'pedras de caminho': 'Waystones',
  'pedra de caminho': 'Waystones',
  'pedras-guia': 'Waystones',
  'pedra-guia': 'Waystones',
  'pedras guia': 'Waystones',
  'pedra guia': 'Waystones',
  'breachstones': 'Breachstones',
  'pedras de fenda': 'Breachstones',
  'pedra de fenda': 'Breachstones',
  'tablets': 'Tablets',
  'tábuas': 'Tablets',
  'tabuas': 'Tablets',
  'tábua': 'Tablets',
  'tabua': 'Tablets',
  'pinnacle keys': 'Pinnacle Keys',
  'chaves de pináculo': 'Pinnacle Keys',
  'chave suprema': 'Pinnacle Keys',
  'chaves supremas': 'Pinnacle Keys',
  'trial coins': 'Trial Coins',
  'moedas de provação': 'Trial Coins',
  'inscribed ultimatum': 'Inscribed Ultimatum',
  'ultimato inscrito': 'Inscribed Ultimatum',
  'chave de ultimato': 'Inscribed Ultimatum',
  'relics': 'Relics',
  'relíquias': 'Relics',
  'reliquias': 'Relics',
  'relíquia': 'Relics',
  'reliquia': 'Relics',
  'expedition logbooks': 'Expedition Logbooks',
  'diários de expedição': 'Expedition Logbooks',
  'diário de bordo': 'Expedition Logbooks',
  'diario de bordo': 'Expedition Logbooks',
  'talismans': 'Talismans',
  'talismãs de arma': 'Talismans'
};

const RARITY_MAP = {
  'normal': 'Normal',
  'magic': 'Magic',
  'mágico': 'Magic',
  'magico': 'Magic',
  'rare': 'Rare',
  'raro': 'Rare',
  'unique': 'Unique',
  'único': 'Unique',
  'unico': 'Unique',
  'gem': 'Gem',
  'gema': 'Gem',
  'currency': 'Currency',
  'moeda': 'Currency'
};

const STAT_DEFINITIONS = [
  {
    id: 'phys_dmg',
    tag: '+Físico',
    patterns: [
      /physical damage/i,
      /dano f[ií]sico/i,
      /adds \d+ to \d+ physical/i,
      /adiciona \d+ a \d+ de dano f[ií]sico/i
    ]
  },
  {
    id: 'chaos_dmg',
    tag: '+Caos',
    patterns: [
      /chaos damage/i,
      /dano de caos/i
    ]
  },
  {
    id: 'attack_speed',
    tag: '+Vel.Atq',
    patterns: [
      /attack speed/i,
      /velocidade de ataque/i
    ]
  },
  {
    id: 'poison',
    tag: '+Veneno',
    patterns: [
      /poison/i,
      /veneno/i,
      /envenenamento/i,
      /damaging ailment/i,
      /magnitude.*ailment/i,
      /afec[cç][õo]es/i,
      /afec[cç][ãa]o/i
    ]
  },
  {
    id: 'skill_level',
    tag: '+Lv Gem',
    patterns: [
      /level of all.*skills/i,
      /n[ií]vel de todas as habilidades/i,
      /\+\d+ to level of/i,
      /\+\d+ para o n[ií]vel/i
    ]
  },
  {
    id: 'life',
    tag: '+Vida',
    patterns: [
      /maximum life/i,
      /vida m[áa]xima/i
    ]
  },
  {
    id: 'evasion',
    tag: '+Evasão',
    patterns: [
      /evasion rating/i,
      /evas[ãa]o/i
    ]
  },
  {
    id: 'es',
    tag: '+ES',
    patterns: [
      /energy shield/i,
      /escudo de energia/i
    ]
  },
  {
    id: 'res_ele',
    tag: '+Res Ele',
    patterns: [
      /(fire|cold|lightning|all elemental) resistance/i,
      /resist[êe]ncia a (?:dano de |dano )?(?:fogo|gelo|frio|raio|el[eé]trico|todos os elementos)/i,
      /todas as resist[êe]ncias elementais/i,
      /resist[êe]ncias elementais/i
    ]
  },
  {
    id: 'res_chaos',
    tag: '+Res Caos',
    patterns: [
      /chaos resistance/i,
      /resist[êe]ncia (?:a|ao) (?:dano de )?caos/i
    ]
  },
  {
    id: 'move_speed',
    tag: '+Mov',
    patterns: [
      /movement speed/i,
      /velocidade de movimento/i
    ]
  },
  {
    id: 'dex',
    tag: '+Dex',
    patterns: [
      /dexterity/i,
      /destreza/i,
      /all attributes/i,
      /todos os atributos/i
    ]
  },
  {
    id: 'spirit',
    tag: '+Espírito',
    patterns: [
      /\+\d+ to spirit/i,
      /\+\d+ de esp[ií]rito/i,
      /maximum spirit/i,
      /esp[ií]rito m[áa]ximo/i
    ]
  },
  {
    id: 'mana',
    tag: '+Mana',
    patterns: [
      /mana regeneration/i,
      /regenera[cç][ãa]o de mana/i,
      /maximum mana/i,
      /mana m[áa]xima/i,
      /mana on kill/i,
      /mana ao abater/i
    ]
  },
  {
    id: 'flask',
    tag: '+Frasco',
    patterns: [
      /flask charges/i,
      /cargas de frasco/i,
      /life recovery from flasks/i
    ]
  },
  {
    id: 'crit',
    tag: '+Crit',
    patterns: [
      /critical hit chance/i,
      /critical damage bonus/i,
      /chance de acerto cr[ií]tico/i,
      /dano cr[ií]tico/i
    ]
  }
];

/**
 * PT-BR -> EN aliases for common PoE 2 skills & supports so gems copied in
 * Portuguese match English Mobalytics builds effortlessly.
 */
const GEM_ALIASES = {
  'golpe da víbora': 'viper strike',
  'golpe da vibora': 'viper strike',
  'mistura ácida': 'acidic concoction',
  'mistura acida': 'acidic concoction',
  'mistura venenosa': 'poisonous concoction',
  'vórtice de lâminas': 'blade vortex',
  'vortice de laminas': 'blade vortex',
  'crescimento tóxico': 'toxic growth',
  'crescimento toxico': 'toxic growth',
  'arauto da praga': 'herald of plague',
  'mortalha': 'shroud',
  'brutalidade': 'brutality',
  'brutalidade ii': 'brutality ii',
  'aflição veloz': 'swift affliction',
  'aflicao veloz': 'swift affliction',
  'aflição veloz ii': 'swift affliction ii',
  'aflicao veloz ii': 'swift affliction ii',
  'veneno crescente': 'escalating poison',
  'veneno mortal': 'deadly poison',
  'veneno': 'poison',
  'efeito concentrado': 'concentrated effect',
  'efeito ampliado': 'magnified effect',
  'maestria em caos': 'chaos mastery',
  'sintonia com o caos': 'chaos attunement',
  'persistência': 'persistence',
  'persistencia': 'persistence',
  'ritmo marcial': 'martial tempo',
  'perfuração': 'pierce',
  'perfuracao': 'pierce',
  'desencadear': 'unleash',
  'clareza': 'clarity',
  'engenhosidade': 'ingenuity',
  'sombras sedutoras': 'beguiling shades'
};

function normalizeText(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizeItemClass(raw) {
  if (!raw) return '';
  const cleaned = raw.trim().toLowerCase();
  if (ITEM_CLASS_MAP[cleaned]) return ITEM_CLASS_MAP[cleaned];
  const ascii = normalizeText(cleaned);
  if (ITEM_CLASS_MAP[ascii]) return ITEM_CLASS_MAP[ascii];
  return raw.trim();
}

function normalizeRarity(raw) {
  if (!raw) return '';
  const cleaned = raw.trim().toLowerCase();
  return RARITY_MAP[cleaned] || RARITY_MAP[normalizeText(cleaned)] || raw.trim();
}

function normalizeGemName(raw) {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (GEM_ALIASES[cleaned]) return GEM_ALIASES[cleaned];
  const ascii = normalizeText(cleaned);
  if (GEM_ALIASES[ascii]) return GEM_ALIASES[ascii];
  return ascii;
}

function getSlotBucket(itemClass) {
  const weapons = new Set([
    'Daggers', 'Bows', 'Crossbows', 'Quarterstaves', 'Staves', 'Wands',
    'Sceptres', 'Spears', 'One Hand Maces', 'Two Hand Maces',
    'One Hand Swords', 'Two Hand Swords', 'One Hand Axes', 'Two Hand Axes',
    'Flails', 'Claws', 'Talismans'
  ]);
  const armour = new Set([
    'Body Armours', 'Helmets', 'Gloves', 'Boots', 'Shields', 'Bucklers', 'Foci'
  ]);
  const jewellery = new Set([
    'Rings', 'Amulets', 'Belts', 'Quivers', 'Life Flasks', 'Mana Flasks', 'Charms'
  ]);
  const gems = new Set([
    'Skill Gems', 'Support Gems', 'Spirit Gems',
    'Uncut Skill Gems', 'Uncut Support Gems', 'Uncut Spirit Gems'
  ]);
  const currency = new Set([
    'Stackable Currency', 'Socketable', 'Runes', 'Soul Cores', 'Idols', 'Omens',
    'Pinnacle Keys', 'Trial Coins', 'Inscribed Ultimatum', 'Expedition Logbooks', 'Breachstones'
  ]);
  const maps = new Set(['Waystones', 'Tablets', 'Relics']);

  if (gems.has(itemClass)) return 'gem';
  if (currency.has(itemClass)) return 'currency';
  if (maps.has(itemClass)) return 'map';
  if (itemClass === 'Jewels') return 'jewel';
  if (weapons.has(itemClass)) return 'weapon';
  if (armour.has(itemClass)) return 'armour';
  if (jewellery.has(itemClass)) return 'jewellery';
  return 'other';
}

// Acts in the normal campaign before the cruel replays (C1_, C2_...), which count as act 4+N.
const NORMAL_CAMPAIGN_ACTS = 4;

/**
 * Maps a Client.txt area code to an act.
 * `actNum` is the campaign act number used to pick the build step (null when unknown).
 * `transient` marks hideouts: visiting one says nothing about campaign progress.
 */
function parseZoneAct(areaCode) {
  if (!areaCode) return { act: '?', actNum: null, isEndgame: false, transient: false };
  const code = String(areaCode);
  if (/Hideout/i.test(code)) return { act: 'HO', actNum: null, isEndgame: false, transient: true };
  const cruel = code.match(/^C(\d+)_|^G(\d+)C/i);
  if (cruel) {
    const n = Number(cruel[1] || cruel[2]);
    return { act: `A${n}C`, actNum: NORMAL_CAMPAIGN_ACTS + n, isEndgame: false, transient: false };
  }
  const normal = code.match(/^G(\d+)_/i);
  if (normal) {
    const n = Number(normal[1]);
    return { act: `A${n}`, actNum: n, isEndgame: false, transient: false };
  }
  if (/Map|Atlas|Endgame/i.test(code)) return { act: 'END', actNum: null, isEndgame: true, transient: false };
  return { act: code.slice(0, 6), actNum: null, isEndgame: false, transient: false };
}

module.exports = {
  ITEM_CLASS_MAP,
  RARITY_MAP,
  STAT_DEFINITIONS,
  GEM_ALIASES,
  normalizeText,
  normalizeItemClass,
  normalizeRarity,
  normalizeGemName,
  getSlotBucket,
  parseZoneAct
};

'use strict';

const fs = require('fs');
const path = require('path');
const { normalizeText } = require('./ptbr-dict');
const { buildItemCatalogFromTradeData } = require('./item-catalog');

const USER_AGENT = 'OAuth poe2-build-hud/0.5.0 (contact: local-desktop-companion)';

const TTL_LEAGUES_MS = 30 * 60 * 1000;      // 30 min
const TTL_ECONOMY_MS = 10 * 60 * 1000;      // 10 min
const TTL_TRADE_REF_MS = 24 * 60 * 60 * 1000; // 24 h
const TTL_QUERY_MS = 60 * 1000;             // 60 s

const DEFAULT_RATES = {
  divineToExalted: 150,
  divineToChaos: 25,
  chaosToExalted: 6,
  byId: {
    divine: 150,
    exalted: 1,
    chaos: 6,
    alch: 1,
    regal: 0.5,
    vaal: 2,
    annul: 15,
    chance: 2,
    mirror: 50000,
    transmute: 0.05,
    aug: 0.05
  }
};

const ITEM_CLASS_TO_TRADE_CATEGORY = {
  'Daggers': 'weapon.dagger',
  'Bows': 'weapon.bow',
  'Crossbows': 'weapon.crossbow',
  'Quarterstaves': 'weapon.warstaff',
  'Staves': 'weapon.staff',
  'Wands': 'weapon.wand',
  'Sceptres': 'weapon.sceptre',
  'Spears': 'weapon.spear',
  'One Hand Maces': 'weapon.onemace',
  'Two Hand Maces': 'weapon.twomace',
  'One Hand Swords': 'weapon.onesword',
  'Two Hand Swords': 'weapon.twosword',
  'One Hand Axes': 'weapon.oneaxe',
  'Two Hand Axes': 'weapon.twoaxe',
  'Flails': 'weapon.flail',
  'Claws': 'weapon.claw',
  'Talismans': 'weapon.talisman',
  'Quivers': 'armour.quiver',
  'Foci': 'armour.focus',
  'Shields': 'armour.shield',
  'Bucklers': 'armour.buckler',
  'Body Armours': 'armour.chest',
  'Helmets': 'armour.helmet',
  'Gloves': 'armour.gloves',
  'Boots': 'armour.boots',
  'Rings': 'accessory.ring',
  'Amulets': 'accessory.amulet',
  'Belts': 'accessory.belt',
  'Life Flasks': 'flask.life',
  'Mana Flasks': 'flask.mana',
  'Charms': 'flask.charm',
  'Jewels': 'jewel',
  'Waystones': 'map.waystone',
  'Tablets': 'map.tablet',
  'Breachstones': 'map.breachstone',
  'Relics': 'sanctum.relic',
  'Skill Gems': 'gem.activegem',
  'Support Gems': 'gem.supportgem',
  'Spirit Gems': 'gem.metagem',
  'Uncut Skill Gems': 'gem.activegem',
  'Uncut Support Gems': 'gem.supportgem',
  'Uncut Spirit Gems': 'gem.metagem'
};

const SLOT_TO_BUY_CATEGORY = {
  weapon: { category: 'weapon.dagger', label: 'Adaga (Arma)' },
  bow: { category: 'weapon.bow', label: 'Arco' },
  crossbow: { category: 'weapon.crossbow', label: 'Besta' },
  quarterstaff: { category: 'weapon.warstaff', label: 'Bastão' },
  wand: { category: 'weapon.wand', label: 'Varinha' },
  offhand: { category: 'armour.quiver', label: 'Aljava / Secundária' },
  shield: { category: 'armour.shield', label: 'Escudo' },
  focus: { category: 'armour.focus', label: 'Foco' },
  helmet: { category: 'armour.helmet', label: 'Elmo' },
  body: { category: 'armour.chest', label: 'Peitoral' },
  gloves: { category: 'armour.gloves', label: 'Luvas' },
  boots: { category: 'armour.boots', label: 'Botas' },
  amulet: { category: 'accessory.amulet', label: 'Amuleto' },
  ring: { category: 'accessory.ring', label: 'Anel' },
  ring1: { category: 'accessory.ring', label: 'Anel' },
  ring2: { category: 'accessory.ring', label: 'Anel' },
  belt: { category: 'accessory.belt', label: 'Cinto' },
  flask: { category: 'flask.life', label: 'Frasco de Vida' },
  jewel: { category: 'jewel', label: 'Joia' }
};

/**
 * Curated high-signal Trade2 stats used in the Buy Simulator and as reliable fallbacks.
 */
const BUY_STAT_CATALOG = [
  { id: 'pseudo.pseudo_total_life', label: 'Vida Máxima Total (+#)', statKey: 'life', defaultMin: 65, priority: 10 },
  { id: 'pseudo.pseudo_total_elemental_resistance', label: 'Resistências Elementais Totais (+#%)', statKey: 'res_ele', defaultMin: 45, priority: 10 },
  { id: 'pseudo.pseudo_total_chaos_resistance', label: 'Resistência a Caos (+#%)', statKey: 'res_chaos', defaultMin: 15, priority: 9 },
  { id: 'pseudo.pseudo_increased_movement_speed', label: 'Velocidade de Movimento (+#%)', statKey: 'move_speed', defaultMin: 25, priority: 10 },
  { id: 'explicit.stat_210067635', label: 'Velocidade de Ataque na Arma (+#%)', statKey: 'attack_speed_local', defaultMin: 12, priority: 9 },
  { id: 'explicit.stat_681332047', label: 'Velocidade de Ataque (+#%)', statKey: 'attack_speed', defaultMin: 8, priority: 9 },
  { id: 'explicit.stat_1509134228', label: 'Dano Físico Aumentado (+#%)', statKey: 'phys_pct', defaultMin: 80, priority: 9 },
  { id: 'explicit.stat_3032590688', label: 'Dano Físico Adicionado aos Ataques', statKey: 'phys_dmg', defaultMin: 10, priority: 9 },
  { id: 'explicit.stat_3981240776', label: 'Espírito (+#)', statKey: 'spirit', defaultMin: 30, priority: 10 },
  { id: 'explicit.stat_1202301673', label: '+Nível Habilidades de Projétil', statKey: 'skill_level_proj', defaultMin: 2, priority: 10 },
  { id: 'explicit.stat_9187492', label: '+Nível Habilidades Corpo a Corpo', statKey: 'skill_level', defaultMin: 2, priority: 10 },
  { id: 'explicit.stat_2011656677', label: 'Duração de Veneno (+#%)', statKey: 'poison', defaultMin: 15, priority: 8 },
  { id: 'pseudo.pseudo_total_dexterity', label: 'Destreza Total (+#)', statKey: 'dex', defaultMin: 20, priority: 7 },
  { id: 'pseudo.pseudo_total_energy_shield', label: 'Escudo de Energia Total (+#)', statKey: 'es', defaultMin: 50, priority: 8 },
  { id: 'pseudo.pseudo_total_mana', label: 'Mana Máxima Total (+#)', statKey: 'mana', defaultMin: 50, priority: 6 },
  { id: 'pseudo.pseudo_total_fire_resistance', label: 'Resistência a Fogo (+#%)', statKey: 'res_fire', defaultMin: 25, priority: 7 },
  { id: 'pseudo.pseudo_total_cold_resistance', label: 'Resistência a Gelo (+#%)', statKey: 'res_cold', defaultMin: 25, priority: 7 },
  { id: 'pseudo.pseudo_total_lightning_resistance', label: 'Resistência a Raio (+#%)', statKey: 'res_light', defaultMin: 25, priority: 7 }
];

const CURATED_CURRENCY_ALIASES = {
  'divine orb': 'divine',
  'orbe divino': 'divine',
  'exalted orb': 'exalted',
  'orbe exaltado': 'exalted',
  'greater exalted orb': 'greater-exalted-orb',
  'orbe exaltado maior': 'greater-exalted-orb',
  'perfect exalted orb': 'perfect-exalted-orb',
  'orbe exaltado perfeito': 'perfect-exalted-orb',
  'chaos orb': 'chaos',
  'orbe do caos': 'chaos',
  'greater chaos orb': 'greater-chaos-orb',
  'orbe do caos maior': 'greater-chaos-orb',
  'perfect chaos orb': 'perfect-chaos-orb',
  'orbe do caos perfeito': 'perfect-chaos-orb',
  'orb of alchemy': 'alch',
  'orbe de alquimia': 'alch',
  'regal orb': 'regal',
  'orbe regio': 'regal',
  'orbe real': 'regal',
  'greater regal orb': 'greater-regal-orb',
  'orbe real maior': 'greater-regal-orb',
  'perfect regal orb': 'perfect-regal-orb',
  'orbe real perfeito': 'perfect-regal-orb',
  'vaal orb': 'vaal',
  'orbe vaal': 'vaal',
  'orb of annulment': 'annul',
  'orbe de anulacao': 'annul',
  'orbe da anulacao': 'annul',
  'orb of chance': 'chance',
  'orbe de chance': 'chance',
  'orbe da chance': 'chance',
  'mirror of kalandra': 'mirror',
  'espelho de kalandra': 'mirror',
  'orb of transmutation': 'transmute',
  'orbe de transmutacao': 'transmute',
  'orbe da transmutacao': 'transmute',
  'orb of augmentation': 'aug',
  'orbe de aumento': 'aug',
  'orbe da ampliacao': 'aug',
  'fracturing orb': 'fracturing-orb',
  'orbe talhador': 'fracturing-orb',
  'artificers orb': 'artificers',
  'orbe do artifice': 'artificers',
  'lesser jewellers orb': 'lesser-jewellers-orb',
  'orbe do joalheiro menor': 'lesser-jewellers-orb',
  'greater jewellers orb': 'greater-jewellers-orb',
  'orbe do joalheiro maior': 'greater-jewellers-orb',
  'perfect jewellers orb': 'perfect-jewellers-orb',
  'orbe do joalheiro perfeito': 'perfect-jewellers-orb',
  'gemcutters prism': 'gcp',
  'prisma do lapidador': 'gcp',
  'glassblowers bauble': 'bauble',
  'armourers scrap': 'scrap',
  'blacksmiths whetstone': 'whetstone',
  'arcanists etcher': 'etcher'
};

// High-value mod keywords to prioritize auto-selection when price-checking Rares
const HIGH_VALUE_MOD_PATTERNS = [
  /movement speed|velocidade de movimento/i,
  /maximum life|vida m[aá]xima/i,
  /level of all.*skills|n[ií]vel de todas as habilidades/i,
  /spirit|esp[ií]rito/i,
  /attack speed|velocidade de ataque/i,
  /physical damage|dano f[ií]sico/i,
  /chaos resistance|resist[eê]ncia.*caos/i,
  /all elemental resistance|todas as resist[eê]ncias elementais|resist[eê]ncia.*(?:fogo|gelo|frio|raio|el[eé]trico|todos)/i,
  /critical|cr[ií]tico/i,
  /poison|veneno/i,
  /energy shield|escudo de energia/i,
  /evasion|evas[aã]o/i
];

// Fallback regex matchers if Trade2 official stats dictionary isn't loaded yet
const FALLBACK_MOD_MATCHERS = [
  { rx: /(?:maximum life|vida m[aá]xima)/i, id: 'explicit.stat_3299347043', label: 'Vida Máxima' },
  { rx: /(?:movement speed|velocidade de movimento)/i, id: 'explicit.stat_2250533757', label: 'Vel. Movimento' },
  { rx: /(?:fire resistance|resist[eê]ncia a (?:dano de )?fogo)/i, id: 'explicit.stat_3372524247', label: 'Res. Fogo' },
  { rx: /(?:cold resistance|resist[eê]ncia a (?:dano de )?(?:gelo|frio))/i, id: 'explicit.stat_4220027924', label: 'Res. Gelo' },
  { rx: /(?:lightning resistance|resist[eê]ncia a (?:dano )?(?:raio|el[eé]trico))/i, id: 'explicit.stat_1671376347', label: 'Res. Raio' },
  { rx: /(?:chaos resistance|resist[eê]ncia (?:a|ao) (?:dano de )?caos)/i, id: 'pseudo.pseudo_total_chaos_resistance', label: 'Res. Caos' },
  { rx: /(?:all elemental resistance|todas as resist[eê]ncias elementais)/i, id: 'pseudo.pseudo_total_elemental_resistance', label: 'Res. Elemental' },
  { rx: /(?:attack speed|velocidade de ataque)/i, id: 'explicit.stat_681332047', label: 'Vel. Ataque', weaponId: 'explicit.stat_210067635' },
  { rx: /(?:adds \d+ to \d+ physical|adiciona (?:de )?\d+ a \d+ de dano f[ií]sico)/i, id: 'explicit.stat_3032590688', label: 'Dano Físico Flat', weaponId: 'explicit.stat_1940865751' },
  { rx: /(?:\d+% increased physical damage|dano f[ií]sico aumentad|aumento no dano f[ií]sico)/i, id: 'explicit.stat_1509134228', label: '% Dano Físico' },
  { rx: /(?:maximum mana|mana m[aá]xim)/i, id: 'explicit.stat_1050105434', label: 'Mana Máxima' },
  { rx: /(?:to spirit|de esp[ií]rito)/i, id: 'explicit.stat_3981240776', label: 'Espírito' },
  { rx: /(?:dexterity|destreza)/i, id: 'pseudo.pseudo_total_dexterity', label: 'Destreza' },
  { rx: /(?:energy shield|escudo de energia)/i, id: 'pseudo.pseudo_total_energy_shield', label: 'Escudo de Energia' },
  { rx: /(?:poison|veneno)/i, id: 'explicit.stat_2011656677', label: 'Veneno' },
  { rx: /(?:level of all projectile|n[ií]vel de todas as habilidades de proj[eé]til)/i, id: 'explicit.stat_1202301673', label: '+Lv Projétil' },
  { rx: /(?:level of all melee|n[ií]vel de todas as habilidades corpo a corpo)/i, id: 'explicit.stat_9187492', label: '+Lv Corpo a Corpo' }
];

function cleanTemplateForSkeleton(str) {
  return normalizeText(str)
    .replace(/\((?:local|implicit|implicito|rune|runa|enchant|encantamento|fractured|trincado|crafted|criado|desecrated|profanado)\)/g, '')
    .replace(/[+-]?\d+(?:[.,]\d+)?/g, '#')
    .replace(/[#]+/g, '#')
    .replace(/[+%:,."']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildStatTemplateIndex(statsGroups) {
  const byKindAndSkeleton = new Map();
  const bySkeleton = new Map();
  const allowedGroups = new Set(['explicit', 'implicit', 'rune', 'fractured', 'enchant', 'crafted', 'desecrated']);

  for (const group of statsGroups || []) {
    if (!group || !allowedGroups.has(group.id) || !Array.isArray(group.entries)) continue;
    for (const entry of group.entries) {
      if (!entry || !entry.id || !entry.text) continue;
      const skel = cleanTemplateForSkeleton(entry.text);
      if (!skel) continue;
      const isLocal = /\(local\)/i.test(entry.text);
      const rec = { id: entry.id, text: entry.text, type: group.id, isLocal };

      const key = `${group.id}|${skel}`;
      if (!byKindAndSkeleton.has(key)) byKindAndSkeleton.set(key, []);
      byKindAndSkeleton.get(key).push(rec);

      if (!bySkeleton.has(skel)) bySkeleton.set(skel, []);
      bySkeleton.get(skel).push(rec);
    }
  }
  return { byKindAndSkeleton, bySkeleton };
}

function matchSingleMod(mod, statIndex, isWeaponOrArmour) {
  const skel = cleanTemplateForSkeleton(mod.text);
  const kind = mod.kind || 'explicit';

  const pickBest = (candidates) => {
    if (!candidates || !candidates.length) return null;
    if (candidates.length === 1) return candidates[0];
    if (isWeaponOrArmour) {
      const localMatch = candidates.find((c) => c.isLocal);
      if (localMatch) return localMatch;
    } else {
      const globalMatch = candidates.find((c) => !c.isLocal);
      if (globalMatch) return globalMatch;
    }
    return candidates[0];
  };

  if (statIndex && skel) {
    const exactKind = pickBest(statIndex.byKindAndSkeleton.get(`${kind}|${skel}`));
    if (exactKind) return { id: exactKind.id, template: exactKind.text, matchedBy: 'official' };

    const anyKind = pickBest(statIndex.bySkeleton.get(skel));
    if (anyKind) return { id: anyKind.id, template: anyKind.text, matchedBy: 'official-any' };
  }

  // Fallback regex matching for paraphrased or offline PT-BR/EN mods
  for (const fb of FALLBACK_MOD_MATCHERS) {
    if (fb.rx.test(mod.text)) {
      const statId = (isWeaponOrArmour && fb.weaponId) ? fb.weaponId : fb.id;
      return { id: statId, template: fb.label, matchedBy: 'fallback' };
    }
  }

  return null;
}

/**
 * Matches parsed item mods to Trade2 stat filters with smart defaults (80% min roll, top 4 enabled).
 */
function buildModFiltersForItem(parsedItem, statIndex) {
  if (!parsedItem || !Array.isArray(parsedItem.parsedMods)) return [];
  const isWeaponOrArmour = parsedItem.bucket === 'weapon' || parsedItem.bucket === 'armour';
  const seenIds = new Set();
  const out = [];

  for (const mod of parsedItem.parsedMods) {
    const m = matchSingleMod(mod, statIndex, isWeaponOrArmour);
    if (!m || seenIds.has(m.id)) continue;
    seenIds.add(m.id);

    const isHighValue = HIGH_VALUE_MOD_PATTERNS.some((rx) => rx.test(mod.text));
    const rolledValue = mod.avgValue;
    let minVal = null;
    if (Number.isFinite(rolledValue) && rolledValue > 0) {
      minVal = rolledValue <= 5 ? Math.max(1, Math.floor(rolledValue)) : Math.floor(rolledValue * 0.8);
    }

    out.push({
      id: m.id,
      text: mod.text,
      kind: mod.kind,
      rolledValue,
      min: minVal,
      max: null,
      enabled: false,
      priority: isHighValue ? 10 : (mod.kind === 'implicit' ? 4 : 5)
    });
  }

  // Auto-enable up to 3–4 highest-value mods for Rares (0 for Uniques by default since name already identifies unique)
  if (parsedItem.rarity !== 'Unique') {
    const sorted = [...out].sort((a, b) => b.priority - a.priority);
    let enabledCount = 0;
    for (const f of sorted) {
      if (enabledCount >= 3) break;
      if (f.priority >= 8 || sorted.length <= 3) {
        f.enabled = true;
        enabledCount += 1;
      }
    }
    if (enabledCount === 0 && sorted.length > 0) {
      sorted[0].enabled = true;
    }
  }

  return out;
}

/**
 * Converts a price amount in any Trade2 currency ID to Exalted Orbs.
 */
function convertToExalted(amount, currencyId, rates) {
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0) return null;
  const r = rates || DEFAULT_RATES;
  const cur = String(currencyId || 'exalted').toLowerCase();

  if (cur === 'exalted' || cur === 'exalt' || cur === 'exa') return amt;
  if (cur === 'divine' || cur === 'div') return amt * (r.divineToExalted || DEFAULT_RATES.divineToExalted);
  if (cur === 'chaos') return amt * (r.chaosToExalted || DEFAULT_RATES.chaosToExalted);
  if (r.byId && Number.isFinite(r.byId[cur])) return amt * r.byId[cur];
  if (DEFAULT_RATES.byId[cur]) return amt * DEFAULT_RATES.byId[cur];
  return amt;
}

function roundSmart(num) {
  if (!Number.isFinite(num)) return 0;
  if (num >= 100) return Math.round(num);
  if (num >= 10) return Math.round(num * 10) / 10;
  return Math.round(num * 100) / 100;
}

/**
 * Formats an Exalted-normalized value into dual-currency display (Divine + Exalted).
 */
function formatDualPrice(exaltedValue, rates) {
  if (!Number.isFinite(exaltedValue) || exaltedValue <= 0) {
    return { primary: '--', secondary: '', currency: 'exalted', exalted: 0, divine: 0 };
  }
  const divRate = (rates && rates.divineToExalted) || DEFAULT_RATES.divineToExalted;
  const divine = exaltedValue / divRate;

  if (divine >= 0.85) {
    return {
      primary: `${roundSmart(divine)} Div`,
      secondary: `~${Math.round(exaltedValue)} Ex`,
      currency: 'divine',
      exalted: roundSmart(exaltedValue),
      divine: roundSmart(divine)
    };
  }
  if (exaltedValue >= 1) {
    return {
      primary: `${roundSmart(exaltedValue)} Ex`,
      secondary: divine >= 0.05 ? `${roundSmart(divine)} Div` : '',
      currency: 'exalted',
      exalted: roundSmart(exaltedValue),
      divine: roundSmart(divine)
    };
  }
  return {
    primary: '< 1 Ex',
    secondary: `${roundSmart(exaltedValue)} Ex`,
    currency: 'exalted',
    exalted: roundSmart(exaltedValue),
    divine: roundSmart(divine)
  };
}

function formatAgePtBr(isoString) {
  if (!isoString) return '--';
  const diffMs = Math.max(0, Date.now() - Date.parse(isoString));
  if (!Number.isFinite(diffMs)) return '--';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'agora';
  if (mins < 60) return `há ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `há ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `há ${days}d`;
}

function percentile(sortedNums, p) {
  if (!sortedNums.length) return 0;
  const idx = (sortedNums.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedNums[lo];
  return sortedNums[lo] + (sortedNums[hi] - sortedNums[lo]) * (idx - lo);
}

/**
 * Analyzes fetched Trade2 listings to compute realistic Sell Price vs Buy Price,
 * automatically filtering price-fixer outliers.
 */
function analyzeMarketListings(rawEntries, total, rates, meta = {}) {
  const r = rates || DEFAULT_RATES;
  const divRate = r.divineToExalted || DEFAULT_RATES.divineToExalted;
  const listings = [];

  for (const entry of rawEntries || []) {
    const price = entry && entry.listing && entry.listing.price;
    if (!price || !Number.isFinite(Number(price.amount)) || Number(price.amount) <= 0) continue;

    const exVal = convertToExalted(price.amount, price.currency, r);
    if (!Number.isFinite(exVal) || exVal <= 0) continue;

    const item = entry.item || {};
    const curNorm = String(price.currency || 'exalted').toLowerCase();
    const curShort = curNorm === 'divine' ? 'Div'
      : curNorm === 'exalted' ? 'Ex'
        : curNorm === 'chaos' ? 'Chaos'
          : curNorm === 'alch' ? 'Alch'
            : curNorm === 'regal' ? 'Regal'
              : curNorm === 'vaal' ? 'Vaal'
                : curNorm === 'annul' ? 'Annul'
                  : curNorm === 'mirror' ? 'Mirror'
                    : curNorm;

    listings.push({
      priceAmount: Number(price.amount),
      priceCurrency: curNorm,
      displayPrice: `${roundSmart(Number(price.amount))} ${curShort}`,
      priceExalted: roundSmart(exVal),
      priceDivine: roundSmart(exVal / divRate),
      indexed: entry.listing.indexed || null,
      ageText: formatAgePtBr(entry.listing.indexed),
      instantBuyout: entry.listing.method === 'psapi' || Boolean(entry.listing.fee),
      accountName: (entry.listing.account && entry.listing.account.name) || '',
      itemName: [item.name, item.typeLine].filter(Boolean).join(' ').trim(),
      itemLevel: item.ilvl || null,
      corrupted: Boolean(item.corrupted),
      mods: [...(item.implicitMods || []), ...(item.explicitMods || [])].slice(0, 6)
    });
  }

  listings.sort((a, b) => a.priceExalted - b.priceExalted);
  const allPrices = listings.map((l) => l.priceExalted);

  if (!allPrices.length) {
    return {
      ok: true,
      hasData: false,
      total: Number(total) || 0,
      sampleSize: 0,
      sellFast: formatDualPrice(0, r),
      sellFair: formatDualPrice(0, r),
      sellHigh: formatDualPrice(0, r),
      buyMin: formatDualPrice(0, r),
      buyTypical: formatDualPrice(0, r),
      verdictTier: 'UNKNOWN',
      verdictLabel: 'SEM ANÚNCIOS',
      confidence: 'none',
      listings: [],
      ...meta
    };
  }

  // Outlier / price-fixer filtering: drop bottom listings < 35% of raw median when sample >= 5
  const rawMedian = percentile(allPrices, 0.5);
  let cleanPrices = allPrices;
  if (allPrices.length >= 5 && rawMedian > 0) {
    const filtered = allPrices.filter((v) => v >= rawMedian * 0.35);
    if (filtered.length >= 3) cleanPrices = filtered;
  }

  const buyMinEx = cleanPrices[0];
  const sellFastEx = percentile(cleanPrices, 0.25);
  const sellFairEx = percentile(cleanPrices, 0.5);
  const sellHighEx = percentile(cleanPrices, 0.75);

  const divFair = sellFairEx / divRate;
  let verdictTier = 'VENDOR';
  let verdictLabel = 'VENDOR / BARATO';
  if (divFair >= 1) {
    verdictTier = 'JACKPOT';
    verdictLabel = 'JACKPOT (DIVINE+)';
  } else if (sellFairEx >= 30) {
    verdictTier = 'GREAT';
    verdictLabel = 'BOM DROP';
  } else if (sellFairEx >= 6) {
    verdictTier = 'GOOD';
    verdictLabel = 'VALE VENDER';
  } else if (sellFairEx >= 1.5) {
    verdictTier = 'CHEAP';
    verdictLabel = 'BARATO';
  }

  const tot = Number(total) || listings.length;
  const confidence = tot >= 15 ? 'high' : tot >= 5 ? 'medium' : 'low';

  return {
    ok: true,
    hasData: true,
    total: tot,
    sampleSize: listings.length,
    sellFast: formatDualPrice(sellFastEx, r),
    sellFair: formatDualPrice(sellFairEx, r),
    sellHigh: formatDualPrice(sellHighEx, r),
    buyMin: formatDualPrice(buyMinEx, r),
    buyTypical: formatDualPrice(sellFairEx, r),
    verdictTier,
    verdictLabel,
    confidence,
    listings: listings.slice(0, 15),
    ...meta
  };
}

/**
 * Generates default Buy Simulator stat rows for a given build slot and phase.
 */
function buildBuyPresetForSlot(slotId, phase) {
  const sp = (phase && phase.statPriorities) || {};
  const weapon = sp.weapon || ['phys_dmg', 'attack_speed', 'poison', 'chaos_dmg', 'skill_level'];
  const armour = sp.armour || ['life', 'evasion', 'res_ele', 'move_speed', 'res_chaos'];
  const jewellery = sp.jewellery || ['phys_dmg', 'life', 'res_ele', 'attack_speed', 'mana'];

  const slotMap = {
    weapon: weapon.slice(0, 4),
    boots: ['move_speed', 'life', 'res_ele', 'res_chaos'],
    body: ['life', 'res_ele', 'spirit', 'res_chaos'],
    helmet: ['life', 'res_ele', 'dex', 'res_chaos'],
    gloves: ['attack_speed', 'phys_dmg', 'life', 'res_ele'],
    amulet: ['skill_level', 'life', 'res_ele', 'spirit'],
    ring: ['phys_dmg', 'life', 'res_ele', 'res_chaos'],
    ring1: ['phys_dmg', 'life', 'res_ele', 'res_chaos'],
    ring2: ['phys_dmg', 'life', 'res_ele', 'res_chaos'],
    belt: ['life', 'res_ele', 'res_chaos'],
    offhand: ['phys_dmg', 'attack_speed', 'life', 'dex'],
    flask: ['life']
  };

  const statIds = slotMap[slotId] || armour.slice(0, 3);
  const categoryInfo = SLOT_TO_BUY_CATEGORY[slotId] || SLOT_TO_BUY_CATEGORY.boots;
  const isWeapon = categoryInfo.category.startsWith('weapon.');
  const filters = [];

  for (const key of statIds) {
    let entry = null;
    if (key === 'attack_speed') {
      entry = BUY_STAT_CATALOG.find((c) => c.statKey === (isWeapon ? 'attack_speed_local' : 'attack_speed'));
    } else if (key === 'phys_dmg') {
      entry = BUY_STAT_CATALOG.find((c) => c.statKey === (isWeapon ? 'phys_pct' : 'phys_dmg'));
    } else {
      entry = BUY_STAT_CATALOG.find((c) => c.statKey === key);
    }
    if (entry && !filters.some((f) => f.id === entry.id)) {
      filters.push({
        id: entry.id,
        label: entry.label,
        min: entry.defaultMin,
        max: null,
        enabled: filters.length < 3
      });
    }
  }

  return {
    slotId,
    category: categoryInfo.category,
    label: categoryInfo.label,
    minPdps: isWeapon ? 180 : null,
    minIlvl: null,
    filters
  };
}

class MarketPriceEngine {
  constructor(options = {}) {
    this.cacheDir = options.cacheDir || null;
    this.cachePath = this.cacheDir ? path.join(this.cacheDir, 'market-cache.json') : null;
    this.fetchImpl = options.fetchImpl || ((url, opts) => fetch(url, opts));
    this.rateLimitedUntil = 0;

    this.state = {
      leagues: [],
      leaguesAt: 0,
      economyByLeague: {},   // league -> { updatedAt, rates, itemsByName, topItems }
      statsBr: null,
      statsBrAt: 0,
      statsEn: null,
      statsEnAt: 0,
      itemBrToEn: {},        // normalized PT-BR name -> EN name
      itemCatalog: null,     // { uniqueBases, uniqueEnName, uniqueBrToEn, uniqueEnToBr, baseBrToEn, baseEnToBr, itemBrToEn }
      itemsAt: 0
    };

    this._statIndexBr = null;
    this._statIndexEn = null;
    this._queryCache = new Map();

    this._loadCache();
  }

  _loadCache() {
    if (!this.cachePath) return;
    try {
      if (fs.existsSync(this.cachePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.cachePath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this.state = { ...this.state, ...parsed };
          if (this.state.statsBr) this._statIndexBr = buildStatTemplateIndex(this.state.statsBr);
          if (this.state.statsEn) this._statIndexEn = buildStatTemplateIndex(this.state.statsEn);
        }
      }
    } catch (_) {}
  }

  _saveCache() {
    if (!this.cachePath) return;
    try {
      fs.mkdirSync(this.cacheDir, { recursive: true });
      fs.writeFileSync(this.cachePath, JSON.stringify(this.state), 'utf8');
    } catch (_) {}
  }

  async _fetchJson(url, opts = {}) {
    if (Date.now() < this.rateLimitedUntil) {
      const waitSec = Math.ceil((this.rateLimitedUntil - Date.now()) / 1000);
      throw new Error(`Limite de requisições do Trade2. Aguarde ${waitSec}s.`);
    }

    const res = await this.fetchImpl(url, {
      ...opts,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'application/json',
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.headers || {})
      }
    });

    if (res.status === 429) {
      const retry = parseInt((res.headers && res.headers.get && res.headers.get('retry-after')) || '15', 10);
      this.rateLimitedUntil = Date.now() + (Number.isFinite(retry) ? retry : 15) * 1000;
      throw new Error(`Trade2 pediu pausa (rate limit). Tente novamente em ${retry || 15}s.`);
    }

    if (!res.ok) {
      let errMsg = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (body && body.error && body.error.message) errMsg = body.error.message;
      } catch (_) {}
      throw new Error(errMsg);
    }

    return res.json();
  }

  async getLeagues(force = false) {
    if (!force && this.state.leagues.length && (Date.now() - this.state.leaguesAt) < TTL_LEAGUES_MS) {
      return this.state.leagues;
    }
    try {
      const data = await this._fetchJson('https://www.pathofexile.com/api/trade2/data/leagues');
      const list = (data && Array.isArray(data.result) ? data.result : [])
        .filter((l) => l && l.id && l.realm === 'poe2')
        .map((l) => ({ id: l.id, text: l.text || l.id }));
      if (list.length) {
        this.state.leagues = list;
        this.state.leaguesAt = Date.now();
        this._saveCache();
      }
    } catch (_) {
      if (!this.state.leagues.length) {
        this.state.leagues = [{ id: 'Standard', text: 'Standard' }];
      }
    }
    return this.state.leagues;
  }

  async resolveLeague(preferredLeague) {
    const leagues = await this.getLeagues();
    if (preferredLeague && leagues.some((l) => l.id === preferredLeague)) {
      return preferredLeague;
    }
    return (leagues[0] && leagues[0].id) || 'Standard';
  }

  /**
   * Fetches live currency & bulk item rates from poe.ninja PoE 2 Exchange API.
   */
  async getEconomy(league, force = false) {
    const activeLeague = await this.resolveLeague(league);
    const cached = this.state.economyByLeague[activeLeague];
    if (!force && cached && (Date.now() - cached.updatedAt) < TTL_ECONOMY_MS) {
      return cached;
    }

    const categories = ['Currency', 'Fragments', 'Runes', 'Essences', 'SoulCores', 'Expedition'];
    const itemsByName = {};
    const topItems = [];
    const rates = {
      divineToExalted: DEFAULT_RATES.divineToExalted,
      divineToChaos: DEFAULT_RATES.divineToChaos,
      chaosToExalted: DEFAULT_RATES.chaosToExalted,
      byId: { ...DEFAULT_RATES.byId }
    };

    const results = await Promise.allSettled(
      categories.map((cat) =>
        this._fetchJson(
          `https://poe.ninja/poe2/api/economy/exchange/current/overview?league=${encodeURIComponent(activeLeague)}&type=${cat}`
        ).then((data) => ({ cat, data }))
      )
    );

    // First pass: extract core Divine/Exalted/Chaos rates from Currency response
    const curRes = results.find((r) => r.status === 'fulfilled' && r.value.cat === 'Currency');
    if (curRes && curRes.value.data && curRes.value.data.core && curRes.value.data.core.rates) {
      const cr = curRes.value.data.core.rates;
      const primary = curRes.value.data.core.primary || 'divine';
      if (primary === 'divine') {
        if (Number(cr.exalted) > 0) rates.divineToExalted = Number(cr.exalted);
        if (Number(cr.chaos) > 0) rates.divineToChaos = Number(cr.chaos);
        rates.chaosToExalted = roundSmart(rates.divineToExalted / rates.divineToChaos);
      } else if (primary === 'exalted') {
        if (Number(cr.divine) > 0) rates.divineToExalted = roundSmart(1 / Number(cr.divine));
        if (Number(cr.chaos) > 0) rates.chaosToExalted = roundSmart(1 / Number(cr.chaos));
        rates.divineToChaos = roundSmart(rates.divineToExalted / rates.chaosToExalted);
      }
      rates.byId.divine = rates.divineToExalted;
      rates.byId.chaos = rates.chaosToExalted;
      rates.byId.exalted = 1;
    }

    // Second pass: index all currencies/runes/essences/soulcores/fragments
    for (const res of results) {
      if (res.status !== 'fulfilled' || !res.value.data) continue;
      const { cat, data } = res.value;
      const primary = (data.core && data.core.primary) || 'divine';
      const primaryToEx = primary === 'divine' ? rates.divineToExalted : 1;

      const metaById = new Map();
      for (const it of [...((data.core && data.core.items) || []), ...(data.items || [])]) {
        if (it && it.id) metaById.set(it.id, it);
      }

      for (const line of data.lines || []) {
        if (!line || !line.id || !Number.isFinite(Number(line.primaryValue))) continue;
        const meta = metaById.get(line.id) || { id: line.id, name: line.id };
        const exaltedValue = Number(line.primaryValue) * primaryToEx;
        const divineValue = exaltedValue / rates.divineToExalted;
        const change7d = (line.sparkline && Number.isFinite(Number(line.sparkline.totalChange)))
          ? roundSmart(Number(line.sparkline.totalChange))
          : 0;

        if (cat === 'Currency' && exaltedValue > 0) {
          rates.byId[line.id] = exaltedValue;
        }

        const record = {
          id: line.id,
          name: meta.name || line.id,
          category: cat,
          exalted: roundSmart(exaltedValue),
          divine: roundSmart(divineValue),
          display: formatDualPrice(exaltedValue, rates),
          change7d,
          volume: roundSmart(Number(line.volumePrimaryValue) || 0)
        };

        itemsByName[normalizeText(record.name)] = record;
        itemsByName[normalizeText(record.id)] = record;
        topItems.push(record);
      }
    }

    // Ensure Divine / Exalted / Chaos are always present even on fresh leagues
    if (!itemsByName['divine orb']) {
      itemsByName['divine orb'] = {
        id: 'divine',
        name: 'Divine Orb',
        category: 'Currency',
        exalted: roundSmart(rates.divineToExalted),
        divine: 1,
        display: formatDualPrice(rates.divineToExalted, rates),
        change7d: 0,
        volume: 0
      };
    }
    if (!itemsByName['exalted orb']) {
      itemsByName['exalted orb'] = {
        id: 'exalted',
        name: 'Exalted Orb',
        category: 'Currency',
        exalted: 1,
        divine: roundSmart(1 / rates.divineToExalted),
        display: formatDualPrice(1, rates),
        change7d: 0,
        volume: 0
      };
    }
    if (!itemsByName['chaos orb']) {
      itemsByName['chaos orb'] = {
        id: 'chaos',
        name: 'Chaos Orb',
        category: 'Currency',
        exalted: roundSmart(rates.chaosToExalted),
        divine: roundSmart(rates.chaosToExalted / rates.divineToExalted),
        display: formatDualPrice(rates.chaosToExalted, rates),
        change7d: 0,
        volume: 0
      };
    }

    topItems.sort((a, b) => (b.volume || 0) - (a.volume || 0));

    const economy = {
      league: activeLeague,
      updatedAt: Date.now(),
      rates,
      itemsByName,
      topItems: topItems.slice(0, 120)
    };

    this.state.economyByLeague[activeLeague] = economy;
    this._saveCache();
    return economy;
  }

  async ensureStatIndex(isPortuguese) {
    const now = Date.now();
    if (isPortuguese) {
      if (this._statIndexBr && (now - this.state.statsBrAt) < TTL_TRADE_REF_MS) {
        return this._statIndexBr;
      }
      try {
        const data = await this._fetchJson('https://br.pathofexile.com/api/trade2/data/stats');
        if (data && Array.isArray(data.result)) {
          this.state.statsBr = data.result;
          this.state.statsBrAt = now;
          this._statIndexBr = buildStatTemplateIndex(data.result);
          this._saveCache();
          return this._statIndexBr;
        }
      } catch (_) {}
      return this._statIndexBr;
    }

    if (this._statIndexEn && (now - this.state.statsEnAt) < TTL_TRADE_REF_MS) {
      return this._statIndexEn;
    }
    try {
      const data = await this._fetchJson('https://www.pathofexile.com/api/trade2/data/stats');
      if (data && Array.isArray(data.result)) {
        this.state.statsEn = data.result;
        this.state.statsEnAt = now;
        this._statIndexEn = buildStatTemplateIndex(data.result);
        this._saveCache();
        return this._statIndexEn;
      }
    } catch (_) {}
    return this._statIndexEn;
  }

  getItemCatalog() {
    if (this.state.itemCatalog && typeof this.state.itemCatalog === 'object') {
      return this.state.itemCatalog;
    }
    return {
      uniqueBases: {},
      uniqueEnName: {},
      uniqueBrToEn: {},
      uniqueEnToBr: {},
      baseBrToEn: {},
      baseEnToBr: {},
      itemBrToEn: this.state.itemBrToEn || {}
    };
  }

  async ensureItemTranslationMap(force = false) {
    const now = Date.now();
    const hasCatalog = Boolean(
      this.state.itemCatalog
      && this.state.itemCatalog.uniqueBases
      && Object.keys(this.state.itemCatalog.uniqueBases).length > 50
    );
    if (!force && hasCatalog && Object.keys(this.state.itemBrToEn || {}).length > 50 && (now - this.state.itemsAt) < TTL_TRADE_REF_MS) {
      return this.state.itemBrToEn;
    }
    try {
      const [brData, enData] = await Promise.all([
        this._fetchJson('https://br.pathofexile.com/api/trade2/data/items'),
        this._fetchJson('https://www.pathofexile.com/api/trade2/data/items')
      ]);
      const brGroups = (brData && brData.result) || [];
      const enGroups = (enData && enData.result) || [];
      const catalog = buildItemCatalogFromTradeData(brGroups, enGroups);
      if (Object.keys(catalog.itemBrToEn).length || Object.keys(catalog.uniqueBases).length) {
        this.state.itemCatalog = catalog;
        this.state.itemBrToEn = catalog.itemBrToEn;
        this.state.itemsAt = now;
        this._saveCache();
      }
    } catch (_) {}
    return this.state.itemBrToEn || {};
  }

  lookupNinjaPrice(itemName, economy) {
    if (!itemName || !economy || !economy.itemsByName) return null;
    const norm = normalizeText(itemName);
    const normPlain = norm.replace(/['’-]/g, '').replace(/\s+/g, ' ').trim();
    if (economy.itemsByName[norm]) return economy.itemsByName[norm];
    if (economy.itemsByName[normPlain]) return economy.itemsByName[normPlain];

    const aliasId = CURATED_CURRENCY_ALIASES[norm] || CURATED_CURRENCY_ALIASES[normPlain];
    if (aliasId && economy.itemsByName[aliasId]) return economy.itemsByName[aliasId];

    const brToEn = this.state.itemBrToEn || {};
    const enName = brToEn[norm] || brToEn[normPlain];
    if (enName) {
      const enNorm = normalizeText(enName);
      const enPlain = enNorm.replace(/['’-]/g, '').replace(/\s+/g, ' ').trim();
      if (economy.itemsByName[enNorm]) return economy.itemsByName[enNorm];
      if (economy.itemsByName[enPlain]) return economy.itemsByName[enPlain];
      const enAlias = CURATED_CURRENCY_ALIASES[enNorm] || CURATED_CURRENCY_ALIASES[enPlain];
      if (enAlias && economy.itemsByName[enAlias]) return economy.itemsByName[enAlias];
    }

    return null;
  }

  async _executeTradeSearch(host, league, queryObj, maxFetch = 10) {
    const cacheKey = JSON.stringify({ host, league, queryObj });
    const cached = this._queryCache.get(cacheKey);
    if (cached && (Date.now() - cached.at) < TTL_QUERY_MS) {
      return cached.result;
    }

    const searchUrl = `https://${host}/api/trade2/search/poe2/${encodeURIComponent(league)}`;
    const searchData = await this._fetchJson(searchUrl, {
      method: 'POST',
      body: JSON.stringify({ query: queryObj, sort: { price: 'asc' } })
    });

    const queryId = searchData && searchData.id;
    const total = Number(searchData && searchData.total) || 0;
    // GGG Trade2 /fetch endpoint caps at 10 IDs per request
    const ids = (searchData && Array.isArray(searchData.result) ? searchData.result : []).slice(0, Math.min(10, maxFetch));
    const tradeUrl = queryId
      ? `https://${host}/trade2/search/poe2/${encodeURIComponent(league)}/${queryId}`
      : `https://${host}/trade2/search/poe2/${encodeURIComponent(league)}`;

    let entries = [];
    if (ids.length && queryId) {
      const fetchUrl = `https://${host}/api/trade2/fetch/${ids.join(',')}?query=${encodeURIComponent(queryId)}&realm=poe2`;
      const fetchData = await this._fetchJson(fetchUrl);
      entries = (fetchData && Array.isArray(fetchData.result)) ? fetchData.result : [];
    }

    const out = { queryId, total, entries, tradeUrl };
    this._queryCache.set(cacheKey, { at: Date.now(), result: out });
    return out;
  }

  /**
   * Price-checks a parsed PoE 2 item (for both SELL value and BUY equivalent cost).
   * Supports custom filter overrides from the Overwolf-style interactive UI.
   */
  async checkItemPrice(parsedItem, options = {}) {
    if (!parsedItem) {
      return { ok: false, error: 'Item inválido para avaliação de mercado.' };
    }

    const league = await this.resolveLeague(options.league);
    const status = options.status || 'available';
    const economy = await this.getEconomy(league);
    const rates = economy.rates || DEFAULT_RATES;
    const host = parsedItem.isPortuguese ? 'br.pathofexile.com' : 'www.pathofexile.com';

    // 1. Fast path for Currency / Runes / Soul Cores / Essences / Fragments via poe.ninja
    if (parsedItem.bucket === 'currency' || parsedItem.rarity === 'Currency') {
      if (parsedItem.isPortuguese) {
        await this.ensureItemTranslationMap();
      }
      const ninja = this.lookupNinjaPrice(parsedItem.name, economy) || this.lookupNinjaPrice(parsedItem.baseType, economy);
      if (ninja && ninja.exalted > 0) {
        const stack = Math.max(1, Number(parsedItem.stackSize) || 1);
        const unitEx = ninja.exalted;
        const totalEx = unitEx * stack;
        const divRate = rates.divineToExalted || DEFAULT_RATES.divineToExalted;
        const divVal = totalEx / divRate;
        const verdictTier = divVal >= 1 ? 'JACKPOT' : totalEx >= 30 ? 'GREAT' : totalEx >= 6 ? 'GOOD' : totalEx >= 1.5 ? 'CHEAP' : 'VENDOR';
        const verdictLabel = verdictTier === 'JACKPOT' ? 'JACKPOT (DIVINE+)'
          : verdictTier === 'GREAT' ? 'BOM DROP'
            : verdictTier === 'GOOD' ? 'VALE VENDER'
              : verdictTier === 'CHEAP' ? 'MOEDA COMUM' : 'BAIXO VALOR';

        return {
          ok: true,
          hasData: true,
          source: 'poe.ninja',
          league,
          status,
          itemName: parsedItem.name,
          baseType: parsedItem.baseType,
          rarity: parsedItem.rarity,
          itemClass: parsedItem.itemClass,
          stackSize: stack,
          unitPrice: formatDualPrice(unitEx, rates),
          sellFast: formatDualPrice(totalEx * 0.96, rates),
          sellFair: formatDualPrice(totalEx, rates),
          sellHigh: formatDualPrice(totalEx * 1.04, rates),
          buyMin: formatDualPrice(totalEx, rates),
          buyTypical: formatDualPrice(totalEx * 1.03, rates),
          change7d: ninja.change7d || 0,
          verdictTier,
          verdictLabel,
          confidence: 'high',
          total: ninja.volume || 100,
          sampleSize: 1,
          modFilters: [],
          equipmentFilters: {},
          listings: [],
          rates,
          tradeUrl: `https://${host}/trade2/exchange/poe2/${encodeURIComponent(league)}`
        };
      }
    }

    // 2. Match item mods against official Trade2 stats (or use user's edited modFilters)
    let modFilters = Array.isArray(options.modFilters) ? options.modFilters : null;
    if (!modFilters) {
      const statIndex = await this.ensureStatIndex(Boolean(parsedItem.isPortuguese));
      modFilters = buildModFiltersForItem(parsedItem, statIndex);
    }

    // Equipment filter toggles (pDPS, Evasion, Energy Shield, Spirit, iLvl, Waystone Tier)
    const eqStats = parsedItem.equipmentStats || {};
    const eqConfig = options.equipmentFilters || {
      usePdps: Boolean(!parsedItem.unidentified && parsedItem.rarity !== 'Unique' && parsedItem.bucket === 'weapon' && eqStats.pdps >= 80),
      minPdps: eqStats.pdps ? Math.floor(eqStats.pdps * 0.85) : null,
      useEv: false,
      minEv: eqStats.ev ? Math.floor(eqStats.ev * 0.8) : null,
      useEs: false,
      minEs: eqStats.es ? Math.floor(eqStats.es * 0.8) : null,
      useSpirit: Boolean(!parsedItem.unidentified && parsedItem.rarity !== 'Unique' && eqStats.spirit >= 30),
      minSpirit: eqStats.spirit ? Math.floor(eqStats.spirit * 0.85) : null,
      useIlvl: Boolean(parsedItem.rarity === 'Normal' && parsedItem.itemLevel >= 78),
      minIlvl: parsedItem.itemLevel || null,
      useWaystoneTier: Boolean(parsedItem.waystoneTier),
      waystoneTier: parsedItem.waystoneTier || null,
      corrupted: parsedItem.corrupted ? 'true' : 'any'
    };

    const buildQuery = (activeModFilters, activeEq, overrides = {}) => {
      const query = {
        status: { option: status },
        filters: {},
        stats: [{ type: 'and', filters: [] }]
      };

      const typeFilters = {};
      const miscFilters = {};
      const equipFilters = {};
      const mapFilters = {};

      const itemName = overrides.name || parsedItem.name;
      const itemBase = overrides.baseType || parsedItem.baseType;

      if (parsedItem.rarity === 'Unique') {
        if (parsedItem.unidentified) {
          if (itemBase) query.type = itemBase;
          typeFilters.rarity = { option: 'unique' };
          miscFilters.identified = { option: 'false' };
        } else {
          query.name = itemName;
          if (itemBase && itemBase !== itemName) {
            query.type = itemBase;
          }
        }
      } else if (parsedItem.bucket === 'gem') {
        const isUncut = /uncut|bruta/i.test(parsedItem.itemClass || '') || /uncut|bruta/i.test(itemName || '');
        if (!isUncut) {
          query.type = itemName;
        } else if (itemBase) {
          query.type = itemBase.replace(/\s*\((?:Level|N[íi]vel)\s*\d+\)\s*$/i, '').trim();
        }
        if (parsedItem.gemLevel && (isUncut || parsedItem.gemLevel >= 14)) {
          miscFilters.gem_level = { min: parsedItem.gemLevel };
        }
      } else if (parsedItem.bucket === 'currency') {
        query.type = itemName;
      } else {
        const cat = ITEM_CLASS_TO_TRADE_CATEGORY[parsedItem.itemClass];
        if (cat) {
          typeFilters.category = { option: cat };
        } else if (itemBase) {
          query.type = itemBase;
        }

        if (parsedItem.rarity === 'Normal') {
          if (itemBase && !cat) query.type = itemBase;
          else if (itemBase && parsedItem.bucket !== 'map') query.type = itemBase;
          typeFilters.rarity = { option: 'normal' };
          if (parsedItem.itemLevel && parsedItem.itemLevel >= 78) {
            typeFilters.ilvl = { min: parsedItem.itemLevel };
          }
        } else {
          typeFilters.rarity = { option: 'nonunique' };
        }

        if (parsedItem.unidentified) {
          miscFilters.identified = { option: 'false' };
        }
      }

      if (activeEq.useWaystoneTier && Number(activeEq.waystoneTier) > 0) {
        mapFilters.map_tier = { min: Number(activeEq.waystoneTier), max: Number(activeEq.waystoneTier) };
      }
      if (activeEq.useIlvl && Number(activeEq.minIlvl) > 0) {
        typeFilters.ilvl = { min: Number(activeEq.minIlvl) };
      }
      if (activeEq.usePdps && Number(activeEq.minPdps) > 0) {
        equipFilters.pdps = { min: Number(activeEq.minPdps) };
      }
      if (activeEq.useEv && Number(activeEq.minEv) > 0) {
        equipFilters.ev = { min: Number(activeEq.minEv) };
      }
      if (activeEq.useEs && Number(activeEq.minEs) > 0) {
        equipFilters.es = { min: Number(activeEq.minEs) };
      }
      if (activeEq.useSpirit && Number(activeEq.minSpirit) > 0) {
        equipFilters.spirit = { min: Number(activeEq.minSpirit) };
      }
      if (activeEq.corrupted === 'true' || activeEq.corrupted === 'false') {
        miscFilters.corrupted = { option: activeEq.corrupted };
      }

      if (Object.keys(typeFilters).length) query.filters.type_filters = { filters: typeFilters };
      if (Object.keys(equipFilters).length) query.filters.equipment_filters = { filters: equipFilters };
      if (Object.keys(mapFilters).length) query.filters.map_filters = { filters: mapFilters };
      if (Object.keys(miscFilters).length) query.filters.misc_filters = { filters: miscFilters };

      if (!parsedItem.unidentified) {
        for (const mf of activeModFilters) {
          if (!mf.enabled || !mf.id) continue;
          const val = {};
          if (mf.min !== null && mf.min !== '' && Number.isFinite(Number(mf.min))) val.min = Number(mf.min);
          if (mf.max !== null && mf.max !== '' && Number.isFinite(Number(mf.max))) val.max = Number(mf.max);
          query.stats[0].filters.push(Object.keys(val).length ? { id: mf.id, value: val } : { id: mf.id });
        }
      }

      return query;
    };

    try {
      let queryObj = buildQuery(modFilters, eqConfig);
      let activeHost = host;
      let res;
      try {
        res = await this._executeTradeSearch(activeHost, league, queryObj, 12);
      } catch (firstErr) {
        // Fallback: if Trade2 rejected the localized item/base name on br host, retry with category or English host
        if (/Unknown item/i.test(firstErr.message || '')) {
          if (parsedItem.isPortuguese) {
            const brToEn = await this.ensureItemTranslationMap();
            const enName = brToEn[normalizeText(parsedItem.name)];
            const enBase = brToEn[normalizeText(parsedItem.baseType)];
            if (enName || enBase) {
              activeHost = 'www.pathofexile.com';
              queryObj = buildQuery(modFilters, eqConfig, { name: enName || parsedItem.name, baseType: enBase || parsedItem.baseType });
              res = await this._executeTradeSearch(activeHost, league, queryObj, 12);
            }
          }
          if (!res) {
            // Try querying by category only (dropping unknown base/type name) if non-unique
            const cat = ITEM_CLASS_TO_TRADE_CATEGORY[parsedItem.itemClass];
            if (cat && parsedItem.rarity !== 'Unique') {
              const fallbackQuery = buildQuery(modFilters, eqConfig);
              delete fallbackQuery.type;
              delete fallbackQuery.name;
              fallbackQuery.filters.type_filters = fallbackQuery.filters.type_filters || { filters: {} };
              fallbackQuery.filters.type_filters.filters.category = { option: cat };
              res = await this._executeTradeSearch(activeHost, league, fallbackQuery, 12);
            } else {
              throw firstErr;
            }
          }
        } else {
          throw firstErr;
        }
      }
      let relaxed = false;

      // Auto-relax once if initial auto-search (not manual custom search) returned 0 listings on a Rare item
      if (!options.manual && res.total === 0 && parsedItem.rarity !== 'Unique') {
        const enabled = modFilters.filter((m) => m.enabled);
        if (enabled.length > 1) {
          const relaxedFilters = modFilters.map((m) => ({ ...m }));
          // Lower min thresholds by 15% and keep top 2 mods
          const sortedEnabled = relaxedFilters.filter((m) => m.enabled).sort((a, b) => (b.priority || 0) - (a.priority || 0));
          sortedEnabled.forEach((m, idx) => {
            if (idx >= 2) m.enabled = false;
            else if (Number.isFinite(Number(m.min)) && Number(m.min) > 2) m.min = Math.floor(Number(m.min) * 0.85);
          });
          const relaxedEq = { ...eqConfig, minPdps: eqConfig.minPdps ? Math.floor(eqConfig.minPdps * 0.85) : null };
          const retry = await this._executeTradeSearch(activeHost, league, buildQuery(relaxedFilters, relaxedEq), 12);
          if (retry.total > 0) {
            res = retry;
            modFilters = relaxedFilters;
            relaxed = true;
          }
        }
      }

      return analyzeMarketListings(res.entries, res.total, rates, {
        source: 'trade2',
        league,
        status,
        relaxed,
        itemName: parsedItem.name,
        baseType: parsedItem.baseType,
        rarity: parsedItem.rarity,
        itemClass: parsedItem.itemClass,
        itemLevel: parsedItem.itemLevel,
        modFilters,
        equipmentFilters: eqConfig,
        rates,
        tradeUrl: res.tradeUrl
      });
    } catch (err) {
      return {
        ok: false,
        hasData: false,
        error: err.message || 'Falha ao consultar mercado Trade2.',
        league,
        status,
        itemName: parsedItem.name,
        modFilters,
        equipmentFilters: eqConfig,
        rates
      };
    }
  }

  /**
   * Buy Simulator ("Quanto custaria comprar um item assim?"):
   * Searches live PoE 2 Trade listings for a user-defined slot/unique + desired mods.
   */
  async estimateBuyPrice(spec = {}) {
    const league = await this.resolveLeague(spec.league);
    const status = spec.status || 'available';
    const economy = await this.getEconomy(league);
    const rates = economy.rates || DEFAULT_RATES;
    const host = spec.useEnglishHost ? 'www.pathofexile.com' : 'br.pathofexile.com';

    const query = {
      status: { option: status },
      filters: {},
      stats: [{ type: 'and', filters: [] }]
    };

    const typeFilters = {};
    const equipFilters = {};

    if (spec.uniqueName && spec.uniqueName.trim()) {
      const cleanName = spec.uniqueName.trim();
      // Always search English unique names on www.pathofexile.com for maximum reliability
      query.name = cleanName;
    } else {
      if (spec.category) {
        typeFilters.category = { option: spec.category };
      }
      if (spec.rarity && spec.rarity !== 'any') {
        typeFilters.rarity = { option: spec.rarity };
      } else {
        typeFilters.rarity = { option: 'nonunique' };
      }
    }

    if (Number(spec.minIlvl) > 0) typeFilters.ilvl = { min: Number(spec.minIlvl) };
    if (Number(spec.minPdps) > 0) equipFilters.pdps = { min: Number(spec.minPdps) };
    if (Number(spec.minEv) > 0) equipFilters.ev = { min: Number(spec.minEv) };
    if (Number(spec.minEs) > 0) equipFilters.es = { min: Number(spec.minEs) };
    if (Number(spec.minSpirit) > 0) equipFilters.spirit = { min: Number(spec.minSpirit) };

    if (Object.keys(typeFilters).length) query.filters.type_filters = { filters: typeFilters };
    if (Object.keys(equipFilters).length) query.filters.equipment_filters = { filters: equipFilters };

    for (const f of spec.filters || []) {
      if (!f || f.enabled === false || !f.id) continue;
      const val = {};
      if (f.min !== null && f.min !== '' && Number.isFinite(Number(f.min))) val.min = Number(f.min);
      if (f.max !== null && f.max !== '' && Number.isFinite(Number(f.max))) val.max = Number(f.max);
      query.stats[0].filters.push(Object.keys(val).length ? { id: f.id, value: val } : { id: f.id });
    }

    const searchHost = (spec.uniqueName && spec.uniqueName.trim()) ? 'www.pathofexile.com' : host;

    try {
      const res = await this._executeTradeSearch(searchHost, league, query, 15);
      return analyzeMarketListings(res.entries, res.total, rates, {
        source: 'trade2-buy',
        league,
        status,
        spec,
        rates,
        tradeUrl: res.tradeUrl
      });
    } catch (err) {
      return {
        ok: false,
        hasData: false,
        error: err.message || 'Falha ao buscar preço de compra no mercado.',
        league,
        status,
        rates
      };
    }
  }
}

module.exports = {
  DEFAULT_RATES,
  ITEM_CLASS_TO_TRADE_CATEGORY,
  SLOT_TO_BUY_CATEGORY,
  BUY_STAT_CATALOG,
  cleanTemplateForSkeleton,
  buildStatTemplateIndex,
  buildModFiltersForItem,
  convertToExalted,
  formatDualPrice,
  analyzeMarketListings,
  buildBuyPresetForSlot,
  MarketPriceEngine
};

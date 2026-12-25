'use strict';

const { normalizeText } = require('./ptbr-dict');

/**
 * Built-in fallback metadata for common PoE 2 uniques (EN name -> BaseType + PT-BR translations).
 * Automatically augmented at runtime with the complete live Trade 2 API catalog
 * (`www.pathofexile.com/api/trade2/data/items` + `br.pathofexile.com/api/trade2/data/items`).
 */
const STATIC_UNIQUE_INFO = {
  'goldrim': { en: 'Goldrim', ptBr: 'Aro de Ouro', base: 'Felt Cap', basePtBr: 'Gorro de Feltro' },
  'the wanderer': { en: 'The Wanderer', ptBr: 'O Andarilho', base: 'Leather Vest', basePtBr: 'Colete de Couro' },
  'plaguefinger': { en: 'Plaguefinger', ptBr: 'Dedo da Praga', base: 'Gauze Wraps', basePtBr: 'Ataduras de Gaze' },
  'seven-league step': { en: 'Seven-League Step', ptBr: 'Passo das Sete Léguas', base: 'Featherweight Boots', basePtBr: 'Botas Superleves' },
  "shavronne's satchel": { en: "Shavronne's Satchel", ptBr: 'Bolsa de Shavronne', base: 'Fine Belt', basePtBr: 'Cinto Fino' },
  'icefang orbit': { en: 'Icefang Orbit', ptBr: 'Órbita da Presa-gélida', base: 'Iron Ring', basePtBr: 'Anel de Ferro' },
  'defiance of destiny': { en: 'Defiance of Destiny', ptBr: 'Desafio do Destino', base: 'Jade Amulet', basePtBr: 'Amuleto de Jade' },
  "ryslatha's coil": { en: "Ryslatha's Coil", ptBr: 'Torno de Ryslatha', base: 'Ornate Belt', basePtBr: 'Cinto Ornado' },
  'snakebite': { en: 'Snakebite', ptBr: 'Bote Serpentino', base: 'Spined Bracers', basePtBr: 'Braçais Espinhentos' },
  "ming's heart": { en: "Ming's Heart", ptBr: 'Coração de Ming', base: 'Amethyst Ring', basePtBr: 'Anel de Ametista' },
  "olroth's resolve": { en: "Olroth's Resolve", ptBr: 'Determinação de Olroth', base: 'Ultimate Life Flask', basePtBr: 'Frasco de Vida Supremo' },
  'the taming': { en: 'The Taming', ptBr: 'A Domesticação', base: 'Prismatic Ring', basePtBr: 'Anel Prismático' },
  "ventor's gamble": { en: "Ventor's Gamble", ptBr: 'Aposta de Ventor', base: 'Gold Ring', basePtBr: 'Anel de Ouro' },
  'headhunter': { en: 'Headhunter', ptBr: 'Caçador de Cabeças', base: 'Heavy Belt', basePtBr: 'Cinto Pesado' },
  'ingenuity': { en: 'Ingenuity', ptBr: 'Engenhosidade', base: 'Utility Belt', basePtBr: 'Cinto Utilitário' },
  'astramentis': { en: 'Astramentis', ptBr: 'Astramentis', base: 'Stellar Amulet', basePtBr: 'Amuleto Estelar' },
  'widowhail': { en: 'Widowhail', ptBr: 'Chuva da Viúva', base: 'Crude Bow', basePtBr: 'Arco Rústico' },
  'quill rain': { en: 'Quill Rain', ptBr: 'Chuva de Penas', base: 'Shortbow', basePtBr: 'Arco Curto' },
  'wanderlust': { en: 'Wanderlust', ptBr: 'Desejo de Viajar', base: 'Wrapped Sandals', basePtBr: 'Sandálias Enroladas' },
  'ghostwrithe': { en: 'Ghostwrithe', ptBr: 'Contorção Espectral', base: 'Tattered Robe', basePtBr: 'Manto Esfarrapado' },
  'pillar of the caged god': { en: 'Pillar of the Caged God', ptBr: 'Pilar do Deus Enjaulado', base: 'Long Quarterstaff', basePtBr: 'Bastão Longo' },
  "atziri's disdain": { en: "Atziri's Disdain", ptBr: 'Desdém de Atziri', base: 'Gold Circlet', basePtBr: 'Tiara de Ouro' },
  'lifesprig': { en: 'Lifesprig', ptBr: 'Galho da Vida', base: 'Attuned Wand', basePtBr: 'Varinha Sintonizada' }
};

/**
 * Built-in fallback PT-BR <-> EN base item translations for offline use and tests.
 */
const STATIC_BASE_PAIRS = [
  ['Shortbow', 'Arco Curto'],
  ['Crude Bow', 'Arco Rústico'],
  ['Primed Quiver', 'Aljava Preparada'],
  ['Broadhead Quiver', 'Aljava de Ponta Larga'],
  ['Crone Knife', 'Faca da Bruxa Velha'],
  ['Simple Dagger', 'Adaga Simples'],
  ['Glass Shank', 'Adaga de Vidro'],
  ['Engraved Knife', 'Faca Gravada'],
  ['Obsidian Dagger', 'Adaga de Obsidiana'],
  ['Parrying Dagger', 'Adaga de Aparar'],
  ['Phantom Kris', 'Kris Fantasma'],
  ['Mail Breaker', 'Quebra-malha'],
  ['Cinquedea', 'Cinquedea'],
  ['Felt Cap', 'Gorro de Feltro'],
  ['Brimmed Helm', 'Elmo com Aba'],
  ['Viper Cap', 'Gorro da Víbora'],
  ['Pariah Mask', 'Máscara do Pária'],
  ['Faridun Mask', 'Máscara Faridun'],
  ['Grinning Mask', 'Máscara Sorridente'],
  ['Leather Vest', 'Colete de Couro'],
  ['Chain Mail', 'Cota de Malha'],
  ['Corsair Vest', 'Colete Corsário'],
  ['Itinerant Jacket', 'Jaqueta Itinerante'],
  ['Sleek Jacket', 'Jaqueta Lustrosa'],
  ['Gauze Wraps', 'Ataduras de Gaze'],
  ['Spined Bracers', 'Braçais Espinhentos'],
  ['Ringmail Gauntlets', 'Manoplas de Malha'],
  ['Furtive Wraps', 'Ataduras Furtivas'],
  ['Adorned Wraps', 'Ataduras Adornadas'],
  ['War Wraps', 'Ataduras de Guerra'],
  ['Secured Wraps', 'Ataduras Firmes'],
  ['Featherweight Boots', 'Botas Superleves'],
  ['Mail Sabatons', 'Sabatons de Malha'],
  ['Velour Shoes', 'Sapatos de Veludo'],
  ['Treerunner Shoes', 'Sapatos Corre-árvores'],
  ['Wanderer Shoes', 'Sapatos do Andarilho'],
  ['Daggerfoot Shoes', 'Sapatos Pé-de-adaga'],
  ['Amber Amulet', 'Amuleto de Âmbar'],
  ['Bloodstone Amulet', 'Amuleto de Heliotrópio'],
  ['Jade Amulet', 'Amuleto de Jade'],
  ['Crimson Amulet', 'Amuleto Carmesim'],
  ['Gold Amulet', 'Amuleto de Ouro'],
  ['Lapis Amulet', 'Amuleto de Lápis-lazúli'],
  ['Stellar Amulet', 'Amuleto Estelar'],
  ['Iron Ring', 'Anel de Ferro'],
  ['Sapphire Ring', 'Anel de Safira'],
  ['Ruby Ring', 'Anel de Rubi'],
  ['Topaz Ring', 'Anel de Topázio'],
  ['Amethyst Ring', 'Anel de Ametista'],
  ['Prismatic Ring', 'Anel Prismático'],
  ['Gold Ring', 'Anel de Ouro'],
  ['Rawhide Belt', 'Cinto de Couro Cru'],
  ['Ornate Belt', 'Cinto Ornado'],
  ['Fine Belt', 'Cinto Fino'],
  ['Heavy Belt', 'Cinto Pesado'],
  ['Greater Life Flask', 'Frasco de Vida Maior'],
  ['Ultimate Life Flask', 'Frasco de Vida Supremo']
];

const STATIC_UNIQUE_BR_TO_EN = {};
const STATIC_BASE_EN_TO_BR = {};
const STATIC_BASE_BR_TO_EN = {};

for (const info of Object.values(STATIC_UNIQUE_INFO)) {
  STATIC_UNIQUE_BR_TO_EN[normalizeText(info.ptBr)] = info.en;
  STATIC_BASE_EN_TO_BR[normalizeText(info.base)] = info.basePtBr;
  STATIC_BASE_BR_TO_EN[normalizeText(info.basePtBr)] = info.base;
}
for (const [en, br] of STATIC_BASE_PAIRS) {
  STATIC_BASE_EN_TO_BR[normalizeText(en)] = br;
  STATIC_BASE_BR_TO_EN[normalizeText(br)] = en;
}

/**
 * Strips PoE 2 crafting/variant prefixes ("Runeforged ", "Runemastered ") when building
 * filter BaseType substring patterns so `"Sleek Jacket"` matches both `"Sleek Jacket"`
 * and `"Runeforged Sleek Jacket"` without risking invalid exact-match filter errors.
 */
function stripFilterBasePrefix(baseName) {
  return String(baseName || '')
    .replace(/^(?:Runeforged|Runemastered)\s+/i, '')
    .trim();
}

/**
 * Builds a complete bilingual item catalog + Unique -> BaseType index from GGG's
 * official Trade 2 `/api/trade2/data/items` responses (EN and PT-BR).
 */
function buildItemCatalogFromTradeData(brGroups, enGroups) {
  const uniqueBases = {};   // normEnUniqueName -> string[] of base types
  const uniqueEnName = {};  // normEnUniqueName -> canonical EN display name
  const uniqueBrToEn = {};  // normBrUniqueName -> canonical EN unique name
  const uniqueEnToBr = {};  // normEnUniqueName -> canonical PT-BR unique name
  const baseBrToEn = {};    // normBrBaseType -> canonical EN base type
  const baseEnToBr = {};    // normEnBaseType -> canonical PT-BR base type
  const itemBrToEn = {};    // combined normBr -> EN (keeps compatibility with existing MarketPriceEngine)

  for (const enG of enGroups || []) {
    if (!enG || !Array.isArray(enG.entries)) continue;
    const brG = (brGroups || []).find((g) => g && g.id === enG.id);

    const enUniques = enG.entries.filter((e) => e && e.flags && e.flags.unique);
    const brUniques = brG && Array.isArray(brG.entries)
      ? brG.entries.filter((e) => e && e.flags && e.flags.unique)
      : [];

    // 1. Collect all unique -> BaseType mappings from EN
    for (const e of enUniques) {
      if (!e.name || !e.type) continue;
      const key = normalizeText(e.name);
      uniqueEnName[key] = e.name;
      if (!uniqueBases[key]) uniqueBases[key] = [];
      if (!uniqueBases[key].includes(e.type)) {
        // Keep non-Runemastered primary base first
        if (!/^Runemastered\s+/i.test(e.type)) {
          uniqueBases[key].unshift(e.type);
        } else {
          uniqueBases[key].push(e.type);
        }
      }
    }

    // 2. Pair uniques 1-to-1 when category unique counts match (exact across PoE 2 Trade API)
    const knownBaseEnToBr = new Map();
    if (brUniques.length && enUniques.length === brUniques.length) {
      for (let i = 0; i < enUniques.length; i++) {
        const eu = enUniques[i];
        const bu = brUniques[i];
        if (eu && bu && eu.name && bu.name) {
          const enKey = normalizeText(eu.name);
          const brKey = normalizeText(bu.name);
          uniqueBrToEn[brKey] = eu.name;
          uniqueEnToBr[enKey] = bu.name;
          itemBrToEn[brKey] = eu.name;
        }
        if (eu && bu && eu.type && bu.type) {
          knownBaseEnToBr.set(eu.type, bu.type);
          const enT = normalizeText(eu.type);
          const brT = normalizeText(bu.type);
          baseBrToEn[brT] = eu.type;
          baseEnToBr[enT] = bu.type;
          itemBrToEn[brT] = eu.type;
        }
      }
    }

    // 3. Pair non-unique base items (1-to-1 when equal length; anchor-aligned when EN has a few extra entries)
    const enBases = enG.entries.filter((e) => e && !(e.flags && e.flags.unique));
    const brBases = brG && Array.isArray(brG.entries)
      ? brG.entries.filter((e) => e && !(e.flags && e.flags.unique))
      : [];

    if (!brBases.length) continue;

    if (enBases.length === brBases.length) {
      for (let i = 0; i < enBases.length; i++) {
        const eb = enBases[i];
        const bb = brBases[i];
        if (eb && bb && eb.type && bb.type) {
          const enT = normalizeText(eb.type);
          const brT = normalizeText(bb.type);
          baseBrToEn[brT] = eb.type;
          baseEnToBr[enT] = bb.type;
          itemBrToEn[brT] = eb.type;
        }
        if (eb && bb && eb.name && bb.name) {
          itemBrToEn[normalizeText(bb.name)] = eb.name;
        }
      }
    } else if (enBases.length > brBases.length && (enBases.length - brBases.length) <= 15) {
      // Anchor-aligned merge: uses known unique base translations + Runeforged/Runemastered parity
      // to skip the handful of EN-only entries without shifting subsequent pairs.
      const isRuneforgedEn = (s) => /^Runeforged\s+/i.test(s);
      const isRuneforgedBr = (s) => /\bRuniforjad[oa]s?\b/i.test(s);
      const isRunemasteredEn = (s) => /^Runemastered\s+/i.test(s);
      const isRunemasteredBr = (s) => /\bRunimor\b/i.test(s);

      let remainingDiff = enBases.length - brBases.length;
      let i = 0;
      let j = 0;
      while (i < enBases.length && j < brBases.length) {
        const et = enBases[i].type || '';
        const bt = brBases[j].type || '';

        if (remainingDiff > 0) {
          const expectedBr = knownBaseEnToBr.get(et);
          const anchorMismatch = expectedBr && expectedBr !== bt;
          const runeParityMismatch = (isRuneforgedEn(et) !== isRuneforgedBr(bt)) || (isRunemasteredEn(et) !== isRunemasteredBr(bt));

          if (anchorMismatch || runeParityMismatch) {
            let advance = 0;
            const maxLook = Math.min(remainingDiff, 4);
            for (let k = 1; k <= maxLook && (i + k) < enBases.length; k++) {
              const candEt = enBases[i + k].type || '';
              const candExp = knownBaseEnToBr.get(candEt);
              const exactAnchor = candExp && candExp === bt;
              const parityOk = (isRuneforgedEn(candEt) === isRuneforgedBr(bt)) && (isRunemasteredEn(candEt) === isRunemasteredBr(bt));
              if (exactAnchor || (!anchorMismatch && parityOk)) {
                advance = k;
                break;
              }
            }
            if (advance > 0) {
              i += advance;
              remainingDiff -= advance;
              continue;
            }
          }
        }

        if (et && bt) {
          const enT = normalizeText(et);
          const brT = normalizeText(bt);
          if (!baseBrToEn[brT]) baseBrToEn[brT] = et;
          if (!baseEnToBr[enT]) baseEnToBr[enT] = bt;
          if (!itemBrToEn[brT]) itemBrToEn[brT] = et;
        }
        i++;
        j++;
      }
    }
  }

  return {
    uniqueBases,
    uniqueEnName,
    uniqueBrToEn,
    uniqueEnToBr,
    baseBrToEn,
    baseEnToBr,
    itemBrToEn
  };
}

/**
 * Resolves a Unique item's EN name, PT-BR name, and PoE 2 BaseTypes (for loot filters & unidentified detection).
 */
function resolveUniqueInfo(uniqueName, catalog = null) {
  const raw = String(uniqueName || '').trim();
  const norm = normalizeText(raw);
  if (!norm) return { enName: '', ptBrName: '', baseTypes: [], filterBases: [], primaryBase: '', primaryBasePtBr: '' };

  const cat = catalog || {};
  const mappedFromBr = (cat.uniqueBrToEn && cat.uniqueBrToEn[norm]) || STATIC_UNIQUE_BR_TO_EN[norm];
  const enName = mappedFromBr || (cat.uniqueEnName && cat.uniqueEnName[norm]) || (STATIC_UNIQUE_INFO[norm] && STATIC_UNIQUE_INFO[norm].en) || raw;
  const enKey = normalizeText(enName);

  const staticRec = STATIC_UNIQUE_INFO[enKey] || null;
  const ptBrName = (cat.uniqueEnToBr && cat.uniqueEnToBr[enKey]) || (staticRec && staticRec.ptBr) || '';

  const rawBases = (cat.uniqueBases && Array.isArray(cat.uniqueBases[enKey]) && cat.uniqueBases[enKey].length)
    ? [...cat.uniqueBases[enKey]]
    : (staticRec && staticRec.base ? [staticRec.base] : []);

  const primaryBase = rawBases.find((b) => !/^Runemastered\s+/i.test(b)) || rawBases[0] || '';
  const filterBases = Array.from(new Set(rawBases.map(stripFilterBasePrefix).filter(Boolean)));
  const primaryBasePtBr = primaryBase
    ? ((cat.baseEnToBr && cat.baseEnToBr[normalizeText(primaryBase)]) || STATIC_BASE_EN_TO_BR[normalizeText(primaryBase)] || (staticRec && staticRec.basePtBr) || '')
    : '';

  return {
    enName,
    ptBrName,
    baseTypes: rawBases,
    filterBases,
    primaryBase,
    primaryBasePtBr
  };
}

/**
 * Resolves a non-unique base type's EN name, clean filter substring, and PT-BR translation.
 */
function resolveBaseInfo(baseName, catalog = null) {
  const raw = String(baseName || '').trim();
  const norm = normalizeText(raw);
  if (!norm) return { enBase: '', filterBase: '', ptBrBase: '' };

  const cat = catalog || {};
  const fromBr = (cat.baseBrToEn && cat.baseBrToEn[norm]) || STATIC_BASE_BR_TO_EN[norm];
  const enBase = fromBr || raw;
  const filterBase = stripFilterBasePrefix(enBase);
  const enKey = normalizeText(enBase);
  const filterKey = normalizeText(filterBase);
  const ptBrBase = (cat.baseEnToBr && (cat.baseEnToBr[enKey] || cat.baseEnToBr[filterKey]))
    || STATIC_BASE_EN_TO_BR[enKey]
    || STATIC_BASE_EN_TO_BR[filterKey]
    || '';

  return { enBase, filterBase, ptBrBase };
}

/**
 * Translates a PT-BR or EN item name/baseType to its canonical EN name.
 * Also supports Magic items in PT-BR whose name includes prefixes/suffixes around the base type
 * (e.g. "Anel de Ferro das Nuvens" -> "Iron Ring").
 */
function translateItemToEn(rawText, catalog = null, { isUnique = false } = {}) {
  const raw = String(rawText || '').trim();
  const norm = normalizeText(raw);
  if (!norm) return '';

  const cat = catalog || {};
  if (isUnique) {
    if (cat.uniqueBrToEn && cat.uniqueBrToEn[norm]) return cat.uniqueBrToEn[norm];
    if (STATIC_UNIQUE_BR_TO_EN[norm]) return STATIC_UNIQUE_BR_TO_EN[norm];
    if (cat.uniqueEnName && cat.uniqueEnName[norm]) return cat.uniqueEnName[norm];
    if (STATIC_UNIQUE_INFO[norm]) return STATIC_UNIQUE_INFO[norm].en;
  }

  if (cat.baseBrToEn && cat.baseBrToEn[norm]) return cat.baseBrToEn[norm];
  if (STATIC_BASE_BR_TO_EN[norm]) return STATIC_BASE_BR_TO_EN[norm];
  if (cat.itemBrToEn && cat.itemBrToEn[norm]) return cat.itemBrToEn[norm];

  // Substring match for Magic items with affixes in PT-BR (pick longest matching PT-BR base)
  const sources = [cat.baseBrToEn, STATIC_BASE_BR_TO_EN].filter(Boolean);
  let bestKeyLen = 0;
  let bestEn = '';
  for (const map of sources) {
    for (const [brKey, enVal] of Object.entries(map)) {
      if (brKey.length >= 5 && brKey.length > bestKeyLen && norm.includes(brKey)) {
        bestKeyLen = brKey.length;
        bestEn = enVal;
      }
    }
  }
  if (bestEn) return bestEn;

  return raw;
}

const WEAPON_OFFHAND_SLOTS = new Set(['weapon', 'offhand', 'weapon2', 'offhand2']);

/**
 * Collects all recommended Uniques and BaseTypes from a build (separated into active phase
 * vs other phases), enriched with PT-BR translations and exact PoE 2 filter BaseTypes.
 */
function collectBuildGearTargets(build, activePhase = null, catalog = null) {
  const phases = (build && Array.isArray(build.phases)) ? build.phases : [];
  const current = activePhase || phases[0] || null;
  const activeId = current ? current.id : null;

  const uniqueMap = new Map(); // normEnUnique -> record

  const addUnique = (name, phase, slotId = '', icon = '') => {
    const info = resolveUniqueInfo(name, catalog);
    if (!info.enName) return;
    const key = normalizeText(info.enName);
    const inActive = Boolean(phase && phase.id === activeId);
    let rec = uniqueMap.get(key);
    if (!rec) {
      rec = {
        name: info.enName,
        ptBrName: info.ptBrName,
        baseTypes: info.baseTypes,
        filterBases: info.filterBases,
        primaryBase: info.primaryBase,
        primaryBasePtBr: info.primaryBasePtBr,
        slotId: slotId || '',
        icon: icon || '',
        inActivePhase: inActive,
        phases: []
      };
      uniqueMap.set(key, rec);
    } else {
      if (inActive) rec.inActivePhase = true;
      if (!rec.slotId && slotId) rec.slotId = slotId;
      if (!rec.icon && icon) rec.icon = icon;
    }
    if (phase && !rec.phases.some((p) => p.id === phase.id)) {
      rec.phases.push({ id: phase.id, label: phase.label, short: phase.short });
    }
  };

  for (const p of phases) {
    if (p && p.gear && typeof p.gear === 'object') {
      for (const [slotId, item] of Object.entries(p.gear)) {
        if (item && item.unique && item.name) {
          addUnique(item.name, p, slotId, item.icon || '');
        }
      }
    }
    for (const u of (p && p.uniques) || []) {
      addUnique(u, p, '', '');
    }
  }

  const allUniques = Array.from(uniqueMap.values());
  const activeUniques = allUniques.filter((u) => u.inActivePhase);
  const otherUniques = allUniques.filter((u) => !u.inActivePhase);

  // Collect non-unique recommended bases for the active phase (and index across all phases)
  const activeWeapons = [];
  const activeArmourJewellery = [];
  const seenActiveBases = new Set();

  if (current && current.gear && typeof current.gear === 'object') {
    for (const [slotId, item] of Object.entries(current.gear)) {
      if (!item || item.unique || !item.name) continue;
      const baseInfo = resolveBaseInfo(item.name, catalog);
      const filterBase = baseInfo.filterBase || item.name;
      const key = normalizeText(filterBase);
      if (!key || seenActiveBases.has(key)) continue;
      seenActiveBases.add(key);

      const entry = {
        name: item.name,
        enBase: baseInfo.enBase,
        filterBase,
        ptBrName: baseInfo.ptBrBase,
        slotId,
        icon: item.icon || '',
        itemClass: item.itemClass || ''
      };
      if (WEAPON_OFFHAND_SLOTS.has(slotId)) {
        activeWeapons.push(entry);
      } else {
        activeArmourJewellery.push(entry);
      }
    }
  }

  const allBasesByFilterKey = new Map();
  for (const p of phases) {
    if (!p || !p.gear || typeof p.gear !== 'object') continue;
    for (const [slotId, item] of Object.entries(p.gear)) {
      if (!item || item.unique || !item.name) continue;
      const baseInfo = resolveBaseInfo(item.name, catalog);
      const key = normalizeText(baseInfo.filterBase || item.name);
      if (!key) continue;
      let rec = allBasesByFilterKey.get(key);
      if (!rec) {
        rec = {
          name: item.name,
          filterBase: baseInfo.filterBase || item.name,
          ptBrName: baseInfo.ptBrBase,
          slotId,
          icon: item.icon || '',
          inActivePhase: p.id === activeId,
          phases: []
        };
        allBasesByFilterKey.set(key, rec);
      } else if (p.id === activeId) {
        rec.inActivePhase = true;
      }
      if (!rec.phases.some((x) => x.id === p.id)) {
        rec.phases.push({ id: p.id, label: p.label, short: p.short });
      }
    }
  }

  return {
    activePhase: current,
    activeUniques,
    otherUniques,
    allUniques,
    activeWeapons,
    activeArmourJewellery,
    allBases: Array.from(allBasesByFilterKey.values())
  };
}

module.exports = {
  STATIC_UNIQUE_INFO,
  STATIC_BASE_PAIRS,
  stripFilterBasePrefix,
  buildItemCatalogFromTradeData,
  resolveUniqueInfo,
  resolveBaseInfo,
  translateItemToEn,
  collectBuildGearTargets
};

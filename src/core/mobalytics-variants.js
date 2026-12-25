'use strict';

/**
 * Converts a Mobalytics PoE 2 build guide (the `__PRELOADED_STATE__` object the page
 * ships to the browser) into HUD phases: one phase per build variant ("Act 1", "Act 2",
 * "BV Step 3"...), with the variant's gems, gear and full passive tree.
 */

const { SUPPORT_GEM_TO_META, ACTIVE_GEM_TO_META, META_TO_GEM_NAME } = require('./poe2-game-data');
const PASSIVE_HASHES = require('./data/passive-hashes.json');

const GEAR_SLOT_MAP = {
  mainHand: 'weapon',
  offHand: 'offhand',
  helmet: 'helmet',
  body: 'body',
  gloves: 'gloves',
  boots: 'boots',
  amulet: 'amulet',
  leftRing: 'ring1',
  rightRing: 'ring2',
  belt: 'belt',
  flask1: 'flask'
};

const WEAPON_CLASS_BY_SLUG = {
  dagger: 'Daggers',
  bow: 'Bows',
  crossbow: 'Crossbows',
  quarterstaff: 'Quarterstaves',
  staff: 'Staves',
  wand: 'Wands',
  sceptre: 'Sceptres',
  spear: 'Spears',
  'one-hand-mace': 'One Hand Maces',
  'two-hand-mace': 'Two Hand Maces',
  'one-hand-sword': 'One Hand Swords',
  'two-hand-sword': 'Two Hand Swords',
  flail: 'Flails',
  claw: 'Claws'
};

// Rough level the campaign ends at. Campaign phases are picked by act (Client.txt);
// these level ranges are only a fallback and the level hints written to the .build file.
const CAMPAIGN_END_LEVEL = 65;

const normKey = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const SUPPORT_BY_NORM = new Map(Object.keys(SUPPORT_GEM_TO_META).map((k) => [normKey(k), k]));
const ACTIVE_BY_NORM = new Map(Object.keys(ACTIVE_GEM_TO_META).map((k) => [normKey(k), k]));

function titleCaseSlug(slug) {
  return String(slug || '')
    .split('-')
    .filter(Boolean)
    .map((w) => (/^(i|ii|iii|iv|v)$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

function gemNameFromSlug(slug, knownNames, kind) {
  if (knownNames.has(slug)) return knownNames.get(slug);
  const table = kind === 'support' ? SUPPORT_BY_NORM : ACTIVE_BY_NORM;
  const metaTable = kind === 'support' ? SUPPORT_GEM_TO_META : ACTIVE_GEM_TO_META;
  const key = table.get(normKey(slug));
  if (key && META_TO_GEM_NAME[metaTable[key]]) return META_TO_GEM_NAME[metaTable[key]];
  return titleCaseSlug(slug);
}

/** Finds the build guide document inside the page's preloaded state. */
function findBuildDocument(state) {
  const queries = state && state.poe2State && state.poe2State.apollo && state.poe2State.apollo.graphqlV2
    ? state.poe2State.apollo.graphqlV2.queries
    : [];
  for (const q of queries || []) {
    const data = q && q.state && q.state.data;
    for (const entry of Array.isArray(data) ? data : [data]) {
      const doc = entry && entry.game && entry.game.documents && entry.game.documents.userGeneratedDocumentBySlug;
      if (doc && doc.data && doc.data.data && doc.data.data.buildVariants) return doc.data;
    }
  }
  return null;
}

function isMobalyticsState(input) {
  return Boolean(input && typeof input === 'object' && findBuildDocument(input));
}

/** Collects variant titles and their on-page order from the guide content blocks. */
function collectVariantTitles(doc, variantIds) {
  const titles = new Map();
  const order = [];
  (function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (typeof node.id === 'string' && variantIds.has(node.id) && typeof node.title === 'string' && !titles.has(node.id)) {
      titles.set(node.id, node.title);
      order.push(node.id);
    }
    for (const key of Object.keys(node)) walk(node[key]);
  })(doc.content);
  return { titles, order };
}

/** Collects slug -> display name for every gem the document names explicitly. */
function collectGemNames(variants) {
  const names = new Map();
  for (const v of variants) {
    const sg = v.skillGems || {};
    for (const g of sg.priorityGems || []) {
      if (g && g.gemSlug && g.name) names.set(g.gemSlug, g.name);
    }
    for (const g of sg.gems || []) {
      const a = g && g.activeSkill;
      if (a && a.gemSlug && a.name) names.set(a.gemSlug, a.name);
    }
  }
  return names;
}

function parseTitle(rawTitle, index) {
  const title = String(rawTitle || `Variant ${index + 1}`).replace(/\s*\{\d+\}\s*$/, '').trim();
  const actMatch = title.match(/^act\s+(\d+)(?:\s*[-–]\s*(\d+))?\b/i);
  if (actMatch) {
    const from = Number(actMatch[1]);
    const to = actMatch[2] ? Number(actMatch[2]) : from;
    const acts = [];
    for (let a = from; a <= to; a++) acts.push(a);
    return { title, acts, short: from === to ? `A${from}` : `A${from}-${to}` };
  }
  return { title, acts: [], short: title.length <= 14 ? title : `${title.slice(0, 13)}…` };
}

function mapPassives(slugs) {
  const nodes = [];
  const seen = new Set();
  for (const slug of slugs || []) {
    const hash = String(slug).replace(/^node-/, '');
    const info = PASSIVE_HASHES[hash];
    if (!info) continue;
    const [id, name, kind] = info;
    if (seen.has(id)) continue;
    seen.add(id);
    const node = { id, name: name || id, hash: Number(hash) };
    if (kind === 'n') node.notable = true;
    if (kind === 'k') node.keystone = true;
    if (kind === 'a') node.ascendancy = true;
    nodes.push(node);
  }
  return nodes;
}

function mapGear(equipment) {
  const gear = {};
  const weaponClasses = [];
  const uniques = [];
  const addUnique = (name) => {
    if (name && !uniques.includes(name)) uniques.push(name);
  };

  for (const [mobaSlot, slotId] of Object.entries(GEAR_SLOT_MAP)) {
    const rawEntry = equipment && equipment[mobaSlot];
    let entry = rawEntry;
    if (entry && !entry.commonItem && entry.set1) entry = entry.set1;
    const item = entry && entry.commonItem;
    if (item && item.name) {
      gear[slotId] = {
        name: item.name,
        unique: Boolean(item.isUnique),
        icon: item.iconURL || '',
        itemClass: item.itemClassSlug || '',
        mods: (item.explicitDescriptions || []).map((d) => d && d.description).filter(Boolean).slice(0, 8)
      };
      if (item.isUnique) addUnique(item.name);
      if (slotId === 'weapon' || slotId === 'offhand') {
        const cls = WEAPON_CLASS_BY_SLUG[item.itemClassSlug];
        if (cls && !weaponClasses.includes(cls)) weaponClasses.push(cls);
      }
    }
    // Also capture weapon-swap (set2) uniques / weapon classes if present
    const altItem = rawEntry && rawEntry.set2 && rawEntry.set2.commonItem;
    if (altItem && altItem.name) {
      if (altItem.isUnique) addUnique(altItem.name);
      if (slotId === 'weapon' || slotId === 'offhand') {
        const cls = WEAPON_CLASS_BY_SLUG[altItem.itemClassSlug];
        if (cls && !weaponClasses.includes(cls)) weaponClasses.push(cls);
      }
    }
  }

  // Capture any additional unique flasks or charms not in primary GEAR_SLOT_MAP
  for (const extraSlot of ['flask2', 'charm1', 'charm2', 'charm3']) {
    const extraItem = equipment && equipment[extraSlot] && equipment[extraSlot].commonItem;
    if (extraItem && extraItem.isUnique && extraItem.name) {
      addUnique(extraItem.name);
    }
  }

  return { gear, weaponClasses, uniques };
}

function mapSkills(skillGems, gemNames) {
  const skills = [];
  for (const g of (skillGems && skillGems.gems) || []) {
    const a = g && g.activeSkill;
    if (!a || !(a.name || a.gemSlug)) continue;
    const subs = (g.subSkills || []).filter((s) => s && s.gemSlug);
    skills.push({
      name: a.name || gemNameFromSlug(a.gemSlug, gemNames, 'active'),
      role: skills.length === 0 ? 'main' : 'skill',
      icon: a.iconURL || a.gemIconURL || '',
      weaponSet: g.weaponSet || null,
      supports: subs.map((s) => gemNameFromSlug(s.gemSlug, gemNames, 'support')),
      supportIcons: subs.map((s) => s.iconURL || '')
    });
  }
  return skills;
}

function detectAscendancy(doc) {
  const tags = (doc.tags && doc.tags.data) || [];
  const asc = tags.find((t) => t && t.groupSlug === 'ascendancy');
  const cls = tags.find((t) => t && t.groupSlug === 'class');
  return { ascendancy: asc ? asc.name : '', className: cls ? cls.name : '' };
}

function slugify(text) {
  return String(text || 'mobalytics-build')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'mobalytics-build';
}

/**
 * Builds the HUD build object from the Mobalytics preloaded state.
 * Phase stages:
 *  - campaign: titled "Act N" / "Act N-M" — picked automatically by the current act.
 *  - endgame:  anything after the first act variant — picked by estimated level.
 *  - alt:      variants listed before the first act variant (e.g. a "twink" setup) — manual only.
 */
function parseMobalyticsState(state, meta = {}) {
  const doc = findBuildDocument(state);
  if (!doc) throw new Error('Build do Mobalytics não encontrada na página');

  const variantList = (doc.data.buildVariants && doc.data.buildVariants.values) || [];
  if (!variantList.length) throw new Error('Build sem variantes');

  const byId = new Map(variantList.map((v) => [v.id, v]));
  const { titles, order } = collectVariantTitles(doc, new Set(byId.keys()));
  const orderedIds = [...order, ...variantList.map((v) => v.id).filter((id) => !order.includes(id))];
  const gemNames = collectGemNames(variantList);

  const parsed = orderedIds.map((id, idx) => ({ id, variant: byId.get(id), ...parseTitle(titles.get(id), idx) }));
  const firstActIdx = parsed.findIndex((p) => p.acts.length);

  const stageOf = (p, idx) => (p.acts.length ? 'campaign' : (firstActIdx >= 0 && idx < firstActIdx ? 'alt' : 'endgame'));
  const lastAct = Math.max(1, ...parsed.flatMap((p) => p.acts));
  const endgameCount = parsed.filter((p, idx) => stageOf(p, idx) === 'endgame').length;
  const endgameSpan = (100 - CAMPAIGN_END_LEVEL) / Math.max(1, endgameCount);

  const phases = [];
  let prevLevel = 0;
  let endgameIdx = 0;
  parsed.forEach((p, idx) => {
    const v = p.variant;
    const tree = v.passiveTree || {};
    const mainNodes = mapPassives(tree.mainTree && tree.mainTree.selectedSlugs);
    const ascNodes = mapPassives(tree.ascendancyTree && tree.ascendancyTree.selectedSlugs);
    const { gear, weaponClasses, uniques } = mapGear(v.equipment);

    const stage = stageOf(p, idx);
    let minLevel = 1;
    let maxLevel = 100;
    if (stage !== 'alt') {
      const target = stage === 'campaign'
        ? Math.round((Math.max(...p.acts) / lastAct) * CAMPAIGN_END_LEVEL)
        : Math.round(CAMPAIGN_END_LEVEL + ++endgameIdx * endgameSpan);
      minLevel = Math.min(100, prevLevel + 1);
      maxLevel = Math.min(100, Math.max(minLevel, target));
      prevLevel = maxLevel;
    }

    phases.push({
      id: `v-${p.id}`,
      label: p.title,
      short: p.short,
      stage,
      acts: p.acts,
      minLevel,
      maxLevel,
      weaponClasses: weaponClasses.length ? weaponClasses : ['Daggers'],
      avoidBases: [],
      armourClasses: ['Body Armours', 'Boots', 'Gloves', 'Helmets'],
      jewelleryClasses: ['Rings', 'Amulets', 'Belts'],
      uniques,
      gear,
      skills: mapSkills(v.skillGems, gemNames),
      statPriorities: {
        weapon: ['phys_dmg', 'attack_speed', 'skill_level', 'chaos_dmg', 'poison'],
        armour: ['life', 'res_ele', 'evasion', 'es', 'move_speed'],
        jewellery: ['life', 'res_ele', 'res_chaos', 'phys_dmg', 'mana']
      },
      passiveTargets: [],
      passiveNodes: [...mainNodes, ...ascNodes]
    });
  });

  // The last sequential phase covers everything above it.
  const lastSeq = [...phases].reverse().find((p) => p.stage !== 'alt');
  if (lastSeq) lastSeq.maxLevel = 100;

  const { ascendancy, className } = detectAscendancy(doc);
  const name = String(doc.data.name || meta.title || 'Mobalytics PoE 2 Build').trim();

  return {
    id: slugify(doc.slugifiedName || name),
    name,
    author: (doc.author && doc.author.name) || '',
    class: className || 'Ranger',
    ascendancy,
    sourceUrl: meta.sourceUrl || '',
    treeMode: 'per-phase',
    source: 'mobalytics',
    phases
  };
}

module.exports = {
  findBuildDocument,
  isMobalyticsState,
  parseMobalyticsState,
  parseTitle,
  mapPassives
};

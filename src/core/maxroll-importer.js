'use strict';

/**
 * Imports Path of Exile 2 builds from Maxroll (build guides, PoE2Planner, and Maxroll PoB):
 *   - https://maxroll.gg/poe2/build-guides/<slug>
 *   - https://maxroll.gg/poe2/planner/<id>
 *   - https://maxroll.gg/poe2/pob/<id>
 *   - https://maxroll.gg/poe2/passive-tree/<id>
 *
 * Uses Maxroll's public planner profile API (`planners.maxroll.gg/profiles/load/poe2/<id>`)
 * and static game database (`assets-ng.maxroll.gg/poe2planner/game/data.min.json`) to resolve
 * phases/steps, skills + supports + official icons, gear + uniques, weapon classes, stat
 * priorities, and full passive trees.
 */

const fs = require('fs');
const path = require('path');
const { ASCENDANCY_ID_TO_NAME, META_TO_GEM_NAME } = require('./poe2-game-data');
const PASSIVE_HASHES = require('./data/passive-hashes.json');
const { isPobPayload, parsePobCode } = require('./pob-importer');

const MAXROLL_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MAXROLL_GUIDE_URL_RX = /^https?:\/\/(?:www\.)?maxroll\.gg\/poe2\/build-guides\/([a-z0-9-]+)/i;
const MAXROLL_PLANNER_URL_RX = /^https?:\/\/(?:www\.)?maxroll\.gg\/poe2\/(?:planner|pob|passive-tree)\/([a-z0-9]{6,16})/i;
const MAXROLL_UNIQUES_PROFILE_ID = 'iac3702w';
const MAXROLL_ICON_BASE = 'https://assets-ng.maxroll.gg/poe2/icons/';
const CAMPAIGN_END_LEVEL = 65;

const MAXROLL_CLASS_MAP = {
  StrFour: 'Marauder',
  IntFour: 'Witch',
  DexFour: 'Ranger',
  StrDexFour: 'Duelist',
  DexIntFour: 'Shadow',
  StrIntFour: 'Templar',
  StrFourb: 'Warrior',
  IntFourb: 'Sorceress',
  DexFourb: 'Huntress',
  StrDexFourb: 'Mercenary',
  DexIntFourb: 'Monk',
  StrIntFourb: 'Druid'
};

const ASCENDANCY_TO_CLASS = {
  Ranger1: 'Ranger', Ranger3: 'Ranger',
  Warrior1: 'Warrior', Warrior2: 'Warrior', Warrior3: 'Warrior',
  Witch1: 'Witch', Witch2: 'Witch', Witch3: 'Witch', Witch3b: 'Witch',
  Sorceress1: 'Sorceress', Sorceress2: 'Sorceress', Sorceress3: 'Sorceress',
  Mercenary1: 'Mercenary', Mercenary2: 'Mercenary', Mercenary3: 'Mercenary',
  Monk1: 'Monk', Monk2: 'Monk', Monk3: 'Monk',
  Huntress1: 'Huntress', Huntress2: 'Huntress', Huntress3: 'Huntress',
  Druid1: 'Druid', Druid2: 'Druid'
};

const MAXROLL_SLOT_MAP = {
  Weapon: 'weapon',
  Offhand: 'offhand',
  Helm: 'helmet',
  BodyArmour: 'body',
  Gloves: 'gloves',
  Boots: 'boots',
  Amulet: 'amulet',
  Ring: 'ring1',
  Ring2: 'ring2',
  Belt: 'belt',
  Flask1: 'flask'
};

const MAXROLL_ITEM_CLASS_TO_WEAPON = {
  Bow: 'Bows',
  Crossbow: 'Crossbows',
  Dagger: 'Daggers',
  Claw: 'Claws',
  Wand: 'Wands',
  Sceptre: 'Sceptres',
  Spear: 'Spears',
  Staff: 'Staves',
  Warstaff: 'Quarterstaves',
  Quarterstaff: 'Quarterstaves',
  Flail: 'Flails',
  'One Hand Mace': 'One Hand Maces',
  'Two Hand Mace': 'Two Hand Maces',
  'One Hand Sword': 'One Hand Swords',
  'Two Hand Sword': 'Two Hand Swords',
  'One Hand Axe': 'One Hand Axes',
  'Two Hand Axe': 'Two Hand Axes',
  Talisman: 'Talismans'
};

const MAXROLL_ITEM_CLASS_SLUG = {
  Bow: 'bow',
  Crossbow: 'crossbow',
  Dagger: 'dagger',
  Claw: 'claw',
  Wand: 'wand',
  Sceptre: 'sceptre',
  Spear: 'spear',
  Staff: 'staff',
  Warstaff: 'quarterstaff',
  Quarterstaff: 'quarterstaff',
  Flail: 'flail',
  'One Hand Mace': 'one-hand-mace',
  'Two Hand Mace': 'two-hand-mace',
  'One Hand Sword': 'one-hand-sword',
  'Two Hand Sword': 'two-hand-sword',
  'One Hand Axe': 'one-hand-axe',
  'Two Hand Axe': 'two-hand-axe',
  Quiver: 'quiver',
  Shield: 'shield',
  Buckler: 'buckler',
  Focus: 'focus',
  Helmet: 'helmet',
  'Body Armour': 'body-armour',
  Gloves: 'gloves',
  Boots: 'boots',
  Amulet: 'amulet',
  Ring: 'ring',
  Belt: 'belt',
  LifeFlask: 'flask',
  ManaFlask: 'flask',
  UtilityFlask: 'charm'
};

const STAT_ID_TO_PRIORITY = [
  { id: 'phys_dmg', rx: /(physical_damage|attack_.*physical)/i },
  { id: 'chaos_dmg', rx: /(chaos_damage|gain_as_chaos|convert_to_chaos)/i },
  { id: 'attack_speed', rx: /(attack_speed)/i },
  { id: 'poison', rx: /(poison|ailment_magnitude)/i },
  { id: 'skill_level', rx: /(gem_level|skill_level|_level_\+)/i },
  { id: 'crit', rx: /(critical_strike)/i },
  { id: 'life', rx: /(maximum_life)/i },
  { id: 'evasion', rx: /(evasion)/i },
  { id: 'es', rx: /(energy_shield)/i },
  { id: 'res_ele', rx: /(fire_damage_resistance|cold_damage_resistance|lightning_damage_resistance|elemental_damage_resistance)/i },
  { id: 'res_chaos', rx: /(chaos_damage_resistance)/i },
  { id: 'move_speed', rx: /(movement_velocity)/i },
  { id: 'spirit', rx: /(spirit)/i },
  { id: 'mana', rx: /(maximum_mana|mana_regen|mana_recovery)/i },
  { id: 'flask', rx: /(flask_)/i }
];

// In-memory cache for Maxroll static DB (items + uniques)
let cachedDb = null;
let cachedDbAt = 0;
const DB_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

function isMaxrollUrl(url) {
  const u = String(url || '').trim();
  return MAXROLL_GUIDE_URL_RX.test(u) || MAXROLL_PLANNER_URL_RX.test(u);
}

function extractMaxrollPlannerIdFromUrl(url) {
  const m = String(url || '').trim().match(MAXROLL_PLANNER_URL_RX);
  if (!m) return null;
  const id = m[1];
  if (/^(community|community-builds|new)$/i.test(id)) return null;
  return id;
}

/**
 * Extracts the primary PoE 2 planner profile ID from a Maxroll build guide HTML page.
 * Distinguishes the guide's own planner embeds (`data-poe2-id="planner"`) from inline
 * tooltip spans (`<span class="poe2-item" data-poe2-profile="...">`) that may reference
 * other builds.
 */
function extractMaxrollProfileIdFromHtml(html) {
  const text = String(html || '');
  if (!text) return null;

  // 1. Primary planner embed divs (skillPriority, questMods, downloadBuildGuide, etc.)
  const plannerEmbedRx = /<[^>]+data-poe2-profile="([a-z0-9]{6,16})"[^>]*data-poe2-id="planner"[^>]*>|<[^>]+data-poe2-id="planner"[^>]*data-poe2-profile="([a-z0-9]{6,16})"[^>]*>/gi;
  const counts = new Map();
  let m;
  while ((m = plannerEmbedRx.exec(text)) !== null) {
    const id = m[1] || m[2];
    if (id) counts.set(id, (counts.get(id) || 0) + 1);
  }
  if (counts.size) {
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }

  // 2. Direct link to /poe2/planner/<id> or /poe2/pob/<id>
  const linkRx = /\/poe2\/(?:planner|pob)\/([a-z0-9]{6,16})(?:[/"'#?\s]|$)/gi;
  const linkCounts = new Map();
  while ((m = linkRx.exec(text)) !== null) {
    const id = m[1];
    if (id && !/^(community|new)$/i.test(id)) {
      linkCounts.set(id, (linkCounts.get(id) || 0) + 1);
    }
  }
  if (linkCounts.size) {
    return [...linkCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }

  // 3. Last resort: most frequent non-item data-poe2-profile
  const anyRx = /data-poe2-profile="([a-z0-9]{6,16})"/gi;
  const anyCounts = new Map();
  while ((m = anyRx.exec(text)) !== null) {
    anyCounts.set(m[1], (anyCounts.get(m[1]) || 0) + 1);
  }
  if (anyCounts.size) {
    return [...anyCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }

  return null;
}

function buildMaxrollIconUrl(iconPath) {
  if (!iconPath) return '';
  if (/^https?:\/\//i.test(iconPath)) return iconPath;
  const clean = String(iconPath).replace(/^\/+/, '').replace(/\.webp$/i, '');
  return `${MAXROLL_ICON_BASE}${encodeURI(clean)}.webp`;
}

function slugify(text) {
  return String(text || 'maxroll-build')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'maxroll-build';
}

function humanizeMetaSuffix(metaId) {
  const leaf = String(metaId || '').split('/').pop() || '';
  return leaf
    .replace(/^(SkillGem|SupportGem|FourUnique|Four)/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Za-z])(\d+)/g, '$1 $2')
    .trim() || leaf;
}

function humanizeStatKey(key, val) {
  const clean = String(key || '')
    .replace(/^(local_|base_|attack_|spell_|non_skill_base_|charm_|mod_)/, '')
    .replace(/_?\+%$/, '')
    .replace(/_?%$/, '')
    .replace(/_?\+$/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
  if (!clean) return '';
  const isPct = /%/.test(key);
  const num = Number(val);
  if (Number.isFinite(num)) {
    if (num === 1 && !isPct && !/(level|slot|stack|arrow|projectile|socket|charge|life|mana|evasion|shield|armour|damage|speed|strength|dexterity|intelligence|spirit)/i.test(key)) {
      return clean;
    }
    const sign = num >= 0 ? '+' : '';
    return `${sign}${num}${isPct ? '%' : ''} ${clean}`;
  }
  return clean;
}

function inferClassFromBasePath(basePath) {
  const p = String(basePath || '');
  if (/\/Bows\//i.test(p)) return 'Bow';
  if (/\/Crossbows\//i.test(p)) return 'Crossbow';
  if (/\/Daggers\//i.test(p)) return 'Dagger';
  if (/\/Claws\//i.test(p)) return 'Claw';
  if (/\/Wands\//i.test(p)) return 'Wand';
  if (/\/Sceptres\//i.test(p)) return 'Sceptre';
  if (/\/Spears\//i.test(p)) return 'Spear';
  if (/\/Warstaves\/|\/Quarterstaves\//i.test(p)) return 'Warstaff';
  if (/\/Staves\//i.test(p)) return 'Staff';
  if (/\/Flails\//i.test(p)) return 'Flail';
  if (/\/OneHandMaces\//i.test(p)) return 'One Hand Mace';
  if (/\/TwoHandMaces\//i.test(p)) return 'Two Hand Mace';
  if (/\/OneHandSwords\//i.test(p)) return 'One Hand Sword';
  if (/\/TwoHandSwords\//i.test(p)) return 'Two Hand Sword';
  if (/\/OneHandAxes\//i.test(p)) return 'One Hand Axe';
  if (/\/TwoHandAxes\//i.test(p)) return 'Two Hand Axe';
  if (/\/Quivers\//i.test(p)) return 'Quiver';
  if (/\/Shields\//i.test(p)) return 'Shield';
  if (/\/Bucklers\//i.test(p)) return 'Buckler';
  if (/\/Foci\//i.test(p)) return 'Focus';
  if (/\/Helmets\//i.test(p)) return 'Helmet';
  if (/\/BodyArmours\//i.test(p)) return 'Body Armour';
  if (/\/Gloves\//i.test(p)) return 'Gloves';
  if (/\/Boots\//i.test(p)) return 'Boots';
  if (/\/Amulets\//i.test(p)) return 'Amulet';
  if (/\/Rings\//i.test(p)) return 'Ring';
  if (/\/Belts\//i.test(p)) return 'Belt';
  if (/\/Flasks\//i.test(p)) return 'LifeFlask';
  return '';
}

function replayPassiveHistory(variant) {
  if (!variant || typeof variant !== 'object') return [];
  const active = new Set();
  const order = [];

  const addNode = (n) => {
    const num = Number(n);
    if (!Number.isFinite(num)) return;
    if (!active.has(num)) {
      active.add(num);
      order.push(num);
    }
  };
  const removeNode = (n) => {
    const num = Number(n);
    if (Number.isFinite(num)) active.delete(num);
  };

  if (Array.isArray(variant.nodes)) {
    variant.nodes.forEach(addNode);
  }

  for (const step of variant.history || []) {
    if (typeof step === 'number' || typeof step === 'string') {
      addNode(step);
    } else if (step && typeof step === 'object') {
      if (Array.isArray(step.add)) step.add.forEach(addNode);
      if (Array.isArray(step.remove)) step.remove.forEach(removeNode);
      if (step.set1 && Array.isArray(step.set1.add)) step.set1.add.forEach(addNode);
      if (step.set1 && Array.isArray(step.set1.remove)) step.set1.remove.forEach(removeNode);
    }
  }

  return order.filter((h) => active.has(h));
}

function mapPassiveHashes(hashes) {
  const nodes = [];
  const seen = new Set();
  for (const hash of hashes || []) {
    const key = String(hash).replace(/^node-/, '');
    const info = PASSIVE_HASHES[key];
    if (!info) continue;
    const [id, name, kind] = info;
    if (seen.has(id)) continue;
    seen.add(id);
    const node = { id, name: name || id, hash: Number(key) };
    if (kind === 'n') node.notable = true;
    if (kind === 'k') node.keystone = true;
    if (kind === 'a') node.ascendancy = true;
    nodes.push(node);
  }
  return nodes;
}

function resolveGemEntry(gem, db) {
  const id = gem && gem.id ? String(gem.id) : '';
  if (!id) return { name: '', icon: '' };

  const dbItem = db && db.items && db.items[id];
  const altId = id.includes('/Gems/') ? id.replace('/Gems/', '/Gem/') : id.replace('/Gem/', '/Gems/');
  const dbAlt = !dbItem && db && db.items && db.items[altId];
  const item = dbItem || dbAlt;

  const name = (item && item.name)
    || META_TO_GEM_NAME[id]
    || META_TO_GEM_NAME[altId]
    || humanizeMetaSuffix(id);

  const iconPath = item && item.icon;
  return { name, icon: buildMaxrollIconUrl(iconPath) };
}

function mapMaxrollSkillStep(step, db) {
  const skills = [];
  for (const group of (step && step.skills) || []) {
    const gems = Array.isArray(group && group.gems) ? group.gems.filter((g) => g && g.id) : [];
    if (!gems.length) continue;

    // Usually gems[0] is the active skill gem and gems[1..] are supports
    let activeIdx = gems.findIndex((g) => /SkillGem/i.test(g.id) && !/SupportGem/i.test(g.id));
    if (activeIdx < 0) activeIdx = 0;

    const active = resolveGemEntry(gems[activeIdx], db);
    if (!active.name) continue;

    const supportEntries = gems
      .filter((_g, idx) => idx !== activeIdx)
      .map((g) => resolveGemEntry(g, db))
      .filter((s) => s.name);

    skills.push({
      name: active.name,
      role: skills.length === 0 ? 'main' : 'skill',
      icon: active.icon,
      supports: supportEntries.map((s) => s.name),
      supportIcons: supportEntries.map((s) => s.icon)
    });
  }
  return skills;
}

function formatItemMods(item) {
  const mods = [];
  const stats = item && item.stats;
  if (!stats || typeof stats !== 'object') return mods;

  for (const bucket of ['implicit', 'explicit']) {
    const group = stats[bucket];
    if (!group || typeof group !== 'object') continue;
    for (const [k, v] of Object.entries(group)) {
      if (/_hidden_/i.test(k)) continue;
      const line = humanizeStatKey(k, v);
      if (line && !mods.includes(line)) mods.push(line);
      if (mods.length >= 8) break;
    }
    if (mods.length >= 8) break;
  }
  return mods;
}

function extractStatPrioritiesFromVariant(eqVariant, itemsById) {
  const collect = (slotNames) => {
    const found = [];
    const pushKey = (statKey) => {
      for (const rule of STAT_ID_TO_PRIORITY) {
        if (rule.rx.test(statKey) && !found.includes(rule.id)) {
          found.push(rule.id);
        }
      }
    };

    const priorityObj = eqVariant && eqVariant.priority;
    if (priorityObj && typeof priorityObj === 'object') {
      for (const slot of slotNames) {
        const sp = priorityObj[slot];
        if (!sp) continue;
        for (const entry of [...(sp.required || []), ...(sp.optional || [])]) {
          if (entry && entry.id) pushKey(entry.id);
        }
      }
    }

    const slotItems = eqVariant && eqVariant.items;
    if (slotItems && typeof slotItems === 'object') {
      for (const slot of slotNames) {
        const it = itemsById[slotItems[slot]];
        const exp = it && it.stats && it.stats.explicit;
        if (exp && typeof exp === 'object') {
          for (const k of Object.keys(exp)) pushKey(k);
        }
      }
    }
    return found;
  };

  const weapon = collect(['Weapon', 'Offhand']).filter((id) => ['phys_dmg', 'chaos_dmg', 'attack_speed', 'poison', 'skill_level', 'crit'].includes(id));
  const armour = collect(['Helm', 'BodyArmour', 'Gloves', 'Boots']).filter((id) => ['life', 'evasion', 'es', 'res_ele', 'res_chaos', 'move_speed', 'spirit'].includes(id));
  const jewellery = collect(['Amulet', 'Ring', 'Ring2', 'Belt']).filter((id) => ['life', 'res_ele', 'res_chaos', 'phys_dmg', 'chaos_dmg', 'attack_speed', 'skill_level', 'spirit', 'mana', 'crit'].includes(id));

  return {
    weapon: weapon.length ? weapon.slice(0, 5) : ['phys_dmg', 'attack_speed', 'skill_level', 'crit'],
    armour: armour.length ? armour.slice(0, 5) : ['life', 'res_ele', 'evasion', 'es', 'move_speed'],
    jewellery: jewellery.length ? jewellery.slice(0, 5) : ['life', 'res_ele', 'res_chaos', 'phys_dmg', 'mana']
  };
}

function mapMaxrollEquipment(eqVariant, itemsById, db) {
  const gear = {};
  const weaponClasses = [];
  const uniques = [];
  const slotMap = (eqVariant && eqVariant.items) || {};

  const addUnique = (name) => {
    if (name && !uniques.includes(name)) uniques.push(name);
  };
  const addWeaponClass = (itemClass) => {
    const cls = MAXROLL_ITEM_CLASS_TO_WEAPON[itemClass];
    if (cls && !weaponClasses.includes(cls)) weaponClasses.push(cls);
  };

  const resolveItem = (itemId) => {
    const raw = itemsById && itemsById[itemId];
    if (!raw || typeof raw !== 'object') return null;

    const baseInfo = (db && db.items && raw.base && db.items[raw.base]) || null;
    const itemClass = (baseInfo && baseInfo.itemClass) || inferClassFromBasePath(raw.base);
    const baseName = (baseInfo && baseInfo.name) || humanizeMetaSuffix(raw.base);
    const isUnique = raw.rarity === 'unique' || Boolean(raw.unique);

    let name = baseName;
    let iconPath = baseInfo && baseInfo.icon;

    if (isUnique) {
      const uniqInfo = (db && db.uniques && raw.unique && db.uniques[raw.unique]) || null;
      name = raw.name || (uniqInfo && uniqInfo.name) || baseName;
      if (uniqInfo && uniqInfo.icon) iconPath = uniqInfo.icon;
    }

    return {
      name,
      unique: isUnique,
      icon: buildMaxrollIconUrl(iconPath),
      itemClass: MAXROLL_ITEM_CLASS_SLUG[itemClass] || String(itemClass || '').toLowerCase().replace(/\s+/g, '-'),
      rawItemClass: itemClass,
      mods: formatItemMods(raw)
    };
  };

  for (const [maxSlot, slotId] of Object.entries(MAXROLL_SLOT_MAP)) {
    const resolved = resolveItem(slotMap[maxSlot]);
    if (!resolved || !resolved.name) continue;
    gear[slotId] = {
      name: resolved.name,
      unique: resolved.unique,
      icon: resolved.icon,
      itemClass: resolved.itemClass,
      mods: resolved.mods
    };
    if (resolved.unique) addUnique(resolved.name);
    if (slotId === 'weapon' || slotId === 'offhand') {
      addWeaponClass(resolved.rawItemClass);
    }
  }

  // Also capture weapon swap, second flask, and charms for unique alerts & weapon classes
  for (const extraSlot of ['Weapon2', 'Offhand2', 'Flask2', 'Charm1', 'Charm2', 'Charm3']) {
    const resolved = resolveItem(slotMap[extraSlot]);
    if (!resolved || !resolved.name) continue;
    if (resolved.unique) addUnique(resolved.name);
    if (extraSlot === 'Weapon2' || extraSlot === 'Offhand2') {
      addWeaponClass(resolved.rawItemClass);
    }
  }

  return { gear, weaponClasses, uniques };
}

function parsePhaseHints(label) {
  const text = String(label || '').trim();

  // Explicit Act(s): "Act 1", "Act 2-3", "Act 5/6", "Act 4 - Level 40+"
  const actMatch = text.match(/\bact\s+(\d+)(?:\s*[-–/]\s*(\d+))?\b/i);
  const acts = [];
  if (actMatch) {
    const from = Number(actMatch[1]);
    const to = actMatch[2] ? Number(actMatch[2]) : from;
    for (let a = from; a <= to && a <= 6; a++) acts.push(a);
  }

  // Explicit Level range: "Level 1-22", "Lv 22-35", "22-35", "35+", "Level 52"
  let explicitMin = null;
  let explicitMax = null;
  const rangeMatch = text.match(/(?:^|\b(?:level|lv|lvl)\s*)(\d{1,2})\s*[-–]\s*(\d{1,3})\b/i);
  if (rangeMatch) {
    explicitMin = Number(rangeMatch[1]);
    explicitMax = Number(rangeMatch[2]);
  } else {
    const plusMatch = text.match(/(?:^|\b(?:level|lv|lvl)\s*)(\d{1,2})\s*\+/i);
    if (plusMatch) {
      explicitMin = Number(plusMatch[1]);
    } else {
      const singleLvMatch = text.match(/\b(?:level|lv|lvl)\s*(\d{1,2})\b/i);
      if (singleLvMatch) explicitMin = Number(singleLvMatch[1]);
    }
  }

  const isCampaignLabel = acts.length > 0
    || /\b(campaign|leveling|levelling|starter|act\s+\d)\b/i.test(text)
    || (explicitMax !== null && explicitMax <= CAMPAIGN_END_LEVEL)
    || (explicitMin !== null && explicitMin < CAMPAIGN_END_LEVEL && !/\b(map|endgame|late|mid|min-?max|boss|uber)\b/i.test(text));

  const isAltLabel = /\b(optional|twink|snapshot|variant)\b/i.test(text);

  let short = text;
  if (acts.length) {
    short = acts.length === 1 ? `A${acts[0]}` : `A${acts[0]}-${acts[acts.length - 1]}`;
  } else if (short.length > 14) {
    short = `${short.slice(0, 13)}…`;
  }

  return { acts, explicitMin, explicitMax, isCampaignLabel, isAltLabel, short };
}

function isMaxrollProfile(input) {
  if (!input || typeof input !== 'object') return false;
  if (input.source === 'maxroll' && input.profile) return true;
  if (input.game === 'poe2' && (typeof input.data === 'string' || (input.data && typeof input.data === 'object'))) {
    return true;
  }
  if (Array.isArray(input.profiles) && input.items && typeof input.items === 'object') {
    return true;
  }
  return false;
}

/**
 * Converts a Maxroll PoE 2 planner profile JSON (from `planners.maxroll.gg/profiles/load/poe2/<id>`)
 * into the standard HUD build schema.
 */
function parseMaxrollProfile(rawProfile, db = {}, meta = {}) {
  const envelope = rawProfile && rawProfile.profile ? rawProfile.profile : rawProfile;
  if (!envelope || typeof envelope !== 'object') {
    throw new Error('Perfil Maxroll inválido');
  }

  let data = envelope.data !== undefined ? envelope.data : envelope;
  if (typeof data === 'string') {
    const trimmed = data.trim();
    if (isPobPayload(trimmed)) {
      return parsePobCode(trimmed, {
        name: envelope.name || meta.title,
        author: (envelope.user && envelope.user.username) || '',
        sourceUrl: meta.sourceUrl || ''
      });
    }
    try {
      data = JSON.parse(trimmed);
    } catch (_) {
      throw new Error('Dados do perfil Maxroll inválidos');
    }
  }

  // Handle Maxroll PoB profiles where data wraps a PoB code string
  if (data && typeof data.pob === 'string' && isPobPayload(data.pob)) {
    return parsePobCode(data.pob, {
      name: envelope.name || meta.title,
      author: (envelope.user && envelope.user.username) || '',
      sourceUrl: meta.sourceUrl || ''
    });
  }

  const itemsById = (data && data.items) || {};
  const rawProfiles = Array.isArray(data && data.profiles) && data.profiles.length
    ? data.profiles
    : (data && (data.equipment || data.skills || data.passives) ? [data] : []);

  if (!rawProfiles.length) {
    throw new Error('Perfil Maxroll sem etapas de build');
  }

  // Detect class & ascendancy
  const firstProf = rawProfiles[0];
  const ascId = firstProf.ascendancy || envelope.class || '';
  const ascendancy = ASCENDANCY_ID_TO_NAME[ascId] || (db.ascendancies && db.ascendancies[ascId]) || '';
  const className = MAXROLL_CLASS_MAP[firstProf.class]
    || ASCENDANCY_TO_CLASS[ascId]
    || (db.characters && db.characters[firstProf.class])
    || 'Exile';

  // Expand each Maxroll profile into HUD phases.
  // When a campaign/leveling profile has multiple skill steps (e.g. "Level 1-22", "22-35", "35+"),
  // each step becomes a phase so the HUD automatically updates skills as the player levels!
  const entries = [];
  rawProfiles.forEach((prof, pIdx) => {
    const profName = String(prof.name || `Stage ${pIdx + 1}`).trim();
    const profHints = parsePhaseHints(profName);

    const eqVariants = (prof.equipment && Array.isArray(prof.equipment.variants) && prof.equipment.variants) || [];
    const eqActiveIdx = Number.isInteger(prof.equipment && prof.equipment.active) ? prof.equipment.active : 0;
    const defaultEq = eqVariants[eqActiveIdx] || eqVariants[0] || null;

    const pasVariants = (prof.passives && Array.isArray(prof.passives.variants) && prof.passives.variants) || [];
    const pasActiveIdx = Number.isInteger(prof.passives && prof.passives.active) ? prof.passives.active : 0;
    const defaultPas = pasVariants[pasActiveIdx] || pasVariants[0] || null;

    const skillSteps = (prof.skills && Array.isArray(prof.skills.steps) && prof.skills.steps) || [];

    // Expand skill steps when there are multiple steps in a campaign/leveling profile,
    // or when the build only has 1 profile with multiple steps.
    const shouldExpandSteps = skillSteps.length > 1 && (profHints.isCampaignLabel || rawProfiles.length === 1);

    if (shouldExpandSteps) {
      skillSteps.forEach((step, sIdx) => {
        const stepName = String(step.name || `Step ${sIdx + 1}`).trim();
        const stepHints = parsePhaseHints(stepName);
        const label = stepName.toLowerCase().includes(profName.toLowerCase()) || profHints.acts.length > 0
          ? (stepHints.acts.length || stepHints.explicitMin !== null ? `${profName} · ${stepName}` : stepName)
          : `${profName} · ${stepName}`;

        // Pick proportional equipment & passive variant if multiple exist
        const eqIdx = eqVariants.length > 1
          ? Math.min(eqVariants.length - 1, Math.floor((sIdx / skillSteps.length) * eqVariants.length))
          : 0;
        const pasIdx = pasVariants.length > 1
          ? Math.min(pasVariants.length - 1, Math.floor((sIdx / skillSteps.length) * pasVariants.length))
          : 0;

        entries.push({
          id: `mx-${pIdx + 1}-${sIdx + 1}`,
          label,
          short: stepHints.short || profHints.short,
          acts: stepHints.acts.length ? stepHints.acts : (skillSteps.length === 1 ? profHints.acts : []),
          explicitMin: stepHints.explicitMin,
          explicitMax: stepHints.explicitMax,
          isCampaign: stepHints.isCampaignLabel || profHints.isCampaignLabel,
          isAlt: stepHints.isAltLabel || profHints.isAltLabel,
          eqVariant: eqVariants[eqIdx] || defaultEq,
          pasVariant: pasVariants[pasIdx] || defaultPas,
          skillStep: step
        });
      });
    } else {
      const activeStepIdx = Number.isInteger(prof.skills && prof.skills.active) ? prof.skills.active : 0;
      const chosenStep = skillSteps[activeStepIdx] || skillSteps[0] || null;
      entries.push({
        id: `mx-${pIdx + 1}`,
        label: profName,
        short: profHints.short,
        acts: profHints.acts,
        explicitMin: profHints.explicitMin,
        explicitMax: profHints.explicitMax,
        isCampaign: profHints.isCampaignLabel,
        isAlt: profHints.isAltLabel,
        eqVariant: defaultEq,
        pasVariant: defaultPas,
        skillStep: chosenStep
      });
    }
  });

  // Assign stage ('campaign' | 'endgame' | 'alt') and sequential minLevel / maxLevel
  const campaignEntries = entries.filter((e) => !e.isAlt && e.isCampaign);
  const endgameEntries = entries.filter((e) => !e.isAlt && !e.isCampaign);

  const campaignSpan = CAMPAIGN_END_LEVEL / Math.max(1, campaignEntries.length);
  const endgameStart = campaignEntries.length ? CAMPAIGN_END_LEVEL : 0;
  const endgameSpan = (100 - endgameStart) / Math.max(1, endgameEntries.length);

  let prevLevel = 0;
  let campIdx = 0;
  let endIdx = 0;

  const phases = entries.map((e) => {
    const stage = e.isAlt ? 'alt' : (e.isCampaign ? 'campaign' : 'endgame');
    let minLevel = 1;
    let maxLevel = 100;

    if (stage !== 'alt') {
      if (stage === 'campaign') {
        campIdx++;
        const fallbackTarget = Math.round(campIdx * campaignSpan);
        minLevel = e.explicitMin !== null ? Math.max(prevLevel + 1, e.explicitMin) : Math.min(CAMPAIGN_END_LEVEL, prevLevel + 1);
        maxLevel = e.explicitMax !== null ? Math.min(CAMPAIGN_END_LEVEL, e.explicitMax) : Math.min(CAMPAIGN_END_LEVEL, Math.max(minLevel, fallbackTarget));
        if (campIdx === campaignEntries.length && e.explicitMax === null) {
          maxLevel = CAMPAIGN_END_LEVEL;
        }
        prevLevel = maxLevel;
      } else {
        endIdx++;
        const target = Math.round(endgameStart + endIdx * endgameSpan);
        minLevel = Math.min(100, prevLevel + 1);
        maxLevel = Math.min(100, Math.max(minLevel, target));
        prevLevel = maxLevel;
      }
    }

    const { gear, weaponClasses, uniques } = mapMaxrollEquipment(e.eqVariant, itemsById, db);
    const passiveHashes = replayPassiveHistory(e.pasVariant);
    const passiveNodes = mapPassiveHashes(passiveHashes);
    const skills = mapMaxrollSkillStep(e.skillStep, db);
    const statPriorities = extractStatPrioritiesFromVariant(e.eqVariant, itemsById);

    return {
      id: e.id,
      label: e.label,
      short: e.short,
      stage,
      acts: e.acts,
      minLevel,
      maxLevel,
      weaponClasses: weaponClasses.length ? weaponClasses : ['Bows'],
      avoidBases: [],
      armourClasses: ['Body Armours', 'Boots', 'Gloves', 'Helmets'],
      jewelleryClasses: ['Rings', 'Amulets', 'Belts'],
      uniques,
      gear,
      skills,
      statPriorities,
      passiveTargets: [],
      passiveNodes
    };
  });

  // Ensure the last sequential phase reaches 100
  const lastSeq = [...phases].reverse().find((p) => p.stage !== 'alt');
  if (lastSeq) lastSeq.maxLevel = 100;

  const rawName = String(envelope.name || meta.title || 'Maxroll PoE 2 Build')
    .replace(/\s*\|\s*Maxroll\.gg.*$/i, '')
    .replace(/\s*Build Guide for Path of Exile 2.*$/i, '')
    .trim();

  return {
    id: slugify(rawName),
    name: rawName,
    author: (envelope.user && envelope.user.username) || (data && data.author && data.author.contentCreator) || '',
    class: className,
    ascendancy,
    ascendancyId: ascId,
    sourceUrl: meta.sourceUrl || '',
    treeMode: 'per-phase',
    source: 'maxroll',
    phases
  };
}

/**
 * Compacts Maxroll's `data.min.json` + uniques profile into a small lookup index
 * (`items`, `uniques`, `characters`, `ascendancies`) and caches it on disk/memory.
 */
async function loadMaxrollGameDb({ cacheDir = null, fetchFn = fetch } = {}) {
  if (cachedDb && (Date.now() - cachedDbAt) < DB_CACHE_TTL_MS) {
    return cachedDb;
  }

  const cacheFile = cacheDir ? path.join(cacheDir, 'maxroll-poe2-db.json') : null;
  if (cacheFile) {
    try {
      if (fs.existsSync(cacheFile)) {
        const stat = fs.statSync(cacheFile);
        if ((Date.now() - stat.mtimeMs) < DB_CACHE_TTL_MS) {
          const loaded = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
          if (loaded && loaded.items && loaded.uniques) {
            cachedDb = loaded;
            cachedDbAt = Date.now();
            return cachedDb;
          }
        }
      }
    } catch (_) {}
  }

  const db = { items: {}, uniques: {}, characters: {}, ascendancies: {} };

  const [dataRes, uniqRes] = await Promise.allSettled([
    fetchFn('https://assets-ng.maxroll.gg/poe2planner/game/data.min.json', { headers: { 'User-Agent': MAXROLL_UA } }),
    fetchFn(`https://planners.maxroll.gg/profiles/load/poe2/${MAXROLL_UNIQUES_PROFILE_ID}`, { headers: { 'User-Agent': MAXROLL_UA } })
  ]);

  if (dataRes.status === 'fulfilled' && dataRes.value && dataRes.value.ok) {
    try {
      const raw = await dataRes.value.json();
      for (const [k, it] of Object.entries(raw.items || {})) {
        if (!it || !it.name) continue;
        db.items[k] = {
          name: it.name,
          itemClass: it.item_class || '',
          icon: (it.visual_identity && it.visual_identity.dds_file) || ''
        };
      }
      for (const [ck, cv] of Object.entries(raw.characters || {})) {
        if (cv && cv.name) db.characters[ck] = cv.name;
        for (const [ak, av] of Object.entries((cv && cv.ascendancies) || {})) {
          if (av && av.name && !av.name.startsWith('[DNT')) {
            db.ascendancies[ak] = av.name;
          }
        }
      }
    } catch (_) {}
  }

  if (uniqRes.status === 'fulfilled' && uniqRes.value && uniqRes.value.ok) {
    try {
      const uEnvelope = await uniqRes.value.json();
      const uData = typeof uEnvelope.data === 'string' ? JSON.parse(uEnvelope.data) : uEnvelope.data;
      for (const [uk, uv] of Object.entries(uData || {})) {
        if (!uv || !uv.name) continue;
        db.uniques[uk] = {
          name: uv.name,
          icon: uv.icon || '',
          base: (Array.isArray(uv.variants) && uv.variants[0] && uv.variants[0].base) || ''
        };
      }
    } catch (_) {}
  }

  if (Object.keys(db.items).length > 0) {
    cachedDb = db;
    cachedDbAt = Date.now();
    if (cacheFile) {
      try {
        fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
        fs.writeFileSync(cacheFile, JSON.stringify(db), 'utf8');
      } catch (_) {}
    }
  }

  return db;
}

/**
 * Fetches a Maxroll PoE 2 build from either a build guide URL or a planner/PoB URL.
 */
async function fetchMaxrollBuild(url, { cacheDir = null, fetchFn = fetch, profileIdOverride = null } = {}) {
  const target = String(url || '').trim();
  let profileId = profileIdOverride || extractMaxrollPlannerIdFromUrl(target);
  let pageTitle = '';

  if (!profileId && MAXROLL_GUIDE_URL_RX.test(target)) {
    const pageRes = await fetchFn(target, { headers: { 'User-Agent': MAXROLL_UA } });
    if (!pageRes.ok) {
      throw new Error(`Não foi possível abrir o guia do Maxroll (HTTP ${pageRes.status})`);
    }
    const html = await pageRes.text();
    const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
    if (titleMatch) pageTitle = titleMatch[1].trim();
    profileId = extractMaxrollProfileIdFromHtml(html);
  }

  if (!profileId) {
    throw new Error('Não foi encontrado um planner do PoE 2 incorporado nesta página do Maxroll');
  }

  const [profileRes, db] = await Promise.all([
    fetchFn(`https://planners.maxroll.gg/profiles/load/poe2/${profileId}`, { headers: { 'User-Agent': MAXROLL_UA } }),
    loadMaxrollGameDb({ cacheDir, fetchFn })
  ]);

  if (!profileRes.ok) {
    throw new Error(`Não foi possível carregar o perfil Maxroll (${profileId}, HTTP ${profileRes.status})`);
  }

  const profileJson = await profileRes.json();
  return parseMaxrollProfile(profileJson, db, { sourceUrl: target, title: pageTitle });
}

module.exports = {
  isMaxrollUrl,
  isMaxrollProfile,
  extractMaxrollPlannerIdFromUrl,
  extractMaxrollProfileIdFromHtml,
  replayPassiveHistory,
  parseMaxrollProfile,
  loadMaxrollGameDb,
  fetchMaxrollBuild
};

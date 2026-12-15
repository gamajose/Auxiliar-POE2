'use strict';

const {
  STAT_DEFINITIONS,
  normalizeItemClass,
  normalizeRarity,
  normalizeGemName,
  normalizeText,
  getSlotBucket
} = require('./ptbr-dict');

/**
 * Checks whether clipboard text looks like a Path of Exile 2 item or gem tooltip.
 */
function isPoeClipboardText(text) {
  if (!text || typeof text !== 'string') return false;
  if (!text.includes('--------')) return false;
  return /^(?:Item Class|Classe do Item|Rarity|Raridade)\s*:/im.test(text);
}

/**
 * Parses a raw PoE 2 Ctrl+C item/gem block (PT-BR or EN).
 */
function parsePoeItem(rawText) {
  if (!isPoeClipboardText(rawText)) return null;

  const sections = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n--------\n/)
    .map((s) => s.split('\n').map((l) => l.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0);

  if (!sections.length) return null;

  const header = sections[0];
  let itemClassRaw = '';
  let rarityRaw = '';
  const nameLines = [];

  for (const line of header) {
    const classMatch = line.match(/^(?:Item Class|Classe do Item)\s*:\s*(.+)$/i);
    if (classMatch) {
      itemClassRaw = classMatch[1].trim();
      continue;
    }
    const rarityMatch = line.match(/^(?:Rarity|Raridade)\s*:\s*(.+)$/i);
    if (rarityMatch) {
      rarityRaw = rarityMatch[1].trim();
      continue;
    }
    nameLines.push(line);
  }

  const itemClass = normalizeItemClass(itemClassRaw);
  const rarity = normalizeRarity(rarityRaw);
  const name = nameLines[0] || '';
  const baseType = nameLines.length > 1 ? nameLines[nameLines.length - 1] : name;

  let itemLevel = null;
  let gemLevel = null;
  const modLines = [];

  for (let i = 1; i < sections.length; i++) {
    const sec = sections[i];
    for (const line of sec) {
      const ilvlMatch = line.match(/^(?:Item Level|N[íi]vel do Item)\s*:\s*(\d+)/i);
      if (ilvlMatch) {
        itemLevel = parseInt(ilvlMatch[1], 10);
        continue;
      }
      const glvlMatch = line.match(/^(?:Level|N[íi]vel)\s*:\s*(\d+)/i);
      if (glvlMatch && (rarity === 'Gem' || itemClass.includes('Gem'))) {
        gemLevel = parseInt(glvlMatch[1], 10);
        continue;
      }
      // Skip metadata lines
      if (/^(?:Requirements|Requisitos|Sockets|Engastes|Corrupted|Corrompido|Quality|Qualidade|Stack Size|Tamanho da Pilha|Cost|Custo|Cast Time|Tempo de Conjura)/i.test(line)) {
        continue;
      }
      modLines.push(line);
    }
  }

  const bucket = rarity === 'Gem' ? 'gem' : getSlotBucket(itemClass);

  return {
    raw: rawText,
    itemClass,
    itemClassRaw,
    rarity,
    name,
    baseType,
    itemLevel,
    gemLevel,
    bucket,
    modLines
  };
}

function getPhaseForLevel(build, level) {
  if (!build || !Array.isArray(build.phases) || !build.phases.length) return null;
  const lv = Number(level) || 1;
  const found = build.phases.find((p) => lv >= p.minLevel && lv <= p.maxLevel);
  return found || build.phases[build.phases.length - 1];
}

function evaluateGem(parsed, build, activePhase) {
  const normGem = normalizeGemName(parsed.name);
  const allPhases = build.phases || [];

  const checkPhase = (phase) => {
    for (const skill of phase.skills || []) {
      const normSkill = normalizeGemName(skill.name);
      if (normGem === normSkill || normGem.includes(normSkill) || normSkill.includes(normGem)) {
        return {
          kind: 'skill',
          skillName: skill.name,
          role: skill.role || 'skill',
          phase
        };
      }
      for (const sup of skill.supports || []) {
        const normSup = normalizeGemName(sup);
        const supBase = normSup.replace(/\s+(i|ii|iii)$/i, '');
        const gemBase = normGem.replace(/\s+(i|ii|iii)$/i, '');
        if (normGem === normSup || gemBase === supBase) {
          return {
            kind: 'support',
            skillName: skill.name,
            supportName: sup,
            phase
          };
        }
      }
    }
    return null;
  };

  // First check active phase
  const currentMatch = activePhase ? checkPhase(activePhase) : null;
  if (currentMatch) {
    return {
      verdict: 'MATCH',
      score: 100,
      kind: currentMatch.kind,
      name: parsed.name,
      slot: parsed.itemClass || 'Gem',
      badge: currentMatch.kind === 'skill' ? 'SKILL ATIVA' : `SUP -> ${currentMatch.skillName}`,
      matchedTags: [activePhase.short, currentMatch.kind === 'skill' ? currentMatch.role.toUpperCase() : currentMatch.skillName],
      missingTags: [],
      item: parsed
    };
  }

  // Check any future/other phase
  for (const phase of allPhases) {
    if (activePhase && phase.id === activePhase.id) continue;
    const otherMatch = checkPhase(phase);
    if (otherMatch) {
      return {
        verdict: 'FUTURE',
        score: 85,
        kind: otherMatch.kind,
        name: parsed.name,
        slot: parsed.itemClass || 'Gem',
        badge: `GUARDAR (${phase.label})`,
        matchedTags: [phase.short, otherMatch.skillName],
        missingTags: [],
        item: parsed
      };
    }
  }

  return {
    verdict: 'SKIP',
    score: 0,
    kind: 'gem',
    name: parsed.name,
    slot: parsed.itemClass || 'Gem',
    badge: 'FORA DA BUILD',
    matchedTags: [],
    missingTags: [],
    item: parsed
  };
}

function resolveSlotId(itemClass, bucket) {
  const cls = normalizeText(itemClass);
  if (bucket === 'weapon') return 'weapon';
  if (cls.includes('helmet') || cls.includes('elmo') || cls.includes('capuz')) return 'helmet';
  if (cls.includes('body armour') || cls.includes('peitoral') || cls.includes('armadura')) return 'body';
  if (cls.includes('glove') || cls.includes('luva')) return 'gloves';
  if (cls.includes('boot') || cls.includes('bota')) return 'boots';
  if (cls.includes('amulet') || cls.includes('amuleto')) return 'amulet';
  if (cls.includes('ring') || cls.includes('anel') || cls.includes('aneis')) return 'ring';
  if (cls.includes('belt') || cls.includes('cinto')) return 'belt';
  if (cls.includes('flask') || cls.includes('frasco') || cls.includes('charm') || cls.includes('amuleto de cinto')) return 'flask';
  if (cls.includes('quiver') || cls.includes('aljava') || cls.includes('shield') || cls.includes('escudo') || cls.includes('focus') || cls.includes('foco')) return 'offhand';
  return bucket || 'other';
}

function getSlotPriorities(phase, slotId) {
  const sp = (phase && phase.statPriorities) || {};
  const weapon = sp.weapon || ['phys_dmg', 'attack_speed', 'poison', 'chaos_dmg', 'skill_level'];
  const armour = sp.armour || ['life', 'evasion', 'res_ele', 'move_speed', 'res_chaos'];
  const jewellery = sp.jewellery || ['phys_dmg', 'life', 'res_ele', 'attack_speed', 'mana'];

  const pick = (preferred, fallbackPool) => {
    const out = [];
    for (const id of preferred) {
      if (!out.includes(id)) out.push(id);
    }
    for (const id of fallbackPool || []) {
      if (out.length >= 5) break;
      if (!out.includes(id)) out.push(id);
    }
    return out.slice(0, 5);
  };

  switch (slotId) {
    case 'weapon':
      return weapon.slice(0, 5);
    case 'boots':
      return pick(['move_speed', 'life', 'res_ele', 'evasion', 'res_chaos'], armour);
    case 'body':
      return pick(['life', 'evasion', 'res_ele', 'spirit', 'res_chaos'], armour.filter((x) => x !== 'move_speed'));
    case 'helmet':
      return pick(['life', 'evasion', 'res_ele', 'dex', 'res_chaos'], armour.filter((x) => x !== 'move_speed'));
    case 'gloves':
      return pick(['attack_speed', 'phys_dmg', 'life', 'evasion', 'res_ele'], armour.filter((x) => x !== 'move_speed'));
    case 'amulet':
      return pick(['skill_level', 'life', 'res_ele', 'spirit', 'dex'], jewellery);
    case 'ring':
    case 'ring1':
    case 'ring2':
      return pick(['phys_dmg', 'life', 'res_ele', 'res_chaos', 'mana'], jewellery);
    case 'belt':
      return pick(['life', 'res_ele', 'res_chaos', 'flask'], jewellery);
    case 'flask':
      return ['flask', 'life', 'mana'];
    case 'offhand':
      return pick(['phys_dmg', 'attack_speed', 'life', 'dex', 'res_ele'], weapon);
    default:
      return armour.slice(0, 5);
  }
}

function evaluateGear(parsed, build, activePhase) {
  const phase = activePhase || (build.phases && build.phases[0]);
  const slotId = resolveSlotId(parsed.itemClass, parsed.bucket);
  if (!phase) {
    return {
      verdict: 'SKIP',
      score: 0,
      kind: 'gear',
      slotId,
      name: parsed.name,
      baseType: parsed.baseType,
      rarity: parsed.rarity,
      itemLevel: parsed.itemLevel,
      slot: parsed.itemClass,
      badge: 'SEM BUILD',
      matchedTags: [],
      missingTags: [],
      statChecks: [],
      item: parsed
    };
  }

  const priorities = getSlotPriorities(phase, slotId);
  const fullModText = parsed.modLines.join('\n');
  const buildChecks = () => priorities.map((statId, idx) => {
    const def = STAT_DEFINITIONS.find((s) => s.id === statId);
    if (!def) return null;
    const hit = def.patterns.some((rx) => rx.test(fullModText));
    return { id: statId, tag: def.tag, hit, essential: idx === 0 };
  }).filter(Boolean);

  // 1. Check avoidBases (e.g. Moon Dagger)
  const normBase = normalizeText(parsed.baseType);
  const normName = normalizeText(parsed.name);
  for (const avoid of phase.avoidBases || []) {
    const normAvoid = normalizeText(avoid);
    if (normBase.includes(normAvoid) || normName.includes(normAvoid)) {
      return {
        verdict: 'SKIP',
        score: 5,
        kind: 'gear',
        slotId,
        name: parsed.name,
        baseType: parsed.baseType,
        rarity: parsed.rarity,
        itemLevel: parsed.itemLevel,
        slot: parsed.itemClass,
        badge: 'BASE EVITADA',
        matchedTags: [],
        missingTags: [`✕ ${avoid}`],
        statChecks: buildChecks(),
        item: parsed
      };
    }
  }

  // 2. Check Build Uniques
  if (parsed.rarity === 'Unique') {
    const allUniques = new Set([
      ...(phase.uniques || []),
      ...((build.phases || []).flatMap((p) => p.uniques || []))
    ]);
    for (const uniq of allUniques) {
      if (normName.includes(normalizeText(uniq))) {
        return {
          verdict: 'MATCH',
          score: 100,
          kind: 'unique',
          slotId,
          name: parsed.name,
          baseType: parsed.baseType,
          rarity: parsed.rarity,
          itemLevel: parsed.itemLevel,
          slot: parsed.itemClass,
          badge: 'UNIQUE DA BUILD',
          matchedTags: ['BIS', parsed.itemClass],
          missingTags: [],
          statChecks: buildChecks(),
          item: parsed
        };
      }
    }
  }

  // 3. Check Weapon Class Compatibility
  if (parsed.bucket === 'weapon') {
    const allowed = (phase.weaponClasses || []).map(normalizeText);
    if (allowed.length && !allowed.includes(normalizeText(parsed.itemClass))) {
      return {
        verdict: 'SKIP',
        score: 10,
        kind: 'weapon',
        slotId,
        name: parsed.name,
        baseType: parsed.baseType,
        rarity: parsed.rarity,
        itemLevel: parsed.itemLevel,
        slot: parsed.itemClass,
        badge: 'CLASSE ERRADA',
        matchedTags: [],
        missingTags: phase.weaponClasses,
        statChecks: buildChecks(),
        item: parsed
      };
    }
  }

  // 4. Score Mods against Slot-Specific Stat Priorities
  const statChecks = buildChecks();
  const matchedTags = [];
  const missingTags = [];
  let earnedWeight = 0;
  let maxWeight = 0;

  // Top priorities have higher weight (first = most important, e.g. Move Speed on Boots)
  statChecks.forEach((chk, idx) => {
    const weight = Math.max(1, statChecks.length - idx);
    maxWeight += weight;
    if (chk.hit) {
      earnedWeight += weight;
      matchedTags.push(chk.tag);
    } else if (missingTags.length < 3) {
      missingTags.push(chk.tag);
    }
  });

  // Normalize score so having 3 of top 5 priority mods is already a strong match (>= 70%)
  const rawRatio = maxWeight > 0 ? earnedWeight / maxWeight : 0;
  let score = Math.min(100, Math.round(rawRatio * 125));

  // Normal/crafting base matching right weapon class gets a helpful leveling bump
  if (parsed.rarity === 'Normal' && parsed.bucket === 'weapon') {
    score = Math.max(score, 50);
    matchedTags.unshift('BASE CRAFT');
  }

  let verdict = 'SKIP';
  let badge = 'TROCAR';
  if (score >= 70) {
    verdict = 'MATCH';
    badge = 'IDEAL';
  } else if (score >= 45) {
    verdict = 'OK';
    badge = 'SERVE';
  }

  return {
    verdict,
    score,
    kind: parsed.bucket,
    slotId,
    name: parsed.name,
    baseType: parsed.baseType,
    rarity: parsed.rarity,
    itemLevel: parsed.itemLevel,
    slot: parsed.itemClass,
    badge,
    matchedTags: matchedTags.slice(0, 5),
    missingTags: missingTags.slice(0, 3),
    statChecks,
    item: parsed
  };
}

function evaluateClipboardItem(rawText, build, currentLevel) {
  const parsed = parsePoeItem(rawText);
  if (!parsed) return null;

  const activePhase = getPhaseForLevel(build, currentLevel);
  if (parsed.bucket === 'gem') {
    return evaluateGem(parsed, build, activePhase);
  }
  return evaluateGear(parsed, build, activePhase);
}

module.exports = {
  isPoeClipboardText,
  parsePoeItem,
  getPhaseForLevel,
  resolveSlotId,
  getSlotPriorities,
  evaluateClipboardItem
};

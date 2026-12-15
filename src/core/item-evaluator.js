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

function evaluateGear(parsed, build, activePhase) {
  const phase = activePhase || (build.phases && build.phases[0]);
  if (!phase) {
    return {
      verdict: 'SKIP',
      score: 0,
      kind: 'gear',
      name: parsed.name,
      slot: parsed.itemClass,
      badge: 'SEM BUILD',
      matchedTags: [],
      missingTags: [],
      item: parsed
    };
  }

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
        name: parsed.name,
        slot: parsed.itemClass,
        badge: 'BASE EVITADA',
        matchedTags: [],
        missingTags: [`✕ ${avoid}`],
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
          name: parsed.name,
          slot: parsed.itemClass,
          badge: 'UNIQUE DA BUILD',
          matchedTags: ['★ BIS', parsed.itemClass],
          missingTags: [],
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
        name: parsed.name,
        slot: parsed.itemClass,
        badge: 'CLASSE ERRADA',
        matchedTags: [],
        missingTags: phase.weaponClasses,
        item: parsed
      };
    }
  }

  // 4. Score Mods against Phase Stat Priorities
  const bucketKey = parsed.bucket === 'weapon' ? 'weapon' : parsed.bucket === 'armour' ? 'armour' : 'jewellery';
  const priorities = (phase.statPriorities && phase.statPriorities[bucketKey]) || ['life', 'res_ele'];

  const fullModText = parsed.modLines.join('\n');
  const matchedTags = [];
  const missingTags = [];
  let earnedWeight = 0;
  let maxWeight = 0;

  // Top priorities have higher weight (first = most important)
  priorities.forEach((statId, idx) => {
    const def = STAT_DEFINITIONS.find((s) => s.id === statId);
    if (!def) return;
    const weight = Math.max(1, priorities.length - idx);
    maxWeight += weight;

    const hit = def.patterns.some((rx) => rx.test(fullModText));
    if (hit) {
      earnedWeight += weight;
      matchedTags.push(def.tag);
    } else if (missingTags.length < 3) {
      missingTags.push(def.tag);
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
  let badge = 'DESCARTAR';
  if (score >= 70) {
    verdict = 'MATCH';
    badge = 'DA BUILD';
  } else if (score >= 45) {
    verdict = 'OK';
    badge = 'PARCIAL';
  }

  return {
    verdict,
    score,
    kind: parsed.bucket,
    name: parsed.name,
    slot: parsed.itemClass,
    badge,
    matchedTags: matchedTags.slice(0, 5),
    missingTags: missingTags.slice(0, 3),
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
  evaluateClipboardItem
};

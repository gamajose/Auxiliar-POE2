'use strict';

const fs = require('fs');
const path = require('path');
const { findPoe2DocsDir } = require('./filter-generator');
const {
  resolveAscendancyId,
  resolveAscendancyName,
  resolveGemMetadataId,
  resolveGemDisplayName,
  resolvePassiveInfo
} = require('./poe2-game-data');

const OUTPUT_BUILD_FILENAME = 'POE2_BuildHud.build';

const STAT_HINT_LABELS = {
  phys_dmg: 'Dano Físico',
  chaos_dmg: 'Dano de Caos',
  attack_speed: 'Velocidade de Ataque',
  poison: 'Veneno / Magnitude de Afecções',
  skill_level: '+Nível de Gemas de Skill',
  life: 'Vida Máxima',
  evasion: 'Evasão',
  es: 'Escudo de Energia',
  res_ele: 'Resistências Elementais',
  res_chaos: 'Resistência a Caos',
  move_speed: 'Velocidade de Movimento',
  dex: 'Destreza',
  spirit: 'Espírito',
  mana: 'Mana / Regeneração de Mana',
  flask: 'Cargas / Recuperação de Frasco',
  crit: 'Crítico'
};

const VALID_INVENTORY_IDS = new Set([
  'Weapon1',
  'Weapon2',
  'Helm1',
  'BodyArmour1',
  'Gloves1',
  'Boots1',
  'Amulet1',
  'Belt1',
  'Ring1',
  'Ring2',
  'Charm1',
  'Flask1'
]);

function findBuildPlannerDir(docsDir) {
  const base = docsDir || findPoe2DocsDir();
  if (!base) return null;
  return path.join(base, 'BuildPlanner');
}

function listBuildPlannerFiles(docsDir) {
  const plannerDir = findBuildPlannerDir(docsDir);
  if (!plannerDir || !fs.existsSync(plannerDir)) return [];
  try {
    return fs
      .readdirSync(plannerDir)
      .filter((f) => f.toLowerCase().endsWith('.build'))
      .map((name) => {
        const full = path.join(plannerDir, name);
        const stat = fs.statSync(full);
        return { name, path: full, size: stat.size, mtimeMs: stat.mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
  } catch (_) {
    return [];
  }
}

function clampLevel(lv, fallback) {
  const n = Number(lv);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function sanitizeBuildPassive(entry) {
  if (typeof entry === 'string') {
    const id = entry.trim();
    return id ? { id } : null;
  }
  if (!entry || typeof entry !== 'object' || !entry.id) return null;
  const out = { id: String(entry.id).trim() };
  if (Array.isArray(entry.level_interval) && entry.level_interval.length === 2) {
    const lo = clampLevel(entry.level_interval[0], 0);
    const hi = clampLevel(entry.level_interval[1], 100);
    out.level_interval = [Math.min(lo, hi), Math.max(lo, hi)];
  }
  if (Number.isInteger(entry.weapon_set) && entry.weapon_set >= 0) {
    out.weapon_set = entry.weapon_set;
  }
  if (entry.unique_name) {
    out.unique_name = String(entry.unique_name);
  }
  if (entry.additional_text) {
    out.additional_text = String(entry.additional_text);
  }
  return out;
}

function formatStatsLine(statIds) {
  return (statIds || []).map((id) => STAT_HINT_LABELS[id] || id).join(', ');
}

/**
 * Generates an official Path of Exile 2 (0.5) Build Planner `.build` JSON object.
 * Strictly conforms to GGG's Build schema (additionalProperties: false).
 */
function buildPlannerPayload(build) {
  if (!build || !build.name) {
    throw new Error('Build inválida para o Build Planner');
  }

  const allPhases = Array.isArray(build.phases) ? build.phases : [];
  // Side setups ("alt" variants of a guide) are not part of the leveling path.
  const phases = allPhases.filter((p) => p.stage !== 'alt');
  const perPhaseTree = build.treeMode === 'per-phase';
  const ascId = resolveAscendancyId(build.ascendancyId || build.ascendancy);

  // 1. Passives (preserve exact imported official passives if present, otherwise compile from phases)
  const passives = [];
  const seenPassives = new Set();

  if (Array.isArray(build.rawBuildPassives) && build.rawBuildPassives.length) {
    for (const raw of build.rawBuildPassives) {
      const clean = sanitizeBuildPassive(raw);
      if (clean && !seenPassives.has(clean.id)) {
        seenPassives.add(clean.id);
        passives.push(clean);
      }
    }
  } else if (perPhaseTree) {
    // Each phase holds its full tree: a node spans from the first to the last phase that has it.
    const spans = new Map();
    for (const phase of phases) {
      for (const node of phase.passiveNodes || []) {
        const id = typeof node === 'string' ? node.trim() : String(node && node.id || '').trim();
        if (!id) continue;
        const span = spans.get(id);
        if (span) {
          span.hi = clampLevel(phase.maxLevel, 100);
        } else {
          spans.set(id, { node, phase, lo: clampLevel(phase.minLevel, 1), hi: clampLevel(phase.maxLevel, 100) });
        }
      }
    }
    for (const [id, { node, phase, lo, hi }] of spans) {
      const entry = { id, level_interval: [lo, hi >= 100 ? 100 : hi] };
      if (node && typeof node === 'object' && (node.notable || node.keystone || node.ascendancy)) {
        const tag = node.ascendancy ? `<gold>{[ASC · ${phase.short}]}` : `<green>{[${phase.short}]}`;
        entry.additional_text = `${tag} <bold>{${node.name || id}}`;
      }
      passives.push(entry);
    }
  } else {
    for (const phase of phases) {
      const minLv = clampLevel(phase.minLevel, 1);
      for (const node of phase.passiveNodes || []) {
        const id = typeof node === 'string' ? node.trim() : String(node && node.id || '').trim();
        if (!id || seenPassives.has(id)) continue;
        seenPassives.add(id);

        const entry = {
          id,
          level_interval: [minLv, 100]
        };

        if (node && typeof node === 'object' && (node.notable || node.ascendancy)) {
          const tag = node.ascendancy ? `<gold>{[ASC · ${phase.short}]}` : `<green>{[${phase.short} · ${phase.label}]}`;
          const detail = node.stats ? `\n${node.stats}` : '';
          entry.additional_text = `${tag} <bold>{${node.name || id}}${detail}`;
        }
        passives.push(entry);
      }
    }
  }

  // 2. Skills (active gems + linked supports using official Metadata/Items/Gem(s)/... IDs)
  const skills = [];
  const seenSkillPhase = new Set();

  if (Array.isArray(build.rawBuildSkills) && build.rawBuildSkills.length) {
    for (const sk of build.rawBuildSkills) {
      if (typeof sk === 'string' && /^Metadata\/Items\/Gem(s)?\/.+$/.test(sk)) {
        skills.push(sk);
      } else if (sk && typeof sk === 'object' && /^Metadata\/Items\/Gem(s)?\/.+$/.test(sk.id || '')) {
        const clean = { id: sk.id };
        if (Array.isArray(sk.level_interval) && sk.level_interval.length === 2) {
          clean.level_interval = [clampLevel(sk.level_interval[0], 1), clampLevel(sk.level_interval[1], 100)];
        }
        if (sk.additional_text) clean.additional_text = String(sk.additional_text);
        if (Array.isArray(sk.support_skills) && sk.support_skills.length) {
          const sups = sk.support_skills
            .map((s) => {
              if (typeof s === 'string' && /^Metadata\/Items\/Gem(s)?\/.+$/.test(s)) return s;
              if (s && typeof s === 'object' && /^Metadata\/Items\/Gem(s)?\/.+$/.test(s.id || '')) {
                const cs = { id: s.id };
                if (Array.isArray(s.level_interval) && s.level_interval.length === 2) {
                  cs.level_interval = [clampLevel(s.level_interval[0], 1), clampLevel(s.level_interval[1], 100)];
                }
                if (s.additional_text) cs.additional_text = String(s.additional_text);
                return cs;
              }
              return null;
            })
            .filter(Boolean);
          if (sups.length) clean.support_skills = sups;
        }
        skills.push(clean);
      }
    }
  } else {
    // Same gem with the same supports in consecutive phases becomes one entry with a wider level range.
    const openBySetup = new Map();
    for (const phase of phases) {
      const lo = clampLevel(phase.minLevel, 1);
      const hi = clampLevel(phase.maxLevel, 100);
      const seenThisPhase = new Set();
      for (const sk of phase.skills || []) {
        const metaId = resolveGemMetadataId(sk.name, 'active');
        if (!metaId) continue;
        const key = `${metaId}@${lo}-${hi}`;
        if (seenSkillPhase.has(key)) continue;
        seenSkillPhase.add(key);

        const supports = Array.from(new Set((sk.supports || [])
          .map((supName) => resolveGemMetadataId(supName, 'support'))
          .filter(Boolean)));

        const setupKey = `${metaId}|${supports.join(',')}`;
        seenThisPhase.add(setupKey);
        const open = openBySetup.get(setupKey);
        if (open && open.level_interval[1] === lo - 1) {
          open.level_interval[1] = hi;
          continue;
        }

        const skillEntry = {
          id: metaId,
          level_interval: [lo, hi],
          additional_text: `<green>{[${phase.short}]} ${(sk.role || 'skill').toUpperCase()} — ${sk.name}`
        };
        if (supports.length) {
          skillEntry.support_skills = supports;
        }
        skills.push(skillEntry);
        openBySetup.set(setupKey, skillEntry);
      }
      for (const k of [...openBySetup.keys()]) {
        if (!seenThisPhase.has(k)) openBySetup.delete(k);
      }
    }
  }

  // 3. Inventory Slot Hints (gear stat priorities per phase)
  const inventorySlots = [];
  if (Array.isArray(build.rawInventorySlots) && build.rawInventorySlots.length) {
    for (const slot of build.rawInventorySlots) {
      if (slot && VALID_INVENTORY_IDS.has(slot.inventory_id)) {
        const clean = {
          inventory_id: slot.inventory_id,
          slot_x: Number.isInteger(slot.slot_x) && slot.slot_x >= 0 ? slot.slot_x : 0,
          slot_y: Number.isInteger(slot.slot_y) && slot.slot_y >= 0 ? slot.slot_y : 0
        };
        if (Array.isArray(slot.level_interval) && slot.level_interval.length === 2) {
          clean.level_interval = [clampLevel(slot.level_interval[0], 0), clampLevel(slot.level_interval[1], 100)];
        }
        if (slot.unique_name) clean.unique_name = String(slot.unique_name);
        if (slot.additional_text) clean.additional_text = String(slot.additional_text);
        inventorySlots.push(clean);
      }
    }
  } else if (phases.some((p) => p.gear && Object.keys(p.gear).length)) {
    // Guide gear per phase: the recommended item and its key mods for each slot.
    const GEAR_TO_INVENTORY = {
      weapon: 'Weapon1', offhand: 'Weapon2', helmet: 'Helm1', body: 'BodyArmour1', gloves: 'Gloves1',
      boots: 'Boots1', amulet: 'Amulet1', belt: 'Belt1', ring1: 'Ring1', ring2: 'Ring2', flask: 'Flask1'
    };
    const open = new Map();
    for (const phase of phases) {
      const lo = clampLevel(phase.minLevel, 1);
      const hi = clampLevel(phase.maxLevel, 100);
      for (const [slotId, invId] of Object.entries(GEAR_TO_INVENTORY)) {
        const item = phase.gear && phase.gear[slotId];
        if (!item || !item.name) {
          open.delete(invId);
          continue;
        }
        const prev = open.get(invId);
        if (prev && prev.key === item.name && prev.entry.level_interval[1] === lo - 1) {
          prev.entry.level_interval[1] = hi;
          continue;
        }
        const entry = { inventory_id: invId, slot_x: 0, slot_y: 0, level_interval: [lo, hi] };
        if (item.unique) entry.unique_name = item.name;
        const mods = (item.mods || []).slice(0, 4).join('\n');
        entry.additional_text = `<bold>{[${phase.short}] ${item.name}}${mods ? `\n${mods}` : ''}`;
        inventorySlots.push(entry);
        open.set(invId, { key: item.name, entry });
      }
    }
  } else {
    for (const phase of phases) {
      const lo = clampLevel(phase.minLevel, 1);
      const hi = clampLevel(phase.maxLevel, 100);
      const stats = phase.statPriorities || {};
      const weaponText = [
        `<bold>{[${phase.short}] ${(phase.weaponClasses || []).join(' / ')}}`,
        stats.weapon ? `Priorizar: ${formatStatsLine(stats.weapon)}` : '',
        phase.avoidBases && phase.avoidBases.length ? `<red>{Evitar: ${phase.avoidBases.join(', ')}}` : ''
      ].filter(Boolean).join('\n');

      inventorySlots.push({
        inventory_id: 'Weapon1',
        slot_x: 0,
        slot_y: 0,
        level_interval: [lo, hi],
        additional_text: weaponText
      });

      const armourText = `<bold>{[${phase.short}] Armadura}\nPriorizar: ${formatStatsLine(stats.armour)}`;
      for (const invId of ['Helm1', 'BodyArmour1', 'Gloves1', 'Boots1']) {
        inventorySlots.push({
          inventory_id: invId,
          slot_x: 0,
          slot_y: 0,
          level_interval: [lo, hi],
          additional_text: armourText
        });
      }

      const jewelText = `<bold>{[${phase.short}] Joias}\nPriorizar: ${formatStatsLine(stats.jewellery)}`;
      for (const invId of ['Amulet1', 'Belt1', 'Ring1', 'Ring2']) {
        inventorySlots.push({
          inventory_id: invId,
          slot_x: 0,
          slot_y: 0,
          level_interval: [lo, hi],
          additional_text: jewelText
        });
      }
    }
  }

  const phaseSummary = phases
    .map((p) => `${p.short} (${p.label}): ${(p.skills || []).map((s) => s.name).slice(0, 3).join(', ')}`)
    .join('\n');

  const payload = {
    name: `${build.name} [HUD]`,
    author: build.author || 'POE2 Build HUD',
    description: `<bold>{${build.name}}\n${phaseSummary}`,
    passives,
    skills,
    inventory_slots: inventorySlots
  };

  if (build.sourceUrl) {
    payload.link = String(build.sourceUrl);
  }
  if (ascId) {
    payload.ascendancy = ascId;
  }

  return payload;
}

/**
 * Writes the official `.build` file into `Documents/My Games/Path of Exile 2/BuildPlanner/`.
 */
function syncBuildPlanner(build, options = {}) {
  const plannerDir = options.plannerDir || findBuildPlannerDir(options.docsDir);
  if (!plannerDir) {
    throw new Error('Pasta BuildPlanner do Path of Exile 2 não encontrada.');
  }

  fs.mkdirSync(plannerDir, { recursive: true });
  const payload = buildPlannerPayload(build);
  const outputName = options.fileName || OUTPUT_BUILD_FILENAME;
  const outputPath = path.join(plannerDir, outputName);
  fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');

  return {
    ok: true,
    outputPath,
    outputName,
    plannerDir,
    buildDisplayName: payload.name,
    ascendancyId: payload.ascendancy || '',
    passivesCount: payload.passives.length,
    skillsCount: payload.skills.length,
    slotsCount: payload.inventory_slots.length
  };
}

/**
 * Checks if an object/JSON string is an official PoE 2 `.build` file.
 */
function isOfficialBuildFile(input) {
  let obj = input;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed.startsWith('{')) return false;
    try {
      obj = JSON.parse(trimmed);
    } catch (_) {
      return false;
    }
  }
  if (!obj || typeof obj !== 'object') return false;
  if (Array.isArray(obj.phases)) return false; // internal HUD schema
  return Boolean(
    typeof obj.name === 'string' &&
    obj.name.trim().length > 0 &&
    (Array.isArray(obj.passives) || Array.isArray(obj.skills) || Array.isArray(obj.inventory_slots))
  );
}

/**
 * Parses an official PoE 2 `.build` JSON file (from Mobalytics, Maxroll, PoB2, etc.)
 * into our internal HUD build schema while preserving the complete passive tree path!
 */
function parseOfficialBuildFile(input, meta = {}) {
  const raw = typeof input === 'string' ? JSON.parse(input) : input;
  if (!isOfficialBuildFile(raw)) {
    throw new Error('Arquivo .build inválido');
  }

  const name = String(raw.name).replace(/\s*\[HUD\]\s*$/i, '').trim() || 'PoE 2 Build';
  const ascId = raw.ascendancy ? String(raw.ascendancy).trim() : '';
  const ascName = resolveAscendancyName(ascId);
  const className = ascId.replace(/\d+[a-z]*$/i, '') || 'Ranger';

  const phaseDefs = [
    { id: 'p1', label: 'LV 1-21', short: 'A1-2', minLevel: 1, maxLevel: 21 },
    { id: 'p2', label: 'LV 22-44', short: 'A3-4', minLevel: 22, maxLevel: 44 },
    { id: 'p3', label: 'LV 45-64', short: 'CRUEL', minLevel: 45, maxLevel: 64 },
    { id: 'p4', label: 'LV 65+', short: 'END', minLevel: 65, maxLevel: 100 }
  ];

  const rawPassives = (Array.isArray(raw.passives) ? raw.passives : [])
    .map(sanitizeBuildPassive)
    .filter(Boolean);

  // Distribute passives across phases based on level_interval (or proportionally if no intervals)
  const hasIntervals = rawPassives.some((p) => Array.isArray(p.level_interval) && p.level_interval[0] > 1);
  const passivesByPhase = { p1: [], p2: [], p3: [], p4: [] };

  rawPassives.forEach((p, idx) => {
    const info = resolvePassiveInfo(p.id);
    const node = {
      id: p.id,
      name: info ? info.name : p.id
    };
    if (info && info.notable) node.notable = true;
    if (info && info.keystone) node.keystone = true;
    if (info && info.ascendancy) node.ascendancy = true;
    if (p.additional_text) node.stats = p.additional_text.replace(/<[^>]+>\{([^}]*)\}/g, '$1').replace(/\s+/g, ' ').trim();

    let bucket = 'p1';
    if (hasIntervals && Array.isArray(p.level_interval)) {
      const minLv = p.level_interval[0];
      if (minLv >= 65) bucket = 'p4';
      else if (minLv >= 45) bucket = 'p3';
      else if (minLv >= 22) bucket = 'p2';
      else bucket = 'p1';
    } else if (rawPassives.length > 24) {
      const ratio = idx / rawPassives.length;
      if (node.ascendancy) {
        bucket = ratio > 0.7 ? 'p4' : ratio > 0.4 ? 'p3' : 'p2';
      } else if (ratio < 0.25) bucket = 'p1';
      else if (ratio < 0.5) bucket = 'p2';
      else if (ratio < 0.75) bucket = 'p3';
      else bucket = 'p4';
    }
    passivesByPhase[bucket].push(node);
  });

  // Extract skills per phase
  const rawSkills = Array.isArray(raw.skills) ? raw.skills : [];
  const parsedSkillsForPhase = (phase) => {
    const out = [];
    for (const sk of rawSkills) {
      const id = typeof sk === 'string' ? sk : sk && sk.id;
      if (!id) continue;
      if (typeof sk === 'object' && Array.isArray(sk.level_interval) && sk.level_interval.length === 2) {
        const [lo, hi] = sk.level_interval;
        if (hi < phase.minLevel || lo > phase.maxLevel) continue;
      }
      const gemName = resolveGemDisplayName(id);
      const sups = typeof sk === 'object' && Array.isArray(sk.support_skills)
        ? sk.support_skills
            .map((s) => resolveGemDisplayName(typeof s === 'string' ? s : s && s.id))
            .filter(Boolean)
        : [];
      if (!out.some((x) => x.name.toLowerCase() === gemName.toLowerCase())) {
        out.push({
          name: gemName,
          role: out.length === 0 ? 'main' : 'skill',
          supports: sups.slice(0, 5)
        });
      }
    }
    return out;
  };

  // Extract uniques from inventory_slots
  const rawSlots = Array.isArray(raw.inventory_slots) ? raw.inventory_slots : [];
  const uniques = Array.from(
    new Set(rawSlots.map((s) => s && s.unique_name).filter(Boolean))
  );

  // Detect weapon hints from inventory_slots / description
  const combinedText = `${name} ${raw.description || ''} ${rawSlots.map((s) => s.additional_text || '').join(' ')}`;
  const weaponHints = [];
  const weaponChecks = [
    ['Daggers', /\bdagger/i],
    ['Bows', /\bbow\b/i],
    ['Crossbows', /\bcrossbow/i],
    ['Quarterstaves', /\bquarterstaff/i],
    ['Staves', /\bstaff\b|\bstaves\b/i],
    ['Wands', /\bwand/i],
    ['Sceptres', /\bsceptre/i],
    ['Spears', /\bspear/i],
    ['One Hand Maces', /\bmace/i],
    ['One Hand Swords', /\bsword/i]
  ];
  for (const [cls, rx] of weaponChecks) {
    if (rx.test(combinedText) && !weaponHints.includes(cls)) {
      weaponHints.push(cls);
    }
  }
  const weaponClasses = weaponHints.length ? weaponHints.slice(0, 2) : ['Daggers', 'Bows'];

  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'imported-build';

  return {
    id: slug,
    name,
    author: raw.author || 'Imported .build',
    class: className,
    ascendancy: ascName || ascId || '',
    ascendancyId: ascId,
    sourceUrl: raw.link || meta.sourceUrl || '',
    updatedAt: new Date().toISOString().slice(0, 10),
    rawBuildPassives: rawPassives,
    rawBuildSkills: rawSkills,
    rawInventorySlots: rawSlots,
    phases: phaseDefs.map((p) => ({
      ...p,
      weaponClasses,
      avoidBases: [],
      armourClasses: ['Body Armours', 'Boots', 'Gloves', 'Helmets'],
      jewelleryClasses: ['Rings', 'Amulets', 'Belts'],
      uniques,
      skills: parsedSkillsForPhase(p),
      statPriorities: {
        weapon: ['phys_dmg', 'attack_speed', 'skill_level', 'chaos_dmg', 'poison'],
        armour: ['life', 'res_ele', 'evasion', 'es', 'move_speed'],
        jewellery: ['life', 'res_ele', 'res_chaos', 'phys_dmg', 'mana']
      },
      passiveTargets: passivesByPhase[p.id].map((n) => n.id),
      passiveNodes: passivesByPhase[p.id]
    }))
  };
}

/**
 * Computes passive tree progress comparing allocated passives from Client.txt
 * against the active build's planned passive nodes.
 */
function computePassiveProgress(build, allocatedList = [], activePhaseId = null) {
  const allocatedIds = new Set(
    (allocatedList || [])
      .map((p) => (typeof p === 'string' ? p : p && p.id))
      .filter(Boolean)
  );

  const phases = (build && Array.isArray(build.phases)) ? build.phases : [];
  const perPhaseTree = Boolean(build && build.treeMode === 'per-phase');
  const allNodes = [];
  const phaseSummaries = [];
  let prevSeqIds = new Set();

  for (const phase of phases) {
    const nodes = (phase.passiveNodes || []).map((n) => {
      const id = typeof n === 'string' ? n : n.id;
      const info = resolvePassiveInfo(id);
      const allocated = allocatedIds.has(id);
      return {
        id,
        name: (n && n.name) || (info && info.name) || id,
        notable: Boolean((n && n.notable) || (info && info.notable)),
        keystone: Boolean((n && n.keystone) || (info && info.keystone)),
        ascendancy: Boolean((n && n.ascendancy) || (info && info.ascendancy)),
        stats: (n && n.stats) || '',
        allocated,
        phaseId: phase.id,
        phaseShort: phase.short
      };
    });

    const allocatedCount = nodes.filter((n) => n.allocated).length;
    const isKey = (n) => n.notable || n.keystone || n.ascendancy;
    // Per-phase trees repeat earlier nodes: list only the key nodes this step adds.
    const notables = perPhaseTree
      ? nodes.filter((n) => isKey(n) && !prevSeqIds.has(n.id))
      : nodes.filter(isKey);
    if (perPhaseTree && phase.stage !== 'alt') prevSeqIds = new Set(nodes.map((n) => n.id));
    phaseSummaries.push({
      id: phase.id,
      short: phase.short,
      label: phase.label,
      stage: phase.stage || null,
      total: nodes.length,
      allocated: allocatedCount,
      nodes,
      notables
    });
    allNodes.push(...nodes);
  }

  // Per-phase trees: progress is measured against the step you are on, not the sum of all steps.
  const activeSummary = perPhaseTree
    ? (phaseSummaries.find((p) => p.id === activePhaseId) || phaseSummaries.find((p) => p.stage !== 'alt') || phaseSummaries[0])
    : null;
  const targetNodes = activeSummary ? activeSummary.nodes : allNodes;

  const totalPlanned = targetNodes.length;
  const matchedAllocated = targetNodes.filter((n) => n.allocated).length;
  const nextNode = targetNodes.find((n) => !n.allocated) || null;
  const nextNotables = targetNodes.filter((n) => !n.allocated && (n.notable || n.keystone || n.ascendancy)).slice(0, 6);

  return {
    totalPlanned,
    matchedAllocated,
    rawAllocatedCount: allocatedIds.size,
    nextNode,
    nextNotables,
    phases: phaseSummaries
  };
}

module.exports = {
  OUTPUT_BUILD_FILENAME,
  findBuildPlannerDir,
  listBuildPlannerFiles,
  buildPlannerPayload,
  syncBuildPlanner,
  isOfficialBuildFile,
  parseOfficialBuildFile,
  computePassiveProgress
};

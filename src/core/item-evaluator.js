'use strict';

const {
  STAT_DEFINITIONS,
  normalizeItemClass,
  normalizeRarity,
  normalizeGemName,
  normalizeText,
  getSlotBucket
} = require('./ptbr-dict');
const {
  stripFilterBasePrefix,
  translateItemToEn,
  collectBuildGearTargets
} = require('./item-catalog');

/**
 * Checks whether clipboard text looks like a Path of Exile 2 item or gem tooltip.
 */
function isPoeClipboardText(text) {
  if (!text || typeof text !== 'string') return false;
  if (!text.includes('--------')) return false;
  return /^(?:Item Class|Classe do Item|Rarity|Raridade)\s*:/im.test(text);
}

/**
 * Parses a raw PoE 2 Ctrl+C item/gem/currency block (PT-BR or EN).
 */
function parsePoeItem(rawText) {
  if (!isPoeClipboardText(rawText)) return null;

  const isPortuguese = /^(?:Classe do Item|Raridade)\s*:/im.test(rawText);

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
  let quality = null;
  let stackSize = null;
  let sockets = null;
  let waystoneTier = null;
  let corrupted = false;
  let unidentified = false;

  // Equipment stats extracted from property section
  let physMin = 0;
  let physMax = 0;
  let eleMin = 0;
  let eleMax = 0;
  let chaosMin = 0;
  let chaosMax = 0;
  let aps = null;
  let armour = null;
  let evasion = null;
  let energyShield = null;
  let spirit = null;

  const modLines = [];
  const parsedMods = [];

  // Track which sections are property/requirement/flavor vs mod sections
  const isMetaLine = (line) => /^(?:Requirements|Requisitos|Sockets|Engastes|Corrupted|Corrompido|Unidentified|N[ãa]o Identificado|Quality|Qualidade|Stack Size|Tamanho da Pilha|Cost|Custo|Cast Time|Tempo de Conjura|Attack Speed|Velocidade de Ataque|Attacks per Second|Ataques por Segundo|Critical Hit Chance|Chance de Acerto Cr[ií]tico|Physical Damage|Dano F[ií]sico|Elemental Damage|Dano Elemental|Fire Damage|Dano de Fogo|Cold Damage|Dano de Gelo|Dano de Frio|Lightning Damage|Dano El[eé]trico|Chaos Damage|Dano de Caos|Weapon Range|Alcance da Arma|Armour|Armadura|Evasion Rating|Evas[ãa]o|Energy Shield|Escudo de Energia|Block Chance|Chance de Bloqueio|Spirit|Esp[ií]rito|Waystone Tier|Grau da Pedra|N[ií]vel da Pedra|Waystone Drop Chance|Chance de Queda de Pedra|Recovers|Recupera|Consumes|Consome|Currently has|Atualmente tem|Place into|Coloque em|Right click|Clique com o bot[ãa]o direito|Shift click|Clique com Shift|Requires|Requer|Level|N[íi]vel|Str|Dex|Int|For|Des|Note|Nota)\s*:/i.test(line);

  // Skip PoE 2 Ctrl+Alt+C advanced tooltip annotation headers like "{ Prefix Modifier "..." (Tier: 3) }"
  const isAdvancedAnnotationLine = (line) => /^\{.*\}$/.test(line) || /^[\u2014—-]\s+/.test(line);

  const parseRangeSum = (str) => {
    let min = 0;
    let max = 0;
    const matches = str.matchAll(/(\d+)\s*-\s*(\d+)/g);
    for (const m of matches) {
      min += parseInt(m[1], 10);
      max += parseInt(m[2], 10);
    }
    return { min, max };
  };

  for (let i = 1; i < sections.length; i++) {
    const sec = sections[i];
    // Skip pure Requirements section
    if (/^(?:Requirements|Requisitos)\s*:/i.test(sec[0])) continue;
    // Skip pure flavour/help text sections (e.g. "Right click...", "Place into...", or lore after corrupted/mods)
    if (sec.every((l) => /^(?:Right click|Clique com o bot|Place into|Coloque em|Shift click|Can be socketed|Pode ser encaixad|Click to|Use this|Control\+Alt|Segure Alt)/i.test(l))) {
      continue;
    }
    // Skip Unique flavour text sections at the bottom (multi-line or quoted lore with no numbers and after mods already collected)
    if (rarity === 'Unique' && modLines.length > 0 && sec.every((l) => !/\d/.test(l) && !/^(?:Corrupted|Corrompido|Unidentified|N[ãa]o Identificado)$/i.test(l) && !/\((?:implicit|impl[ií]cito|rune|runa|enchant|encantamento)\)/i.test(l))) {
      continue;
    }

    for (const line of sec) {
      if (isAdvancedAnnotationLine(line)) continue;
      if (/^(?:Corrupted|Corrompido)$/i.test(line)) {
        corrupted = true;
        continue;
      }
      if (/^(?:Unidentified|N[ãa]o Identificado)$/i.test(line)) {
        unidentified = true;
        continue;
      }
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
      const qualMatch = line.match(/^(?:Quality|Qualidade)\s*:\s*\+?(\d+)%/i);
      if (qualMatch) {
        quality = parseInt(qualMatch[1], 10);
        continue;
      }
      const stackMatch = line.match(/^(?:Stack Size|Tamanho da Pilha)\s*:\s*(\d[\d,.]*)\s*\/\s*(\d[\d,.]*)/i);
      if (stackMatch) {
        stackSize = parseInt(stackMatch[1].replace(/[.,]/g, ''), 10);
        continue;
      }
      const sockMatch = line.match(/^(?:Sockets|Engastes)\s*:\s*(.+)$/i);
      if (sockMatch) {
        const sCount = (sockMatch[1].match(/[RGBWAS]/gi) || []).length;
        sockets = sCount || null;
        continue;
      }
      const wsMatch = line.match(/^(?:Waystone Tier|Grau da Pedra(?:\s+de\s+Caminho|\s*-?\s*guia)?|N[íi]vel da Pedra(?:\s*-?\s*guia)?)\s*:\s*(\d+)/i);
      if (wsMatch) {
        waystoneTier = parseInt(wsMatch[1], 10);
        continue;
      }

      // Equipment properties (only present in early property section, always have ":")
      const physMatch = line.match(/^(?:Physical Damage|Dano F[ií]sico)\s*:\s*(.+)$/i);
      if (physMatch) {
        const r = parseRangeSum(physMatch[1]);
        physMin = r.min;
        physMax = r.max;
        continue;
      }
      const eleMatch = line.match(/^(?:Elemental Damage|Dano Elemental|Fire Damage|Dano de Fogo|Cold Damage|Dano de Gelo|Lightning Damage|Dano El[eé]trico)\s*:\s*(.+)$/i);
      if (eleMatch) {
        const r = parseRangeSum(eleMatch[1]);
        eleMin += r.min;
        eleMax += r.max;
        continue;
      }
      const chaosDmgMatch = line.match(/^(?:Chaos Damage|Dano de Caos)\s*:\s*(.+)$/i);
      if (chaosDmgMatch) {
        const r = parseRangeSum(chaosDmgMatch[1]);
        chaosMin += r.min;
        chaosMax += r.max;
        continue;
      }
      const apsMatch = line.match(/^(?:Attacks per Second|Ataques por Segundo)\s*:\s*(\d+(?:[.,]\d+)?)/i);
      if (apsMatch) {
        aps = parseFloat(apsMatch[1].replace(',', '.'));
        continue;
      }
      const arMatch = line.match(/^(?:Armour|Armadura)\s*:\s*(\d+)/i);
      if (arMatch) {
        armour = parseInt(arMatch[1], 10);
        continue;
      }
      const evMatch = line.match(/^(?:Evasion Rating|Evas[ãa]o)\s*:\s*(\d+)/i);
      if (evMatch) {
        evasion = parseInt(evMatch[1], 10);
        continue;
      }
      const esMatch = line.match(/^(?:Energy Shield|Escudo de Energia)\s*:\s*(\d+)/i);
      if (esMatch) {
        energyShield = parseInt(esMatch[1], 10);
        continue;
      }
      const spMatch = line.match(/^(?:Spirit|Esp[ií]rito)\s*:\s*(\d+)/i);
      if (spMatch) {
        spirit = parseInt(spMatch[1], 10);
        continue;
      }

      if (isMetaLine(line)) continue;

      // Strip Ctrl+Alt+C inline roll range annotations like "(20-35)" when checking mod lines
      const strippedLine = line.replace(/\(\d+(?:[.,]\d+)?\s*-\s*\d+(?:[.,]\d+)?\)/g, '').replace(/\s{2,}/g, ' ').trim();
      modLines.push(strippedLine);

      // Parse mod kind & numeric values for Trade API matching
      let kind = 'explicit';
      let cleanText = strippedLine;
      if (/\((?:implicit|impl[ií]cito)\)\s*$/i.test(cleanText)) {
        kind = 'implicit';
        cleanText = cleanText.replace(/\s*\((?:implicit|impl[ií]cito)\)\s*$/i, '').trim();
      } else if (/\((?:rune|runa)\)\s*$/i.test(cleanText)) {
        kind = 'rune';
        cleanText = cleanText.replace(/\s*\((?:rune|runa)\)\s*$/i, '').trim();
      } else if (/\((?:enchant|encantamento)\)\s*$/i.test(cleanText)) {
        kind = 'enchant';
        cleanText = cleanText.replace(/\s*\((?:enchant|encantamento)\)\s*$/i, '').trim();
      } else if (/\((?:fractured|trincado)\)\s*$/i.test(cleanText)) {
        kind = 'fractured';
        cleanText = cleanText.replace(/\s*\((?:fractured|trincado)\)\s*$/i, '').trim();
      } else if (/\((?:desecrated|profanado)\)\s*$/i.test(cleanText)) {
        kind = 'desecrated';
        cleanText = cleanText.replace(/\s*\((?:desecrated|profanado)\)\s*$/i, '').trim();
      } else if (/\((?:crafted|criado)\)\s*$/i.test(cleanText)) {
        kind = 'crafted';
        cleanText = cleanText.replace(/\s*\((?:crafted|criado)\)\s*$/i, '').trim();
      }

      const nums = [...cleanText.matchAll(/[+-]?\d+(?:[.,]\d+)?/g)]
        .map((m) => parseFloat(m[0].replace(',', '.')))
        .filter((n) => Number.isFinite(n));
      const avgValue = nums.length
        ? Math.round((nums.reduce((a, b) => a + Math.abs(b), 0) / nums.length) * 100) / 100
        : null;

      parsedMods.push({
        raw: line,
        text: cleanText,
        kind,
        values: nums,
        avgValue
      });
    }
  }

  // Extract Waystone tier from baseType/name if not in a separate line, e.g. "Pedra-guia (Nível 15)" or "Waystone (Tier 15)"
  if (!waystoneTier && itemClass === 'Waystones') {
    const tierInName = `${name} ${baseType}`.match(/\((?:Tier|Grau|N[íi]vel)\s*(\d+)\)/i);
    if (tierInName) waystoneTier = parseInt(tierInName[1], 10);
  }

  let pdps = null;
  let edps = null;
  let dps = null;
  if (aps && (physMax > 0 || eleMax > 0 || chaosMax > 0)) {
    if (physMax > 0) pdps = Math.round(((physMin + physMax) / 2) * aps * 10) / 10;
    if (eleMax > 0) edps = Math.round(((eleMin + eleMax) / 2) * aps * 10) / 10;
    const cdps = chaosMax > 0 ? ((chaosMin + chaosMax) / 2) * aps : 0;
    dps = Math.round(((pdps || 0) + (edps || 0) + cdps) * 10) / 10;
  }

  const bucket = rarity === 'Gem'
    ? 'gem'
    : rarity === 'Currency'
      ? 'currency'
      : getSlotBucket(itemClass);

  return {
    raw: rawText,
    isPortuguese,
    itemClass,
    itemClassRaw,
    rarity,
    name,
    baseType,
    itemLevel,
    gemLevel,
    quality,
    stackSize,
    sockets,
    waystoneTier,
    corrupted,
    unidentified,
    equipmentStats: {
      pdps,
      edps,
      dps,
      aps,
      ar: armour,
      ev: evasion,
      es: energyShield,
      spirit
    },
    bucket,
    modLines,
    parsedMods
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

function evaluateGear(parsed, build, activePhase, itemCatalog = null) {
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

  const targets = collectBuildGearTargets(build, phase, itemCatalog);

  // 1. Check avoidBases (e.g. Moon Dagger)
  const normBase = normalizeText(parsed.baseType);
  const normName = normalizeText(parsed.name);
  const translatedBaseEn = translateItemToEn(parsed.baseType || parsed.name, itemCatalog);
  const normTranslatedBase = normalizeText(stripFilterBasePrefix(translatedBaseEn));
  const normBaseStripped = normalizeText(stripFilterBasePrefix(parsed.baseType));

  for (const avoid of phase.avoidBases || []) {
    const normAvoid = normalizeText(avoid);
    if (normBase.includes(normAvoid) || normName.includes(normAvoid) || normTranslatedBase.includes(normAvoid)) {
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

  // 2. Check Build Uniques (EN + PT-BR + Unidentified BaseType detection across all build phases)
  if (parsed.rarity === 'Unique') {
    const translatedUniqEn = translateItemToEn(parsed.name, itemCatalog, { isUnique: true });
    const normUniqEn = normalizeText(translatedUniqEn);

    // 2A. Identified Unique match (active phase prioritized)
    const orderedUniques = [...targets.activeUniques, ...targets.otherUniques];
    for (const u of orderedUniques) {
      const uEn = normalizeText(u.name);
      const uBr = normalizeText(u.ptBrName);
      const nameHit = (uEn && (normName === uEn || normName.includes(uEn) || normUniqEn === uEn || normUniqEn.includes(uEn)))
        || (uBr && (normName === uBr || normName.includes(uBr)));
      if (nameHit) {
        const phaseTag = u.inActivePhase ? phase.short : ((u.phases[0] && u.phases[0].short) || 'BUILD');
        const badge = u.inActivePhase ? 'UNIQUE DA BUILD' : `UNIQUE (${phaseTag})`;
        return {
          verdict: 'MATCH',
          score: 100,
          kind: 'unique',
          slotId: u.slotId || slotId,
          name: parsed.name,
          baseType: parsed.baseType,
          rarity: parsed.rarity,
          itemLevel: parsed.itemLevel,
          slot: parsed.itemClass,
          badge,
          matchedTags: ['★ BUILD', phaseTag, parsed.itemClass],
          missingTags: [],
          statChecks: buildChecks(),
          buildItemMatch: {
            kind: 'unique',
            identified: true,
            name: u.name,
            ptBrName: u.ptBrName,
            primaryBase: u.primaryBase,
            primaryBasePtBr: u.primaryBasePtBr,
            slotId: u.slotId || slotId,
            icon: u.icon || '',
            inActivePhase: u.inActivePhase,
            phases: u.phases
          },
          item: parsed
        };
      }
    }

    // 2B. Unidentified Unique match by BaseType (e.g. Unidentified "Gorro de Feltro" / "Felt Cap" -> could be Goldrim!)
    if (parsed.unidentified || normName === normBase) {
      for (const u of orderedUniques) {
        const baseCandidates = [
          ...(u.filterBases || []).map(normalizeText),
          normalizeText(u.primaryBase),
          normalizeText(u.primaryBasePtBr)
        ].filter(Boolean);

        const baseHit = baseCandidates.some((bc) =>
          normBase === bc || normBaseStripped === bc || normTranslatedBase === bc
          || (bc.length >= 5 && (normBase.includes(bc) || normTranslatedBase.includes(bc)))
        );
        if (baseHit) {
          const phaseTag = u.inActivePhase ? phase.short : ((u.phases[0] && u.phases[0].short) || 'BUILD');
          return {
            verdict: 'MATCH',
            score: 95,
            kind: 'unique',
            slotId: u.slotId || slotId,
            name: parsed.name,
            baseType: parsed.baseType,
            rarity: parsed.rarity,
            itemLevel: parsed.itemLevel,
            slot: parsed.itemClass,
            badge: 'UNIQUE DA BUILD?',
            matchedTags: ['IDENTIFICAR', u.name, phaseTag],
            missingTags: [],
            statChecks: buildChecks(),
            buildItemMatch: {
              kind: 'unique_unid',
              identified: false,
              name: u.name,
              ptBrName: u.ptBrName,
              primaryBase: u.primaryBase,
              primaryBasePtBr: u.primaryBasePtBr,
              slotId: u.slotId || slotId,
              icon: u.icon || '',
              inActivePhase: u.inActivePhase,
              phases: u.phases
            },
            item: parsed
          };
        }
      }
    }
  }

  // 2C. Check if the item's BaseType matches a recommended equipment piece from the Mobalytics set
  let baseMatch = null;
  if (parsed.rarity !== 'Unique' && targets.allBases.length) {
    const orderedBases = [
      ...targets.allBases.filter((b) => b.inActivePhase),
      ...targets.allBases.filter((b) => !b.inActivePhase)
    ];
    for (const b of orderedBases) {
      const bEn = normalizeText(b.filterBase);
      const bBr = normalizeText(b.ptBrName);
      const matchEn = bEn && (
        normTranslatedBase === bEn
        || normBaseStripped === bEn
        || (bEn.length >= 6 && (normTranslatedBase.includes(bEn) || normBaseStripped.includes(bEn)))
      );
      const matchBr = bBr && (
        normBase === bBr
        || (bBr.length >= 6 && (normBase.includes(bBr) || normName.includes(bBr)))
      );
      if (matchEn || matchBr) {
        baseMatch = {
          kind: b.inActivePhase ? 'base' : 'base_other_phase',
          name: b.name,
          filterBase: b.filterBase,
          ptBrName: b.ptBrName,
          slotId: b.slotId || slotId,
          icon: b.icon || '',
          inActivePhase: b.inActivePhase,
          phases: b.phases
        };
        break;
      }
    }
  }

  // 3. Check Weapon Class Compatibility
  if (parsed.bucket === 'weapon') {
    const allowed = (phase.weaponClasses || []).map(normalizeText);
    if (allowed.length && !allowed.includes(normalizeText(parsed.itemClass))) {
      const otherPhaseTag = baseMatch && baseMatch.phases && baseMatch.phases[0] ? baseMatch.phases[0].short : null;
      return {
        verdict: baseMatch ? 'FUTURE' : 'SKIP',
        score: baseMatch ? 65 : 10,
        kind: 'weapon',
        slotId,
        name: parsed.name,
        baseType: parsed.baseType,
        rarity: parsed.rarity,
        itemLevel: parsed.itemLevel,
        slot: parsed.itemClass,
        badge: baseMatch ? `BASE (${otherPhaseTag || 'OUTRO SET'})` : 'CLASSE ERRADA',
        matchedTags: baseMatch ? ['★ BASE BUILD', otherPhaseTag || 'SET'] : [],
        missingTags: baseMatch ? [] : phase.weaponClasses,
        statChecks: buildChecks(),
        ...(baseMatch ? { buildItemMatch: baseMatch } : {}),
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

  // Normal/crafting base matching right weapon class or exact active build base gets a helpful leveling bump
  if (baseMatch && baseMatch.inActivePhase) {
    matchedTags.unshift('★ BASE BUILD');
    if (parsed.rarity === 'Normal') {
      score = Math.max(score, 55);
    } else if (score < 50) {
      score = Math.min(100, score + 10);
    }
  } else if (parsed.rarity === 'Normal' && parsed.bucket === 'weapon') {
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
    badge = baseMatch && baseMatch.inActivePhase && parsed.rarity === 'Normal' ? 'BASE DA BUILD' : 'SERVE';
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
    ...(baseMatch ? { buildItemMatch: baseMatch } : {}),
    item: parsed
  };
}

function evaluateCurrencyOrTradeable(parsed) {
  const isMap = parsed.bucket === 'map';
  const isJewel = parsed.bucket === 'jewel';
  const kind = isMap ? 'map' : isJewel ? 'jewel' : 'currency';
  const badge = isMap ? 'MAPA / WAYSTONE' : isJewel ? 'JOIA' : 'MOEDA / ITEM';
  const tags = [];
  if (parsed.stackSize && parsed.stackSize > 1) tags.push(`x${parsed.stackSize}`);
  if (parsed.waystoneTier) tags.push(`Tier ${parsed.waystoneTier}`);
  if (parsed.itemLevel) tags.push(`iLv ${parsed.itemLevel}`);
  return {
    verdict: 'FUTURE',
    score: 100,
    kind,
    slotId: null,
    name: parsed.name,
    baseType: parsed.baseType,
    rarity: parsed.rarity,
    itemLevel: parsed.itemLevel,
    slot: parsed.itemClass || 'Currency',
    badge,
    matchedTags: tags,
    missingTags: [],
    statChecks: [],
    item: parsed
  };
}

function evaluateClipboardItem(rawText, build, currentLevel, phaseOverride = null, itemCatalog = null) {
  const parsed = parsePoeItem(rawText);
  if (!parsed) return null;

  const activePhase = phaseOverride || getPhaseForLevel(build, currentLevel);
  if (parsed.bucket === 'gem') {
    return evaluateGem(parsed, build, activePhase);
  }
  if (parsed.bucket === 'currency' || parsed.bucket === 'map' || parsed.bucket === 'jewel') {
    return evaluateCurrencyOrTradeable(parsed);
  }
  return evaluateGear(parsed, build, activePhase, itemCatalog);
}

module.exports = {
  isPoeClipboardText,
  parsePoeItem,
  getPhaseForLevel,
  resolveSlotId,
  getSlotPriorities,
  evaluateClipboardItem
};

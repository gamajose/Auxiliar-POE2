'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { getPhaseForLevel } = require('./item-evaluator');
const { collectBuildGearTargets } = require('./item-catalog');

const OUTPUT_FILTER_FILENAME = 'POE2_BuildHud.filter';

/**
 * Authoritative Path of Exile 2 item classes accepted by the in-game filter parser.
 * Emitting an unknown class name (e.g. "Uncut Skill Gems" or unreleased weapon classes)
 * causes PoE 2 to reject the entire .filter file with parameter errors.
 */
const VALID_POE2_FILTER_CLASSES = new Set([
  'Amulets', 'Augment', 'Belts', 'Body Armours', 'Boots', 'Bows', 'Bucklers',
  'Charms', 'Coin', 'Crest Shields', 'Crossbows', 'Daggers', 'Expedition Logbook',
  'Fishing Rods', 'Foci', 'Gloves', 'Helmets', 'Incubators', 'Instance Local Items',
  'Jewels', 'Life Flasks', 'Mana Flasks', 'Omen', 'One Hand Maces', 'One Hand Swords',
  'Pinnacle Keys', 'Quarterstaves', 'Quest Items', 'Quivers', 'Rings', 'Sceptres',
  'Skill Gems', 'Spears', 'Stackable Currency', 'Staves', 'Support Gems', 'Talismans',
  'Targes', 'Tower Shields', 'Traps', 'Two Hand Maces', 'Two Hand Swords',
  'Vault Keys', 'Wands', 'Waystones', 'Wombgifts'
]);

function filterValidClasses(classes) {
  return Array.from(new Set((classes || []).filter((c) => VALID_POE2_FILTER_CLASSES.has(c))));
}

function findPoe2DocsDir() {
  const home = os.homedir();
  const candidates = [
    path.join(home, 'OneDrive', 'Documentos', 'My Games', 'Path of Exile 2'),
    path.join(home, 'OneDrive', 'Documents', 'My Games', 'Path of Exile 2'),
    path.join(home, 'Documents', 'My Games', 'Path of Exile 2'),
    path.join(home, 'Documentos', 'My Games', 'Path of Exile 2')
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return null;
}

function findBaseFilterFile(docsDir) {
  const dir = docsDir || findPoe2DocsDir();
  if (!dir || !fs.existsSync(dir)) return null;

  const candidates = [];

  // 1. Check local .filter files (excluding our own generated output)
  try {
    for (const entry of fs.readdirSync(dir)) {
      if (entry.toLowerCase().endsWith('.filter') && entry !== OUTPUT_FILTER_FILENAME) {
        const full = path.join(dir, entry);
        candidates.push({ path: full, mtimeMs: fs.statSync(full).mtimeMs, source: 'local' });
      }
    }
  } catch (_) {}

  // 2. Check OnlineFilters folder (FilterBlade synced filters)
  const onlineDir = path.join(dir, 'OnlineFilters');
  if (fs.existsSync(onlineDir)) {
    try {
      for (const entry of fs.readdirSync(onlineDir)) {
        const full = path.join(onlineDir, entry);
        const stat = fs.statSync(full);
        if (stat.isFile() && stat.size > 1024) {
          candidates.push({ path: full, mtimeMs: stat.mtimeMs, source: 'online' });
        }
      }
    } catch (_) {}
  }

  if (!candidates.length) return null;
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates[0];
}

function quoteList(items) {
  return Array.from(new Set((items || []).filter(Boolean).map((s) => String(s).replace(/["\r\n]+/g, ' ').trim()).filter(Boolean)))
    .map((s) => `"${s}"`)
    .join(' ');
}

function sanitizeComment(text) {
  return String(text || '').replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

/**
 * BaseTypes renamed by GGG in PoE 2 1.0.0c+ that break local .filter loading when
 * an older FilterBlade/NeverSink base filter is merged into POE2_BuildHud.filter.
 */
const LEGACY_BASE_TYPE_RENAMES = [
  ['"Crimson Copper"', '"Sanguar Resin"'],
  ['"Crimson Leather"', '"Sanguar Thread"'],
  ['"Crimson Silver"', '"Sanguar Oil"']
];

function stripOnlineFilterHeader(content) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let idx = 0;
  // Remove PoE Online Filter metadata headers (#Online Item Filter, #hash:, #name:, etc.)
  while (idx < lines.length && /^#(Online Item Filter|name:|version:|realm:|errors:|hash:|filterVersion:|filterType:|lastUpdate:|monthTimeStamp:)/i.test(lines[idx].trim())) {
    idx++;
  }
  let cleaned = lines.slice(idx).join('\n');
  for (const [oldBase, newBase] of LEGACY_BASE_TYPE_RENAMES) {
    if (cleaned.includes(oldBase)) {
      cleaned = cleaned.split(oldBase).join(newBase);
    }
  }
  return cleaned;
}

function buildRulesBlock(build, level, activePhase = null, itemCatalog = null) {
  const phase = activePhase || getPhaseForLevel(build, level);
  const targets = collectBuildGearTargets(build, phase, itemCatalog);
  const blocks = [];

  blocks.push('#==============================================================================');
  blocks.push(`# POE2 BUILD HUD :: ${sanitizeComment(build.name)} :: ${sanitizeComment(phase.label)} (${sanitizeComment(phase.short)})`);
  blocks.push(`# Generated: ${new Date().toISOString()}`);
  blocks.push('#==============================================================================');
  blocks.push('');

  // 1A. Active Phase Build Uniques (highest priority — distinct Orange beam + Star + Bell Sound 6)
  const activeUniqueBases = Array.from(
    new Set(targets.activeUniques.flatMap((u) => u.filterBases || []))
  );
  if (activeUniqueBases.length) {
    const names = targets.activeUniques
      .map((u) => `${u.name}${u.primaryBase ? ` (${u.primaryBase})` : ''}`)
      .join(', ');
    blocks.push(`# [BUILD HUD] Active Set Uniques: ${sanitizeComment(names)}`);
    blocks.push('Show');
    blocks.push('    Rarity Unique');
    blocks.push(`    BaseType ${quoteList(activeUniqueBases)}`);
    blocks.push('    SetFontSize 45');
    blocks.push('    SetTextColor 255 215 0 255');
    blocks.push('    SetBorderColor 255 128 0 255');
    blocks.push('    SetBackgroundColor 95 24 8 250');
    blocks.push('    PlayAlertSound 6 300');
    blocks.push('    PlayEffect Orange');
    blocks.push('    MinimapIcon 0 Orange Star');
    blocks.push('');
  }

  // 1B. Other Build Phases Uniques (e.g. Twink / Endgame sets — Purple beam + Star + Bell Sound 6)
  const activeUniqueBaseSet = new Set(activeUniqueBases.map((b) => b.toLowerCase()));
  const otherUniqueBases = Array.from(
    new Set(
      targets.otherUniques
        .flatMap((u) => u.filterBases || [])
        .filter((b) => !activeUniqueBaseSet.has(b.toLowerCase()))
    )
  );
  if (otherUniqueBases.length) {
    const names = targets.otherUniques
      .map((u) => `${u.name}${u.primaryBase ? ` (${u.primaryBase})` : ''}`)
      .join(', ');
    blocks.push(`# [BUILD HUD] Other Build Set Uniques: ${sanitizeComment(names)}`);
    blocks.push('Show');
    blocks.push('    Rarity Unique');
    blocks.push(`    BaseType ${quoteList(otherUniqueBases)}`);
    blocks.push('    SetFontSize 44');
    blocks.push('    SetTextColor 255 215 0 255');
    blocks.push('    SetBorderColor 192 132 252 255');
    blocks.push('    SetBackgroundColor 48 12 68 248');
    blocks.push('    PlayAlertSound 6 290');
    blocks.push('    PlayEffect Purple');
    blocks.push('    MinimapIcon 0 Purple Star');
    blocks.push('');
  }

  // Fallback only if build lists uniques whose BaseTypes could not be resolved
  const unresolvedUniques = targets.allUniques.filter((u) => !(u.filterBases && u.filterBases.length));
  const fallbackUniqueClasses = filterValidClasses([...(phase.weaponClasses || []), ...(phase.armourClasses || []), ...(phase.jewelleryClasses || [])]);
  if (unresolvedUniques.length && !activeUniqueBases.length && !otherUniqueBases.length && fallbackUniqueClasses.length) {
    blocks.push('# [BUILD HUD] Build Uniques (Fallback by Class)');
    blocks.push('Show');
    blocks.push('    Rarity Unique');
    blocks.push(`    Class == ${quoteList(fallbackUniqueClasses)}`);
    blocks.push('    SetFontSize 44');
    blocks.push('    SetTextColor 255 215 0 255');
    blocks.push('    SetBorderColor 168 85 247 255');
    blocks.push('    SetBackgroundColor 35 12 52 245');
    blocks.push('    PlayAlertSound 6 300');
    blocks.push('    PlayEffect Purple');
    blocks.push('    MinimapIcon 0 Purple Star');
    blocks.push('');
  }

  const isLeveling = phase.stage === 'alt' || phase.stage === 'campaign' || (Number(level) || 1) < 65;
  const targetRarityLine = isLeveling ? '    Rarity Magic Rare' : '    Rarity Rare';

  // 2A. Exact Build Set Weapons & Offhand BaseTypes (Gold border + Green beam + Star + Sound 2)
  const buildWeaponBases = targets.activeWeapons.map((w) => w.filterBase).filter(Boolean);
  if (buildWeaponBases.length) {
    blocks.push(`# [BUILD HUD] Exact Set Weapons (${sanitizeComment(phase.label)}): ${sanitizeComment(buildWeaponBases.join(', '))}`);
    blocks.push('Show');
    blocks.push(`    BaseType ${quoteList(buildWeaponBases)}`);
    blocks.push(targetRarityLine);
    blocks.push('    SetFontSize 43');
    blocks.push('    SetTextColor 16 255 170 255');
    blocks.push('    SetBorderColor 250 204 21 255');
    blocks.push('    SetBackgroundColor 6 48 36 245');
    blocks.push('    PlayAlertSound 2 280');
    blocks.push('    PlayEffect Green');
    blocks.push('    MinimapIcon 0 Green Star');
    blocks.push('');
  }

  // 2B. Exact Build Set Armour, Jewellery & Flasks BaseTypes (Emerald border + Cyan beam + Sound 1)
  const buildGearBases = targets.activeArmourJewellery.map((g) => g.filterBase).filter(Boolean);
  if (buildGearBases.length) {
    blocks.push(`# [BUILD HUD] Exact Set Gear (${sanitizeComment(phase.label)}): ${sanitizeComment(buildGearBases.join(', '))}`);
    blocks.push('Show');
    blocks.push(`    BaseType ${quoteList(buildGearBases)}`);
    blocks.push(targetRarityLine);
    blocks.push('    SetFontSize 40');
    blocks.push('    SetTextColor 253 230 138 255');
    blocks.push('    SetBorderColor 16 185 129 255');
    blocks.push('    SetBackgroundColor 12 42 32 240');
    blocks.push('    PlayAlertSound 1 240');
    blocks.push('    PlayEffect Cyan');
    blocks.push('    MinimapIcon 1 Cyan Diamond');
    blocks.push('');
  }

  // 2C. Leveling Crafting Bases (Normal rarity) for the exact Build Set items
  const allActiveSetBases = Array.from(new Set([...buildWeaponBases, ...buildGearBases]));
  if (isLeveling && allActiveSetBases.length) {
    blocks.push(`# [BUILD HUD] Leveling Set Crafting Bases (Normal - ${sanitizeComment(phase.label)})`);
    blocks.push('Show');
    blocks.push(`    BaseType ${quoteList(allActiveSetBases)}`);
    blocks.push('    Rarity Normal');
    blocks.push(`    AreaLevel <= ${Math.min(65, (phase.maxLevel || 25) + 5)}`);
    blocks.push('    SetFontSize 36');
    blocks.push('    SetTextColor 167 243 208 255');
    blocks.push('    SetBorderColor 16 185 129 220');
    blocks.push('    SetBackgroundColor 10 30 26 215');
    blocks.push('    PlayEffect Green Temp');
    blocks.push('    MinimapIcon 2 Green Triangle');
    blocks.push('');
  }

  // 3. Build Weapons Class Fallback (Rare + Magic during campaign, Rare in endgame)
  const validWeaponClasses = filterValidClasses(phase.weaponClasses);
  if (validWeaponClasses.length) {
    blocks.push(`# [BUILD HUD] Core Weapons (${sanitizeComment(phase.label)})`);
    blocks.push('Show');
    blocks.push(`    Class == ${quoteList(validWeaponClasses)}`);
    blocks.push(targetRarityLine);
    blocks.push('    SetFontSize 40');
    blocks.push('    SetTextColor 16 255 170 255');
    blocks.push('    SetBorderColor 16 185 129 255');
    blocks.push('    SetBackgroundColor 6 42 32 235');
    blocks.push('    PlayAlertSound 2 220');
    blocks.push('    PlayEffect Green Temp');
    blocks.push('    MinimapIcon 1 Green Diamond');
    blocks.push('');

    if (isLeveling && !buildWeaponBases.length) {
      blocks.push('# [BUILD HUD] Leveling Weapon Crafting Bases (Normal)');
      blocks.push('Show');
      blocks.push(`    Class == ${quoteList(validWeaponClasses)}`);
      blocks.push('    Rarity Normal');
      blocks.push(`    AreaLevel <= ${Math.min(65, (phase.maxLevel || 25) + 5)}`);
      blocks.push('    SetFontSize 36');
      blocks.push('    SetTextColor 167 243 208 255');
      blocks.push('    SetBorderColor 16 185 129 220');
      blocks.push('    SetBackgroundColor 10 30 26 215');
      blocks.push('    PlayEffect Green Temp');
      blocks.push('    MinimapIcon 2 Green Triangle');
      blocks.push('');
    }
  }

  // 4. Build Armour & Jewellery (Rares for upgrades)
  const gearClasses = filterValidClasses([...(phase.armourClasses || []), ...(phase.jewelleryClasses || [])]);
  if (gearClasses.length) {
    blocks.push(`# [BUILD HUD] Build Armour & Jewellery (${sanitizeComment(phase.label)})`);
    blocks.push('Show');
    blocks.push(`    Class == ${quoteList(gearClasses)}`);
    blocks.push('    Rarity Rare');
    blocks.push('    SetFontSize 38');
    blocks.push('    SetTextColor 253 230 138 255');
    blocks.push('    SetBorderColor 16 185 129 255');
    blocks.push('    SetBackgroundColor 15 35 28 230');
    blocks.push('    PlayAlertSound 1 180');
    blocks.push('    PlayEffect Cyan Temp');
    blocks.push('    MinimapIcon 2 Cyan Circle');
    blocks.push('');
  }

  // 5. Uncut Gems (PoE 2 matches uncut gems by BaseType, NOT Class)
  blocks.push('# [BUILD HUD] Uncut Skill / Support / Spirit Gems');
  blocks.push('Show');
  blocks.push('    BaseType "Uncut Skill Gem" "Uncut Support Gem" "Uncut Spirit Gem"');
  blocks.push('    SetFontSize 42');
  blocks.push('    SetTextColor 56 189 248 255');
  blocks.push('    SetBorderColor 56 189 248 255');
  blocks.push('    SetBackgroundColor 8 32 50 245');
  blocks.push('    PlayAlertSound 3 230');
  blocks.push('    PlayEffect Cyan');
  blocks.push('    MinimapIcon 1 Cyan Triangle');
  blocks.push('');

  blocks.push('#==============================================================================');
  blocks.push('# END POE2 BUILD HUD RULES - FILTERBLADE BASE BELOW');
  blocks.push('#==============================================================================');
  blocks.push('');

  return {
    phase,
    rulesText: blocks.join('\n'),
    summary: {
      weapons: validWeaponClasses,
      gear: gearClasses,
      uniquesCount: targets.allUniques.length,
      activeUniqueBases,
      otherUniqueBases,
      buildWeaponBases,
      buildGearBases
    }
  };
}

function generateHybridFilter(build, level, options = {}) {
  const docsDir = options.docsDir || findPoe2DocsDir();
  if (!docsDir) {
    throw new Error('Pasta do Path of Exile 2 não encontrada.');
  }

  const baseInfo = options.baseFilterPath
    ? { path: options.baseFilterPath, source: 'custom' }
    : findBaseFilterFile(docsDir);

  let baseContent = '';
  let baseName = 'Standalone';
  if (baseInfo && fs.existsSync(baseInfo.path)) {
    baseContent = stripOnlineFilterHeader(fs.readFileSync(baseInfo.path, 'utf8'));
    baseName = path.basename(baseInfo.path);
  }

  const { phase, rulesText, summary } = buildRulesBlock(
    build,
    level,
    options.activePhase || null,
    options.itemCatalog || null
  );
  const fullFilter = `${rulesText}\n${baseContent}`;
  const outPath = path.join(docsDir, OUTPUT_FILTER_FILENAME);
  fs.writeFileSync(outPath, fullFilter, 'utf8');

  return {
    ok: true,
    outputPath: outPath,
    outputName: OUTPUT_FILTER_FILENAME,
    baseName,
    phase: phase.label,
    summary
  };
}

module.exports = {
  OUTPUT_FILTER_FILENAME,
  VALID_POE2_FILTER_CLASSES,
  findPoe2DocsDir,
  findBaseFilterFile,
  buildRulesBlock,
  generateHybridFilter
};

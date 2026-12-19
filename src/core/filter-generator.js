'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { getPhaseForLevel } = require('./item-evaluator');

const OUTPUT_FILTER_FILENAME = 'POE2_BuildHud.filter';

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
  return items
    .filter(Boolean)
    .map((s) => `"${String(s).replace(/"/g, '')}"`)
    .join(' ');
}

function stripOnlineFilterHeader(content) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let idx = 0;
  // Remove PoE Online Filter metadata headers (#Online Item Filter, #hash:, #name:, etc.)
  while (idx < lines.length && /^#(Online Item Filter|name:|version:|realm:|errors:|hash:|filterVersion:|filterType:|lastUpdate:|monthTimeStamp:)/i.test(lines[idx].trim())) {
    idx++;
  }
  return lines.slice(idx).join('\n');
}

function buildRulesBlock(build, level, activePhase = null) {
  const phase = activePhase || getPhaseForLevel(build, level);
  const blocks = [];

  blocks.push('#==============================================================================');
  blocks.push(`# POE2 BUILD HUD :: ${build.name} :: ${phase.label} (${phase.short})`);
  blocks.push(`# Generated: ${new Date().toISOString()}`);
  blocks.push('#==============================================================================');
  blocks.push('');

  // 1. Build Uniques (highest priority)
  const allUniques = Array.from(
    new Set([
      ...(phase.uniques || []),
      ...((build.phases || []).flatMap((p) => p.uniques || []))
    ])
  );
  if (allUniques.length) {
    blocks.push('# [BUILD HUD] Build Uniques (High Priority)');
    blocks.push('Show');
    blocks.push('    Rarity Unique');
    blocks.push(`    Class == ${quoteList([...(phase.weaponClasses || []), ...(phase.armourClasses || []), ...(phase.jewelleryClasses || [])])}`);
    blocks.push('    SetFontSize 44');
    blocks.push('    SetTextColor 255 215 0 255');
    blocks.push('    SetBorderColor 168 85 247 255');
    blocks.push('    SetBackgroundColor 35 12 52 245');
    blocks.push('    PlayAlertSound 6 300');
    blocks.push('    PlayEffect Purple');
    blocks.push('    MinimapIcon 0 Purple Star');
    blocks.push('');
  }

  // 2. Avoided bases (deprioritize / no build highlight) -> handled by not highlighting them
  // 3. Build Weapons (Rare + Magic during campaign, Rare in endgame)
  if (phase.weaponClasses && phase.weaponClasses.length) {
    const isLeveling = (Number(level) || 1) < 65;
    blocks.push(`# [BUILD HUD] Core Weapons (${phase.label})`);
    blocks.push('Show');
    blocks.push(`    Class == ${quoteList(phase.weaponClasses)}`);
    blocks.push(`    Rarity >= ${isLeveling ? 'Magic' : 'Rare'}`);
    blocks.push('    SetFontSize 42');
    blocks.push('    SetTextColor 16 255 170 255');
    blocks.push('    SetBorderColor 16 185 129 255');
    blocks.push('    SetBackgroundColor 6 42 32 240');
    blocks.push('    PlayAlertSound 2 250');
    blocks.push('    PlayEffect Green');
    blocks.push('    MinimapIcon 1 Green Diamond');
    blocks.push('');

    if (isLeveling) {
      blocks.push('# [BUILD HUD] Leveling Weapon Crafting Bases (Normal)');
      blocks.push('Show');
      blocks.push(`    Class == ${quoteList(phase.weaponClasses)}`);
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
  const gearClasses = [...(phase.armourClasses || []), ...(phase.jewelleryClasses || [])];
  if (gearClasses.length) {
    blocks.push(`# [BUILD HUD] Build Armour & Jewellery (${phase.label})`);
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

  // 5. Uncut Gems (always useful while progressing skills & supports)
  blocks.push('# [BUILD HUD] Uncut Skill / Support / Spirit Gems');
  blocks.push('Show');
  blocks.push('    Class == "Uncut Skill Gems" "Uncut Support Gems" "Uncut Spirit Gems"');
  blocks.push('    SetFontSize 42');
  blocks.push('    SetTextColor 56 189 248 255');
  blocks.push('    SetBorderColor 56 189 248 255');
  blocks.push('    SetBackgroundColor 8 32 50 245');
  blocks.push('    PlayAlertSound 3 230');
  blocks.push('    PlayEffect Cyan');
  blocks.push('    MinimapIcon 1 Cyan Triangle');
  blocks.push('');

  blocks.push('#==============================================================================');
  blocks.push('# END POE2 BUILD HUD RULES — FILTERBLADE BASE BELOW');
  blocks.push('#==============================================================================');
  blocks.push('');

  return {
    phase,
    rulesText: blocks.join('\n'),
    summary: {
      weapons: phase.weaponClasses || [],
      gear: gearClasses,
      uniquesCount: allUniques.length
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

  const { phase, rulesText, summary } = buildRulesBlock(build, level, options.activePhase || null);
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
  findPoe2DocsDir,
  findBaseFilterFile,
  buildRulesBlock,
  generateHybridFilter
};

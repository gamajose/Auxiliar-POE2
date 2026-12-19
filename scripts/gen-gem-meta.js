'use strict';

/**
 * Generates src/core/data/gems-pob.json from Path of Building PoE 2's Data/Gems.lua (MIT).
 * Fills gaps in the bundled gem tables (gems added after they were built, e.g. 1.0 skills)
 * so names from Mobalytics resolve to the game's Metadata/Items/Gems/... ids in the .build file.
 *
 * Usage: node scripts/gen-gem-meta.js <path-to-PoB-Gems.lua>
 * Source: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/dev/src/Data/Gems.lua
 */
const fs = require('fs');
const path = require('path');

const src = process.argv[2];
if (!src) {
  console.error('Usage: node scripts/gen-gem-meta.js <Gems.lua>');
  process.exit(1);
}

const lua = fs.readFileSync(src, 'utf8').replace(/\r\n/g, '\n');
const blocks = lua.split(/\n\t\["Metadata\/Items\/Gems?\/[^"]+"\] = \{/).slice(1);
const out = { active: {}, support: {} };

for (const block of blocks) {
  const name = (block.match(/\n\t\tname = "([^"]+)"/) || [])[1];
  const gameId = (block.match(/\n\t\tgameId = "([^"]+)"/) || [])[1];
  if (!name || !gameId) continue;
  const tags = (block.match(/\n\t\ttags = \{([\s\S]*?)\n\t\t\}/) || [])[1] || '';
  const kind = /\bsupport = true/.test(tags) ? 'support' : /\bgrants_active_skill = true/.test(tags) ? 'active' : null;
  if (!kind) continue;
  const key = name.toLowerCase();
  if (!out[kind][key]) out[kind][key] = [gameId, name];
}

const target = path.join(__dirname, '..', 'src', 'core', 'data', 'gems-pob.json');
fs.writeFileSync(target, JSON.stringify(out));
console.log(`${Object.keys(out.active).length} active, ${Object.keys(out.support).length} support -> ${path.relative(process.cwd(), target)}`);

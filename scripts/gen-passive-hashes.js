'use strict';

/**
 * Generates src/core/data/passive-hashes.json from Path of Building PoE 2's tree.json (MIT).
 * Maps the numeric passive hash used by Mobalytics ("node-56651") to the in-game string id
 * used by Client.txt and the official .build format ("projectiles15").
 *
 * Usage: node scripts/gen-passive-hashes.js <path-to-PoB-tree.json>
 * Source: https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/dev/src/TreeData
 */
const fs = require('fs');
const path = require('path');

const src = process.argv[2];
if (!src) {
  console.error('Usage: node scripts/gen-passive-hashes.js <tree.json>');
  process.exit(1);
}

const tree = JSON.parse(fs.readFileSync(src, 'utf8'));
const out = {};
for (const [hash, node] of Object.entries(tree.nodes || {})) {
  if (!node || !node.stringId) continue;
  const kind = node.isKeystone ? 'k' : node.ascendancyName ? 'a' : node.isNotable ? 'n' : '';
  out[hash] = kind ? [node.stringId, node.name || '', kind] : [node.stringId, node.name || ''];
}

const target = path.join(__dirname, '..', 'src', 'core', 'data', 'passive-hashes.json');
fs.writeFileSync(target, JSON.stringify(out));
console.log(`${Object.keys(out).length} passives -> ${path.relative(process.cwd(), target)}`);

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { DEFAULT_BUILD } = require('../src/core/default-build');
const { BuildStore } = require('../src/core/build-store');
const { parseLogLine } = require('../src/core/client-watcher');
const { evaluateClipboardItem } = require('../src/core/item-evaluator');
const { generateHybridFilter } = require('../src/core/filter-generator');
const { parseImportedPayload } = require('../src/core/mobalytics-importer');
const {
  buildPlannerPayload,
  syncBuildPlanner,
  parseOfficialBuildFile,
  computePassiveProgress
} = require('../src/core/build-planner');

test('parseLogLine handles PT-BR level up, zone, and passive allocation', () => {
  const lv = parseLogLine('2026/12/12 13:30:25 20138828 3ef23181 [INFO Client 8720] : Kurtocombain (Patrulheira) chegou ao nível 10');
  assert.deepEqual(lv, { type: 'level', character: 'Kurtocombain', charClass: 'Patrulheira', level: 10 });

  const zone = parseLogLine('2026/12/15 09:12:22 92300375 2caa05ff [DEBUG Client 7620] Generating level 7 area "G1_7" with seed 1111578947');
  assert.equal(zone.type, 'zone');
  assert.equal(zone.act, 'A1');
  assert.equal(zone.areaLevel, 7);

  const pas = parseLogLine('2026/12/12 13:08:12 18805187 f4ab5b1d [INFO Client 8720] Successfully allocated passive skill id: exploiting_elemental_ailments10, name: Feridas Perversas');
  assert.equal(pas.type, 'passive');
  assert.equal(pas.passiveId, 'exploiting_elemental_ailments10');
});

test('evaluateClipboardItem scores PT-BR Dagger as MATCH and Moon Dagger as SKIP', () => {
  const goodDagger = [
    'Classe do Item: Adagas',
    'Raridade: Raro',
    'Presa Venenosa',
    'Adaga de Vidro',
    '--------',
    'Nível do Item: 14',
    '--------',
    'Adiciona 12 a 24 de Dano Físico',
    '14% de aumento na Velocidade de Ataque',
    '28% de aumento na Magnitude de Veneno'
  ].join('\n');

  const res = evaluateClipboardItem(goodDagger, DEFAULT_BUILD, 10);
  assert.equal(res.verdict, 'MATCH');
  assert.ok(res.score >= 70);
  assert.ok(res.matchedTags.includes('+Físico'));
  assert.ok(res.matchedTags.includes('+Veneno'));

  const moonDagger = [
    'Item Class: Daggers',
    'Rarity: Rare',
    'Lunar Fang',
    'Moon Dagger',
    '--------',
    'Adds 20 to 40 Physical Damage'
  ].join('\n');

  const bad = evaluateClipboardItem(moonDagger, DEFAULT_BUILD, 30);
  assert.equal(bad.verdict, 'SKIP');
  assert.equal(bad.badge, 'BASE EVITADA');
});

test('evaluateClipboardItem matches PT-BR active and future skill/support gems', () => {
  const viperGem = [
    'Classe do Item: Gemas de Habilidade',
    'Raridade: Gema',
    'Golpe da Víbora',
    '--------',
    'Nível: 4'
  ].join('\n');

  const active = evaluateClipboardItem(viperGem, DEFAULT_BUILD, 10);
  assert.equal(active.verdict, 'MATCH');
  assert.equal(active.badge, 'SKILL ATIVA');

  const acidicGem = [
    'Classe do Item: Gemas de Habilidade',
    'Raridade: Gema',
    'Mistura Ácida',
    '--------',
    'Nível: 1'
  ].join('\n');

  const future = evaluateClipboardItem(acidicGem, DEFAULT_BUILD, 10);
  assert.equal(future.verdict, 'FUTURE');
  assert.match(future.badge, /GUARDAR/);
});

test('generateHybridFilter strips OnlineFilter headers and prepends build rules', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2-hud-test-'));
  const onlineDir = path.join(tmpDir, 'OnlineFilters');
  fs.mkdirSync(onlineDir, { recursive: true });
  const fakeBase = path.join(onlineDir, 'YeJoMKtR');
  fs.writeFileSync(fakeBase, [
    '#Online Item Filter',
    '#name:Filtro Comeco',
    '#hash:abc123',
    '# Base Filter Start',
    'Show',
    '    Class == "Currency"',
    '    SetFontSize 40',
    ' '.repeat(1200)
  ].join('\n'), 'utf8');

  const res = generateHybridFilter(DEFAULT_BUILD, 10, { docsDir: tmpDir });
  assert.equal(res.ok, true);
  assert.equal(res.baseName, 'YeJoMKtR');

  const out = fs.readFileSync(res.outputPath, 'utf8');
  assert.ok(!out.includes('#Online Item Filter'));
  assert.ok(out.includes('POE2 BUILD HUD :: Acidic Concoction Pathfinder'));
  assert.ok(out.includes('Class == "Daggers" "Bows"'));
  assert.ok(out.includes('# Base Filter Start'));
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('parseImportedPayload converts pasted text guide into valid build schema', () => {
  const txt = [
    'Acidic Concoction: Swift Affliction, Concentrated Effect',
    'Viper Strike: Brutality, Escalating Poison',
    'Uses Daggers with physical damage, attack speed, maximum life, elemental resistance'
  ].join('\n');

  const b = parseImportedPayload(txt, { title: 'Custom Poison Pathfinder' });
  assert.equal(b.ascendancy, 'Pathfinder');
  assert.ok(b.phases.length >= 1);
  assert.equal(b.phases[0].skills[0].name, 'Acidic Concoction');
});

test('buildPlannerPayload emits valid PoE 2 0.5 .build schema with passives, skills and slots', () => {
  const payload = buildPlannerPayload(DEFAULT_BUILD);
  assert.equal(payload.ascendancy, 'Ranger3');
  assert.ok(payload.passives.length >= 100);
  assert.ok(payload.passives.some((p) => p.id === 'exploiting_elemental_ailments10'));
  assert.ok(payload.passives.some((p) => p.id === 'AscendancyRanger3Notable7_4'));

  // All skills and supports must match GGG Metadata pattern
  for (const sk of payload.skills) {
    assert.match(sk.id, /^Metadata\/Items\/Gem(s)?\/.+$/);
    for (const sup of sk.support_skills || []) {
      const supId = typeof sup === 'string' ? sup : sup.id;
      assert.match(supId, /^Metadata\/Items\/Gem(s)?\/.+$/);
    }
  }

  // Only official root properties (additionalProperties: false)
  const allowedRoot = new Set(['name', 'author', 'link', 'description', 'ascendancy', 'passives', 'skills', 'inventory_slots']);
  for (const k of Object.keys(payload)) {
    assert.ok(allowedRoot.has(k), `Unexpected root key: ${k}`);
  }
});

test('syncBuildPlanner writes .build file and parseOfficialBuildFile round-trips it', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2-planner-test-'));
  const res = syncBuildPlanner(DEFAULT_BUILD, { docsDir: tmpDir });
  assert.equal(res.ok, true);
  assert.ok(fs.existsSync(res.outputPath));
  assert.ok(res.passivesCount >= 100);

  const rawJson = fs.readFileSync(res.outputPath, 'utf8');
  const imported = parseOfficialBuildFile(rawJson);
  assert.equal(imported.ascendancy, 'Pathfinder');
  assert.equal(imported.ascendancyId, 'Ranger3');
  assert.equal(imported.rawBuildPassives.length, res.passivesCount);

  // Also works through parseImportedPayload
  const viaImporter = parseImportedPayload(rawJson);
  assert.equal(viaImporter.rawBuildPassives.length, res.passivesCount);

  // Progress tracking against Client.txt passives
  const prog = computePassiveProgress(DEFAULT_BUILD, [
    { id: 'projectiles15', name: 'Dano de Projétil' },
    { id: 'exploiting_elemental_ailments10', name: 'Feridas Perversas' }
  ]);
  assert.equal(prog.matchedAllocated, 2);
  assert.ok(prog.totalPlanned >= 100);
  assert.ok(prog.nextNode && prog.nextNode.id !== 'projectiles15');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('slot-specific evaluation checks Boots move_speed and saves equipped set in BuildStore', () => {
  const bootsWithMove = [
    'Classe do Item: Botas',
    'Raridade: Raro',
    'Passos Velozes',
    'Botas de Couro',
    '--------',
    'Nível do Item: 18',
    '--------',
    '20% de aumento na Velocidade de Movimento',
    '+45 de Vida máxima',
    '+22% de Resistência a Fogo'
  ].join('\n');

  const res = evaluateClipboardItem(bootsWithMove, DEFAULT_BUILD, 18);
  assert.equal(res.slotId, 'boots');
  assert.equal(res.verdict, 'MATCH');
  assert.equal(res.statChecks[0].id, 'move_speed');
  assert.equal(res.statChecks[0].hit, true);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2-store-test-'));
  const st = new BuildStore(tmpDir);
  const savedSlot = st.saveEquippedItem(res);
  assert.equal(savedSlot, 'boots');
  assert.equal(st.getEquippedGear().boots.name, 'Passos Velozes');

  // Rings auto-fill ring1 then ring2
  const ring1 = { slotId: 'ring', kind: 'jewellery', name: 'Anel A', score: 80, verdict: 'MATCH', badge: 'IDEAL', statChecks: [] };
  const ring2 = { slotId: 'ring', kind: 'jewellery', name: 'Anel B', score: 65, verdict: 'OK', badge: 'SERVE', statChecks: [] };
  assert.equal(st.saveEquippedItem(ring1), 'ring1');
  assert.equal(st.saveEquippedItem(ring2), 'ring2');

  st.clearEquippedSlot('boots');
  assert.equal(st.getEquippedGear().boots, undefined);
  st.clearAllEquippedGear();
  assert.deepEqual(st.getEquippedGear(), {});

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

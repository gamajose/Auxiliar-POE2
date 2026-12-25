'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { DEFAULT_BUILD } = require('../src/core/default-build');
const { BuildStore } = require('../src/core/build-store');
const { parseLogLine } = require('../src/core/client-watcher');
const { evaluateClipboardItem, parsePoeItem } = require('../src/core/item-evaluator');
const {
  buildStatTemplateIndex,
  buildModFiltersForItem,
  convertToExalted,
  formatDualPrice,
  analyzeMarketListings,
  buildBuyPresetForSlot,
  MarketPriceEngine
} = require('../src/core/market-price');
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
    '    BaseType == "Crimson Copper" "Crimson Leather" "Crimson Silver"',
    '    SetFontSize 40',
    ' '.repeat(1200)
  ].join('\n'), 'utf8');

  const res = generateHybridFilter(DEFAULT_BUILD, 10, { docsDir: tmpDir });
  assert.equal(res.ok, true);
  assert.equal(res.baseName, 'YeJoMKtR');

  const out = fs.readFileSync(res.outputPath, 'utf8');
  assert.ok(!out.includes('#Online Item Filter'));
  assert.ok(!out.includes('"Crimson Copper"'));
  assert.ok(out.includes('"Sanguar Resin" "Sanguar Thread" "Sanguar Oil"'));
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

test('parsePoeItem extracts weapon pDPS, currency stack size and structured mods', () => {
  const daggerClip = [
    'Classe do Item: Adagas',
    'Raridade: Raro',
    'Lâmina Mortal',
    'Adaga de Vidro',
    '--------',
    'Dano Físico: 60-120',
    'Ataques por Segundo: 1.50',
    '--------',
    'Nível do Item: 72',
    '--------',
    '+15% de Chance de Acerto Crítico (implícito)',
    '--------',
    'Velocidade de ataque aumentada em 18%',
    '+68 de vida máxima'
  ].join('\n');

  const parsed = parsePoeItem(daggerClip);
  assert.equal(parsed.isPortuguese, true);
  assert.equal(parsed.equipmentStats.pdps, 135);
  assert.equal(parsed.equipmentStats.aps, 1.5);
  assert.equal(parsed.parsedMods[0].kind, 'implicit');
  assert.equal(parsed.parsedMods[1].avgValue, 18);

  const divClip = [
    'Classe do Item: Moeda Empilhável',
    'Raridade: Moeda',
    'Orbe Divino',
    '--------',
    'Tamanho da Pilha: 3/20'
  ].join('\n');
  const divParsed = parsePoeItem(divClip);
  assert.equal(divParsed.bucket, 'currency');
  assert.equal(divParsed.stackSize, 3);

  const evalDiv = evaluateClipboardItem(divClip, DEFAULT_BUILD, 50);
  assert.equal(evalDiv.kind, 'currency');
  assert.equal(evalDiv.badge, 'MOEDA / ITEM');
});

test('market-price converts currencies, filters price-fixers and computes Sell vs Buy', () => {
  const rates = { divineToExalted: 160, divineToChaos: 20, chaosToExalted: 8, byId: { divine: 160, exalted: 1, chaos: 8 } };
  assert.equal(convertToExalted(2, 'divine', rates), 320);
  assert.equal(convertToExalted(5, 'chaos', rates), 40);

  const dualDiv = formatDualPrice(240, rates);
  assert.equal(dualDiv.currency, 'divine');
  assert.equal(dualDiv.primary, '1.5 Div');

  const dualEx = formatDualPrice(24, rates);
  assert.equal(dualEx.currency, 'exalted');
  assert.equal(dualEx.primary, '24 Ex');

  // 1 Ex outlier should be filtered out when median is ~20 Ex
  const fakeListings = [
    { listing: { price: { amount: 1, currency: 'exalted' }, indexed: new Date().toISOString() }, item: { name: 'Fixer', ilvl: 75 } },
    { listing: { price: { amount: 16, currency: 'exalted' }, indexed: new Date().toISOString() }, item: { name: 'Real 1', ilvl: 75 } },
    { listing: { price: { amount: 20, currency: 'exalted' }, indexed: new Date().toISOString() }, item: { name: 'Real 2', ilvl: 76 } },
    { listing: { price: { amount: 3, currency: 'chaos' }, indexed: new Date().toISOString() }, item: { name: 'Real 3', ilvl: 77 } },
    { listing: { price: { amount: 28, currency: 'exalted' }, indexed: new Date().toISOString() }, item: { name: 'Real 4', ilvl: 78 } }
  ];

  const analysis = analyzeMarketListings(fakeListings, 42, rates);
  assert.equal(analysis.hasData, true);
  assert.equal(analysis.buyMin.exalted, 16);
  assert.ok(analysis.sellFair.exalted >= 20 && analysis.sellFair.exalted <= 24);
  assert.equal(analysis.verdictTier, 'GOOD');
  assert.equal(analysis.confidence, 'high');
});

test('MarketPriceEngine checks currency & rare items and runs Buy Simulator with mocked APIs', async () => {
  const mockFetch = async (url) => {
    const jsonResp = (obj) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => obj });
    if (url.includes('/data/leagues')) {
      return jsonResp({ result: [{ id: 'TestLeague', realm: 'poe2', text: 'TestLeague' }] });
    }
    if (url.includes('poe.ninja')) {
      return jsonResp({
        core: { primary: 'divine', rates: { exalted: 150, chaos: 25 }, items: [{ id: 'divine', name: 'Divine Orb' }, { id: 'exalted', name: 'Exalted Orb' }, { id: 'chaos', name: 'Chaos Orb' }] },
        items: [{ id: 'divine', name: 'Divine Orb' }],
        lines: [{ id: 'divine', primaryValue: 1, volumePrimaryValue: 5000, sparkline: { totalChange: 12.5 } }]
      });
    }
    if (url.includes('/data/stats')) {
      return jsonResp({
        result: [{
          id: 'explicit',
          entries: [
            { id: 'explicit.stat_2250533757', text: 'Velocidade de movimento aumentada em #%' },
            { id: 'explicit.stat_3299347043', text: '# de vida máxima' }
          ]
        }]
      });
    }
    if (url.includes('/data/items')) {
      return jsonResp({ result: [] });
    }
    if (url.includes('/api/trade2/search/')) {
      return jsonResp({ id: 'q123', total: 18, result: ['id1', 'id2', 'id3'] });
    }
    if (url.includes('/api/trade2/fetch/')) {
      return jsonResp({
        result: [
          { listing: { price: { amount: 12, currency: 'exalted' }, indexed: new Date().toISOString(), method: 'psapi' }, item: { name: 'Botas A', typeLine: 'Botas de Couro', ilvl: 70 } },
          { listing: { price: { amount: 15, currency: 'exalted' }, indexed: new Date().toISOString(), method: 'psapi' }, item: { name: 'Botas B', typeLine: 'Botas de Couro', ilvl: 72 } },
          { listing: { price: { amount: 20, currency: 'exalted' }, indexed: new Date().toISOString(), method: 'psapi' }, item: { name: 'Botas C', typeLine: 'Botas de Couro', ilvl: 74 } }
        ]
      });
    }
    return jsonResp({});
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2-market-test-'));
  const engine = new MarketPriceEngine({ cacheDir: tmpDir, fetchImpl: mockFetch });

  // 1. Currency price check (2x Divine Orb)
  const divItem = parsePoeItem('Classe do Item: Moeda Empilhável\nRaridade: Moeda\nOrbe Divino\n--------\nTamanho da Pilha: 2/20');
  const divRes = await engine.checkItemPrice(divItem);
  assert.equal(divRes.ok, true);
  assert.equal(divRes.source, 'poe.ninja');
  assert.equal(divRes.sellFair.primary, '2 Div');
  assert.equal(divRes.verdictTier, 'JACKPOT');

  // 2. Rare Boots price check (mod template matching + Sell/Buy analysis)
  const bootsItem = parsePoeItem([
    'Classe do Item: Botas', 'Raridade: Raro', 'Passos Velozes', 'Botas de Couro',
    '--------', 'Nível do Item: 70', '--------',
    'Velocidade de movimento aumentada em 25%',
    '+80 de vida máxima'
  ].join('\n'));
  const bootsRes = await engine.checkItemPrice(bootsItem);
  assert.equal(bootsRes.ok, true);
  assert.equal(bootsRes.hasData, true);
  assert.equal(bootsRes.sellFair.primary, '15 Ex');
  assert.equal(bootsRes.buyMin.primary, '12 Ex');
  assert.equal(bootsRes.modFilters[0].id, 'explicit.stat_2250533757');
  assert.equal(bootsRes.modFilters[0].min, 20);

  // 3. Buy Simulator preset & query
  const buyPreset = buildBuyPresetForSlot('boots', DEFAULT_BUILD.phases[0]);
  assert.equal(buyPreset.category, 'armour.boots');
  assert.ok(buyPreset.filters.some((f) => f.id === 'pseudo.pseudo_increased_movement_speed'));
  const buyRes = await engine.estimateBuyPrice(buyPreset);
  assert.equal(buyRes.ok, true);
  assert.equal(buyRes.buyMin.primary, '12 Ex');

  // 4. BuildStore persists market history & slot market price
  const st = new BuildStore(tmpDir);
  st.recordMarketCheck(bootsRes);
  assert.equal(st.getMarketHistory().length, 1);
  assert.equal(st.getMarketHistory()[0].itemName, 'Passos Velozes');

  // 5. Stat template index builds cleanly
  const idx = buildStatTemplateIndex([{ id: 'explicit', entries: [{ id: 'explicit.stat_1', text: '# de vida máxima' }] }]);
  const matched = buildModFiltersForItem(bootsItem, idx);
  assert.ok(matched.some((m) => m.id === 'explicit.stat_1'));

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('PT-BR real resistances, Pedra-guia waystone tier, Ctrl+Alt+C annotations and Unidentified Uniques work properly', async () => {
  // 1. Real PoE 2 PT-BR resistance phrasing + Ctrl+Alt+C annotations
  const advBoots = [
    'Classe do Item: Botas',
    'Raridade: Raro',
    'Passos Sombrios',
    'Botas de Couro',
    '--------',
    'Nível do Item: 75',
    '--------',
    '{ Prefix Modifier "Veloz" (Tier: 2) }',
    'Velocidade de movimento aumentada em 25%(20-25)',
    '{ Suffix Modifier "do Dragão" (Tier: 3) }',
    '+34% à resistência a dano de fogo(30-35)',
    '+22% à resistência a dano de caos(20-25)'
  ].join('\n');

  const evalAdv = evaluateClipboardItem(advBoots, DEFAULT_BUILD, 75);
  assert.ok(evalAdv.matchedTags.includes('+Mov'));
  assert.ok(evalAdv.matchedTags.includes('+Res Ele'));
  assert.ok(evalAdv.matchedTags.includes('+Res Caos'));
  assert.equal(evalAdv.item.parsedMods.length, 3);
  assert.equal(evalAdv.item.parsedMods[0].avgValue, 25);

  // 2. Waystone (Pedra-guia) tier parsing + map_filters.map_tier query
  const capturedQueries = [];
  const mockFetch = async (url, opts) => {
    const jsonResp = (obj) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => obj });
    if (url.includes('/data/leagues')) return jsonResp({ result: [{ id: 'TestLeague', realm: 'poe2' }] });
    if (url.includes('poe.ninja')) {
      return jsonResp({
        core: { primary: 'divine', rates: { exalted: 200, chaos: 30 }, items: [] },
        items: [{ id: 'regal', name: 'Regal Orb' }],
        lines: [{ id: 'regal', primaryValue: 0.005, volumePrimaryValue: 1000 }]
      });
    }
    if (url.includes('/data/stats') || url.includes('/data/items')) return jsonResp({ result: [] });
    if (url.includes('/api/trade2/search/')) {
      capturedQueries.push(JSON.parse(opts.body).query);
      return jsonResp({ id: 'q1', total: 5, result: ['a'] });
    }
    if (url.includes('/api/trade2/fetch/')) {
      return jsonResp({ result: [{ listing: { price: { amount: 5, currency: 'exalted' }, indexed: new Date().toISOString() }, item: { typeLine: 'Waystone (Tier 15)', ilvl: 82 } }] });
    }
    return jsonResp({});
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2-v05-test-'));
  const engine = new MarketPriceEngine({ cacheDir: tmpDir, fetchImpl: mockFetch });

  const wsItem = parsePoeItem('Classe do Item: Pedras-guia\nRaridade: Raro\nTrilha Ruim\nPedra-guia (Nível 15)\n--------\nNível do Item: 82');
  assert.equal(wsItem.itemClass, 'Waystones');
  assert.equal(wsItem.waystoneTier, 15);
  await engine.checkItemPrice(wsItem, { manual: true });
  assert.deepEqual(capturedQueries[0].filters.map_filters.filters.map_tier, { min: 15, max: 15 });

  // 3. Unidentified Unique sends query.type + rarity: unique + identified: false (not query.name)
  const unidUniq = parsePoeItem('Classe do Item: Luvas\nRaridade: Único\nBraçadeiras Espinhosas\n--------\nNível do Item: 68\n--------\nNão Identificado');
  assert.equal(unidUniq.unidentified, true);
  await engine.checkItemPrice(unidUniq, { manual: true });
  assert.equal(capturedQueries[1].name, undefined);
  assert.equal(capturedQueries[1].type, 'Braçadeiras Espinhosas');
  assert.equal(capturedQueries[1].filters.type_filters.filters.rarity.option, 'unique');
  assert.equal(capturedQueries[1].filters.misc_filters.filters.identified.option, 'false');

  // 4. PT-BR Orbe Real resolves via poe.ninja alias
  const regal = parsePoeItem('Classe do Item: Moeda Empilhável\nRaridade: Moeda\nOrbe Real\n--------\nTamanho da Pilha: 10/20');
  const regalRes = await engine.checkItemPrice(regal, { manual: true });
  assert.equal(regalRes.source, 'poe.ninja');
  assert.equal(regalRes.sellFair.exalted, 10);

  // 5. PT-BR Patuás class normalizes to Charms
  const charm = parsePoeItem('Classe do Item: Patuás\nRaridade: Mágico\nPatuá de Topázio\n--------\nNível do Item: 30');
  assert.equal(charm.itemClass, 'Charms');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

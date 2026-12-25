'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { parseMobalyticsState, isMobalyticsState } = require('../src/core/mobalytics-variants');
const { parseImportedPayload } = require('../src/core/mobalytics-importer');
const { selectActivePhase } = require('../src/core/phase-selector');
const { parseZoneAct } = require('../src/core/ptbr-dict');
const { parseLogLine } = require('../src/core/client-watcher');
const { buildPlannerPayload, computePassiveProgress } = require('../src/core/build-planner');
const { buildItemCatalogFromTradeData, resolveUniqueInfo, collectBuildGearTargets } = require('../src/core/item-catalog');
const { buildRulesBlock, VALID_POE2_FILTER_CLASSES } = require('../src/core/filter-generator');
const { evaluateClipboardItem } = require('../src/core/item-evaluator');

// Minimal shape of the `__PRELOADED_STATE__` a Mobalytics PoE 2 guide page ships.
function variant(id, gems, passives, gear = {}) {
  return {
    id,
    equipment: gear,
    skillGems: { gems, priorityGems: [] },
    passiveTree: { mainTree: { selectedSlugs: passives }, ascendancyTree: { selectedSlugs: [] } }
  };
}

function gem(name, slug, supports = []) {
  return {
    activeSkill: { name, gemSlug: slug, iconURL: `https://cdn.mobalytics.gg/${slug}.webp` },
    weaponSet: 'set1',
    subSkills: supports.map((s) => ({ gemSlug: s, iconURL: `https://cdn.mobalytics.gg/${s}.webp`, gemType: 'SUPPORT' }))
  };
}

const viper = gem('Viper Strike', 'viper-strike', ['deadly-poison-ii', 'escalating-poison']);
const bv = gem('Blade Vortex', 'blade-vortex', ['excision']);

const FIXTURE = {
  poe2State: {
    apollo: {
      graphqlV2: {
        queries: [{
          state: {
            data: [{
              game: {
                documents: {
                  userGeneratedDocumentBySlug: {
                    data: {
                      slugifiedName: 'test-poison-pathfinder',
                      author: { name: 'Ky' },
                      tags: { data: [{ groupSlug: 'class', name: 'Ranger' }, { groupSlug: 'ascendancy', name: 'Pathfinder' }] },
                      content: [{
                        data: {
                          childrenVariants: [
                            { id: 'twink', title: 'Twink Character' },
                            { id: 'a1', title: 'Act 1 {1}' },
                            { id: 'a2', title: 'Act 2-3 {2}' },
                            { id: 'end', title: 'Campaign End' },
                            { id: 'bv', title: 'BV Swap' }
                          ]
                        }
                      }],
                      data: {
                        name: 'Test Poison Pathfinder',
                        buildVariants: {
                          values: [
                            variant('bv', [bv], ['node-56651', 'node-35234', 'node-49503']),
                            variant('twink', [viper], ['node-56651']),
                            variant('a1', [viper], ['node-56651'], {
                              mainHand: { set1: { commonItem: { name: 'Crone Knife', isUnique: false, itemClassSlug: 'dagger', iconURL: 'x.webp', explicitDescriptions: [{ description: '40% increased Physical Damage' }] } } },
                              gloves: { commonItem: { name: 'Plaguefinger', isUnique: true, itemClassSlug: 'gloves', iconURL: 'p.webp', explicitDescriptions: [] } }
                            }),
                            variant('a2', [viper], ['node-56651', 'node-35234']),
                            variant('end', [viper, bv], ['node-56651', 'node-35234'])
                          ]
                        }
                      }
                    }
                  }
                }
              }
            }]
          }
        }]
      }
    }
  }
};

test('parseMobalyticsState turns each guide variant into a phase in page order', () => {
  assert.equal(isMobalyticsState(FIXTURE), true);
  const b = parseMobalyticsState(FIXTURE, { sourceUrl: 'https://mobalytics.gg/poe-2/builds/test' });

  assert.equal(b.name, 'Test Poison Pathfinder');
  assert.equal(b.ascendancy, 'Pathfinder');
  assert.equal(b.treeMode, 'per-phase');
  assert.deepEqual(b.phases.map((p) => p.short), ['Twink Charact…', 'A1', 'A2-3', 'Campaign End', 'BV Swap']);
  assert.deepEqual(b.phases.map((p) => p.stage), ['alt', 'campaign', 'campaign', 'endgame', 'endgame']);
  assert.deepEqual(b.phases[2].acts, [2, 3]);

  // Levels are sequential across non-alt phases and the last one reaches 100.
  const seq = b.phases.filter((p) => p.stage !== 'alt');
  for (let i = 1; i < seq.length; i++) assert.equal(seq[i].minLevel, seq[i - 1].maxLevel + 1);
  assert.equal(seq[seq.length - 1].maxLevel, 100);
});

test('parseMobalyticsState maps gems, support names, icons, gear and passive hashes', () => {
  const b = parseMobalyticsState(FIXTURE);
  const a1 = b.phases.find((p) => p.short === 'A1');

  assert.equal(a1.skills[0].name, 'Viper Strike');
  assert.equal(a1.skills[0].role, 'main');
  assert.deepEqual(a1.skills[0].supports, ['Deadly Poison II', 'Escalating Poison']);
  assert.equal(a1.skills[0].icon, 'https://cdn.mobalytics.gg/viper-strike.webp');
  assert.equal(a1.skills[0].supportIcons.length, 2);

  assert.equal(a1.gear.weapon.name, 'Crone Knife');
  assert.deepEqual(a1.weaponClasses, ['Daggers']);
  assert.equal(a1.gear.gloves.unique, true);
  assert.deepEqual(a1.uniques, ['Plaguefinger']);

  // node-56651 is "projectiles15" in the game's own ids (what Client.txt reports).
  assert.equal(a1.passiveNodes[0].id, 'projectiles15');

  const bvPhase = b.phases.find((p) => p.short === 'BV Swap');
  assert.ok(bvPhase.passiveNodes.some((n) => n.ascendancy), 'ascendancy node flagged');
});

test('parseImportedPayload accepts the captured page snapshot', () => {
  const b = parseImportedPayload({ title: 'x', url: 'https://mobalytics.gg/poe-2/builds/test', state: FIXTURE });
  assert.equal(b.sourceUrl, 'https://mobalytics.gg/poe-2/builds/test');
  assert.equal(b.phases.length, 5);
  assert.equal(b.phases[1].skills[0].icon, 'https://cdn.mobalytics.gg/viper-strike.webp');
  assert.ok(b.phases[1].gear.weapon);
  assert.equal(b.treeMode, 'per-phase');
});

test('selectActivePhase follows act in campaign, level in endgame, and manual override', () => {
  const b = parseMobalyticsState(FIXTURE);
  const pick = (live, settings = {}) => selectActivePhase(b, live, settings).short;

  assert.equal(pick({ level: 4, actNum: 1 }), 'A1');
  assert.equal(pick({ level: 30, actNum: 3 }), 'A2-3');
  assert.equal(pick({ level: 60, actNum: 6 }), 'A2-3', 'past the last act phase stays on it');
  assert.equal(pick({ level: 66, isEndgame: true }), 'Campaign End');
  assert.equal(pick({ level: 99, isEndgame: true }), 'BV Swap');
  assert.equal(pick({ level: 1 }), 'A1', 'alt phases are never picked automatically');
  assert.equal(pick({ level: 4, actNum: 1 }, { phaseOverride: 'v-twink' }), 'Twink Charact…');
});

test('parseZoneAct gives act numbers and ignores hideouts for progress', () => {
  assert.deepEqual(parseZoneAct('G2_5'), { act: 'A2', actNum: 2, isEndgame: false, transient: false });
  assert.equal(parseZoneAct('C1_3').actNum, 5);
  assert.equal(parseZoneAct('MapCrypt').isEndgame, true);
  assert.equal(parseZoneAct('HideoutFelled').transient, true);

  const ev = parseLogLine('2026/12/19 10:00:00 123 abc [DEBUG Client 1] Generating level 12 area "G2_1" with seed 1');
  assert.equal(ev.actNum, 2);
});

test('per-phase trees: progress uses the active step and .build merges repeated setups', () => {
  const b = parseMobalyticsState(FIXTURE);
  const a2 = b.phases.find((p) => p.short === 'A2-3');

  const prog = computePassiveProgress(b, [{ id: 'projectiles15' }], a2.id);
  assert.equal(prog.totalPlanned, a2.passiveNodes.length);
  assert.equal(prog.matchedAllocated, 1);

  const payload = buildPlannerPayload(b);
  // Viper Strike with the same supports in A1, A2-3 and Campaign End collapses into one entry.
  const vipers = payload.skills.filter((s) => /ViperStrike/.test(s.id));
  assert.equal(vipers.length, 1);
  assert.deepEqual(vipers[0].level_interval, [1, b.phases.find((p) => p.short === 'Campaign End').maxLevel]);
  // The alt (twink) phase is not part of the leveling path.
  assert.ok(!payload.skills.some((s) => /Twink/.test(s.additional_text || '')));
  // Guide gear becomes inventory hints, uniques by name.
  assert.ok(payload.inventory_slots.some((s) => s.unique_name === 'Plaguefinger'));
});

test('item-catalog pairs Trade 2 EN/PT-BR uniques and anchor-aligns base items', () => {
  const enGroups = [
    {
      id: 'armour',
      entries: [
        { type: 'Felt Cap' },
        { type: 'Runeforged Felt Cap' },
        { type: 'Extra Unreleased Base' },
        { type: 'Leather Vest' },
        { type: 'Felt Cap', name: 'Goldrim', flags: { unique: true } },
        { type: 'Leather Vest', name: 'The Wanderer', flags: { unique: true } }
      ]
    }
  ];
  const brGroups = [
    {
      id: 'armour',
      entries: [
        { type: 'Gorro de Feltro' },
        { type: 'Gorro de Feltro Runiforjado' },
        { type: 'Colete de Couro' },
        { type: 'Gorro de Feltro', name: 'Aro de Ouro', flags: { unique: true } },
        { type: 'Colete de Couro', name: 'O Andarilho', flags: { unique: true } }
      ]
    }
  ];

  const cat = buildItemCatalogFromTradeData(brGroups, enGroups);
  assert.equal(cat.uniqueBrToEn['aro de ouro'], 'Goldrim');
  assert.equal(cat.uniqueEnToBr['goldrim'], 'Aro de Ouro');
  assert.deepEqual(cat.uniqueBases['goldrim'], ['Felt Cap']);
  assert.equal(cat.baseBrToEn['colete de couro'], 'Leather Vest');

  const info = resolveUniqueInfo('Goldrim', cat);
  assert.equal(info.primaryBase, 'Felt Cap');
  assert.equal(info.ptBrName, 'Aro de Ouro');
  assert.equal(info.primaryBasePtBr, 'Gorro de Feltro');
});

test('filter-generator emits exact BaseType alerts for build uniques and set gear', () => {
  const b = parseMobalyticsState(FIXTURE);
  // Add Twink gear with Goldrim + Shortbow + Primed Quiver
  const twink = b.phases.find((p) => p.id === 'v-twink');
  twink.uniques = ['Goldrim', 'The Wanderer'];
  twink.weaponClasses = ['Bows'];
  twink.gear = {
    weapon: { name: 'Shortbow', unique: false, itemClass: 'bow', icon: '', mods: [] },
    offhand: { name: 'Primed Quiver', unique: false, itemClass: 'quiver', icon: '', mods: [] },
    helmet: { name: 'Goldrim', unique: true, itemClass: 'helmet', icon: '', mods: [] },
    body: { name: 'The Wanderer', unique: true, itemClass: 'body-armour', icon: '', mods: [] },
    amulet: { name: 'Bloodstone Amulet', unique: false, itemClass: 'amulet', icon: '', mods: [] }
  };

  const targets = collectBuildGearTargets(b, twink);
  assert.equal(targets.activeUniques.length, 2);
  assert.ok(targets.otherUniques.some((u) => u.name === 'Plaguefinger'));
  assert.ok(targets.activeWeapons.some((w) => w.filterBase === 'Shortbow'));

  const { rulesText, summary } = buildRulesBlock(b, 5, twink);
  assert.ok(rulesText.includes('BaseType "Felt Cap" "Leather Vest"'), 'active uniques use exact BaseTypes');
  assert.ok(rulesText.includes('PlayAlertSound 6 300'));
  assert.ok(rulesText.includes('PlayEffect Orange'));
  assert.ok(rulesText.includes('BaseType "Gauze Wraps"'), 'other phase unique Plaguefinger highlighted');
  assert.ok(rulesText.includes('BaseType "Shortbow" "Primed Quiver"'), 'exact set weapons highlighted');
  assert.ok(rulesText.includes('BaseType "Bloodstone Amulet"'), 'exact set armour/jewellery highlighted');
  assert.ok(rulesText.includes('BaseType "Uncut Skill Gem" "Uncut Support Gem" "Uncut Spirit Gem"'), 'uncut gems use BaseType (not invalid Class)');
  assert.ok(!/Rarity\s*[<>]=?/.test(rulesText), 'no invalid Rarity comparison operators');
  for (const m of rulesText.matchAll(/Class\s*==\s*([^\r\n#]+)/g)) {
    for (const q of m[1].matchAll(/"([^"]+)"/g)) {
      assert.ok(VALID_POE2_FILTER_CLASSES.has(q[1]), `invalid PoE 2 filter Class: ${q[1]}`);
    }
  }
  assert.deepEqual(summary.buildWeaponBases, ['Shortbow', 'Primed Quiver']);
});

test('evaluateClipboardItem recognizes PT-BR identified/unidentified build uniques and recommended set bases', () => {
  const b = parseMobalyticsState(FIXTURE);
  const twink = b.phases.find((p) => p.id === 'v-twink');
  twink.uniques = ['Goldrim', 'Plaguefinger'];
  twink.weaponClasses = ['Bows'];
  twink.gear = {
    weapon: { name: 'Shortbow', unique: false, itemClass: 'bow', icon: '', mods: [] },
    helmet: { name: 'Goldrim', unique: true, itemClass: 'helmet', icon: '', mods: [] },
    gloves: { name: 'Plaguefinger', unique: true, itemClass: 'gloves', icon: '', mods: [] }
  };

  // 1. PT-BR Identified Goldrim ("Aro de Ouro")
  const ptGoldrim = [
    'Classe do Item: Elmos',
    'Raridade: Único',
    'Aro de Ouro',
    'Gorro de Feltro',
    '--------',
    'Nível do Item: 12',
    '--------',
    '+35% a todas as resistências elementais'
  ].join('\n');

  const resUniq = evaluateClipboardItem(ptGoldrim, b, 10, twink);
  assert.equal(resUniq.verdict, 'MATCH');
  assert.equal(resUniq.score, 100);
  assert.equal(resUniq.kind, 'unique');
  assert.equal(resUniq.buildItemMatch.kind, 'unique');
  assert.equal(resUniq.buildItemMatch.name, 'Goldrim');

  // 2. PT-BR Unidentified Felt Cap Unique -> detected as potential Goldrim!
  const ptUnidGoldrim = [
    'Classe do Item: Elmos',
    'Raridade: Único',
    'Gorro de Feltro',
    '--------',
    'Nível do Item: 12',
    '--------',
    'Não Identificado'
  ].join('\n');

  const resUnid = evaluateClipboardItem(ptUnidGoldrim, b, 10, twink);
  assert.equal(resUnid.verdict, 'MATCH');
  assert.equal(resUnid.badge, 'UNIQUE DA BUILD?');
  assert.equal(resUnid.buildItemMatch.kind, 'unique_unid');
  assert.equal(resUnid.buildItemMatch.name, 'Goldrim');

  // 3. PT-BR Shortbow ("Arco Curto") matches Twink set base even while in Act 1 (Daggers)
  const a1 = b.phases.find((p) => p.short === 'A1');
  const ptShortbow = [
    'Classe do Item: Arcos',
    'Raridade: Mágico',
    'Arco Curto Veloz',
    '--------',
    'Nível do Item: 5',
    '--------',
    '8% de aumento na Velocidade de Ataque'
  ].join('\n');

  const resBowTwink = evaluateClipboardItem(ptShortbow, b, 5, twink);
  assert.equal(resBowTwink.buildItemMatch.kind, 'base');
  assert.equal(resBowTwink.buildItemMatch.name, 'Shortbow');

  const resBowInA1 = evaluateClipboardItem(ptShortbow, b, 5, a1);
  assert.equal(resBowInA1.verdict, 'FUTURE');
  assert.equal(resBowInA1.buildItemMatch.kind, 'base_other_phase');
  assert.equal(resBowInA1.buildItemMatch.name, 'Shortbow');
});

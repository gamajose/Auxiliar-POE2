'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { parseMobalyticsState, isMobalyticsState } = require('../src/core/mobalytics-variants');
const { parseImportedPayload } = require('../src/core/mobalytics-importer');
const { selectActivePhase } = require('../src/core/phase-selector');
const { parseZoneAct } = require('../src/core/ptbr-dict');
const { parseLogLine } = require('../src/core/client-watcher');
const { buildPlannerPayload, computePassiveProgress } = require('../src/core/build-planner');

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

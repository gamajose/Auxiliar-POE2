'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');

const {
  isMaxrollUrl,
  extractMaxrollPlannerIdFromUrl,
  extractMaxrollProfileIdFromHtml,
  replayPassiveHistory,
  parseMaxrollProfile,
  fetchMaxrollBuild
} = require('../src/core/maxroll-importer');
const {
  isPobbinUrl,
  isPobPayload,
  parsePobCode,
  fetchPobbinBuild
} = require('../src/core/pob-importer');
const { parseImportedPayload } = require('../src/core/mobalytics-importer');
const { selectActivePhase } = require('../src/core/phase-selector');
const { buildPlannerPayload } = require('../src/core/build-planner');
const { buildRulesBlock, VALID_POE2_FILTER_CLASSES } = require('../src/core/filter-generator');

const MOCK_MAXROLL_DB = {
  items: {
    'Metadata/Items/Gem/SkillGemPoisonBurstArrow': { name: 'Poisonburst Arrow', itemClass: 'Active Skill Gem', icon: 'gems/new/rangerpoisonarrowskillgem' },
    'Metadata/Items/Gems/SkillGemLightningArrow': { name: 'Lightning Arrow', itemClass: 'Active Skill Gem', icon: 'gems/new/lightningarrowskillgem' },
    'Metadata/Items/Gems/SupportGemChain': { name: 'Chain I', itemClass: 'Support Skill Gem', icon: 'gems/new/newsupport/chainsupportgem' },
    'Metadata/Items/Gem/SupportGemDeadlyPoison': { name: 'Deadly Poison I', itemClass: 'Support Skill Gem', icon: 'gems/new/newsupport/deadlypoison' },
    'Metadata/Items/Weapons/TwoHandWeapons/Bows/FourBow8': { name: 'Zealot Bow', itemClass: 'Bow', icon: 'weapons/twohandweapons/bows/basetypes/bow08' },
    'Metadata/Items/Weapons/TwoHandWeapons/Bows/FourBow7Endgame': { name: 'Fanatic Bow', itemClass: 'Bow', icon: 'weapons/twohandweapons/bows/basetypes/bow07' },
    'Metadata/Items/Quivers/FourQuiver11': { name: 'Visceral Quiver', itemClass: 'Quiver', icon: 'quivers/basetypes/quivervisceral' },
    'Metadata/Items/Armours/Gloves/FourGlovesDexInt1': { name: 'Gauze Wraps', itemClass: 'Gloves', icon: 'armours/gloves/basetypes/glovesdexint01' },
    'Metadata/Items/Armours/Boots/FourBootsDex8': { name: 'Embroidered Boots', itemClass: 'Boots', icon: 'armours/boots/basetypes/bootsdex01' },
    'Metadata/Items/Flasks/FourCharm1': { name: 'Thawing Charm', itemClass: 'UtilityFlask', icon: 'flasks/charms/charm01' }
  },
  uniques: {
    FourUniqueGlovesDexInt1: { name: 'Plaguefinger', icon: 'armours/gloves/uniques/plaguefinger', base: 'Metadata/Items/Armours/Gloves/FourGlovesDexInt1' },
    FourUniqueBow7: { name: 'Voltaxic Rift', icon: 'weapons/twohandweapons/bows/uniques/voltaxicrift', base: 'Metadata/Items/Weapons/TwoHandWeapons/Bows/FourBow7Endgame' }
  },
  characters: { DexFour: 'Ranger' },
  ascendancies: { Ranger3: 'Pathfinder' }
};

function makeMaxrollProfileFixture() {
  const inner = {
    items: {
      1: { base: 'Metadata/Items/Weapons/TwoHandWeapons/Bows/FourBow8', rarity: 'rare', name: 'Storm Song', stats: { explicit: { 'local_physical_damage_+%': 120, 'local_attack_speed_+%': 18 } } },
      2: { base: 'Metadata/Items/Quivers/FourQuiver11', rarity: 'rare', name: 'Viper Quill', stats: { explicit: { 'damage_+%_with_bow_skills': 50 } } },
      3: { base: 'Metadata/Items/Armours/Gloves/FourGlovesDexInt1', rarity: 'unique', unique: 'FourUniqueGlovesDexInt1', stats: { explicit: { all_damage_can_poison: 1 } } },
      4: { base: 'Metadata/Items/Armours/Boots/FourBootsDex8', rarity: 'rare', stats: { explicit: { 'base_movement_velocity_+%': 30, base_maximum_life: 90 } } },
      5: { base: 'Metadata/Items/Weapons/TwoHandWeapons/Bows/FourBow7Endgame', rarity: 'unique', unique: 'FourUniqueBow7', stats: { explicit: { 'local_attack_speed_+%': 15 } } },
      6: { base: 'Metadata/Items/Flasks/FourCharm1', rarity: 'unique', name: 'Nascent Hope', stats: { explicit: {} } }
    },
    profiles: [
      {
        name: 'Campaign',
        class: 'DexFour',
        ascendancy: 'Ranger3',
        level: 65,
        equipment: {
          active: 0,
          variants: [{
            name: 'Campaign',
            items: { Weapon: 1, Offhand: 2, Gloves: 3, Boots: 4 }
          }]
        },
        skills: {
          steps: [
            {
              name: 'Level 1-22',
              skills: [{ gems: [{ id: 'Metadata/Items/Gems/SkillGemLightningArrow' }, { id: 'Metadata/Items/Gems/SupportGemChain' }] }]
            },
            {
              name: '22-35',
              skills: [{ gems: [{ id: 'Metadata/Items/Gem/SkillGemPoisonBurstArrow' }, { id: 'Metadata/Items/Gem/SupportGemDeadlyPoison' }] }]
            },
            {
              name: '35+',
              skills: [{ gems: [{ id: 'Metadata/Items/Gem/SkillGemPoisonBurstArrow' }, { id: 'Metadata/Items/Gem/SupportGemDeadlyPoison' }, { id: 'Metadata/Items/Gems/SupportGemChain' }] }]
            }
          ]
        },
        passives: {
          active: 0,
          variants: [{
            name: 'Campaign',
            history: [{ add: [56651, 35234, 49503] }, { remove: [49503] }]
          }]
        }
      },
      {
        name: 'Maps',
        class: 'DexFour',
        ascendancy: 'Ranger3',
        level: 95,
        equipment: {
          active: 0,
          variants: [{
            name: 'Maps',
            items: { Weapon: 5, Offhand: 2, Gloves: 3, Boots: 4, Charm1: 6 }
          }]
        },
        skills: {
          steps: [{
            name: 'Maps',
            skills: [{ gems: [{ id: 'Metadata/Items/Gem/SkillGemPoisonBurstArrow' }, { id: 'Metadata/Items/Gem/SupportGemDeadlyPoison' }] }]
          }]
        },
        passives: {
          active: 0,
          variants: [{
            name: 'Maps',
            history: [{ add: [56651, 35234, 49503] }]
          }]
        }
      }
    ]
  };

  return {
    id: 'v12ch0yh',
    game: 'poe2',
    name: 'Poisonburst Arrow Pathfinder',
    class: 'Ranger3',
    user: { username: 'Crouching_Tuna' },
    data: JSON.stringify(inner)
  };
}

test('Maxroll URL and guide HTML profile ID extraction prioritize planner embeds over inline item tooltips', () => {
  assert.equal(isMaxrollUrl('https://maxroll.gg/poe2/build-guides/poisonburst-arrow-pathfinder'), true);
  assert.equal(isMaxrollUrl('https://maxroll.gg/poe2/planner/v12ch0yh'), true);
  assert.equal(isMaxrollUrl('https://maxroll.gg/poe2/pob/abc12345'), true);
  assert.equal(isMaxrollUrl('https://mobalytics.gg/poe-2/builds/test'), false);
  assert.equal(extractMaxrollPlannerIdFromUrl('https://maxroll.gg/poe2/planner/v12ch0yh#2'), 'v12ch0yh');
  assert.equal(extractMaxrollPlannerIdFromUrl('https://maxroll.gg/poe2/planner/community'), null);

  const sampleHtml = [
    '<span class="poe2-item" data-poe2-id="5" data-poe2-profile="43nsu0vt">Sapphire</span>',
    '<span class="poe2-item" data-poe2-id="1" data-poe2-profile="43nsu0vt">Mana Flask</span>',
    '<span class="poe2-item" data-poe2-id="14" data-poe2-profile="43nsu0vt">Against the Darkness</span>',
    '<div class="poe2-embed" data-poe2-profile="v12ch0yh" data-poe2-id="planner" data-poe2-type="skillPriority"></div>',
    '<a href="/poe2/planner/community">Community</a>'
  ].join('\n');

  assert.equal(extractMaxrollProfileIdFromHtml(sampleHtml), 'v12ch0yh');
});

test('replayPassiveHistory handles add, remove, and raw integer steps cleanly', () => {
  const hashes = replayPassiveHistory({
    history: [
      { add: [56651, 35234, 6789] },
      49503,
      { add: [12345], remove: [6789] },
      { remove: [49503] }
    ]
  });
  assert.deepEqual(hashes, [56651, 35234, 12345]);
});

test('parseMaxrollProfile builds full phases, skills, icons, gear, uniques, .build and filter rules', () => {
  const raw = parseMaxrollProfile(makeMaxrollProfileFixture(), MOCK_MAXROLL_DB, {
    sourceUrl: 'https://maxroll.gg/poe2/build-guides/poisonburst-arrow-pathfinder'
  });
  const build = parseImportedPayload(raw);

  assert.equal(build.name, 'Poisonburst Arrow Pathfinder');
  assert.equal(build.author, 'Crouching_Tuna');
  assert.equal(build.class, 'Ranger');
  assert.equal(build.ascendancy, 'Pathfinder');
  assert.equal(build.source, 'maxroll');
  assert.equal(build.treeMode, 'per-phase');
  assert.equal(build.phases.length, 4);

  // Campaign skill steps expanded with automatic level selection
  assert.equal(selectActivePhase(build, { level: 10, actNum: 1 }).label, 'Campaign · Level 1-22');
  assert.equal(selectActivePhase(build, { level: 28, actNum: 3 }).label, 'Campaign · 22-35');
  assert.equal(selectActivePhase(build, { level: 50, actNum: 4 }).label, 'Campaign · 35+');
  assert.equal(selectActivePhase(build, { level: 80, isEndgame: true }).label, 'Maps');

  // Rare gear uses BaseType name (not random rare name) so filter & Ctrl+C base alerts work
  const camp1 = build.phases[0];
  assert.equal(camp1.gear.weapon.name, 'Zealot Bow');
  assert.equal(camp1.gear.offhand.name, 'Visceral Quiver');
  assert.equal(camp1.gear.gloves.name, 'Plaguefinger');
  assert.equal(camp1.gear.gloves.unique, true);
  assert.ok(camp1.skills[0].icon.startsWith('https://assets-ng.maxroll.gg/poe2/icons/'));
  assert.deepEqual(camp1.weaponClasses, ['Bows']);
  assert.equal(camp1.passiveNodes.length, 2); // 49503 was removed in campaign history

  // Maps resolves unnamed unique ID FourUniqueBow7 -> Voltaxic Rift + Charm1 Nascent Hope
  const maps = build.phases[3];
  assert.equal(maps.gear.weapon.name, 'Voltaxic Rift');
  assert.equal(maps.gear.weapon.unique, true);
  assert.ok(maps.uniques.includes('Voltaxic Rift'));
  assert.ok(maps.uniques.includes('Plaguefinger'));
  assert.ok(maps.uniques.includes('Nascent Hope'));
  assert.equal(maps.passiveNodes.length, 3);
  assert.ok(maps.passiveNodes.some((n) => n.ascendancy));

  // Integrates cleanly with .build planner & loot filter generator
  const planner = buildPlannerPayload(build);
  assert.equal(planner.ascendancy, 'Ranger3');
  assert.ok(planner.passives.length >= 3);
  assert.ok(planner.skills.length >= 2);
  assert.ok(planner.inventory_slots.some((s) => s.unique_name === 'Voltaxic Rift'));

  const { rulesText } = buildRulesBlock(build, 80, maps);
  assert.ok(rulesText.includes('BaseType "Visceral Quiver"'));
  assert.ok(rulesText.includes('BaseType "Gauze Wraps"'));
  for (const m of rulesText.matchAll(/Class\s*==\s*([^\r\n#]+)/g)) {
    for (const q of m[1].matchAll(/"([^"]+)"/g)) {
      assert.ok(VALID_POE2_FILTER_CLASSES.has(q[1]), `invalid PoE 2 filter Class: ${q[1]}`);
    }
  }
});

test('fetchMaxrollBuild resolves build guide HTML -> planner profile API with mocked fetch', async () => {
  const fixture = makeMaxrollProfileFixture();
  const mockFetch = async (url) => {
    if (url.includes('/poe2/build-guides/poisonburst-arrow-pathfinder')) {
      return {
        ok: true,
        status: 200,
        text: async () => '<title>Poisonburst Arrow Pathfinder | Maxroll.gg</title><div class="poe2-embed" data-poe2-profile="v12ch0yh" data-poe2-id="planner"></div>'
      };
    }
    if (url.includes('/profiles/load/poe2/v12ch0yh')) {
      return { ok: true, status: 200, json: async () => fixture };
    }
    if (url.includes('data.min.json')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          items: {
            'Metadata/Items/Weapons/TwoHandWeapons/Bows/FourBow8': { name: 'Zealot Bow', item_class: 'Bow', visual_identity: { dds_file: 'bow08' } }
          },
          characters: { DexFour: { name: 'Ranger', ascendancies: { Ranger3: { name: 'Pathfinder' } } } }
        })
      };
    }
    if (url.includes('/profiles/load/poe2/iac3702w')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: JSON.stringify({
            FourUniqueBow7: { name: 'Voltaxic Rift', icon: 'voltaxicrift', variants: [{ base: 'Metadata/Items/Weapons/TwoHandWeapons/Bows/FourBow7Endgame' }] },
            FourUniqueGlovesDexInt1: { name: 'Plaguefinger', icon: 'plaguefinger', variants: [{ base: 'Metadata/Items/Armours/Gloves/FourGlovesDexInt1' }] }
          })
        })
      };
    }
    return { ok: false, status: 404 };
  };

  const build = await fetchMaxrollBuild('https://maxroll.gg/poe2/build-guides/poisonburst-arrow-pathfinder', { fetchFn: mockFetch });
  assert.equal(build.name, 'Poisonburst Arrow Pathfinder');
  assert.equal(build.ascendancy, 'Pathfinder');
  assert.equal(build.phases.length, 4);
});

test('PoB2 share code and pobb.in URL import parse passives, skills, gear, and uniques', async () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="88" className="Ranger" ascendClassName="Pathfinder" />
  <Tree activeSpec="1">
    <Spec title="Campaign" nodes="56651,35234" />
    <Spec title="Endgame" nodes="56651,35234,49503" />
  </Tree>
  <Skills>
    <SkillSet title="Campaign">
      <Skill enabled="true">
        <Gem nameSpec="Poisonburst Arrow" gemId="Metadata/Items/Gem/SkillGemPoisonBurstArrow" enabled="true" />
        <Gem nameSpec="Deadly Poison" gemId="Metadata/Items/Gem/SupportGemDeadlyPoison" enabled="true" />
      </Skill>
    </SkillSet>
    <SkillSet title="Endgame">
      <Skill enabled="true">
        <Gem nameSpec="Poisonburst Arrow" gemId="Metadata/Items/Gem/SkillGemPoisonBurstArrow" enabled="true" />
        <Gem nameSpec="Deadly Poison" gemId="Metadata/Items/Gem/SupportGemDeadlyPoison" enabled="true" />
        <Gem nameSpec="Swift Affliction" gemId="Metadata/Items/Gem/SupportGemSwiftAffliction" enabled="true" />
      </Skill>
    </SkillSet>
  </Skills>
  <Items>
    <Item id="1">
Rarity: UNIQUE
Voltaxic Rift
Fanatic Bow
Implicits: 0
100% of Lightning Damage Converted to Chaos Damage
    </Item>
    <Item id="2">
Rarity: RARE
Viper Quill
Visceral Quiver
Implicits: 1
30% increased Critical Hit Chance for Attacks
+45% increased Damage with Bow Skills
    </Item>
    <ItemSet title="Endgame">
      <Slot name="Weapon 1" itemId="1" />
      <Slot name="Weapon 2" itemId="2" />
    </ItemSet>
  </Items>
</PathOfBuilding2>`;

  const pobCode = zlib.deflateSync(Buffer.from(xml, 'utf8')).toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  assert.equal(isPobPayload(pobCode), true);
  assert.equal(isPobbinUrl('https://pobb.in/abcDEF_123'), true);

  // Direct paste through parseImportedPayload
  const build = parseImportedPayload(pobCode);
  assert.equal(build.source, 'pob');
  assert.equal(build.class, 'Ranger');
  assert.equal(build.ascendancy, 'Pathfinder');
  assert.equal(build.phases.length, 2);
  assert.equal(build.phases[0].label, 'Campaign');
  assert.equal(build.phases[1].label, 'Endgame');
  assert.equal(build.phases[1].skills[0].name, 'Poisonburst Arrow');
  assert.deepEqual(build.phases[1].skills[0].supports, ['Deadly Poison', 'Swift Affliction']);
  assert.equal(build.phases[1].gear.weapon.name, 'Voltaxic Rift');
  assert.equal(build.phases[1].gear.offhand.name, 'Visceral Quiver');
  assert.deepEqual(build.phases[1].weaponClasses, ['Bows']);
  assert.deepEqual(build.phases[1].uniques, ['Voltaxic Rift']);
  assert.equal(build.phases[1].passiveNodes.length, 3);

  // pobb.in URL fetch with mock
  const fetched = await fetchPobbinBuild('https://pobb.in/abcDEF_123', {
    fetchFn: async (u) => {
      assert.equal(u, 'https://pobb.in/abcDEF_123/raw');
      return { ok: true, status: 200, text: async () => pobCode };
    }
  });
  assert.equal(fetched.sourceUrl, 'https://pobb.in/abcDEF_123');
  assert.equal(fetched.phases.length, 2);
});

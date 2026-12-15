'use strict';

/**
 * Starter preset for Ky's Acidic Concoction -> Blade Vortex Pathfinder (PoE 2).
 * Users can update or replace this anytime by opening any Mobalytics build
 * in the built-in browser window and clicking "Capturar", or by pasting JSON/text.
 */
const DEFAULT_BUILD = {
  id: 'acidic-concoction-pathfinder',
  name: 'Acidic Concoction Pathfinder',
  class: 'Ranger',
  ascendancy: 'Pathfinder',
  sourceUrl: 'https://mobalytics.gg/poe-2/builds/acidic-concoction-pathfinder',
  updatedAt: '2026-12-15',
  phases: [
    {
      id: 'p1',
      label: 'LV 1-21',
      short: 'A1-2',
      minLevel: 1,
      maxLevel: 21,
      weaponClasses: ['Daggers', 'Bows'],
      avoidBases: ['Moon Dagger'],
      armourClasses: ['Body Armours', 'Boots', 'Gloves', 'Helmets'],
      jewelleryClasses: ['Rings', 'Amulets', 'Belts', 'Quivers'],
      uniques: [],
      skills: [
        {
          name: 'Viper Strike',
          role: 'main',
          supports: ['Escalating Poison', 'Swift Affliction', 'Brutality']
        },
        {
          name: 'Toxic Growth',
          role: 'clear',
          supports: ['Poison', 'Pierce']
        },
        {
          name: 'Herald of Plague',
          role: 'spirit',
          supports: ['Chaos Attunement', 'Magnified Effect']
        }
      ],
      statPriorities: {
        weapon: ['phys_dmg', 'attack_speed', 'poison', 'chaos_dmg', 'skill_level'],
        armour: ['life', 'evasion', 'res_ele', 'move_speed', 'dex'],
        jewellery: ['phys_dmg', 'life', 'res_ele', 'attack_speed', 'dex', 'mana']
      },
      passiveTargets: [
        'exploiting_elemental_ailments10',
        'exploiting_elemental_ailments9_',
        'poison',
        'ailment',
        'attack_speed',
        'chaos'
      ]
    },
    {
      id: 'p2',
      label: 'LV 22-44',
      short: 'A3-4',
      minLevel: 22,
      maxLevel: 44,
      weaponClasses: ['Daggers'],
      avoidBases: ['Moon Dagger'],
      armourClasses: ['Body Armours', 'Boots', 'Gloves', 'Helmets'],
      jewelleryClasses: ['Rings', 'Amulets', 'Belts'],
      uniques: ['Snakebite', 'Plaguefinger'],
      skills: [
        {
          name: 'Acidic Concoction',
          role: 'main',
          supports: ['Concentrated Effect', 'Swift Affliction', 'Chaos Mastery']
        },
        {
          name: 'Viper Strike',
          role: 'boss',
          supports: ['Brutality II', 'Swift Affliction II', 'Escalating Poison']
        },
        {
          name: 'Blade Vortex',
          role: 'clear',
          supports: ['Unleash', 'Poison', 'Persistence']
        },
        {
          name: 'Herald of Plague',
          role: 'spirit',
          supports: ['Magnified Effect', 'Chaos Attunement']
        }
      ],
      statPriorities: {
        weapon: ['phys_dmg', 'attack_speed', 'poison', 'skill_level', 'chaos_dmg'],
        armour: ['life', 'res_ele', 'evasion', 'move_speed', 'spirit'],
        jewellery: ['phys_dmg', 'life', 'res_ele', 'attack_speed', 'res_chaos', 'mana']
      },
      passiveTargets: ['brew_concoction', 'poison', 'ailment', 'evasion', 'flask']
    },
    {
      id: 'p3',
      label: 'LV 45-64',
      short: 'CRUEL',
      minLevel: 45,
      maxLevel: 64,
      weaponClasses: ['Daggers'],
      avoidBases: ['Moon Dagger'],
      armourClasses: ['Body Armours', 'Boots', 'Gloves', 'Helmets'],
      jewelleryClasses: ['Rings', 'Amulets', 'Belts'],
      uniques: ['Snakebite', 'Plaguefinger', 'Ming\'s Heart'],
      skills: [
        {
          name: 'Acidic Concoction',
          role: 'main',
          supports: ['Swift Affliction II', 'Concentrated Effect', 'Deadly Poison']
        },
        {
          name: 'Viper Strike',
          role: 'boss',
          supports: ['Brutality II', 'Swift Affliction II', 'Escalating Poison']
        },
        {
          name: 'Blade Vortex',
          role: 'clear',
          supports: ['Unleash', 'Persistence', 'Deadly Poison']
        },
        {
          name: 'Shroud',
          role: 'utility',
          supports: ['Beguiling Shades']
        },
        {
          name: 'Herald of Plague',
          role: 'spirit',
          supports: ['Magnified Effect', 'Chaos Attunement']
        }
      ],
      statPriorities: {
        weapon: ['phys_dmg', 'attack_speed', 'poison', 'skill_level', 'chaos_dmg'],
        armour: ['life', 'res_ele', 'res_chaos', 'evasion', 'move_speed', 'spirit'],
        jewellery: ['phys_dmg', 'life', 'res_ele', 'res_chaos', 'attack_speed', 'flask']
      },
      passiveTargets: ['brew_concoction', 'necrotic', 'poison', 'ailment', 'flask']
    },
    {
      id: 'p4',
      label: 'LV 65+',
      short: 'END',
      minLevel: 65,
      maxLevel: 100,
      weaponClasses: ['Daggers'],
      avoidBases: ['Moon Dagger'],
      armourClasses: ['Body Armours', 'Boots', 'Gloves', 'Helmets'],
      jewelleryClasses: ['Rings', 'Amulets', 'Belts'],
      uniques: ['Snakebite', 'Plaguefinger', 'Ming\'s Heart', 'Olroth\'s Resolve'],
      skills: [
        {
          name: 'Acidic Concoction',
          role: 'main',
          supports: ['Swift Affliction II', 'Concentrated Effect', 'Deadly Poison', 'Chaos Mastery']
        },
        {
          name: 'Viper Strike',
          role: 'boss',
          supports: ['Brutality II', 'Swift Affliction II', 'Escalating Poison', 'Martial Tempo']
        },
        {
          name: 'Blade Vortex',
          role: 'clear',
          supports: ['Unleash', 'Persistence', 'Deadly Poison', 'Magnified Effect']
        },
        {
          name: 'Shroud',
          role: 'utility',
          supports: ['Beguiling Shades', 'Ingenuity']
        },
        {
          name: 'Herald of Plague',
          role: 'spirit',
          supports: ['Magnified Effect', 'Chaos Attunement', 'Clarity']
        }
      ],
      statPriorities: {
        weapon: ['phys_dmg', 'attack_speed', 'poison', 'skill_level', 'chaos_dmg'],
        armour: ['life', 'res_ele', 'res_chaos', 'evasion', 'move_speed', 'spirit'],
        jewellery: ['phys_dmg', 'life', 'res_ele', 'res_chaos', 'attack_speed', 'skill_level', 'flask']
      },
      passiveTargets: ['brew_concoction', 'necrotic', 'poison', 'ailment', 'flask', 'evasion']
    }
  ]
};

module.exports = { DEFAULT_BUILD };

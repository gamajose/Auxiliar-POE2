'use strict';

/**
 * Starter preset for Ky's Acidic Concoction -> Blade Vortex Pathfinder (PoE 2).
 * Includes a verified, graph-connected Passive Skill Tree + Pathfinder Ascendancy
 * path (LV 1 -> Endgame) ready for PoE 2's native in-game Build Planner (.build).
 */
const DEFAULT_BUILD = {
  "id": "acidic-concoction-pathfinder",
  "name": "Acidic Concoction Pathfinder",
  "class": "Ranger",
  "ascendancy": "Pathfinder",
  "sourceUrl": "https://mobalytics.gg/poe-2/builds/acidic-concoction-pathfinder",
  "updatedAt": "2026-12-15",
  "phases": [
    {
      "id": "p1",
      "label": "LV 1-21",
      "short": "A1-2",
      "minLevel": 1,
      "maxLevel": 21,
      "weaponClasses": [
        "Daggers",
        "Bows"
      ],
      "avoidBases": [
        "Moon Dagger"
      ],
      "armourClasses": [
        "Body Armours",
        "Boots",
        "Gloves",
        "Helmets"
      ],
      "jewelleryClasses": [
        "Rings",
        "Amulets",
        "Belts",
        "Quivers"
      ],
      "uniques": [],
      "skills": [
        {
          "name": "Viper Strike",
          "role": "main",
          "supports": [
            "Escalating Poison",
            "Swift Affliction",
            "Brutality"
          ]
        },
        {
          "name": "Toxic Growth",
          "role": "clear",
          "supports": [
            "Poison",
            "Pierce"
          ]
        },
        {
          "name": "Herald of Plague",
          "role": "spirit",
          "supports": [
            "Chaos Attunement",
            "Magnified Effect"
          ]
        }
      ],
      "statPriorities": {
        "weapon": [
          "phys_dmg",
          "attack_speed",
          "poison",
          "chaos_dmg",
          "skill_level"
        ],
        "armour": [
          "life",
          "evasion",
          "res_ele",
          "move_speed",
          "dex"
        ],
        "jewellery": [
          "phys_dmg",
          "life",
          "res_ele",
          "attack_speed",
          "dex",
          "mana"
        ]
      },
      "passiveTargets": [
        "exploiting_elemental_ailments10",
        "exploiting_elemental_ailments9_",
        "poison",
        "ailment",
        "attack_speed",
        "chaos"
      ],
      "passiveNodes": [
        {
          "id": "projectiles15",
          "name": "Projectile Damage"
        },
        {
          "id": "projectiles22",
          "name": "Projectile Damage"
        },
        {
          "id": "projectiles8",
          "name": "Projectile Damage"
        },
        {
          "id": "projectiles14",
          "name": "Projectile Damage"
        },
        {
          "id": "ranger_huntress_notable2",
          "name": "Honed Instincts",
          "notable": true,
          "stats": "8% increased Projectile Speed · 8% increased Attack Speed · +10 to Dexterity"
        },
        {
          "id": "exploiting_elemental_ailments8",
          "name": "Ailment Chance"
        },
        {
          "id": "exploiting_elemental_ailments10",
          "name": "Vile Wounds",
          "notable": true,
          "stats": "33% increased Damage with Hits against Enemies affected by Ailments"
        },
        {
          "id": "exploiting_elemental_ailments9_",
          "name": "Ailment Chance"
        },
        {
          "id": "dexterity19",
          "name": "Attribute"
        },
        {
          "id": "dexterity36",
          "name": "Attribute"
        },
        {
          "id": "poison17",
          "name": "Poison Damage"
        },
        {
          "id": "poison15",
          "name": "Poison Duration"
        },
        {
          "id": "poison14",
          "name": "Poison Damage"
        },
        {
          "id": "poison18",
          "name": "Crippling Toxins",
          "notable": true,
          "stats": "25% chance for Attacks to Maim on Hit against Poisoned Enemies · 25% increased Magnitude of Poison you inflict"
        },
        {
          "id": "dexterity20",
          "name": "Attribute"
        },
        {
          "id": "attributes29",
          "name": "Attribute"
        },
        {
          "id": "dexterity34",
          "name": "Attribute"
        },
        {
          "id": "poison3",
          "name": "Poison Damage"
        },
        {
          "id": "poison19",
          "name": "Poison Damage"
        },
        {
          "id": "poison28",
          "name": "Lasting Toxins",
          "notable": true,
          "stats": "10% increased Skill Effect Duration · 40% increased Poison Duration"
        },
        {
          "id": "poison37",
          "name": "Poison Duration"
        },
        {
          "id": "poison30",
          "name": "Stacking Toxins",
          "notable": true,
          "stats": "Targets can be affected by +1 of your Poisons at the same time · 20% reduced Magnitude of Poison you inflict"
        },
        {
          "id": "flasks20_",
          "name": "Life and Mana Flask Recovery"
        },
        {
          "id": "flasks21",
          "name": "Combat Alchemy",
          "notable": true,
          "stats": "10% chance for Flasks you use to not consume Charges · 20% increased Life and Mana Recovery from Flasks"
        }
      ]
    },
    {
      "id": "p2",
      "label": "LV 22-44",
      "short": "A3-4",
      "minLevel": 22,
      "maxLevel": 44,
      "weaponClasses": [
        "Daggers"
      ],
      "avoidBases": [
        "Moon Dagger"
      ],
      "armourClasses": [
        "Body Armours",
        "Boots",
        "Gloves",
        "Helmets"
      ],
      "jewelleryClasses": [
        "Rings",
        "Amulets",
        "Belts"
      ],
      "uniques": [
        "Snakebite",
        "Plaguefinger"
      ],
      "skills": [
        {
          "name": "Acidic Concoction",
          "role": "main",
          "supports": [
            "Concentrated Effect",
            "Swift Affliction",
            "Chaos Mastery"
          ]
        },
        {
          "name": "Viper Strike",
          "role": "boss",
          "supports": [
            "Brutality II",
            "Swift Affliction II",
            "Escalating Poison"
          ]
        },
        {
          "name": "Blade Vortex",
          "role": "clear",
          "supports": [
            "Unleash",
            "Poison",
            "Persistence"
          ]
        },
        {
          "name": "Herald of Plague",
          "role": "spirit",
          "supports": [
            "Magnified Effect",
            "Chaos Attunement"
          ]
        }
      ],
      "statPriorities": {
        "weapon": [
          "phys_dmg",
          "attack_speed",
          "poison",
          "skill_level",
          "chaos_dmg"
        ],
        "armour": [
          "life",
          "res_ele",
          "evasion",
          "move_speed",
          "spirit"
        ],
        "jewellery": [
          "phys_dmg",
          "life",
          "res_ele",
          "attack_speed",
          "res_chaos",
          "mana"
        ]
      },
      "passiveTargets": [
        "brew_concoction",
        "poison",
        "ailment",
        "evasion",
        "flask"
      ],
      "passiveNodes": [
        {
          "id": "dexterity21",
          "name": "Attribute"
        },
        {
          "id": "flasks23",
          "name": "Flask Charges Gained"
        },
        {
          "id": "flasks24",
          "name": "Cautious Concoctions",
          "notable": true,
          "stats": "15% increased Flask Effect Duration · 15% increased Flask Charges gained"
        },
        {
          "id": "dexterity38",
          "name": "Attribute"
        },
        {
          "id": "attack51",
          "name": "Attack Damage and Speed"
        },
        {
          "id": "attack48",
          "name": "Attack Speed"
        },
        {
          "id": "attack46",
          "name": "Imbibed Power",
          "notable": true,
          "stats": "6% increased Attack Speed during any Flask Effect · 25% increased Damage during any Flask Effect"
        },
        {
          "id": "ailments42",
          "name": "Ailment Chance"
        },
        {
          "id": "ailments41_",
          "name": "Ailment Chance"
        },
        {
          "id": "ailments43",
          "name": "Intense Dose",
          "notable": true,
          "stats": "20% increased chance to inflict Ailments · 15% increased Duration of Damaging Ailments on Enemies"
        },
        {
          "id": "ailments44",
          "name": "Ailment Chance and Duration"
        },
        {
          "id": "ailments45",
          "name": "Ailment Chance and Duration"
        },
        {
          "id": "ailments39_",
          "name": "Wasting",
          "notable": true,
          "stats": "15% increased Duration of Damaging Ailments on Enemies · 30% increased Damage with Hits against Enemies affected by Ailments"
        },
        {
          "id": "flasks19_",
          "name": "Life and Mana Flask Recovery"
        },
        {
          "id": "ranger_huntress_notable1",
          "name": "Blur",
          "notable": true,
          "stats": "4% increased Movement Speed · 20% increased Evasion Rating · +10 to Dexterity"
        },
        {
          "id": "evasion4",
          "name": "Evasion and Reduced Movement Penalty"
        },
        {
          "id": "evasion39",
          "name": "Catlike Agility",
          "notable": true,
          "stats": "25% increased Evasion Rating · 40% increased Evasion Rating if you've Dodge Rolled Recently · 3% reduced Movement Speed Penalty from using Skills while moving"
        },
        {
          "id": "AscendancyRanger3Start",
          "name": "Pathfinder",
          "ascendancy": true
        },
        {
          "id": "AscendancyRanger3Small7",
          "name": "Mana Flask Charges",
          "ascendancy": true,
          "stats": "20% increased Mana Flask Charges gained"
        },
        {
          "id": "AscendancyRanger3Notable7_Choice",
          "name": "Brew Concoction",
          "notable": true,
          "ascendancy": true
        },
        {
          "id": "AscendancyRanger3Notable7_4",
          "name": "Acidic Concoction",
          "notable": true,
          "ascendancy": true,
          "stats": "Grants Skill: Acidic Concoction"
        },
        {
          "id": "AscendancyRanger3Small1",
          "name": "Poison Effect",
          "ascendancy": true,
          "stats": "12% increased Magnitude of Poison you inflict"
        },
        {
          "id": "AscendancyRanger3Notable4",
          "name": "Overwhelming Toxicity",
          "notable": true,
          "ascendancy": true,
          "stats": "Double the number of your Poisons that targets can be affected by at the same time · 50% less Poison Duration"
        }
      ]
    },
    {
      "id": "p3",
      "label": "LV 45-64",
      "short": "CRUEL",
      "minLevel": 45,
      "maxLevel": 64,
      "weaponClasses": [
        "Daggers"
      ],
      "avoidBases": [
        "Moon Dagger"
      ],
      "armourClasses": [
        "Body Armours",
        "Boots",
        "Gloves",
        "Helmets"
      ],
      "jewelleryClasses": [
        "Rings",
        "Amulets",
        "Belts"
      ],
      "uniques": [
        "Snakebite",
        "Plaguefinger",
        "Ming's Heart"
      ],
      "skills": [
        {
          "name": "Acidic Concoction",
          "role": "main",
          "supports": [
            "Swift Affliction II",
            "Concentrated Effect",
            "Deadly Poison"
          ]
        },
        {
          "name": "Viper Strike",
          "role": "boss",
          "supports": [
            "Brutality II",
            "Swift Affliction II",
            "Escalating Poison"
          ]
        },
        {
          "name": "Blade Vortex",
          "role": "clear",
          "supports": [
            "Unleash",
            "Persistence",
            "Deadly Poison"
          ]
        },
        {
          "name": "Shroud",
          "role": "utility",
          "supports": [
            "Beguiling Shades"
          ]
        },
        {
          "name": "Herald of Plague",
          "role": "spirit",
          "supports": [
            "Magnified Effect",
            "Chaos Attunement"
          ]
        }
      ],
      "statPriorities": {
        "weapon": [
          "phys_dmg",
          "attack_speed",
          "poison",
          "skill_level",
          "chaos_dmg"
        ],
        "armour": [
          "life",
          "res_ele",
          "res_chaos",
          "evasion",
          "move_speed",
          "spirit"
        ],
        "jewellery": [
          "phys_dmg",
          "life",
          "res_ele",
          "res_chaos",
          "attack_speed",
          "flask"
        ]
      },
      "passiveTargets": [
        "brew_concoction",
        "necrotic",
        "poison",
        "ailment",
        "flask"
      ],
      "passiveNodes": [
        {
          "id": "poison20",
          "name": "Poison Chance"
        },
        {
          "id": "poison21",
          "name": "Poison Chance"
        },
        {
          "id": "dexterity57",
          "name": "Attribute"
        },
        {
          "id": "attributes74",
          "name": "Attribute"
        },
        {
          "id": "companions57__",
          "name": "Evasion and Companion Movement Speed"
        },
        {
          "id": "companions55",
          "name": "Bond of the Cat",
          "notable": true,
          "stats": "Companions have 20% increased Movement Speed · 5% reduced Movement Speed Penalty from using Skills while moving"
        },
        {
          "id": "companions56",
          "name": "Evasion and Companion Movement Speed"
        },
        {
          "id": "dexterity12_",
          "name": "Attribute"
        },
        {
          "id": "dexterity54",
          "name": "Attribute"
        },
        {
          "id": "dexterity55",
          "name": "Attribute"
        },
        {
          "id": "dexterity52",
          "name": "Attribute"
        },
        {
          "id": "dexterity51",
          "name": "Attribute"
        },
        {
          "id": "heralds12_",
          "name": "Herald Damage"
        },
        {
          "id": "heralds10",
          "name": "Herald Damage"
        },
        {
          "id": "heralds20",
          "name": "Agonising Calamity",
          "notable": true,
          "stats": "40% increased Chaos Damage while affected by Herald of Plague · 40% increased Physical Damage while affected by Herald of Blood"
        },
        {
          "id": "evasion17_",
          "name": "Evasion"
        },
        {
          "id": "evasion31",
          "name": "Escape Velocity",
          "notable": true,
          "stats": "3% increased Movement Speed · 30% increased Evasion Rating"
        },
        {
          "id": "dexterity39",
          "name": "Attribute"
        },
        {
          "id": "attack_speed57",
          "name": "Attack Speed"
        },
        {
          "id": "attack_speed58",
          "name": "Attack Speed"
        },
        {
          "id": "attack_speed60_",
          "name": "Agile Succession",
          "notable": true,
          "stats": "6% increased Attack Speed · 30% increased Evasion Rating if you have Hit an Enemy Recently"
        },
        {
          "id": "dexterity67_",
          "name": "Attribute"
        },
        {
          "id": "dexterity68",
          "name": "Attribute"
        },
        {
          "id": "dexterity66",
          "name": "Attribute"
        },
        {
          "id": "dexterity65_",
          "name": "Attribute"
        },
        {
          "id": "strength87",
          "name": "Attribute"
        },
        {
          "id": "flasks15",
          "name": "Flask Charges Gained"
        },
        {
          "id": "flasks13",
          "name": "Flask and Charm Charges Gained"
        },
        {
          "id": "flasks12",
          "name": "Flask and Charm Charges Gained"
        },
        {
          "id": "flasks9",
          "name": "Efficient Alchemy",
          "notable": true,
          "stats": "20% increased Flask and Charm Charges gained · 40% increased Life and Mana Recovery from Flasks while you have an active Charm"
        },
        {
          "id": "AscendancyRanger3Small5",
          "name": "Evasion",
          "ascendancy": true,
          "stats": "20% increased Evasion Rating"
        },
        {
          "id": "AscendancyRanger3Notable5",
          "name": "Sustainable Practices",
          "notable": true,
          "ascendancy": true,
          "stats": "50% of Evasion Rating also grants Elemental Damage reduction"
        }
      ]
    },
    {
      "id": "p4",
      "label": "LV 65+",
      "short": "END",
      "minLevel": 65,
      "maxLevel": 100,
      "weaponClasses": [
        "Daggers"
      ],
      "avoidBases": [
        "Moon Dagger"
      ],
      "armourClasses": [
        "Body Armours",
        "Boots",
        "Gloves",
        "Helmets"
      ],
      "jewelleryClasses": [
        "Rings",
        "Amulets",
        "Belts"
      ],
      "uniques": [
        "Snakebite",
        "Plaguefinger",
        "Ming's Heart",
        "Olroth's Resolve"
      ],
      "skills": [
        {
          "name": "Acidic Concoction",
          "role": "main",
          "supports": [
            "Swift Affliction II",
            "Concentrated Effect",
            "Deadly Poison",
            "Chaos Mastery"
          ]
        },
        {
          "name": "Viper Strike",
          "role": "boss",
          "supports": [
            "Brutality II",
            "Swift Affliction II",
            "Escalating Poison",
            "Martial Tempo"
          ]
        },
        {
          "name": "Blade Vortex",
          "role": "clear",
          "supports": [
            "Unleash",
            "Persistence",
            "Deadly Poison",
            "Magnified Effect"
          ]
        },
        {
          "name": "Shroud",
          "role": "utility",
          "supports": [
            "Beguiling Shades",
            "Ingenuity"
          ]
        },
        {
          "name": "Herald of Plague",
          "role": "spirit",
          "supports": [
            "Magnified Effect",
            "Chaos Attunement",
            "Clarity"
          ]
        }
      ],
      "statPriorities": {
        "weapon": [
          "phys_dmg",
          "attack_speed",
          "poison",
          "skill_level",
          "chaos_dmg"
        ],
        "armour": [
          "life",
          "res_ele",
          "res_chaos",
          "evasion",
          "move_speed",
          "spirit"
        ],
        "jewellery": [
          "phys_dmg",
          "life",
          "res_ele",
          "res_chaos",
          "attack_speed",
          "skill_level",
          "flask"
        ]
      },
      "passiveTargets": [
        "brew_concoction",
        "necrotic",
        "poison",
        "ailment",
        "flask",
        "evasion"
      ],
      "passiveNodes": [
        {
          "id": "dexterity58",
          "name": "Attribute"
        },
        {
          "id": "dexterity59",
          "name": "Attribute"
        },
        {
          "id": "dexterity41",
          "name": "Attribute"
        },
        {
          "id": "attributes22_",
          "name": "Attribute"
        },
        {
          "id": "attributes35",
          "name": "Attribute"
        },
        {
          "id": "attributes75",
          "name": "Attribute"
        },
        {
          "id": "poison24_",
          "name": "Poison Duration"
        },
        {
          "id": "poison22",
          "name": "Poison Chance"
        },
        {
          "id": "poison25",
          "name": "Poison Duration"
        },
        {
          "id": "poison27",
          "name": "Leeching Toxins",
          "notable": true,
          "stats": "30% increased Magnitude of Poison you inflict · Recover 2% of maximum Life on Killing a Poisoned Enemy"
        },
        {
          "id": "evasion_and_energy_shield30",
          "name": "Evasion and Energy Shield"
        },
        {
          "id": "evasion_and_energy_shield36",
          "name": "Evasion and Energy Shield"
        },
        {
          "id": "evasion_and_energy_shield32",
          "name": "Evasion and Energy Shield"
        },
        {
          "id": "evasion_and_energy_shield33",
          "name": "Deflection and Energy Shield Delay"
        },
        {
          "id": "dexterity47",
          "name": "Attribute"
        },
        {
          "id": "attributes11",
          "name": "Attribute"
        },
        {
          "id": "dexterity48",
          "name": "Attribute"
        },
        {
          "id": "poison7",
          "name": "Poison Duration"
        },
        {
          "id": "poison2",
          "name": "Poison Damage"
        },
        {
          "id": "poison4",
          "name": "Poison Damage"
        },
        {
          "id": "poison9",
          "name": "Escalating Toxins",
          "notable": true,
          "stats": "10% increased Poison Duration for each Poison you have inflicted Recently, up to a maximum of 100%"
        },
        {
          "id": "evasion19",
          "name": "Slow Effect on You"
        },
        {
          "id": "evasion30",
          "name": "Freedom of Movement",
          "notable": true,
          "stats": "20% increased Evasion Rating · 10% reduced Slowing Potency of Debuffs on You · 5% reduced Movement Speed Penalty from using Skills while moving"
        },
        {
          "id": "evasion20",
          "name": "Slow Effect on You"
        },
        {
          "id": "dexterity61",
          "name": "Attribute"
        },
        {
          "id": "attack_speed17",
          "name": "Attack Speed and Flask Duration"
        },
        {
          "id": "attack_speed16",
          "name": "Attack Speed and Flask Duration"
        },
        {
          "id": "attack_speed15",
          "name": "Attack Speed and Flask Duration"
        },
        {
          "id": "attack_speed31",
          "name": "Stimulants",
          "notable": true,
          "stats": "16% increased Attack Speed during any Flask Effect"
        },
        {
          "id": "AscendancyRanger3Small4",
          "name": "Skill Speed",
          "ascendancy": true,
          "stats": "4% increased Skill Speed"
        },
        {
          "id": "AscendancyRanger3Notable2",
          "name": "Relentless Pursuit",
          "notable": true,
          "ascendancy": true,
          "stats": "Your speed is unaffected by Slows"
        }
      ]
    }
  ]
};

module.exports = { DEFAULT_BUILD };

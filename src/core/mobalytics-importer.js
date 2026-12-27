'use strict';

const { DEFAULT_BUILD } = require('./default-build');
const { normalizeItemClass } = require('./ptbr-dict');
const { isOfficialBuildFile, parseOfficialBuildFile } = require('./build-planner');
const { isMobalyticsState, parseMobalyticsState } = require('./mobalytics-variants');
const { isMaxrollProfile, parseMaxrollProfile } = require('./maxroll-importer');
const { isPobPayload, parsePobCode } = require('./pob-importer');

/**
 * Known PoE 2 skill / support keywords for smart text & DOM extraction
 * when capturing a build from an open Mobalytics browser page or pasted text.
 */
const KNOWN_WEAPONS = [
  'Daggers', 'Bows', 'Crossbows', 'Quarterstaves', 'Staves', 'Wands',
  'Sceptres', 'Spears', 'One Hand Maces', 'Two Hand Maces',
  'One Hand Swords', 'Two Hand Swords', 'Flails', 'Claws'
];

const WEAPON_SINGULAR_MAP = {
  dagger: 'Daggers',
  bow: 'Bows',
  crossbow: 'Crossbows',
  quarterstaff: 'Quarterstaves',
  staff: 'Staves',
  wand: 'Wands',
  sceptre: 'Sceptres',
  spear: 'Spears',
  mace: 'One Hand Maces',
  sword: 'One Hand Swords',
  flail: 'Flails',
  claw: 'Claws'
};

const ASCENDANCIES = [
  'Pathfinder', 'Deadeye', 'Stormweaver', 'Chronomancer', 'Infernalist',
  'Blood Mage', 'Witchhunter', 'Gemling Legionnaire', 'Invoker',
  'Acolyte of Chayula', 'Titan', 'Warbringer', 'Smith of Kitava',
  'Amazon', 'Ritualist', 'Lich', 'Tactician'
];

const STAT_KEYWORDS = [
  { id: 'phys_dmg', rx: /\b(physical damage|flat phys|phys dmg|dano f[ií]sico)\b/i },
  { id: 'chaos_dmg', rx: /\b(chaos damage|dano de caos)\b/i },
  { id: 'attack_speed', rx: /\b(attack speed|velocidade de ataque)\b/i },
  { id: 'poison', rx: /\b(poison|ailment magnitude|veneno|afec[cç][õo]es)\b/i },
  { id: 'skill_level', rx: /\b(\+\d+.*skill|level of.*skills|gem level)\b/i },
  { id: 'life', rx: /\b(maximum life|max life|vida m[áa]xima)\b/i },
  { id: 'evasion', rx: /\b(evasion|evas[ãa]o)\b/i },
  { id: 'es', rx: /\b(energy shield|escudo de energia)\b/i },
  { id: 'res_ele', rx: /\b(elemental resistance|fire resistance|cold resistance|lightning resistance|resist[êe]ncia)\b/i },
  { id: 'res_chaos', rx: /\b(chaos resistance|resist[êe]ncia a caos)\b/i },
  { id: 'move_speed', rx: /\b(movement speed|velocidade de movimento)\b/i },
  { id: 'spirit', rx: /\b(spirit|esp[ií]rito)\b/i },
  { id: 'mana', rx: /\b(mana|mana regen)\b/i },
  { id: 'flask', rx: /\b(flask|frasco)\b/i },
  { id: 'crit', rx: /\b(critical|crit chance|crit damage|cr[ií]tico)\b/i }
];

function slugify(text) {
  return String(text || 'custom-build')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'custom-build';
}

function normalizeBuildSchema(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Build inválida');
  }
  const name = String(raw.name || 'PoE 2 Build').trim();
  const phases = Array.isArray(raw.phases) && raw.phases.length
    ? raw.phases.map((p, idx) => ({
        id: p.id || `p${idx + 1}`,
        label: p.label || (idx === 0 ? 'LV 1-21' : idx === 1 ? 'LV 22-44' : idx === 2 ? 'LV 45-64' : 'LV 65+'),
        short: p.short || `P${idx + 1}`,
        minLevel: Number.isFinite(Number(p.minLevel)) ? Number(p.minLevel) : idx * 22 + 1,
        maxLevel: Number.isFinite(Number(p.maxLevel)) ? Number(p.maxLevel) : idx === 3 ? 100 : (idx + 1) * 22,
        weaponClasses: (p.weaponClasses || ['Daggers']).map(normalizeItemClass),
        avoidBases: Array.isArray(p.avoidBases) ? p.avoidBases : [],
        armourClasses: (p.armourClasses || ['Body Armours', 'Boots', 'Gloves', 'Helmets']).map(normalizeItemClass),
        jewelleryClasses: (p.jewelleryClasses || ['Rings', 'Amulets', 'Belts']).map(normalizeItemClass),
        uniques: Array.isArray(p.uniques) ? p.uniques : [],
        skills: Array.isArray(p.skills)
          ? p.skills
              .filter((s) => s && s.name)
              .map((s) => {
                const skill = {
                  name: String(s.name).trim(),
                  role: s.role || 'skill',
                  supports: Array.isArray(s.supports) ? s.supports.map((x) => String(x).trim()).filter(Boolean) : []
                };
                if (s.icon) skill.icon = String(s.icon);
                if (Array.isArray(s.supportIcons)) skill.supportIcons = s.supportIcons.map((x) => String(x || ''));
                if (s.weaponSet) skill.weaponSet = s.weaponSet;
                return skill;
              })
          : [],
        statPriorities: p.statPriorities || {
          weapon: ['phys_dmg', 'attack_speed', 'skill_level'],
          armour: ['life', 'res_ele', 'evasion', 'move_speed'],
          jewellery: ['life', 'res_ele', 'phys_dmg']
        },
        passiveTargets: Array.isArray(p.passiveTargets) ? p.passiveTargets : [],
        passiveNodes: Array.isArray(p.passiveNodes) ? p.passiveNodes : [],
        ...(p.stage ? { stage: p.stage } : {}),
        ...(Array.isArray(p.acts) ? { acts: p.acts } : {}),
        ...(p.gear && typeof p.gear === 'object' ? { gear: p.gear } : {})
      }))
    : DEFAULT_BUILD.phases;

  const normalized = {
    id: raw.id || slugify(name),
    name,
    author: raw.author || '',
    class: raw.class || 'Ranger',
    ascendancy: raw.ascendancy || '',
    ascendancyId: raw.ascendancyId || '',
    sourceUrl: raw.sourceUrl || '',
    updatedAt: new Date().toISOString().slice(0, 10),
    phases
  };
  if (raw.treeMode) normalized.treeMode = raw.treeMode;
  if (raw.source) normalized.source = raw.source;
  if (Array.isArray(raw.rawBuildPassives)) normalized.rawBuildPassives = raw.rawBuildPassives;
  if (Array.isArray(raw.rawBuildSkills)) normalized.rawBuildSkills = raw.rawBuildSkills;
  if (Array.isArray(raw.rawInventorySlots)) normalized.rawInventorySlots = raw.rawInventorySlots;
  return normalized;
}

/**
 * Parses either a JSON build object or free-form guide text / extracted DOM payload.
 */
function parseImportedPayload(input, meta = {}) {
  if (!input) throw new Error('Conteúdo vazio');

  // 1. Official PoE 2 `.build` file (object or JSON string)
  if (isOfficialBuildFile(input)) {
    return normalizeBuildSchema(parseOfficialBuildFile(input, meta));
  }

  // 2. Mobalytics guide page state (captured from the page, or the page snapshot wrapping it)
  if (typeof input === 'object' && input.state && isMobalyticsState(input.state)) {
    return normalizeBuildSchema(parseMobalyticsState(input.state, { sourceUrl: input.url || meta.sourceUrl || '', title: input.title }));
  }
  if (isMobalyticsState(input)) {
    return normalizeBuildSchema(parseMobalyticsState(input, meta));
  }

  // 2b. Maxroll PoE 2 planner profile JSON
  if (isMaxrollProfile(input)) {
    return normalizeBuildSchema(parseMaxrollProfile(input, meta.maxrollDb || {}, meta));
  }

  // 2c. Path of Building 2 share code (base64url zlib) or XML
  if (typeof input === 'string' && isPobPayload(input)) {
    return normalizeBuildSchema(parsePobCode(input, meta));
  }

  // 3. Already structured HUD object
  if (typeof input === 'object' && Array.isArray(input.phases)) {
    return normalizeBuildSchema({ ...input, sourceUrl: input.sourceUrl || meta.sourceUrl || '' });
  }

  // 3b. JSON string (HUD format or Maxroll profile JSON)
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (isOfficialBuildFile(parsed)) {
          return normalizeBuildSchema(parseOfficialBuildFile(parsed, meta));
        }
        if (isMaxrollProfile(parsed)) {
          return normalizeBuildSchema(parseMaxrollProfile(parsed, meta.maxrollDb || {}, meta));
        }
        if (parsed && Array.isArray(parsed.phases)) {
          return normalizeBuildSchema({ ...parsed, sourceUrl: parsed.sourceUrl || meta.sourceUrl || '' });
        }
      } catch (_) {}
    }
  }

  // 3. Extracted DOM snapshot or plain text guide
  const rawText = typeof input === 'string' ? input : (input.text || '');
  const title = (typeof input === 'object' && input.title) || meta.title || '';
  const url = (typeof input === 'object' && input.url) || meta.sourceUrl || '';
  const domSkills = (typeof input === 'object' && Array.isArray(input.skills)) ? input.skills : [];
  const domUniques = (typeof input === 'object' && Array.isArray(input.uniques)) ? input.uniques : [];

  const cleanTitle = title
    .replace(/\s*[-|•]\s*(Mobalytics|Maxroll\.gg|Maxroll|Icy Veins|PoE2DB|PoE-Vault|Fextralife).*$/i, '')
    .replace(/\s*(?:PoE\s*2\s*)?Build Guide.*$/i, '')
    .trim() || 'PoE 2 Build';

  // Detect ascendancy
  const combined = `${cleanTitle}\n${rawText}`;
  const ascendancy = ASCENDANCIES.find((a) => new RegExp(`\\b${a}\\b`, 'i').test(combined)) || 'Pathfinder';

  // Detect weapons
  const weapons = [];
  for (const [singular, plural] of Object.entries(WEAPON_SINGULAR_MAP)) {
    if (new RegExp(`\\b${singular}s?\\b`, 'i').test(combined)) {
      if (!weapons.includes(plural)) weapons.push(plural);
    }
  }
  const detectedWeapons = weapons.length ? weapons.slice(0, 2) : ['Daggers'];

  // Detect priority stats
  const detectedStats = STAT_KEYWORDS
    .filter((s) => s.rx.test(combined))
    .map((s) => s.id);

  const weaponStats = detectedStats.filter((s) => ['phys_dmg', 'chaos_dmg', 'attack_speed', 'poison', 'skill_level', 'crit'].includes(s));
  const armourStats = detectedStats.filter((s) => ['life', 'evasion', 'es', 'res_ele', 'res_chaos', 'move_speed', 'spirit'].includes(s));
  const jewelStats = detectedStats.filter((s) => ['phys_dmg', 'life', 'res_ele', 'res_chaos', 'attack_speed', 'mana', 'flask', 'skill_level'].includes(s));

  const finalWeaponStats = weaponStats.length ? weaponStats : ['phys_dmg', 'attack_speed', 'skill_level'];
  const finalArmourStats = armourStats.length ? armourStats : ['life', 'res_ele', 'evasion', 'move_speed'];
  const finalJewelStats = jewelStats.length ? jewelStats : ['life', 'res_ele', 'phys_dmg', 'mana'];

  // Parse skills from DOM or text lines (e.g. "Skill: Support 1, Support 2")
  const parsedSkills = [];
  if (domSkills.length) {
    for (const s of domSkills) {
      if (s && s.name && !parsedSkills.some((x) => x.name.toLowerCase() === s.name.toLowerCase())) {
        parsedSkills.push({
          name: s.name.trim(),
          role: parsedSkills.length === 0 ? 'main' : 'skill',
          supports: (s.supports || []).slice(0, 5)
        });
      }
    }
  } else {
    const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      // Format: "Acidic Concoction: Swift Affliction, Concentrated Effect" or "Skill -> Sup1 + Sup2"
      const m = line.match(/^([A-Za-z][A-Za-z\s'\-]{2,32})\s*(?::|->|=>)\s*(.+)$/);
      if (m) {
        const supports = m[2]
          .split(/[,|+•]+/)
          .map((x) => x.trim())
          .filter((x) => x.length >= 2 && x.length <= 36);
        if (supports.length) {
          parsedSkills.push({
            name: m[1].trim(),
            role: parsedSkills.length === 0 ? 'main' : 'skill',
            supports: supports.slice(0, 5)
          });
        }
      }
    }
  }

  // If URL is the Acidic Concoction build and DOM gave partial data, merge seamlessly with defaults
  const isAcidicPreset = /acidic-concoction-pathfinder/i.test(url) || /acidic concoction/i.test(cleanTitle);
  const basePhases = isAcidicPreset ? JSON.parse(JSON.stringify(DEFAULT_BUILD.phases)) : [
    { id: 'p1', label: 'LV 1-21', short: 'A1-2', minLevel: 1, maxLevel: 21 },
    { id: 'p2', label: 'LV 22-44', short: 'A3-4', minLevel: 22, maxLevel: 44 },
    { id: 'p3', label: 'LV 45-64', short: 'CRUEL', minLevel: 45, maxLevel: 64 },
    { id: 'p4', label: 'LV 65+', short: 'END', minLevel: 65, maxLevel: 100 }
  ];

  const phases = basePhases.map((p) => ({
    ...p,
    weaponClasses: p.weaponClasses && p.weaponClasses.length ? p.weaponClasses : detectedWeapons,
    avoidBases: p.avoidBases || [],
    armourClasses: p.armourClasses || ['Body Armours', 'Boots', 'Gloves', 'Helmets'],
    jewelleryClasses: p.jewelleryClasses || ['Rings', 'Amulets', 'Belts'],
    uniques: domUniques.length ? Array.from(new Set([...(p.uniques || []), ...domUniques])) : (p.uniques || []),
    skills: parsedSkills.length ? parsedSkills : (p.skills || []),
    statPriorities: p.statPriorities || {
      weapon: finalWeaponStats,
      armour: finalArmourStats,
      jewellery: finalJewelStats
    },
    passiveTargets: p.passiveTargets || [],
    passiveNodes: p.passiveNodes || []
  }));

  return normalizeBuildSchema({
    id: slugify(cleanTitle),
    name: cleanTitle,
    class: ascendancy === 'Pathfinder' || ascendancy === 'Deadeye' ? 'Ranger' : 'Exile',
    ascendancy,
    sourceUrl: url,
    phases
  });
}

/**
 * Script executed inside an open build-guide BrowserWindow (Mobalytics, Maxroll,
 * pobb.in, or any other PoE 2 guide site) ONLY when importing or clicking "Capturar Build".
 * Reads visible rendered DOM / preloaded page data — zero bypass.
 */
const MOBALYTICS_CAPTURE_SCRIPT = `(() => {
  const title = (document.querySelector('h1')?.innerText || document.title || '').trim();
  const url = window.location.href;

  // 1. Mobalytics guide pages ship the whole build (variants, gems, gear, trees) as preloaded state.
  const preloaded = window.__PRELOADED_STATE__;
  if (preloaded && preloaded.poe2State) {
    return { title, url, state: { poe2State: preloaded.poe2State } };
  }

  // 2. Maxroll PoE 2 build guides / planner embeds expose data-poe2-profile on planner blocks or links.
  const plannerEl = document.querySelector('[data-poe2-id="planner"][data-poe2-profile]');
  if (plannerEl) {
    const pid = plannerEl.getAttribute('data-poe2-profile');
    if (pid) return { title, url, maxrollProfileId: pid };
  }
  const plannerLink = Array.from(document.querySelectorAll('a[href*="/poe2/planner/"], a[href*="/poe2/pob/"]'))
    .map((a) => (a.getAttribute('href') || '').match(/\\/poe2\\/(?:planner|pob)\\/([a-z0-9]{6,16})/i))
    .find((m) => m && !/^(community|new)$/i.test(m[1]));
  if (plannerLink) {
    return { title, url, maxrollProfileId: plannerLink[1] };
  }

  // 3. Embedded pobb.in link on any guide page
  const pobLink = Array.from(document.querySelectorAll('a[href*="pobb.in/"]'))
    .map((a) => a.href)
    .find((h) => /^https?:\\/\\/(?:www\\.)?pobb\\.in\\/[A-Za-z0-9_-]{4,40}\\/?$/i.test(h));
  if (pobLink) {
    return { title, url, pobbinUrl: pobLink };
  }

  const text = (document.body?.innerText || '').slice(0, 60000);

  // 4. Best-effort extraction of skill gem groups from rendered DOM cards/images
  const skills = [];
  const seen = new Set();

  const candidates = document.querySelectorAll('[class*="gem"], [class*="skill"], [class*="Skill"], section, article');
  for (const el of candidates) {
    const imgs = Array.from(el.querySelectorAll('img[alt]'))
      .map((img) => (img.getAttribute('alt') || '').trim())
      .filter((alt) => alt.length >= 3 && alt.length <= 40 && !/^(mobalytics|maxroll|logo|icon|avatar|poe|path of exile|ranger|pathfinder|presentation)/i.test(alt));

    if (imgs.length >= 2 && imgs.length <= 7) {
      const main = imgs[0];
      const key = main.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        skills.push({
          name: main,
          supports: imgs.slice(1)
        });
      }
    }
  }

  // Extract unique item names if shown with unique-colored badges or data attributes
  const uniques = [];
  const uniqueNodes = document.querySelectorAll('[class*="unique"], [style*="af6025"], [data-poe2-id*="Unique"]');
  for (const n of uniqueNodes) {
    const t = (n.getAttribute('data-poe2-text') || n.innerText || '').trim().split('\\n')[0];
    if (t && t.length >= 3 && t.length <= 36 && !uniques.includes(t)) {
      uniques.push(t);
    }
  }

  return { title, url, text, skills: skills.slice(0, 10), uniques: uniques.slice(0, 10) };
})();`;

const UNIVERSAL_CAPTURE_SCRIPT = MOBALYTICS_CAPTURE_SCRIPT;

module.exports = {
  normalizeBuildSchema,
  parseImportedPayload,
  MOBALYTICS_CAPTURE_SCRIPT,
  UNIVERSAL_CAPTURE_SCRIPT,
  KNOWN_WEAPONS
};

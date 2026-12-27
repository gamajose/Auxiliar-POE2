'use strict';

/**
 * Imports Path of Building 2 builds from:
 *   - https://pobb.in/<id>
 *   - Raw PoB2 share strings (base64url + zlib deflate)
 *   - Raw PoB2 XML (<PathOfBuilding2> / <PathOfBuilding>)
 */

const zlib = require('zlib');
const PASSIVE_HASHES = require('./data/passive-hashes.json');

const POBBIN_URL_RX = /^https?:\/\/(?:www\.)?pobb\.in\/([A-Za-z0-9_-]{4,40})\/?$/i;
const POB_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const POB_SLOT_MAP = {
  'Weapon 1': 'weapon',
  'Weapon 2': 'offhand',
  Helmet: 'helmet',
  'Body Armour': 'body',
  Gloves: 'gloves',
  Boots: 'boots',
  Amulet: 'amulet',
  'Ring 1': 'ring1',
  'Ring 2': 'ring2',
  Belt: 'belt',
  'Flask 1': 'flask'
};

const WEAPON_BASE_HINTS = [
  { cls: 'Bows', rx: /\b(bow|shortbow|longbow|recurve|composite|zealot|dualstring|warmonger|obliterator|voltaxic|slivertongue|widowhail)\b/i },
  { cls: 'Crossbows', rx: /\b(crossbow|dyad|bombard|desolate|twinfire)\b/i },
  { cls: 'Daggers', rx: /\b(dagger|knife|kris|stiletto|dirk|skewer)\b/i },
  { cls: 'Quarterstaves', rx: /\b(quarterstaff|warstaff|pillar|crescent|gothic staff)\b/i },
  { cls: 'Staves', rx: /\b(staff|pyre|chiming)\b/i },
  { cls: 'Wands', rx: /\b(wand|bone wand|volatile|siphoning|attuned|dueling)\b/i },
  { cls: 'Sceptres', rx: /\b(sceptre|rattling|stoic|omen)\b/i },
  { cls: 'Spears', rx: /\b(spear|lance|pike|javelin|glaive)\b/i },
  { cls: 'Two Hand Maces', rx: /\b(maul|greatmace|greathammer|giant mace|cultist greathammer)\b/i },
  { cls: 'One Hand Maces', rx: /\b(mace|hammer|club|sledge|morningstar)\b/i },
  { cls: 'Flails', rx: /\b(flail)\b/i },
  { cls: 'Claws', rx: /\b(claw|talon)\b/i },
  { cls: 'Two Hand Swords', rx: /\b(greatsword|claymore|bastard sword)\b/i },
  { cls: 'One Hand Swords', rx: /\b(sword|sabre|rapier|scimitar|blade)\b/i }
];

function isPobbinUrl(url) {
  return POBBIN_URL_RX.test(String(url || '').trim());
}

function extractPobbinId(url) {
  const m = String(url || '').trim().match(POBBIN_URL_RX);
  return m ? m[1] : null;
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function parseXmlAttrs(attrStr) {
  const attrs = {};
  const rx = /([A-Za-z0-9_:-]+)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = rx.exec(attrStr || '')) !== null) {
    attrs[m[1]] = decodeXmlEntities(m[2]);
  }
  return attrs;
}

/**
 * Checks whether a string looks like a PoB/PoB2 share code (base64url zlib) or PoB XML.
 */
function isPobPayload(input) {
  if (typeof input !== 'string') return false;
  const trimmed = input.trim();
  if (!trimmed) return false;
  if (/^<\?xml[\s\S]*?<PathOfBuilding/i.test(trimmed) || /^<PathOfBuilding/i.test(trimmed)) {
    return true;
  }
  // Base64url zlib-compressed PoB code: single token, >= 40 chars, starts with zlib header eJ...
  if (trimmed.length >= 40 && /^[A-Za-z0-9+/_=-]+$/.test(trimmed)) {
    const xml = tryDecodePobString(trimmed);
    return Boolean(xml && /<PathOfBuilding/i.test(xml));
  }
  return false;
}

function tryDecodePobString(code) {
  try {
    const b64 = String(code || '').trim().replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
    const buf = Buffer.from(b64 + pad, 'base64');
    if (buf.length < 4) return null;
    return zlib.inflateSync(buf).toString('utf8');
  } catch (_) {
    return null;
  }
}

function mapPassiveHashes(nodeList) {
  const nodes = [];
  const seen = new Set();
  for (const raw of nodeList) {
    const key = String(raw || '').trim();
    if (!key) continue;
    const info = PASSIVE_HASHES[key];
    if (!info) continue;
    const [id, name, kind] = info;
    if (seen.has(id)) continue;
    seen.add(id);
    const node = { id, name: name || id, hash: Number(key) };
    if (kind === 'n') node.notable = true;
    if (kind === 'k') node.keystone = true;
    if (kind === 'a') node.ascendancy = true;
    nodes.push(node);
  }
  return nodes;
}

function parsePobItemBlock(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return null;

  let rarity = 'Rare';
  let startIdx = 0;
  const rarMatch = lines[0].match(/^Rarity:\s*(.+)$/i);
  if (rarMatch) {
    rarity = rarMatch[1].trim();
    startIdx = 1;
  }

  const isUnique = /^unique$/i.test(rarity);
  const nameLine = lines[startIdx] || '';
  const secondLine = lines[startIdx + 1] || '';

  // For Rares, line 1 is random name ("Torment Hold") and line 2 is BaseType ("Visceral Quiver")
  // unless line 2 starts with a property/prefix like "Item Level:" or "Implicits:"
  const isPropLine = (l) => /^(Unique ID|Item Level|Quality|Sockets|LevelReq|Implicits|Crafted|Armour|Evasion|Energy Shield|Radius|Variant|Selected Variant|Prefix|Suffix|League|Note|--------)/i.test(l);
  const baseType = (!isPropLine(secondLine) && secondLine) ? secondLine : nameLine;
  const displayName = isUnique ? nameLine : baseType;

  // Collect explicit mods after "Implicits: N"
  const mods = [];
  let implicitsIdx = lines.findIndex((l) => /^Implicits:\s*\d+/i.test(l));
  if (implicitsIdx >= 0) {
    for (let i = implicitsIdx + 1; i < lines.length && mods.length < 8; i++) {
      const l = lines[i];
      if (!l || l.startsWith('{') && !l.replace(/^\{[^}]*\}/, '').trim()) continue;
      if (isPropLine(l)) continue;
      const cleaned = l.replace(/^\{[^}]*\}/g, '').trim();
      if (cleaned) mods.push(cleaned);
    }
  }

  return {
    name: displayName,
    baseType,
    unique: isUnique,
    mods
  };
}

function detectWeaponClassFromText(text) {
  for (const entry of WEAPON_BASE_HINTS) {
    if (entry.rx.test(text || '')) return entry.cls;
  }
  return null;
}

function slugify(text) {
  return String(text || 'pob-build')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'pob-build';
}

function parsePobXml(xml, meta = {}) {
  if (!xml || !/<PathOfBuilding/i.test(xml)) {
    throw new Error('Código PoB inválido');
  }

  const buildTagMatch = xml.match(/<Build\b([^>]*)/i);
  const buildAttrs = parseXmlAttrs(buildTagMatch ? buildTagMatch[1] : '');
  const className = buildAttrs.className || 'Exile';
  const ascendancy = buildAttrs.ascendClassName && buildAttrs.ascendClassName !== 'None'
    ? buildAttrs.ascendClassName
    : '';
  const buildLevel = Number(buildAttrs.level) || 90;

  // 1. Parse Passive Tree Specs
  const treeSpecs = [];
  const treeBlock = (xml.match(/<Tree\b[^>]*>([\s\S]*?)<\/Tree>/i) || [])[1] || '';
  const specRx = /<Spec\b([^>]*)>/gi;
  let m;
  while ((m = specRx.exec(treeBlock)) !== null) {
    const attrs = parseXmlAttrs(m[1]);
    const rawNodes = (attrs.nodes || '').split(',').map((s) => s.trim()).filter(Boolean);
    treeSpecs.push({
      title: attrs.title || `Tree ${treeSpecs.length + 1}`,
      passiveNodes: mapPassiveHashes(rawNodes)
    });
  }

  // 2. Parse Skills (support both <SkillSet> and direct <Skill> blocks)
  const skillsBlock = (xml.match(/<Skills\b[^>]*>([\s\S]*?)<\/Skills>/i) || [])[1] || '';
  const parseSkillList = (chunk) => {
    const skills = [];
    const skillRx = /<Skill\b([^>]*)>([\s\S]*?)<\/Skill>/gi;
    let sm;
    while ((sm = skillRx.exec(chunk)) !== null) {
      const sAttrs = parseXmlAttrs(sm[1]);
      if (sAttrs.enabled === 'false') continue;
      const body = sm[2];
      const gems = [];
      const gemRx = /<Gem\b([^>]*)\/?\s*>/gi;
      let gm;
      while ((gm = gemRx.exec(body)) !== null) {
        const gAttrs = parseXmlAttrs(gm[1]);
        if (gAttrs.enabled === 'false') continue;
        const gName = (gAttrs.nameSpec || '').trim();
        if (!gName) continue;
        const isSupport = /Support/i.test(gAttrs.gemId || '') || /Support/i.test(gAttrs.skillId || '') || /\bSupport\b/i.test(gName);
        gems.push({ name: gName.replace(/\s+Support$/i, '').trim(), isSupport });
      }
      if (!gems.length) continue;
      const activeIdx = gems.findIndex((g) => !g.isSupport);
      const active = gems[activeIdx >= 0 ? activeIdx : 0];
      const supports = gems.filter((_g, idx) => idx !== (activeIdx >= 0 ? activeIdx : 0)).map((g) => g.name);
      skills.push({
        name: active.name,
        role: skills.length === 0 ? 'main' : 'skill',
        supports
      });
    }
    return skills;
  };

  const skillSets = [];
  const ssRx = /<SkillSet\b([^>]*)>([\s\S]*?)<\/SkillSet>/gi;
  while ((m = ssRx.exec(skillsBlock)) !== null) {
    const attrs = parseXmlAttrs(m[1]);
    skillSets.push({
      title: attrs.title || `Skills ${skillSets.length + 1}`,
      skills: parseSkillList(m[2])
    });
  }
  if (!skillSets.length) {
    const directSkills = parseSkillList(skillsBlock);
    if (directSkills.length) skillSets.push({ title: 'Default', skills: directSkills });
  }

  // 3. Parse Items & ItemSets
  const itemsBlock = (xml.match(/<Items\b[^>]*>([\s\S]*?)<\/Items>/i) || [])[1] || '';
  const itemsById = {};
  const itemRx = /<Item\b([^>]*)>([\s\S]*?)<\/Item>/gi;
  while ((m = itemRx.exec(itemsBlock)) !== null) {
    const attrs = parseXmlAttrs(m[1]);
    if (!attrs.id) continue;
    const parsed = parsePobItemBlock(decodeXmlEntities(m[2]));
    if (parsed) itemsById[attrs.id] = parsed;
  }

  const parseSlotChunk = (chunk) => {
    const gear = {};
    const uniques = [];
    const weaponClasses = [];
    const slotRx = /<Slot\b([^>]*)\/?\s*>/gi;
    let sl;
    while ((sl = slotRx.exec(chunk)) !== null) {
      const attrs = parseXmlAttrs(sl[1]);
      const item = itemsById[attrs.itemId];
      if (!item || !item.name) continue;
      const slotId = POB_SLOT_MAP[attrs.name];
      if (slotId) {
        gear[slotId] = {
          name: item.name,
          unique: item.unique,
          icon: '',
          itemClass: '',
          mods: item.mods
        };
      }
      if (item.unique && !uniques.includes(item.name)) {
        uniques.push(item.name);
      }
      if (/^Weapon/i.test(attrs.name || '')) {
        const wCls = detectWeaponClassFromText(`${item.baseType} ${item.name}`);
        if (wCls && !weaponClasses.includes(wCls)) weaponClasses.push(wCls);
      }
    }
    return { gear, uniques, weaponClasses };
  };

  const itemSets = [];
  const isRx = /<ItemSet\b([^>]*)>([\s\S]*?)<\/ItemSet>/gi;
  while ((m = isRx.exec(itemsBlock)) !== null) {
    const attrs = parseXmlAttrs(m[1]);
    itemSets.push({
      title: attrs.title || `Gear ${itemSets.length + 1}`,
      ...parseSlotChunk(m[2])
    });
  }
  if (!itemSets.length) {
    itemSets.push({ title: 'Default', ...parseSlotChunk(itemsBlock) });
  }

  // 4. Combine Tree Specs / SkillSets / ItemSets into Phases
  const phaseCount = Math.max(1, treeSpecs.length, skillSets.length, itemSets.length);
  const span = 100 / phaseCount;
  const phases = [];
  let prevLevel = 0;

  for (let i = 0; i < phaseCount; i++) {
    const ts = treeSpecs[Math.min(i, treeSpecs.length - 1)] || { title: '', passiveNodes: [] };
    const ss = skillSets[Math.min(i, skillSets.length - 1)] || { title: '', skills: [] };
    const eq = itemSets[Math.min(i, itemSets.length - 1)] || { title: '', gear: {}, uniques: [], weaponClasses: [] };

    const rawLabel = (treeSpecs[i] && treeSpecs[i].title && treeSpecs[i].title !== 'Default' ? treeSpecs[i].title : '')
      || (skillSets[i] && skillSets[i].title && skillSets[i].title !== 'Default' ? skillSets[i].title : '')
      || (itemSets[i] && itemSets[i].title && itemSets[i].title !== 'Default' ? itemSets[i].title : '')
      || (phaseCount === 1 ? `Lv ${buildLevel}` : `Etapa ${i + 1}`);

    const minLevel = Math.min(100, prevLevel + 1);
    const maxLevel = i === phaseCount - 1 ? 100 : Math.min(100, Math.max(minLevel, Math.round((i + 1) * span)));
    prevLevel = maxLevel;

    const isCampaign = /\b(act\s+\d|campaign|leveling|starter)\b/i.test(rawLabel) || (phaseCount > 1 && maxLevel <= 65);
    const short = rawLabel.length <= 14 ? rawLabel : `${rawLabel.slice(0, 13)}…`;

    phases.push({
      id: `pob-${i + 1}`,
      label: rawLabel,
      short,
      stage: isCampaign ? 'campaign' : 'endgame',
      acts: [],
      minLevel,
      maxLevel,
      weaponClasses: eq.weaponClasses.length ? eq.weaponClasses : ['Bows'],
      avoidBases: [],
      armourClasses: ['Body Armours', 'Boots', 'Gloves', 'Helmets'],
      jewelleryClasses: ['Rings', 'Amulets', 'Belts'],
      uniques: eq.uniques,
      gear: eq.gear,
      skills: ss.skills,
      statPriorities: {
        weapon: ['phys_dmg', 'attack_speed', 'skill_level', 'crit'],
        armour: ['life', 'res_ele', 'evasion', 'es', 'move_speed'],
        jewellery: ['life', 'res_ele', 'res_chaos', 'phys_dmg', 'mana']
      },
      passiveTargets: [],
      passiveNodes: ts.passiveNodes
    });
  }

  const mainSkillName = (phases[phases.length - 1].skills[0] && phases[phases.length - 1].skills[0].name) || '';
  const defaultTitle = [mainSkillName, ascendancy || className].filter(Boolean).join(' ') || 'PoB2 Build';
  const name = String(meta.name || meta.title || defaultTitle).trim();

  return {
    id: slugify(name),
    name,
    author: meta.author || '',
    class: className,
    ascendancy,
    sourceUrl: meta.sourceUrl || '',
    treeMode: 'per-phase',
    source: 'pob',
    phases
  };
}

function parsePobCode(input, meta = {}) {
  const trimmed = String(input || '').trim();
  const xml = /^<(\?xml|PathOfBuilding)/i.test(trimmed) ? trimmed : tryDecodePobString(trimmed);
  if (!xml) throw new Error('Falha ao decodificar código PoB2');
  return parsePobXml(xml, meta);
}

async function fetchPobbinBuild(url, { fetchFn = fetch } = {}) {
  const target = String(url || '').trim();
  const id = extractPobbinId(target);
  if (!id) throw new Error('Link pobb.in inválido');

  const rawRes = await fetchFn(`https://pobb.in/${id}/raw`, { headers: { 'User-Agent': POB_UA } });
  if (!rawRes.ok) {
    throw new Error(`Não foi possível carregar pobb.in/${id} (HTTP ${rawRes.status})`);
  }
  const code = (await rawRes.text()).trim();
  if (!code) throw new Error('pobb.in retornou conteúdo vazio');

  return parsePobCode(code, { sourceUrl: target });
}

module.exports = {
  isPobbinUrl,
  extractPobbinId,
  isPobPayload,
  parsePobXml,
  parsePobCode,
  fetchPobbinBuild
};

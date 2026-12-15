'use strict';

/**
 * Real Path of Exile 2 icons (local WebP assets) + crisp semantic SVG stat icons.
 * Zero generic emojis.
 */
(function (global) {
  const ICONS_BASE = 'assets/icons';

  const SLOT_META = {
    weapon: { id: 'weapon', label: 'Arma', short: 'ARMA', icon: `${ICONS_BASE}/slot-weapon.webp` },
    offhand: { id: 'offhand', label: 'Secundária', short: 'OFF', icon: `${ICONS_BASE}/slot-quiver.webp` },
    helmet: { id: 'helmet', label: 'Elmo', short: 'ELMO', icon: `${ICONS_BASE}/slot-helmet.webp` },
    body: { id: 'body', label: 'Peitoral', short: 'PEITO', icon: `${ICONS_BASE}/slot-body.webp` },
    gloves: { id: 'gloves', label: 'Luvas', short: 'LUVAS', icon: `${ICONS_BASE}/slot-gloves.webp` },
    boots: { id: 'boots', label: 'Botas', short: 'BOTAS', icon: `${ICONS_BASE}/slot-boots.webp` },
    amulet: { id: 'amulet', label: 'Amuleto', short: 'AMULETO', icon: `${ICONS_BASE}/slot-amulet.webp` },
    ring1: { id: 'ring1', label: 'Anel 1', short: 'ANEL 1', icon: `${ICONS_BASE}/slot-ring.webp` },
    ring2: { id: 'ring2', label: 'Anel 2', short: 'ANEL 2', icon: `${ICONS_BASE}/slot-ring.webp` },
    ring: { id: 'ring', label: 'Anel', short: 'ANEL', icon: `${ICONS_BASE}/slot-ring.webp` },
    belt: { id: 'belt', label: 'Cinto', short: 'CINTO', icon: `${ICONS_BASE}/slot-belt.webp` },
    flask: { id: 'flask', label: 'Frasco', short: 'FRASCO', icon: `${ICONS_BASE}/slot-flask.webp` }
  };

  // Crisp 14x14 SVG paths per stat (color-coded to PoE 2 visual language)
  const STAT_META = {
    phys_dmg: {
      label: 'Dano Físico',
      short: '+Físico',
      color: '#e2e8f0',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3L6.5 9.5M10.5 3H13v2.5M4 12l2.5-2.5M5 8.5l2.5 2.5M3 13l1-1"/></svg>'
    },
    chaos_dmg: {
      label: 'Dano de Caos',
      short: '+Caos',
      color: '#c084fc',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="5.5"/><path d="M8 2.5c2 2 2 9 0 11M2.5 8c2-2 9-2 11 0"/></svg>'
    },
    attack_speed: {
      label: 'Vel. Ataque',
      short: '+Vel.Atq',
      color: '#fbbf24',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2L4 9h4.5L6.5 14 12 7H7.5L9.5 2z"/></svg>'
    },
    poison: {
      label: 'Veneno / Afecções',
      short: '+Veneno',
      color: '#4ade80',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2C5.2 6 4 8.2 4 10a4 4 0 0 0 8 0c0-1.8-1.2-4-4-7.8z"/><path d="M6.8 10.5a1.5 1.5 0 0 0 2.4 0"/></svg>'
    },
    skill_level: {
      label: '+Nível de Skill',
      short: '+Lv Gem',
      color: '#38bdf8',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="8,2 13,5.5 11.5,12.5 4.5,12.5 3,5.5"/><path d="M8 6v4M6 8h4"/></svg>'
    },
    life: {
      label: 'Vida Máxima',
      short: '+Vida',
      color: '#f87171',
      svg: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 13.7l-1-.9C3.6 9.9 1.8 8.2 1.8 6A3.2 3.2 0 0 1 5 2.8c1.1 0 2.2.5 3 1.4.8-.9 1.9-1.4 3-1.4A3.2 3.2 0 0 1 14.2 6c0 2.2-1.8 3.9-5.2 6.8l-1 .9z"/></svg>'
    },
    evasion: {
      label: 'Evasão',
      short: '+Evasão',
      color: '#34d399',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2l5 2v4c0 3.2-2.2 5.2-5 6-2.8-.8-5-2.8-5-6V4l5-2z"/><path d="M6 8l1.5 1.5L10.5 6.5"/></svg>'
    },
    es: {
      label: 'Escudo de Energia',
      short: '+ES',
      color: '#60a5fa',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 2l5 2v4c0 3.2-2.2 5.2-5 6-2.8-.8-5-2.8-5-6V4l5-2z"/></svg>'
    },
    res_ele: {
      label: 'Res. Elemental',
      short: '+Res Ele',
      color: '#fb923c',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2c2 2.2 3.5 4.2 3.5 6.5a3.5 3.5 0 1 1-7 0C4.5 6.2 6 4.2 8 2z"/><circle cx="8" cy="9.2" r="1.2" fill="currentColor"/></svg>'
    },
    res_chaos: {
      label: 'Res. a Caos',
      short: '+Res Caos',
      color: '#d8b4fe',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2l4.8 2v3.6c0 2.9-2 4.8-4.8 5.8-2.8-1-4.8-2.9-4.8-5.8V4.2L8 2.2z"/><circle cx="8" cy="7.8" r="1.8"/></svg>'
    },
    move_speed: {
      label: 'Vel. Movimento',
      short: '+Mov',
      color: '#38bdf8',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10h6l3-4M2 13h9M4 7h4M11 6l2.5 2-2.5 2"/></svg>'
    },
    dex: {
      label: 'Destreza',
      short: '+Dex',
      color: '#22c55e',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="5.5"/><path d="M8 4.5v7M4.5 8h7"/></svg>'
    },
    spirit: {
      label: 'Espírito',
      short: '+Espírito',
      color: '#fcd34d',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2l1.8 4.2L14 8l-4.2 1.8L8 14l-1.8-4.2L2 8l4.2-1.8L8 2z"/></svg>'
    },
    mana: {
      label: 'Mana',
      short: '+Mana',
      color: '#60a5fa',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 2.4C5.4 6 4.2 8.2 4.2 10a3.8 3.8 0 0 0 7.6 0c0-1.8-1.2-4-3.8-7.6z"/></svg>'
    },
    flask: {
      label: 'Frasco / Cargas',
      short: '+Frasco',
      color: '#2dd4bf',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2.5h4M7 2.5v3l-3 5.5A1.8 1.8 0 0 0 5.6 13.5h4.8a1.8 1.8 0 0 0 1.6-2.5L9 5.5v-3"/></svg>'
    },
    crit: {
      label: 'Crítico',
      short: '+Crit',
      color: '#facc15',
      svg: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="4.8"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2"/></svg>'
    }
  };

  // Reverse map from short tag ("+Vida") -> statId for quick chip icon resolution
  const TAG_TO_STAT_ID = {};
  for (const [id, meta] of Object.entries(STAT_META)) {
    TAG_TO_STAT_ID[meta.short.toLowerCase()] = id;
    TAG_TO_STAT_ID[meta.label.toLowerCase()] = id;
  }

  function getStatMeta(idOrTag) {
    if (!idOrTag) return null;
    if (STAT_META[idOrTag]) return { id: idOrTag, ...STAT_META[idOrTag] };
    const mapped = TAG_TO_STAT_ID[String(idOrTag).toLowerCase().trim()];
    return mapped ? { id: mapped, ...STAT_META[mapped] } : null;
  }

  function getSkillIcon(skillName) {
    const n = String(skillName || '').toLowerCase();
    if (n.includes('acidic') || n.includes('concoction') || n.includes('mistura')) return `${ICONS_BASE}/skill-acidic-concoction.webp`;
    if (n.includes('herald') || n.includes('plague') || n.includes('arauto') || n.includes('praga')) return `${ICONS_BASE}/skill-herald-of-plague.webp`;
    if (n.includes('viper') || n.includes('víbora') || n.includes('vibora')) return `${ICONS_BASE}/skill-viper-strike.webp`;
    if (n.includes('blade') || n.includes('vortex') || n.includes('lâminas') || n.includes('laminas')) return `${ICONS_BASE}/skill-blade-vortex.webp`;
    if (n.includes('toxic') || n.includes('growth') || n.includes('tóxico') || n.includes('toxico')) return `${ICONS_BASE}/skill-toxic-growth.webp`;
    if (n.includes('shroud') || n.includes('mortalha')) return `${ICONS_BASE}/skill-shroud.webp`;
    return `${ICONS_BASE}/gem-uncut-skill.webp`;
  }

  function getUniqueIcon(uniqueName) {
    const n = String(uniqueName || '').toLowerCase();
    if (n.includes('snakebite')) return `${ICONS_BASE}/unique-snakebite.webp`;
    if (n.includes('plaguefinger')) return `${ICONS_BASE}/unique-plaguefinger.webp`;
    if (n.includes('ming')) return `${ICONS_BASE}/unique-mings-heart.webp`;
    if (n.includes('olroth')) return `${ICONS_BASE}/unique-olroths-resolve.webp`;
    return `${ICONS_BASE}/currency-divine.webp`;
  }

  function getSlotIcon(slotId, itemClass) {
    if (slotId === 'weapon' && /bow|arco/i.test(String(itemClass || ''))) {
      return `${ICONS_BASE}/slot-bow.webp`;
    }
    const meta = SLOT_META[slotId];
    return meta ? meta.icon : `${ICONS_BASE}/slot-body.webp`;
  }

  function getCurrencyIcon(currencyId) {
    const id = String(currencyId || 'exalted').toLowerCase();
    if (id.includes('divine') || id === 'div') return `${ICONS_BASE}/currency-divine.webp`;
    if (id.includes('chaos')) return `${ICONS_BASE}/currency-chaos.webp`;
    if (id.includes('alch')) return `${ICONS_BASE}/currency-alch.webp`;
    if (id.includes('regal')) return `${ICONS_BASE}/currency-regal.webp`;
    if (id.includes('vaal')) return `${ICONS_BASE}/currency-vaal.webp`;
    if (id.includes('annul')) return `${ICONS_BASE}/currency-annul.webp`;
    if (id.includes('mirror')) return `${ICONS_BASE}/currency-mirror.webp`;
    if (id.includes('chance')) return `${ICONS_BASE}/currency-chance.webp`;
    return `${ICONS_BASE}/currency-exalted.webp`;
  }

  function getPassiveIcon(node) {
    if (!node) return `${ICONS_BASE}/passive-tree.webp`;
    const text = `${node.id || ''} ${node.name || ''} ${node.stats || ''}`.toLowerCase();
    if (text.includes('acidic') || text.includes('concoction') || text.includes('flask') || text.includes('alchemy')) {
      return `${ICONS_BASE}/skill-acidic-concoction.webp`;
    }
    if (text.includes('poison') || text.includes('toxin') || text.includes('plague') || text.includes('ailment')) {
      return `${ICONS_BASE}/passive-poison.webp`;
    }
    if (text.includes('move') || text.includes('blur') || text.includes('velocity') || text.includes('sprint') || text.includes('slow')) {
      return `${ICONS_BASE}/passive-speed.webp`;
    }
    if (text.includes('evasion') || text.includes('agility') || text.includes('attack')) {
      return `${ICONS_BASE}/passive-move.webp`;
    }
    return `${ICONS_BASE}/passive-tree.webp`;
  }

  function renderStatBadgeHtml(idOrTag, stateMode) {
    // stateMode: 'hit' | 'miss' | 'target'
    const meta = getStatMeta(idOrTag);
    const label = meta ? meta.short : String(idOrTag || '');
    const color = meta ? meta.color : '#cbd5e1';
    const svg = meta ? `<span class="stat-ico" style="color:${color}">${meta.svg}</span>` : '';
    const statusMark = stateMode === 'hit'
      ? '<span class="stat-mark ok">✓</span>'
      : stateMode === 'miss'
        ? '<span class="stat-mark no">✕</span>'
        : '';
    return `<span class="stat-badge mode-${stateMode || 'target'}" title="${meta ? meta.label : label}">${statusMark}${svg}<span>${label}</span></span>`;
  }

  // Slot-specific target priorities (mirrors src/core/item-evaluator.js)
  function getSlotPrioritiesUI(phase, slotId) {
    const sp = (phase && phase.statPriorities) || {};
    const weapon = sp.weapon || ['phys_dmg', 'attack_speed', 'poison', 'chaos_dmg', 'skill_level'];
    const armour = sp.armour || ['life', 'evasion', 'res_ele', 'move_speed', 'res_chaos'];
    const jewellery = sp.jewellery || ['phys_dmg', 'life', 'res_ele', 'attack_speed', 'mana'];

    const pick = (preferred, fallbackPool) => {
      const out = [];
      for (const id of preferred) {
        if (!out.includes(id)) out.push(id);
      }
      for (const id of fallbackPool || []) {
        if (out.length >= 5) break;
        if (!out.includes(id)) out.push(id);
      }
      return out.slice(0, 5);
    };

    switch (slotId) {
      case 'weapon': return weapon.slice(0, 5);
      case 'boots': return pick(['move_speed', 'life', 'res_ele', 'evasion', 'res_chaos'], armour);
      case 'body': return pick(['life', 'evasion', 'res_ele', 'spirit', 'res_chaos'], armour.filter((x) => x !== 'move_speed'));
      case 'helmet': return pick(['life', 'evasion', 'res_ele', 'dex', 'res_chaos'], armour.filter((x) => x !== 'move_speed'));
      case 'gloves': return pick(['attack_speed', 'phys_dmg', 'life', 'evasion', 'res_ele'], armour.filter((x) => x !== 'move_speed'));
      case 'amulet': return pick(['skill_level', 'life', 'res_ele', 'spirit', 'dex'], jewellery);
      case 'ring':
      case 'ring1':
      case 'ring2': return pick(['phys_dmg', 'life', 'res_ele', 'res_chaos', 'mana'], jewellery);
      case 'belt': return pick(['life', 'res_ele', 'res_chaos', 'flask'], jewellery);
      case 'flask': return ['flask', 'life', 'mana'];
      case 'offhand': return pick(['phys_dmg', 'attack_speed', 'life', 'dex', 'res_ele'], weapon);
      default: return armour.slice(0, 5);
    }
  }

  global.POE_ICONS = {
    ICONS_BASE,
    SLOT_META,
    STAT_META,
    getStatMeta,
    getSkillIcon,
    getUniqueIcon,
    getSlotIcon,
    getCurrencyIcon,
    getPassiveIcon,
    renderStatBadgeHtml,
    getSlotPrioritiesUI
  };
})(window);

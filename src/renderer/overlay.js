'use strict';

const SVG_SOUND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
const SVG_SOUND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
const SVG_LOCKED = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
const SVG_UNLOCKED = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>';

const state = {
  build: null,
  live: null,
  passiveProgress: null,
  settings: { soundEnabled: true, locked: false, phaseOverride: 'auto', marketAutoCheck: true },
  selectedSkill: null,
  showPassives: false,
  verifiedGems: new Set(),
  hideTimer: null,
  marketMeta: null,
  lastMarketResult: null,
  lastParsedItem: null,
  drawerOpen: false,
  drawerModFilters: [],
  drawerEqFilters: {}
};

const els = {
  hud: document.getElementById('hud'),
  liveDot: document.getElementById('liveDot'),
  buildShort: document.getElementById('buildShort'),
  levelPill: document.getElementById('levelPill'),
  phasePill: document.getElementById('phasePill'),
  zonePill: document.getElementById('zonePill'),
  passivePill: document.getElementById('passivePill'),
  passiveCountText: document.getElementById('passiveCountText'),
  marketPill: document.getElementById('marketPill'),
  divRateText: document.getElementById('divRateText'),
  btnSound: document.getElementById('btnSound'),
  btnLock: document.getElementById('btnLock'),
  btnHub: document.getElementById('btnHub'),
  btnHide: document.getElementById('btnHide'),
  skillsStrip: document.getElementById('skillsStrip'),
  supportsStrip: document.getElementById('supportsStrip'),
  passivesStrip: document.getElementById('passivesStrip'),
  evalCard: document.getElementById('evalCard'),
  evalBuildBanner: document.getElementById('evalBuildBanner'),
  evalIcon: document.getElementById('evalIcon'),
  ringFg: document.getElementById('ringFg'),
  scoreValue: document.getElementById('scoreValue'),
  evalName: document.getElementById('evalName'),
  evalBadge: document.getElementById('evalBadge'),
  evalSlot: document.getElementById('evalSlot'),
  evalTags: document.getElementById('evalTags'),
  evalMarketStrip: document.getElementById('evalMarketStrip'),
  evalMarketIcon: document.getElementById('evalMarketIcon'),
  evalMarketText: document.getElementById('evalMarketText'),
  evalMarketTier: document.getElementById('evalMarketTier'),
  btnExpandMarket: document.getElementById('btnExpandMarket'),
  priceDrawer: document.getElementById('priceDrawer'),
  pdOrbIcon: document.getElementById('pdOrbIcon'),
  pdItemName: document.getElementById('pdItemName'),
  pdItemMeta: document.getElementById('pdItemMeta'),
  pdBtnBuySim: document.getElementById('pdBtnBuySim'),
  pdBtnTrade: document.getElementById('pdBtnTrade'),
  pdBtnClose: document.getElementById('pdBtnClose'),
  pdSellFast: document.getElementById('pdSellFast'),
  pdSellFastSub: document.getElementById('pdSellFastSub'),
  pdSellFair: document.getElementById('pdSellFair'),
  pdSellFairSub: document.getElementById('pdSellFairSub'),
  pdBuyMin: document.getElementById('pdBuyMin'),
  pdBuyMinSub: document.getElementById('pdBuyMinSub'),
  pdFiltersWrap: document.getElementById('pdFiltersWrap'),
  pdBtnResearch: document.getElementById('pdBtnResearch'),
  pdEqFilters: document.getElementById('pdEqFilters'),
  pdModList: document.getElementById('pdModList'),
  pdListingsTitle: document.getElementById('pdListingsTitle'),
  pdLeagueTag: document.getElementById('pdLeagueTag'),
  pdListings: document.getElementById('pdListings')
};

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function playBellTone(ctx, freq, startTime, duration = 0.42, volume = 0.11) {
  // Fundamental + crisp metallic 2x & 3x bell harmonics ("sininho")
  const partials = [
    { mult: 1, gain: volume, dec: duration },
    { mult: 2, gain: volume * 0.45, dec: duration * 0.72 },
    { mult: 3.01, gain: volume * 0.18, dec: duration * 0.45 }
  ];
  for (const p of partials) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * p.mult, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(p.gain, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + p.dec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + p.dec + 0.02);
  }
}

function playChime(verdict, buildItemMatch = null) {
  if (!state.settings.soundEnabled) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;

    // Distinct crystalline bell ("sininho") when an item belongs to the build!
    if (buildItemMatch && (buildItemMatch.kind === 'unique' || buildItemMatch.kind === 'unique_unid')) {
      // Iconic triumphant 3-note bell chime (C6 -> E6 -> G6 -> C7)
      playBellTone(ctx, 1046.5, now, 0.36, 0.11);
      playBellTone(ctx, 1318.5, now + 0.09, 0.38, 0.11);
      playBellTone(ctx, 1567.98, now + 0.18, 0.48, 0.12);
      playBellTone(ctx, 2093.0, now + 0.28, 0.58, 0.09);
      return;
    }
    if (buildItemMatch && (buildItemMatch.kind === 'base' || buildItemMatch.kind === 'base_other_phase')) {
      // Bright double-ding bell for exact recommended build base
      playBellTone(ctx, 880.0, now, 0.32, 0.09);
      playBellTone(ctx, 1174.66, now + 0.1, 0.42, 0.1);
      return;
    }

    const notes = verdict === 'JACKPOT'
      ? [587.33, 783.99, 1046.5]
      : verdict === 'MATCH'
        ? [587.33, 880]
        : verdict === 'FUTURE'
          ? [523.25, 659.25]
          : verdict === 'OK'
            ? [440]
            : [220];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      gain.gain.setValueAtTime(0.08, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.17);
    });
  } catch (_) {}
}

function getActivePhase() {
  if (!state.build || !state.build.phases || !state.build.phases.length) return null;
  if (state.activePhaseId) {
    const picked = state.build.phases.find((p) => p.id === state.activePhaseId);
    if (picked) return picked;
  }
  if (state.settings.phaseOverride && state.settings.phaseOverride !== 'auto') {
    const forced = state.build.phases.find((p) => p.id === state.settings.phaseOverride);
    if (forced) return forced;
  }
  const lv = (state.live && state.live.level) || 1;
  return state.build.phases.find((p) => lv >= p.minLevel && lv <= p.maxLevel) || state.build.phases[state.build.phases.length - 1];
}

function renderHud() {
  const live = state.live || {};
  const phase = getActivePhase();

  els.liveDot.classList.toggle('online', Boolean(live.connected));
  els.buildShort.textContent = (state.build && (state.build.ascendancy || state.build.name)) || 'POE2';
  els.levelPill.textContent = `LV ${live.level || 1}`;
  els.phasePill.textContent = phase ? phase.short : '--';
  els.zonePill.textContent = live.areaCode ? `${live.act}·${live.areaLevel || ''}` : '--';

  const prog = state.passiveProgress;
  if (prog && prog.totalPlanned > 0) {
    els.passiveCountText.textContent = `${prog.matchedAllocated}/${prog.totalPlanned}`;
  } else {
    els.passiveCountText.textContent = String((live.passives && live.passives.length) || 0);
  }
  els.passivePill.classList.toggle('active', Boolean(state.showPassives));

  // Live Divine -> Exalted ticker pill
  const divEx = state.marketMeta && state.marketMeta.rates && state.marketMeta.rates.divineToExalted;
  els.divRateText.textContent = divEx ? `${Math.round(divEx)} Ex` : 'Mercado';
  els.marketPill.classList.toggle('active', Boolean(state.drawerOpen));

  els.btnSound.classList.toggle('active', Boolean(state.settings.soundEnabled));
  els.btnSound.innerHTML = state.settings.soundEnabled ? SVG_SOUND_ON : SVG_SOUND_OFF;
  els.btnLock.classList.toggle('active', Boolean(state.settings.locked));
  els.btnLock.innerHTML = state.settings.locked ? SVG_LOCKED : SVG_UNLOCKED;
  els.hud.classList.toggle('locked', Boolean(state.settings.locked));

  // Render skills strip with real 4K PoE 2 icons
  els.skillsStrip.innerHTML = '';
  if (phase && Array.isArray(phase.skills)) {
    for (const sk of phase.skills) {
      const chip = document.createElement('button');
      chip.className = 'skill-chip';
      const norm = sk.name.toLowerCase();
      if (state.verifiedGems.has(norm)) chip.classList.add('verified');
      if (state.selectedSkill === sk.name) chip.classList.add('selected');

      const img = document.createElement('img');
      img.className = 'skill-chip-ico';
      img.src = sk.icon || window.POE_ICONS.getSkillIcon(sk.name);
      img.alt = '';
      chip.appendChild(img);

      const label = document.createElement('span');
      label.textContent = (state.verifiedGems.has(norm) ? '✓ ' : '') + sk.name;
      chip.appendChild(label);

      chip.addEventListener('click', () => {
        state.selectedSkill = state.selectedSkill === sk.name ? null : sk.name;
        if (state.selectedSkill) state.showPassives = false;
        renderHud();
      });
      els.skillsStrip.appendChild(chip);
    }
  }

  // Render supports strip if a skill is clicked
  if (phase && state.selectedSkill) {
    const sk = (phase.skills || []).find((s) => s.name === state.selectedSkill);
    if (sk && sk.supports && sk.supports.length) {
      els.supportsStrip.classList.remove('hidden');
      els.supportsStrip.innerHTML = '';
      sk.supports.forEach((sup, i) => {
        const s = document.createElement('span');
        s.className = 'sup-chip';
        if (state.verifiedGems.has(sup.toLowerCase())) s.classList.add('verified');
        const ico = (sk.supportIcons && sk.supportIcons[i]) || 'assets/icons/gem-uncut-support.webp';
        s.innerHTML = `<img src="${escapeHtml(ico)}" alt="" /><span>${escapeHtml(sup)}</span>`;
        els.supportsStrip.appendChild(s);
      });
    } else {
      els.supportsStrip.classList.add('hidden');
    }
  } else {
    els.supportsStrip.classList.add('hidden');
  }

  // Render passive targets strip if passive pill is toggled
  if (state.showPassives && prog && Array.isArray(prog.phases)) {
    const phaseProg = (phase && prog.phases.find((p) => p.id === phase.id)) || prog.phases[0];
    const items = (phaseProg && phaseProg.notables && phaseProg.notables.length)
      ? phaseProg.notables
      : (prog.nextNotables || []);
    if (items.length) {
      els.passivesStrip.classList.remove('hidden');
      els.passivesStrip.innerHTML = '';
      const firstUnalloc = items.find((n) => !n.allocated);
      for (const n of items) {
        const sp = document.createElement('span');
        sp.className = 'sup-chip';
        if (n.allocated) sp.classList.add('verified');
        else if (firstUnalloc && n.id === firstUnalloc.id) sp.classList.add('next-node');
        const icon = window.POE_ICONS.getPassiveIcon(n);
        const prefix = n.allocated ? '✓ ' : (firstUnalloc && n.id === firstUnalloc.id ? '▶ ' : '');
        sp.innerHTML = `<img src="${icon}" alt="" /><span>${prefix}${escapeHtml(n.name)}</span>`;
        els.passivesStrip.appendChild(sp);
      }
    } else {
      els.passivesStrip.classList.add('hidden');
    }
  } else {
    els.passivesStrip.classList.add('hidden');
  }
}

function resolveEvalIcon(res) {
  if (res.buildItemMatch && res.buildItemMatch.icon) return res.buildItemMatch.icon;
  if (res.kind === 'skill') return window.POE_ICONS.getSkillIcon(res.name);
  if (res.kind === 'support') return 'assets/icons/gem-uncut-support.webp';
  if (res.kind === 'gem') return 'assets/icons/gem-uncut-skill.webp';
  if (res.kind === 'currency') return window.POE_ICONS.getCurrencyIcon(res.name);
  if (res.kind === 'unique') return window.POE_ICONS.getUniqueIcon(res.name);
  return window.POE_ICONS.getSlotIcon(res.slotId || 'body', res.slot);
}

function formatBuildItemBanner(match) {
  if (!match) return null;
  const phasesTxt = Array.isArray(match.phases) && match.phases.length
    ? match.phases.map((p) => p.label || p.short).slice(0, 2).join(', ')
    : '';
  const nameTxt = match.ptBrName && match.ptBrName.toLowerCase() !== String(match.name || '').toLowerCase()
    ? `${match.name} (${match.ptBrName})`
    : match.name;

  if (match.kind === 'unique') {
    return {
      cls: 'unique',
      text: `★ UNIQUE DA BUILD · ${nameTxt}${phasesTxt ? ` · ${phasesTxt}` : ''}`
    };
  }
  if (match.kind === 'unique_unid') {
    return {
      cls: 'unique',
      text: `★ POSSÍVEL UNIQUE DA BUILD: ${nameTxt} — IDENTIFIQUE!${phasesTxt ? ` (${phasesTxt})` : ''}`
    };
  }
  if (match.kind === 'base') {
    return {
      cls: 'base',
      text: `★ ITEM DO SET ATUAL · ${nameTxt}`
    };
  }
  if (match.kind === 'base_other_phase') {
    return {
      cls: 'base',
      text: `★ BASE DA BUILD · ${nameTxt}${phasesTxt ? ` (${phasesTxt})` : ''}`
    };
  }
  return null;
}

function scheduleEvalAutoHide(ms = 9500) {
  if (state.hideTimer) clearTimeout(state.hideTimer);
  if (state.drawerOpen) return;
  state.hideTimer = setTimeout(() => {
    if (!state.drawerOpen && !els.evalCard.matches(':hover')) {
      els.evalCard.classList.add('hidden');
    }
  }, ms);
}

function showEvaluation(res) {
  if (!res) return;
  if (res.item) state.lastParsedItem = res.item;

  if (res.verdict === 'MATCH' && (res.kind === 'skill' || res.kind === 'support')) {
    state.verifiedGems.add(String(res.name || '').toLowerCase());
    renderHud();
  }

  const bm = res.buildItemMatch || null;
  const banner = formatBuildItemBanner(bm);
  els.evalCard.className = `eval-card verdict-${res.verdict}${banner ? ` build-hit-${banner.cls}` : ''}`;
  if (banner) {
    els.evalBuildBanner.textContent = banner.text;
    els.evalBuildBanner.className = `eval-build-banner ${banner.cls}`;
  } else {
    els.evalBuildBanner.className = 'eval-build-banner hidden';
    els.evalBuildBanner.textContent = '';
  }
  els.evalIcon.src = resolveEvalIcon(res);
  els.evalName.textContent = res.name || '--';
  els.evalSlot.textContent = res.slot || '';
  els.evalBadge.className = `badge ${res.verdict}`;
  els.evalBadge.textContent = res.badge || res.verdict;

  const pct = Math.max(0, Math.min(100, Number(res.score) || 0));
  const circumference = 2 * Math.PI * 18;
  els.ringFg.style.strokeDasharray = `${circumference}`;
  els.ringFg.style.strokeDashoffset = `${circumference * (1 - pct / 100)}`;

  const strokeColor = res.verdict === 'MATCH'
    ? '#10b981'
    : res.verdict === 'FUTURE'
      ? '#38bdf8'
      : res.verdict === 'OK'
        ? '#f59e0b'
        : '#ef4444';
  els.ringFg.style.stroke = strokeColor;
  els.scoreValue.textContent = (res.kind === 'skill' || res.kind === 'support' || res.kind === 'currency')
    ? (res.verdict === 'SKIP' ? '✕' : '✓')
    : `${pct}%`;
  els.scoreValue.style.color = strokeColor;

  els.evalTags.innerHTML = '';
  if (Array.isArray(res.statChecks) && res.statChecks.length) {
    const hits = res.statChecks.filter((c) => c.hit).slice(0, 4);
    const misses = res.statChecks.filter((c) => !c.hit).slice(0, 2);
    els.evalTags.innerHTML = [
      ...hits.map((c) => window.POE_ICONS.renderStatBadgeHtml(c.id, 'hit')),
      ...misses.map((c) => window.POE_ICONS.renderStatBadgeHtml(c.id, 'miss'))
    ].join('');
  } else {
    els.evalTags.innerHTML = [
      ...(res.matchedTags || []).map((t) => window.POE_ICONS.renderStatBadgeHtml(t, 'hit')),
      ...(res.missingTags || []).map((t) => window.POE_ICONS.renderStatBadgeHtml(t, 'miss'))
    ].join('');
  }

  // Show market strip trigger even if auto-check is off
  els.evalMarketStrip.classList.remove('hidden');
  els.evalMarketTier.classList.add('hidden');
  els.evalMarketIcon.src = 'assets/icons/currency-exalted.webp';
  els.evalMarketText.innerHTML = '<span class="m-dim">Ctrl+D</span>';

  playChime(res.verdict, res.buildItemMatch || null);
  scheduleEvalAutoHide(res.buildItemMatch ? 13000 : 9500);
}

function showMarketLoading(info) {
  els.evalMarketStrip.classList.remove('hidden');
  els.evalMarketTier.classList.add('hidden');
  els.evalMarketIcon.src = 'assets/icons/currency-divine.webp';
  els.evalMarketText.innerHTML = `<span class="m-dim">Consultando mercado PoE 2 (${escapeHtml(info && info.itemName ? info.itemName : 'item')})...</span>`;
  if (state.drawerOpen) {
    els.pdListings.innerHTML = '<div class="pd-empty">Consultando anúncios ao vivo no Trade2...</div>';
  }
  scheduleEvalAutoHide(14000);
}

function renderMarketStrip(res) {
  els.evalMarketStrip.classList.remove('hidden');
  if (!res || !res.ok) {
    els.evalMarketIcon.src = 'assets/icons/currency-exalted.webp';
    els.evalMarketTier.classList.add('hidden');
    els.evalMarketText.innerHTML = `<span class="m-dim">${escapeHtml((res && res.error) || 'Mercado indisponível')}</span>`;
    return;
  }

  if (!res.hasData) {
    els.evalMarketIcon.src = 'assets/icons/currency-exalted.webp';
    els.evalMarketTier.className = 'market-tier-pill UNKNOWN';
    els.evalMarketTier.textContent = '0 ANÚNCIOS';
    els.evalMarketText.innerHTML = '<span class="m-dim">Sem itens idênticos · Ajuste os filtros (Ctrl+D)</span>';
    return;
  }

  const sell = res.sellFair || { primary: '--', secondary: '', currency: 'exalted' };
  const buy = res.buyMin || { primary: '--', secondary: '' };
  els.evalMarketIcon.src = window.POE_ICONS.getCurrencyIcon(sell.currency);

  const secPart = sell.secondary ? ` <span class="m-dim">(${escapeHtml(sell.secondary)})</span>` : '';
  els.evalMarketText.innerHTML = `VENDA <span class="m-sell">~${escapeHtml(sell.primary)}</span>${secPart} · COMPRA <span class="m-buy">${escapeHtml(buy.primary)}</span>`;

  els.evalMarketTier.className = `market-tier-pill ${res.verdictTier || 'GOOD'}`;
  els.evalMarketTier.textContent = res.verdictLabel || res.verdictTier || 'MERCADO';

  if (res.verdictTier === 'JACKPOT') {
    playChime('JACKPOT');
  }
  scheduleEvalAutoHide(11000);
}

function renderPriceDrawer() {
  const res = state.lastMarketResult;
  if (!res) {
    els.pdItemName.textContent = 'Price Check · Mercado PoE 2';
    els.pdItemMeta.textContent = 'Ctrl+C';
    els.pdSellFast.textContent = '--';
    els.pdSellFastSub.textContent = '--';
    els.pdSellFair.textContent = '--';
    els.pdSellFairSub.textContent = '--';
    els.pdBuyMin.textContent = '--';
    els.pdBuyMinSub.textContent = '--';
    els.pdFiltersWrap.classList.add('hidden');
    els.pdListings.innerHTML = '<div class="pd-empty">Ctrl+C</div>';
    return;
  }

  const sellFast = res.sellFast || { primary: '--', secondary: '' };
  const sellFair = res.sellFair || { primary: '--', secondary: '', currency: 'exalted' };
  const buyMin = res.buyMin || { primary: '--', secondary: '' };

  els.pdOrbIcon.src = window.POE_ICONS.getCurrencyIcon(sellFair.currency);
  els.pdItemName.textContent = res.itemName || 'Item';
  const metaParts = [res.baseType && res.baseType !== res.itemName ? res.baseType : res.itemClass, res.rarity, res.itemLevel ? `iLv ${res.itemLevel}` : ''].filter(Boolean);
  if (res.relaxed) metaParts.push('Filtro flexibilizado');
  els.pdItemMeta.textContent = metaParts.join(' · ') || 'Trade 2';

  els.pdSellFast.textContent = res.hasData ? sellFast.primary : '--';
  els.pdSellFastSub.textContent = res.hasData ? (sellFast.secondary || 'Venda rápida') : 'Sem dados';

  els.pdSellFair.textContent = res.hasData ? sellFair.primary : '--';
  els.pdSellFairSub.textContent = res.hasData
    ? (sellFair.secondary ? `${sellFair.secondary} · ${res.verdictLabel || ''}` : (res.verdictLabel || 'Mediana'))
    : (res.error || 'Ajuste filtros');

  els.pdBuyMin.textContent = res.hasData ? buyMin.primary : '--';
  els.pdBuyMinSub.textContent = res.hasData ? `${res.total || 0} no mercado` : '0 resultados';

  els.pdLeagueTag.textContent = res.league || 'PoE 2';

  // Sync local editable mod & equipment filters
  state.drawerModFilters = (res.modFilters || []).map((m) => ({ ...m }));
  state.drawerEqFilters = { ...(res.equipmentFilters || {}) };

  const hasFilters = state.drawerModFilters.length > 0 || state.drawerEqFilters.minPdps || state.drawerEqFilters.minSpirit || state.drawerEqFilters.minIlvl;
  if (hasFilters) {
    els.pdFiltersWrap.classList.remove('hidden');

    // Equipment filter toggles (pDPS, Spirit, iLv)
    const eqChips = [];
    if (state.drawerEqFilters.minPdps) {
      eqChips.push(`<label class="pd-eq-chip"><input type="checkbox" data-eq="usePdps" ${state.drawerEqFilters.usePdps ? 'checked' : ''} /> pDPS ≥ <input class="pd-min-input" type="number" data-eq-val="minPdps" value="${state.drawerEqFilters.minPdps}" /></label>`);
    }
    if (state.drawerEqFilters.minSpirit) {
      eqChips.push(`<label class="pd-eq-chip"><input type="checkbox" data-eq="useSpirit" ${state.drawerEqFilters.useSpirit ? 'checked' : ''} /> Espírito ≥ <input class="pd-min-input" type="number" data-eq-val="minSpirit" value="${state.drawerEqFilters.minSpirit}" /></label>`);
    }
    if (state.drawerEqFilters.minIlvl) {
      eqChips.push(`<label class="pd-eq-chip"><input type="checkbox" data-eq="useIlvl" ${state.drawerEqFilters.useIlvl ? 'checked' : ''} /> iLv ≥ <input class="pd-min-input" type="number" data-eq-val="minIlvl" value="${state.drawerEqFilters.minIlvl}" /></label>`);
    }
    els.pdEqFilters.innerHTML = eqChips.join('');

    els.pdModList.innerHTML = state.drawerModFilters.map((m, idx) => `
      <div class="pd-mod-row ${m.enabled ? 'active' : ''}">
        <label class="pd-mod-left">
          <input type="checkbox" data-mod-idx="${idx}" ${m.enabled ? 'checked' : ''} />
          <span class="pd-mod-text" title="${escapeHtml(m.text)}">${escapeHtml(m.text)}</span>
        </label>
        ${m.rolledValue !== null && typeof m.rolledValue !== 'undefined'
          ? `<input class="pd-min-input" type="number" step="any" data-mod-min="${idx}" value="${m.min !== null && typeof m.min !== 'undefined' ? m.min : ''}" placeholder="mín" title="Valor mínimo para busca (Item tem ${m.rolledValue})" />`
          : ''}
      </div>
    `).join('');

    els.pdModList.querySelectorAll('input[data-mod-idx]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const idx = Number(cb.dataset.modIdx);
        state.drawerModFilters[idx].enabled = cb.checked;
        cb.closest('.pd-mod-row').classList.toggle('active', cb.checked);
      });
    });
    els.pdModList.querySelectorAll('input[data-mod-min]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.dataset.modMin);
        state.drawerModFilters[idx].min = inp.value === '' ? null : Number(inp.value);
      });
    });
    els.pdEqFilters.querySelectorAll('input[data-eq]').forEach((cb) => {
      cb.addEventListener('change', () => {
        state.drawerEqFilters[cb.dataset.eq] = cb.checked;
      });
    });
    els.pdEqFilters.querySelectorAll('input[data-eq-val]').forEach((inp) => {
      inp.addEventListener('input', () => {
        state.drawerEqFilters[inp.dataset.eqVal] = inp.value === '' ? null : Number(inp.value);
      });
    });
  } else {
    els.pdFiltersWrap.classList.add('hidden');
  }

  // Live listings table
  if (res.source === 'poe.ninja') {
    const unit = res.unitPrice ? res.unitPrice.primary : sellFair.primary;
    const trend = Number(res.change7d) || 0;
    const trendTxt = trend === 0 ? 'estável' : `${trend > 0 ? '+' : ''}${trend}% em 7d`;
    els.pdListingsTitle.textContent = 'COTAÇÃO DIRETA (POE.NINJA)';
    els.pdListings.innerHTML = `
      <div class="pd-listing-row">
        <span class="pd-l-price"><img src="${window.POE_ICONS.getCurrencyIcon(sellFair.currency)}" alt="" />${escapeHtml(unit)}</span>
        <span class="pd-l-item">Preço unitário · Pilha x${res.stackSize || 1} = ${escapeHtml(sellFair.primary)}</span>
        <span class="pd-l-meta">${escapeHtml(trendTxt)}</span>
      </div>
    `;
  } else if (Array.isArray(res.listings) && res.listings.length) {
    els.pdListingsTitle.textContent = `ANÚNCIOS AO VIVO (${res.total || res.listings.length} encontrados)`;
    els.pdListings.innerHTML = res.listings.slice(0, 10).map((l) => {
      const ico = window.POE_ICONS.getCurrencyIcon(l.priceCurrency);
      const ib = l.instantBuyout ? '<span class="pd-ib-tag">INSTANT</span>' : '';
      return `
        <div class="pd-listing-row">
          <span class="pd-l-price"><img src="${ico}" alt="" />${escapeHtml(l.displayPrice)}</span>
          <span class="pd-l-item" title="${escapeHtml((l.mods || []).join(' | '))}">${escapeHtml(l.itemName || res.itemName)}</span>
          <span class="pd-l-meta">${ib}${l.itemLevel ? `iLv ${l.itemLevel}` : ''} · ${escapeHtml(l.ageText)}</span>
        </div>
      `;
    }).join('');
  } else {
    els.pdListingsTitle.textContent = 'ANÚNCIOS AO VIVO NO MERCADO';
    els.pdListings.innerHTML = `<div class="pd-empty">${escapeHtml(res.error || '0 anúncios')}</div>`;
  }
}

function setDrawerOpen(open) {
  state.drawerOpen = Boolean(open);
  els.priceDrawer.classList.toggle('hidden', !state.drawerOpen);
  els.marketPill.classList.toggle('active', state.drawerOpen);
  window.poeHud.setOverlayExpanded(state.drawerOpen);
  if (state.drawerOpen) {
    if (state.hideTimer) clearTimeout(state.hideTimer);
    renderPriceDrawer();
  } else {
    scheduleEvalAutoHide(3000);
  }
}

async function runDrawerResearch() {
  if (!state.lastParsedItem) return;
  els.pdBtnResearch.disabled = true;
  els.pdBtnResearch.textContent = '...';
  try {
    await window.poeHud.checkMarketItem({
      parsedItem: state.lastParsedItem,
      modFilters: state.drawerModFilters,
      equipmentFilters: state.drawerEqFilters
    });
  } finally {
    els.pdBtnResearch.disabled = false;
    els.pdBtnResearch.textContent = 'Rebuscar';
  }
}

els.evalCard.addEventListener('mouseleave', () => {
  if (!state.drawerOpen) scheduleEvalAutoHide(2800);
});

els.passivePill.addEventListener('click', () => {
  state.showPassives = !state.showPassives;
  if (state.showPassives) state.selectedSkill = null;
  renderHud();
});

els.marketPill.addEventListener('click', () => {
  window.poeHud.openPricePopup();
});

els.btnExpandMarket.addEventListener('click', () => {
  window.poeHud.openPricePopup();
});

els.pdBtnClose.addEventListener('click', () => setDrawerOpen(false));
els.pdBtnResearch.addEventListener('click', runDrawerResearch);
els.pdBtnBuySim.addEventListener('click', () => {
  setDrawerOpen(false);
  window.poeHud.openHubTab('market');
});
els.pdBtnTrade.addEventListener('click', () => {
  const url = state.lastMarketResult && state.lastMarketResult.tradeUrl;
  if (url) window.poeHud.openTradeUrl(url);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.drawerOpen) {
    setDrawerOpen(false);
  }
});

els.btnSound.addEventListener('click', () => {
  window.poeHud.updateSettings({ soundEnabled: !state.settings.soundEnabled });
});
els.btnLock.addEventListener('click', () => {
  window.poeHud.toggleLock();
});
els.btnHub.addEventListener('click', () => {
  window.poeHud.openHub();
});
els.btnHide.addEventListener('click', () => {
  if (state.drawerOpen) setDrawerOpen(false);
  window.poeHud.toggleOverlay();
});

window.poeHud.onState((payload) => {
  if (payload.build) state.build = payload.build;
  if ('activePhaseId' in payload) state.activePhaseId = payload.activePhaseId;
  if (payload.live) state.live = payload.live;
  if (payload.settings) state.settings = payload.settings;
  if (payload.passiveProgress) state.passiveProgress = payload.passiveProgress;
  renderHud();
});

window.poeHud.onEvaluation((res) => {
  showEvaluation(res);
});

window.poeHud.onMarketMeta((meta) => {
  state.marketMeta = meta;
  if (meta && meta.lastResult && !state.lastMarketResult) {
    state.lastMarketResult = meta.lastResult;
    state.lastParsedItem = meta.lastItem || null;
  }
  renderHud();
});

window.poeHud.onMarketLoading((info) => {
  showMarketLoading(info);
});

window.poeHud.onMarketResult((res) => {
  state.lastMarketResult = res;
  if (res && res.parsedItem) state.lastParsedItem = res.parsedItem;
  renderMarketStrip(res);
  if (state.drawerOpen) renderPriceDrawer();
});

window.poeHud.onTogglePriceDrawer((payload) => {
  if (payload && payload.lastItem) state.lastParsedItem = payload.lastItem;
  if (payload && payload.lastResult) state.lastMarketResult = payload.lastResult;
  setDrawerOpen(!state.drawerOpen);
});

window.poeHud.getInitialState().then((payload) => {
  state.build = payload.build;
  state.activePhaseId = payload.activePhaseId || null;
  state.live = payload.live;
  state.settings = payload.settings;
  state.passiveProgress = payload.passiveProgress;
  renderHud();
});

window.poeHud.getMarketMeta().then((meta) => {
  if (meta) {
    state.marketMeta = meta;
    renderHud();
  }
}).catch(() => {});

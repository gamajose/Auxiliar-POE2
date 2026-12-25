'use strict';

const state = {
  pinned: false,
  loading: false,
  parsedItem: null,
  evalResult: null,
  marketResult: null,
  marketMeta: null,
  modFilters: [],
  eqFilters: {},
  status: 'available'
};

const $ = (id) => document.getElementById(id);

const els = {
  root: $('popupRoot'),
  itemIcon: $('ppItemIcon'),
  itemName: $('ppItemName'),
  buildBadge: $('ppBuildBadge'),
  itemMeta: $('ppItemMeta'),
  btnPin: $('ppBtnPin'),
  btnTrade: $('ppBtnTrade'),
  btnClose: $('ppBtnClose'),
  buildBanner: $('ppBuildBanner'),
  notice: $('ppNotice'),
  leaguePill: $('ppLeaguePill'),
  divRateVal: $('ppDivRateVal'),
  verdictPill: $('ppVerdictPill'),
  statusSelect: $('ppStatusSelect'),
  loadingBar: $('ppLoadingBar'),
  sellFastIco: $('ppSellFastIco'),
  sellFast: $('ppSellFast'),
  sellFastSub: $('ppSellFastSub'),
  sellFairIco: $('ppSellFairIco'),
  sellFair: $('ppSellFair'),
  sellFairSub: $('ppSellFairSub'),
  buyMinIco: $('ppBuyMinIco'),
  buyMin: $('ppBuyMin'),
  buyMinSub: $('ppBuyMinSub'),
  filtersSection: $('ppFiltersSection'),
  btnTopMods: $('ppBtnTopMods'),
  btnClearMods: $('ppBtnClearMods'),
  btnResearch: $('ppBtnResearch'),
  eqFilters: $('ppEqFilters'),
  modList: $('ppModList'),
  listingsTitle: $('ppListingsTitle'),
  confidenceTag: $('ppConfidenceTag'),
  listings: $('ppListings'),
  btnBuySim: $('ppBtnBuySim')
};

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function playLocalBell(match) {
  if (!match) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;
    const tones = (match.kind === 'unique' || match.kind === 'unique_unid')
      ? [1046.5, 1318.5, 1567.98, 2093.0]
      : [880.0, 1174.66];
    tones.forEach((freq, i) => {
      const start = now + i * 0.09;
      for (const mult of [1, 2]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * mult, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(mult === 1 ? 0.1 : 0.045, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.44);
      }
    });
  } catch (_) {}
}

function resolveItemIcon(parsed, evalRes) {
  if (evalRes) {
    if (evalRes.buildItemMatch && evalRes.buildItemMatch.icon) return evalRes.buildItemMatch.icon;
    if (evalRes.kind === 'skill') return window.POE_ICONS.getSkillIcon(evalRes.name);
    if (evalRes.kind === 'support') return 'assets/icons/gem-uncut-support.webp';
    if (evalRes.kind === 'gem') return 'assets/icons/gem-uncut-skill.webp';
    if (evalRes.kind === 'currency') return window.POE_ICONS.getCurrencyIcon(evalRes.name);
    if (evalRes.kind === 'unique') return window.POE_ICONS.getUniqueIcon(evalRes.name);
    if (evalRes.slotId) return window.POE_ICONS.getSlotIcon(evalRes.slotId, evalRes.slot);
  }
  if (parsed) {
    if (parsed.bucket === 'currency' || parsed.rarity === 'Currency') {
      return window.POE_ICONS.getCurrencyIcon(parsed.name);
    }
    if (parsed.rarity === 'Unique') return window.POE_ICONS.getUniqueIcon(parsed.name);
    if (parsed.bucket === 'gem') return 'assets/icons/gem-uncut-skill.webp';
    return window.POE_ICONS.getSlotIcon(parsed.bucket || 'body', parsed.itemClass);
  }
  return 'assets/icons/currency-divine.webp';
}

function setNotice(msg, isError = false) {
  if (!msg) {
    els.notice.classList.add('hidden');
    els.notice.textContent = '';
    els.notice.classList.remove('err');
    return;
  }
  els.notice.textContent = msg;
  els.notice.classList.toggle('err', Boolean(isError));
  els.notice.classList.remove('hidden');
}

function setLoading(isLoading) {
  state.loading = Boolean(isLoading);
  els.loadingBar.classList.toggle('hidden', !state.loading);
  els.btnResearch.disabled = state.loading;
  els.btnResearch.textContent = state.loading ? '...' : 'Rebuscar';
}

function renderHeader() {
  const item = state.parsedItem || (state.marketResult && state.marketResult.parsedItem) || null;
  const ev = state.evalResult;
  const res = state.marketResult;

  const rarity = (item && item.rarity) || (res && res.rarity) || 'Rare';
  els.root.className = `popup rarity-${rarity}`;
  els.itemIcon.src = resolveItemIcon(item, ev);
  els.itemName.textContent = (item && item.name) || (res && res.itemName) || 'Price Check · Mercado PoE 2';

  const metaParts = [];
  const base = (item && item.baseType) || (res && res.baseType);
  const name = (item && item.name) || (res && res.itemName);
  if (base && base !== name) metaParts.push(base);
  else if (item && item.itemClass) metaParts.push(item.itemClass);
  else if (res && res.itemClass) metaParts.push(res.itemClass);
  if (rarity) metaParts.push(rarity);
  const ilvl = (item && item.itemLevel) || (res && res.itemLevel);
  if (ilvl) metaParts.push(`iLv ${ilvl}`);
  if (item && item.waystoneTier) metaParts.push(`Grau ${item.waystoneTier}`);
  if (item && item.equipmentStats && item.equipmentStats.pdps) metaParts.push(`${item.equipmentStats.pdps} pDPS`);
  if (item && item.unidentified) metaParts.push('Não Identificado');
  if (item && item.corrupted) metaParts.push('Corrompido');
  if (res && res.relaxed) metaParts.push('Filtro flexibilizado');

  els.itemMeta.textContent = metaParts.join(' · ') || 'Ctrl+D';

  if (ev) {
    els.buildBadge.className = `pp-build-badge ${ev.verdict || 'OK'}`;
    const scoreTxt = (ev.kind === 'skill' || ev.kind === 'support' || ev.kind === 'currency' || ev.kind === 'map' || ev.kind === 'unique')
      ? ev.badge
      : `${ev.badge || ev.verdict} ${ev.score}%`;
    els.buildBadge.textContent = scoreTxt;
    els.buildBadge.classList.remove('hidden');
  } else {
    els.buildBadge.classList.add('hidden');
  }

  const bm = ev && ev.buildItemMatch;
  if (bm) {
    const phasesTxt = Array.isArray(bm.phases) && bm.phases.length
      ? bm.phases.map((p) => p.label || p.short).slice(0, 2).join(', ')
      : '';
    const nameTxt = bm.ptBrName && bm.ptBrName.toLowerCase() !== String(bm.name || '').toLowerCase()
      ? `${bm.name} (${bm.ptBrName})`
      : bm.name;
    const isUniq = bm.kind === 'unique' || bm.kind === 'unique_unid';
    els.buildBanner.className = `pp-build-banner ${isUniq ? 'unique' : 'base'}`;
    if (bm.kind === 'unique') {
      els.buildBanner.textContent = `★ UNIQUE DA BUILD · ${nameTxt}${phasesTxt ? ` · ${phasesTxt}` : ''}`;
    } else if (bm.kind === 'unique_unid') {
      els.buildBanner.textContent = `★ POSSÍVEL UNIQUE DA BUILD: ${nameTxt} — IDENTIFIQUE!${phasesTxt ? ` (${phasesTxt})` : ''}`;
    } else if (bm.kind === 'base') {
      els.buildBanner.textContent = `★ ITEM DO SET ATUAL · ${nameTxt}`;
    } else {
      els.buildBanner.textContent = `★ BASE DA BUILD · ${nameTxt}${phasesTxt ? ` (${phasesTxt})` : ''}`;
    }
  } else {
    els.buildBanner.className = 'pp-build-banner hidden';
    els.buildBanner.textContent = '';
  }

  const meta = state.marketMeta || {};
  const league = (res && res.league) || meta.activeLeague || 'PoE 2';
  els.leaguePill.textContent = league;
  const divEx = (res && res.rates && res.rates.divineToExalted) || (meta.rates && meta.rates.divineToExalted);
  els.divRateVal.textContent = divEx ? `1 Div = ${Math.round(divEx)} Ex` : '--';
  els.statusSelect.value = state.status;
}

function renderFilters() {
  const hasFilters = state.modFilters.length > 0
    || state.eqFilters.minPdps
    || state.eqFilters.minEv
    || state.eqFilters.minEs
    || state.eqFilters.minSpirit
    || state.eqFilters.minIlvl
    || state.eqFilters.waystoneTier;

  if (!hasFilters) {
    els.filtersSection.classList.add('hidden');
    return;
  }

  els.filtersSection.classList.remove('hidden');

  const eqChips = [];
  if (state.eqFilters.waystoneTier) {
    eqChips.push(`<label class="pp-eq-chip"><input type="checkbox" data-eq="useWaystoneTier" ${state.eqFilters.useWaystoneTier ? 'checked' : ''} /> Grau = <input class="pp-min-input" type="number" data-eq-val="waystoneTier" value="${state.eqFilters.waystoneTier}" /></label>`);
  }
  if (state.eqFilters.minPdps) {
    eqChips.push(`<label class="pp-eq-chip"><input type="checkbox" data-eq="usePdps" ${state.eqFilters.usePdps ? 'checked' : ''} /> pDPS ≥ <input class="pp-min-input" type="number" data-eq-val="minPdps" value="${state.eqFilters.minPdps}" /></label>`);
  }
  if (state.eqFilters.minSpirit) {
    eqChips.push(`<label class="pp-eq-chip"><input type="checkbox" data-eq="useSpirit" ${state.eqFilters.useSpirit ? 'checked' : ''} /> Espírito ≥ <input class="pp-min-input" type="number" data-eq-val="minSpirit" value="${state.eqFilters.minSpirit}" /></label>`);
  }
  if (state.eqFilters.minEv) {
    eqChips.push(`<label class="pp-eq-chip"><input type="checkbox" data-eq="useEv" ${state.eqFilters.useEv ? 'checked' : ''} /> Evasão ≥ <input class="pp-min-input" type="number" data-eq-val="minEv" value="${state.eqFilters.minEv}" /></label>`);
  }
  if (state.eqFilters.minEs) {
    eqChips.push(`<label class="pp-eq-chip"><input type="checkbox" data-eq="useEs" ${state.eqFilters.useEs ? 'checked' : ''} /> ES ≥ <input class="pp-min-input" type="number" data-eq-val="minEs" value="${state.eqFilters.minEs}" /></label>`);
  }
  if (state.eqFilters.minIlvl) {
    eqChips.push(`<label class="pp-eq-chip"><input type="checkbox" data-eq="useIlvl" ${state.eqFilters.useIlvl ? 'checked' : ''} /> iLv ≥ <input class="pp-min-input" type="number" data-eq-val="minIlvl" value="${state.eqFilters.minIlvl}" /></label>`);
  }
  els.eqFilters.innerHTML = eqChips.join('');

  els.modList.innerHTML = state.modFilters.map((m, idx) => {
    const kindBadge = m.kind && m.kind !== 'explicit' ? `<span class="pp-mod-tag">${escapeHtml(m.kind.slice(0, 3))}</span>` : '';
    return `
      <div class="pp-mod-row ${m.enabled ? 'active' : ''}">
        <label class="pp-mod-left">
          <input type="checkbox" data-mod-idx="${idx}" ${m.enabled ? 'checked' : ''} />
          ${kindBadge}
          <span class="pp-mod-text" title="${escapeHtml(m.text)}">${escapeHtml(m.text)}</span>
        </label>
        ${m.rolledValue !== null && typeof m.rolledValue !== 'undefined'
          ? `<input class="pp-min-input" type="number" step="any" data-mod-min="${idx}" value="${m.min !== null && typeof m.min !== 'undefined' ? m.min : ''}" placeholder="mín" title="Item possui ${m.rolledValue}" />`
          : ''}
      </div>
    `;
  }).join('');

  els.modList.querySelectorAll('input[data-mod-idx]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const idx = Number(cb.dataset.modIdx);
      state.modFilters[idx].enabled = cb.checked;
      cb.closest('.pp-mod-row').classList.toggle('active', cb.checked);
    });
  });
  els.modList.querySelectorAll('input[data-mod-min]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.modMin);
      state.modFilters[idx].min = inp.value === '' ? null : Number(inp.value);
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runResearch();
    });
  });
  els.eqFilters.querySelectorAll('input[data-eq]').forEach((cb) => {
    cb.addEventListener('change', () => {
      state.eqFilters[cb.dataset.eq] = cb.checked;
    });
  });
  els.eqFilters.querySelectorAll('input[data-eq-val]').forEach((inp) => {
    inp.addEventListener('input', () => {
      state.eqFilters[inp.dataset.eqVal] = inp.value === '' ? null : Number(inp.value);
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runResearch();
    });
  });
}

function renderMarketResult() {
  renderHeader();
  const res = state.marketResult;

  if (!res) {
    els.verdictPill.classList.add('hidden');
    els.sellFast.textContent = '--';
    els.sellFastSub.textContent = state.loading ? 'Consultando...' : '--';
    els.sellFair.textContent = '--';
    els.sellFairSub.textContent = state.loading ? 'Consultando Trade 2...' : '--';
    els.buyMin.textContent = '--';
    els.buyMinSub.textContent = '--';
    els.filtersSection.classList.add('hidden');
    els.confidenceTag.textContent = state.loading ? 'Buscando...' : '--';
    if (state.loading) {
      els.listings.innerHTML = '<div class="pp-empty">Consultando preços ao vivo no Trade 2 e poe.ninja...</div>';
    }
    return;
  }

  state.modFilters = (res.modFilters || []).map((m) => ({ ...m }));
  state.eqFilters = { ...(res.equipmentFilters || {}) };
  renderFilters();

  const sf = res.sellFast || { primary: '--', secondary: '', currency: 'exalted' };
  const sm = res.sellFair || { primary: '--', secondary: '', currency: 'exalted' };
  const bm = res.buyMin || { primary: '--', secondary: '', currency: 'exalted' };

  els.sellFastIco.src = window.POE_ICONS.getCurrencyIcon(sf.currency);
  els.sellFairIco.src = window.POE_ICONS.getCurrencyIcon(sm.currency);
  els.buyMinIco.src = window.POE_ICONS.getCurrencyIcon(bm.currency);

  els.sellFast.textContent = res.hasData ? sf.primary : '--';
  els.sellFastSub.textContent = res.hasData ? (sf.secondary || 'Venda rápida') : 'Sem dados';

  els.sellFair.textContent = res.hasData ? sm.primary : '--';
  els.sellFairSub.textContent = res.hasData
    ? (sm.secondary || 'Mediana de venda')
    : (res.error || 'Ajuste filtros');

  els.buyMin.textContent = res.hasData ? bm.primary : '--';
  els.buyMinSub.textContent = res.hasData ? `${res.total || 0} no mercado` : '0 resultados';

  if (res.hasData && res.verdictTier) {
    els.verdictPill.className = `pp-verdict ${res.verdictTier}`;
    els.verdictPill.textContent = res.verdictLabel || res.verdictTier;
    els.verdictPill.classList.remove('hidden');
  } else {
    els.verdictPill.classList.add('hidden');
  }

  const confMap = { high: 'Alta confiança', medium: 'Média confiança', low: 'Poucos anúncios', none: 'Sem anúncios' };
  els.confidenceTag.textContent = confMap[res.confidence] || (res.source === 'poe.ninja' ? 'poe.ninja' : '--');

  if (!res.ok) {
    setNotice(res.error || 'Falha ao consultar o mercado Trade 2.', true);
  }

  if (res.source === 'poe.ninja') {
    const unit = res.unitPrice ? res.unitPrice.primary : sm.primary;
    const trend = Number(res.change7d) || 0;
    const trendTxt = trend === 0 ? 'estável' : `${trend > 0 ? '+' : ''}${trend}% (7d)`;
    els.listingsTitle.textContent = 'COTAÇÃO AO VIVO (POE.NINJA)';
    els.listings.innerHTML = `
      <div class="pp-listing-row">
        <span class="pp-l-price"><img src="${window.POE_ICONS.getCurrencyIcon(sm.currency)}" alt="" />${escapeHtml(unit)}</span>
        <span class="pp-l-item">Unitário · Pilha x${res.stackSize || 1} = <strong>${escapeHtml(sm.primary)}</strong></span>
        <span class="pp-l-meta">${escapeHtml(trendTxt)}</span>
      </div>
    `;
  } else if (Array.isArray(res.listings) && res.listings.length) {
    els.listingsTitle.textContent = `ANÚNCIOS AO VIVO (${res.total || res.listings.length} encontrados)`;
    els.listings.innerHTML = res.listings.slice(0, 12).map((l) => {
      const ico = window.POE_ICONS.getCurrencyIcon(l.priceCurrency);
      const ib = l.instantBuyout ? '<span class="pp-ib-tag">INSTANT</span>' : '';
      const modsTitle = (l.mods || []).join('\n');
      return `
        <div class="pp-listing-row" title="${escapeHtml(modsTitle)}">
          <span class="pp-l-price"><img src="${ico}" alt="" />${escapeHtml(l.displayPrice)}</span>
          <span class="pp-l-item">${escapeHtml(l.itemName || res.itemName)}</span>
          <span class="pp-l-meta">${ib}${l.itemLevel ? `iLv ${l.itemLevel}` : ''} · ${escapeHtml(l.ageText)}</span>
        </div>
      `;
    }).join('');
  } else {
    els.listingsTitle.textContent = 'ANÚNCIOS AO VIVO NO MERCADO';
    els.listings.innerHTML = `<div class="pp-empty">${escapeHtml(res.error || '0 anúncios')}</div>`;
  }
}

async function runResearch() {
  if (!state.parsedItem) return;
  setNotice('');
  setLoading(true);
  try {
    const res = await window.poeHud.checkMarketItem({
      parsedItem: state.parsedItem,
      status: state.status,
      modFilters: state.modFilters,
      equipmentFilters: state.eqFilters
    });
    if (res) {
      state.marketResult = res;
      renderMarketResult();
    }
  } finally {
    setLoading(false);
  }
}

els.btnPin.addEventListener('click', () => {
  state.pinned = !state.pinned;
  els.btnPin.classList.toggle('active', state.pinned);
  window.poeHud.setPricePopupPinned(state.pinned);
});

els.btnClose.addEventListener('click', () => {
  window.poeHud.closePricePopup();
});

els.btnTrade.addEventListener('click', () => {
  const url = state.marketResult && state.marketResult.tradeUrl;
  if (url) window.poeHud.openTradeUrl(url);
});

els.btnBuySim.addEventListener('click', () => {
  window.poeHud.closePricePopup();
  window.poeHud.openHubTab('market');
});

els.btnResearch.addEventListener('click', runResearch);

els.btnTopMods.addEventListener('click', () => {
  const sorted = [...state.modFilters].sort((a, b) => (b.priority || 0) - (a.priority || 0));
  const topIds = new Set(sorted.slice(0, 3).map((m) => m.id));
  state.modFilters.forEach((m) => { m.enabled = topIds.has(m.id); });
  renderFilters();
});

els.btnClearMods.addEventListener('click', () => {
  state.modFilters.forEach((m) => { m.enabled = false; });
  renderFilters();
});

els.statusSelect.addEventListener('change', (e) => {
  state.status = e.target.value;
  window.poeHud.updateSettings({ marketStatus: state.status });
  if (state.parsedItem) runResearch();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    window.poeHud.closePricePopup();
  }
});

// IPC updates from main process
window.poeHud.onPricePopupState((payload) => {
  if (!payload) return;
  if (payload.marketMeta) state.marketMeta = payload.marketMeta;
  if (payload.status) state.status = payload.status;
  if (typeof payload.pinned === 'boolean') {
    state.pinned = payload.pinned;
    els.btnPin.classList.toggle('active', state.pinned);
  }
  if ('parsedItem' in payload) state.parsedItem = payload.parsedItem;
  if ('evalResult' in payload) state.evalResult = payload.evalResult;
  if ('marketResult' in payload) state.marketResult = payload.marketResult;

  setNotice(payload.notice || '', Boolean(payload.noticeError));
  setLoading(Boolean(payload.loading));
  renderMarketResult();
  if (payload.playLocalChime && payload.soundEnabled !== false && state.evalResult && state.evalResult.buildItemMatch) {
    playLocalBell(state.evalResult.buildItemMatch);
  }
});

window.poeHud.onMarketLoading((info) => {
  if (!info) return;
  setNotice('');
  setLoading(true);
  if (info.itemName && !state.parsedItem) {
    els.itemName.textContent = info.itemName;
  }
});

window.poeHud.onMarketResult((res) => {
  setLoading(false);
  state.marketResult = res;
  if (res && res.parsedItem) state.parsedItem = res.parsedItem;
  renderMarketResult();
});

window.poeHud.onMarketMeta((meta) => {
  if (meta) {
    state.marketMeta = meta;
    if (meta.status) state.status = meta.status;
    renderHeader();
  }
});

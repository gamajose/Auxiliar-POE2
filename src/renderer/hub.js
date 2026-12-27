'use strict';

const PAPERDOLL_SLOTS = [
  { id: 'weapon', tall: false },
  { id: 'offhand', tall: false },
  { id: 'helmet', tall: false },
  { id: 'amulet', tall: false },
  { id: 'body', tall: true },
  { id: 'ring1', tall: false },
  { id: 'gloves', tall: false },
  { id: 'ring2', tall: false },
  { id: 'boots', tall: false },
  { id: 'belt', tall: false },
  { id: 'flask', tall: false }
];

const UNIQUE_SLOT_HINT = {
  snakebite: 'gloves',
  plaguefinger: 'gloves',
  "ming's heart": 'ring1',
  "olroth's resolve": 'flask'
};

const ROLE_LABELS = {
  main: 'PRINCIPAL',
  boss: 'BOSS',
  clear: 'CLEAR',
  spirit: 'ESPÍRITO',
  utility: 'UTILIDADE',
  skill: 'SKILL'
};

const appState = {
  builds: [],
  build: null,
  buildGearTargets: null,
  live: null,
  settings: { phaseOverride: 'auto', marketAutoCheck: true, marketStatus: 'available', marketLeague: '', autoSyncFilter: false },
  equippedGear: {},
  marketHistory: [],
  marketMeta: null,
  lastMarketResult: null,
  lastParsedItem: null,
  sellModFilters: [],
  sellEqFilters: {},
  buyFilters: [],
  lastBuyResult: null,
  selectedSlot: 'weapon',
  filterInfo: null,
  plannerInfo: null,
  passiveProgress: null,
  events: []
};

const $ = (id) => document.getElementById(id);

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** "A1 · Act 1" for short codes; just the label when the short form is only a cut of it. */
function phaseTitle(p) {
  if (!p) return '';
  const short = String(p.short || '').replace(/…$/, '');
  return !short || String(p.label || '').startsWith(short) ? (p.label || p.short) : `${p.short} · ${p.label}`;
}

function getActivePhase() {
  if (!appState.build || !appState.build.phases || !appState.build.phases.length) return null;
  // The main process picks the phase from act/endgame/level (Client.txt) or the manual choice.
  if (appState.activePhaseId) {
    const picked = appState.build.phases.find((x) => x.id === appState.activePhaseId);
    if (picked) return picked;
  }
  const ov = appState.settings.phaseOverride;
  if (ov && ov !== 'auto') {
    const p = appState.build.phases.find((x) => x.id === ov);
    if (p) return p;
  }
  const lv = (appState.live && appState.live.level) || 1;
  return appState.build.phases.find((p) => lv >= p.minLevel && lv <= p.maxLevel) || appState.build.phases[appState.build.phases.length - 1];
}

function playTestBell() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;
    const notes = [1046.5, 1318.5, 1567.98, 2093.0];
    notes.forEach((freq, i) => {
      const start = now + i * 0.09;
      [1, 2, 3.01].forEach((mult, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * mult, start);
        const vol = idx === 0 ? 0.11 : idx === 1 ? 0.05 : 0.02;
        const dur = idx === 0 ? 0.45 : idx === 1 ? 0.32 : 0.2;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(vol, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    });
  } catch (_) {}
}

function findUniqueTarget(name) {
  const targets = appState.buildGearTargets;
  if (!targets || !Array.isArray(targets.allUniques) || !name) return null;
  const low = String(name).toLowerCase();
  return targets.allUniques.find((u) => String(u.name || '').toLowerCase() === low) || null;
}

function findBaseTarget(name) {
  const targets = appState.buildGearTargets;
  if (!targets || !Array.isArray(targets.allBases) || !name) return null;
  const low = String(name).toLowerCase();
  return targets.allBases.find((b) => String(b.name || '').toLowerCase() === low || String(b.filterBase || '').toLowerCase() === low) || null;
}

function getSlotRecommendedUniques(phase, slotId) {
  const targets = appState.buildGearTargets;
  if (targets && Array.isArray(targets.allUniques) && targets.allUniques.length) {
    const matched = targets.allUniques.filter((u) => {
      if (u.slotId) {
        if ((u.slotId === 'ring1' || u.slotId === 'ring2') && (slotId === 'ring1' || slotId === 'ring2')) return true;
        return u.slotId === slotId;
      }
      const mapped = UNIQUE_SLOT_HINT[String(u.name).toLowerCase()];
      if (!mapped) return false;
      if (mapped === 'ring1' && (slotId === 'ring1' || slotId === 'ring2')) return true;
      return mapped === slotId;
    });
    if (matched.length) return matched;
  }
  if (!phase || !Array.isArray(phase.uniques)) return [];
  return phase.uniques
    .filter((u) => {
      const mapped = UNIQUE_SLOT_HINT[String(u).toLowerCase()];
      if (!mapped) return false;
      if (mapped === 'ring1' && (slotId === 'ring1' || slotId === 'ring2')) return true;
      return mapped === slotId;
    })
    .map((u) => ({ name: u, ptBrName: '', primaryBase: '', primaryBasePtBr: '', icon: '', inActivePhase: true, phases: [] }));
}

function renderPaperdoll(phase) {
  const grid = $('paperdollGrid');
  grid.innerHTML = '';

  const equipped = appState.equippedGear || {};
  let verifiedCount = 0;
  let scoreSum = 0;

  for (const s of PAPERDOLL_SLOTS) {
    const meta = window.POE_ICONS.SLOT_META[s.id];
    const eq = equipped[s.id] || null;
    if (eq) {
      verifiedCount += 1;
      scoreSum += Number(eq.score) || 0;
    }

    const guide = (phase && phase.gear && phase.gear[s.id]) || null;
    const guideUnique = guide && guide.unique;
    const uMeta = guideUnique ? findUniqueTarget(guide.name) : null;
    const bMeta = (guide && !guideUnique) ? findBaseTarget(guide.name) : null;

    const slotEl = document.createElement('button');
    slotEl.type = 'button';
    const verdictCls = eq ? `verdict-${eq.verdict}` : 'empty';
    const selCls = appState.selectedSlot === s.id ? 'selected' : '';
    const tallCls = s.tall ? 'slot-tall' : '';
    const guideUniqCls = guideUnique ? 'has-guide-unique' : '';
    slotEl.className = `gear-slot area-${s.id} ${verdictCls} ${selCls} ${tallCls} ${guideUniqCls}`;

    // Determine real PoE 2 icon (Mobalytics guide icon when empty or unique matched)
    let iconSrc = window.POE_ICONS.getSlotIcon(s.id, eq ? eq.slot : (phase && phase.weaponClasses && phase.weaponClasses[0]));
    if (eq && eq.rarity === 'Unique' && eq.verdict === 'MATCH') {
      iconSrc = (guide && guide.icon) || window.POE_ICONS.getUniqueIcon(eq.name);
    } else if (!eq && guide && guide.icon) {
      iconSrc = guide.icon;
    }

    const badgeText = eq ? `${eq.score}%` : (guideUnique ? 'UNIQUE' : (guide ? 'SET' : 'Ctrl+C'));
    const badgeCls = eq ? eq.verdict : (guideUnique ? 'UNIQUE' : 'EMPTY');

    const guideTooltip = guide
      ? (guideUnique
        ? `${guide.name}${uMeta && uMeta.ptBrName ? ` (${uMeta.ptBrName})` : ''}${uMeta && uMeta.primaryBase ? ` · Base: ${uMeta.primaryBase}${uMeta.primaryBasePtBr ? ` / ${uMeta.primaryBasePtBr}` : ''}` : ''}`
        : `${guide.name}${bMeta && bMeta.ptBrName ? ` (${bMeta.ptBrName})` : ''}`)
      : meta.label;

    const targetHtml = guide
      ? `<div class="gear-slot-target ${guideUnique ? 'is-unique' : ''}" title="Build: ${escapeHtml(guideTooltip)}">${guideUnique ? '★ ' : ''}${escapeHtml(guide.name)}</div>`
      : '';

    const subName = eq
      ? eq.name
      : guide
        ? (uMeta && uMeta.ptBrName ? uMeta.ptBrName : (bMeta && bMeta.ptBrName ? bMeta.ptBrName : meta.label))
        : (s.id === 'weapon' && phase ? (phase.weaponClasses || []).join(' / ') : meta.label);

    // Mini stat icon dots (green = has stat, red = missing stat, gray = target)
    let dotsHtml = '';
    if (eq && Array.isArray(eq.statChecks) && eq.statChecks.length) {
      dotsHtml = eq.statChecks.slice(0, 5).map((chk) => {
        const st = window.POE_ICONS.getStatMeta(chk.id);
        const col = st ? st.color : '#cbd5e1';
        const svg = st ? st.svg : '';
        const title = `${chk.hit ? 'TEM' : 'FALTA'}: ${st ? st.label : chk.id}`;
        return `<span class="mini-stat-dot ${chk.hit ? 'hit' : 'miss'}" style="color:${col}" title="${escapeHtml(title)}">${svg}</span>`;
      }).join('');
    } else {
      const targetIds = window.POE_ICONS.getSlotPrioritiesUI(phase, s.id).slice(0, 4);
      dotsHtml = targetIds.map((id) => {
        const st = window.POE_ICONS.getStatMeta(id);
        const col = st ? st.color : '#94a3b8';
        return `<span class="mini-stat-dot" style="color:${col}" title="Procurar: ${escapeHtml(st ? st.label : id)}">${st ? st.svg : ''}</span>`;
      }).join('');
    }

    slotEl.innerHTML = `
      <div class="gear-slot-top">
        <span class="gear-slot-label">${meta.short}</span>
        <span class="gear-slot-badge ${badgeCls}">${badgeText}</span>
      </div>
      <div class="gear-slot-art">
        <img src="${iconSrc}" alt="${escapeHtml(meta.label)}" />
      </div>
      ${targetHtml}
      <div class="gear-slot-name" title="${escapeHtml(subName)}">${escapeHtml(subName)}</div>
      <div class="gear-slot-dots">${dotsHtml}</div>
    `;

    slotEl.addEventListener('click', () => {
      appState.selectedSlot = s.id;
      window.poeHud.selectGearSlot(s.id);
      renderPaperdoll(phase);
      renderSlotInspector(phase);
    });
    grid.appendChild(slotEl);
  }

  // Update Set Summary Bar
  $('setVerifiedCount').textContent = `${verifiedCount} / ${PAPERDOLL_SLOTS.length} slots`;
  const avgEl = $('setAvgScore');
  if (verifiedCount > 0) {
    const avg = Math.round(scoreSum / verifiedCount);
    avgEl.textContent = `Média ${avg}%`;
    avgEl.className = `pill ${avg >= 70 ? 'pill-em' : avg >= 45 ? 'pill-gold' : 'pill-red'}`;
  } else {
    avgEl.textContent = '--';
    avgEl.className = 'pill pill-dim';
  }

  // Uniques bar: shows active set uniques + all other build uniques with PT-BR & BaseType
  const ub = $('uniquesBar');
  const targets = appState.buildGearTargets;
  const allUniques = (targets && Array.isArray(targets.allUniques) && targets.allUniques.length)
    ? [...targets.activeUniques, ...targets.otherUniques]
    : ((phase && phase.uniques) || []).map((u) => ({ name: u, ptBrName: '', primaryBase: '', primaryBasePtBr: '', icon: '', inActivePhase: true, phases: [] }));

  if (allUniques.length) {
    ub.classList.remove('hidden');
    ub.innerHTML = `<span class="insp-section-title" style="margin-right:4px">UNIQUES DA BUILD:</span>` + allUniques.map((u) => {
      const ico = u.icon || window.POE_ICONS.getUniqueIcon(u.name);
      const ptPart = u.ptBrName && u.ptBrName.toLowerCase() !== u.name.toLowerCase() ? ` (${u.ptBrName})` : '';
      const phaseBadge = !u.inActivePhase && u.phases && u.phases[0]
        ? `<span class="unique-phase-tag">${escapeHtml(u.phases[0].short)}</span>`
        : '';
      const title = `${u.name}${ptPart}${u.primaryBase ? ` · Base no chão: ${u.primaryBase}${u.primaryBasePtBr ? ` (${u.primaryBasePtBr})` : ''}` : ''} — Clique para ver preço`;
      return `<button type="button" class="unique-chip clickable ${u.inActivePhase ? 'active-phase' : 'other-phase'}" data-bar-unique="${escapeHtml(u.name)}" title="${escapeHtml(title)}"><img src="${escapeHtml(ico)}" alt="" /><span>${escapeHtml(u.name)}</span>${phaseBadge}</button>`;
    }).join('');
    ub.querySelectorAll('[data-bar-unique]').forEach((btn) => {
      btn.addEventListener('click', () => openBuySimulatorForUnique(btn.dataset.barUnique));
    });
  } else {
    ub.classList.add('hidden');
    ub.innerHTML = '';
  }
}

function renderSlotInspector(phase) {
  const container = $('slotInspector');
  const slotId = appState.selectedSlot || 'weapon';
  const meta = window.POE_ICONS.SLOT_META[slotId] || window.POE_ICONS.SLOT_META.weapon;
  const eq = (appState.equippedGear || {})[slotId] || null;

  let iconSrc = window.POE_ICONS.getSlotIcon(slotId, eq ? eq.slot : (phase && phase.weaponClasses && phase.weaponClasses[0]));
  if (eq && eq.rarity === 'Unique' && eq.verdict === 'MATCH') {
    iconSrc = window.POE_ICONS.getUniqueIcon(eq.name);
  }

  const priorities = window.POE_ICONS.getSlotPrioritiesUI(phase, slotId);
  const checks = (eq && Array.isArray(eq.statChecks) && eq.statChecks.length)
    ? eq.statChecks
    : priorities.map((id, idx) => ({ id, hit: null, essential: idx === 0 }));

  const guide = (phase && phase.gear && phase.gear[slotId]) || null;
  if (!eq && guide && guide.icon) iconSrc = guide.icon;

  const uMeta = guide && guide.unique ? findUniqueTarget(guide.name) : null;
  const bMeta = guide && !guide.unique ? findBaseTarget(guide.name) : null;

  const headerTitle = eq ? eq.name : (guide ? guide.name : meta.label);
  const headerSub = eq
    ? `${eq.baseType || eq.slot || meta.label}${eq.itemLevel ? ` · iLv ${eq.itemLevel}` : ''} · ${eq.rarity || ''}`
    : (guide
      ? (guide.unique
        ? `${uMeta && uMeta.ptBrName ? `${uMeta.ptBrName} · ` : ''}UNIQUE${uMeta && uMeta.primaryBase ? ` · Base: ${uMeta.primaryBase}` : ''}`
        : `${bMeta && bMeta.ptBrName ? `${bMeta.ptBrName} · ` : ''}${meta.label}`)
      : (slotId === 'weapon' && phase ? (phase.weaponClasses || []).join(' / ') : ''));

  const guidePtLine = guide
    ? (guide.unique
      ? [
          uMeta && uMeta.ptBrName && uMeta.ptBrName.toLowerCase() !== guide.name.toLowerCase() ? `PT-BR: ${uMeta.ptBrName}` : '',
          uMeta && uMeta.primaryBase ? `Base no chão: ${uMeta.primaryBase}${uMeta.primaryBasePtBr ? ` (${uMeta.primaryBasePtBr})` : ''}` : ''
        ].filter(Boolean).join(' · ')
      : (bMeta && bMeta.ptBrName && bMeta.ptBrName.toLowerCase() !== guide.name.toLowerCase() ? `PT-BR: ${bMeta.ptBrName}` : ''))
    : '';

  const guideHtml = guide
    ? `<div class="guide-item ${guide.unique ? 'unique' : ''}">
         ${guide.icon ? `<img src="${escapeHtml(guide.icon)}" alt="" />` : ''}
         <div class="guide-item-body">
           <div class="guide-item-head">
             <span class="pill ${guide.unique ? 'pill-unique' : 'pill-gold'}">${guide.unique ? '★ UNIQUE' : `SET · ${escapeHtml(phase.short)}`}</span>
             <span class="guide-item-name">${escapeHtml(guide.name)}</span>
           </div>
           ${guidePtLine ? `<div class="guide-item-sub">${escapeHtml(guidePtLine)}</div>` : ''}
           ${(guide.mods || []).map((m) => `<div class="guide-item-mod">${escapeHtml(m)}</div>`).join('')}
         </div>
       </div>`
    : '';

  const scoreRingHtml = eq
    ? `<div class="insp-score-box">
         <div class="insp-score-ring ${eq.verdict}">${eq.score}%</div>
         <span class="gear-slot-badge ${eq.verdict}">${escapeHtml(eq.badge || eq.verdict)}</span>
       </div>`
    : `<div class="insp-score-box">
         <div class="insp-score-ring">--</div>
         <span class="gear-slot-badge EMPTY">CTRL+C</span>
       </div>`;

  const checklistHtml = checks.map((chk, idx) => {
    const st = window.POE_ICONS.getStatMeta(chk.id);
    const name = st ? st.label : chk.id;
    const col = st ? st.color : '#cbd5e1';
    const svg = st ? st.svg : '';
    const prioLabel = idx === 0 ? 'Prioridade #1 (Essencial)' : idx === 1 ? 'Prioridade #2 (Muito bom)' : `Prioridade #${idx + 1}`;
    const rowMode = chk.hit === true ? 'hit' : chk.hit === false ? 'miss' : 'target';
    const statusText = chk.hit === true ? '✓ TEM' : chk.hit === false ? '✕ FALTA' : 'PROCURAR';

    return `
      <div class="check-row ${rowMode}">
        <div class="check-row-left">
          <span class="check-stat-ico" style="color:${col}">${svg}</span>
          <div>
            <div class="check-stat-name">${escapeHtml(name)}</div>
            <div class="check-stat-prio">${prioLabel}</div>
          </div>
        </div>
        <span class="check-status ${rowMode}">${statusText}</span>
      </div>
    `;
  }).join('');

  const avoidHtml = (slotId === 'weapon' && phase && phase.avoidBases && phase.avoidBases.length)
    ? `<div class="avoid-alert">Evitar base: ${escapeHtml(phase.avoidBases.join(', '))}</div>`
    : '';

  const slotUniques = getSlotRecommendedUniques(phase, slotId);
  const slotUniquesHtml = slotUniques.length
    ? `<div>
         <div class="insp-section-title" style="margin-bottom:6px">UNIQUES DA BUILD PARA ${meta.label.toUpperCase()} (CLIQUE P/ VER PREÇO)</div>
         <div class="pill-cloud">
           ${slotUniques.map((u) => {
             const ico = u.icon || window.POE_ICONS.getUniqueIcon(u.name);
             const ptTxt = u.ptBrName && u.ptBrName.toLowerCase() !== u.name.toLowerCase() ? ` (${u.ptBrName})` : '';
             const phTag = !u.inActivePhase && u.phases && u.phases[0] ? ` <span class="unique-phase-tag">${escapeHtml(u.phases[0].short)}</span>` : '';
             const tip = `${u.name}${ptTxt}${u.primaryBase ? ` · Base: ${u.primaryBase}${u.primaryBasePtBr ? ` (${u.primaryBasePtBr})` : ''}` : ''}`;
             return `<button type="button" class="unique-chip clickable ${u.inActivePhase ? 'active-phase' : 'other-phase'}" data-buy-unique="${escapeHtml(u.name)}" title="${escapeHtml(tip)}"><img src="${escapeHtml(ico)}" alt="" /><span>${escapeHtml(u.name)}${escapeHtml(ptTxt)}</span>${phTag}</button>`;
           }).join('')}
         </div>
       </div>`
    : '';

  const mp = eq && eq.marketPrice;
  const mpValHtml = mp && mp.sellFair
    ? `<div class="insp-market-val">
         <img src="${window.POE_ICONS.getCurrencyIcon(mp.sellFair.currency)}" alt="" />
         <span>Mercado: Venda ~${escapeHtml(mp.sellFair.primary)} ${mp.buyMin ? `· Compra ${escapeHtml(mp.buyMin.primary)}` : ''}</span>
       </div>`
    : `<div class="insp-market-val">
         <img src="assets/icons/currency-exalted.webp" alt="" />
         <span>${escapeHtml(meta.label)}</span>
       </div>`;

  const marketBarHtml = `
    <div class="insp-market-bar">
      ${mpValHtml}
      <button id="btnInspBuyUpgrade" class="btn btn-cyan btn-sm" title="Simular quanto custa comprar este slot no mercado ao vivo">
        Ver Preço de Compra
      </button>
    </div>
  `;

  const clearBtnHtml = eq
    ? `<button id="btnClearCurrentSlot" class="btn btn-danger" style="padding:4px 9px;font-size:11px">Limpar Slot</button>`
    : '';

  container.innerHTML = `
    <div class="insp-head">
      <div class="insp-icon-box">
        <img src="${iconSrc}" alt="${escapeHtml(meta.label)}" />
      </div>
      <div class="insp-title-col">
        <span class="insp-slot-kicker">SLOT · ${meta.label}</span>
        <div class="insp-item-name" title="${escapeHtml(headerTitle)}">${escapeHtml(headerTitle)}</div>
        <div class="insp-item-sub">${escapeHtml(headerSub)}</div>
      </div>
      ${scoreRingHtml}
    </div>

    ${avoidHtml}
    ${guideHtml}
    ${marketBarHtml}

    <div class="insp-section-title">
      <span>O QUE TER EM ${meta.label.toUpperCase()} (${phase ? phase.short : ''})</span>
      ${clearBtnHtml}
    </div>
    <div class="checklist">${checklistHtml}</div>

    ${slotUniquesHtml}
  `;

  const btnClear = $('btnClearCurrentSlot');
  if (btnClear) {
    btnClear.addEventListener('click', () => {
      window.poeHud.clearGearSlot(slotId);
    });
  }

  const btnBuyUp = $('btnInspBuyUpgrade');
  if (btnBuyUp) {
    btnBuyUp.addEventListener('click', () => {
      if (guide && guide.unique && guide.name) {
        openBuySimulatorForUnique(guide.name);
      } else {
        openBuySimulatorForSlot(slotId);
      }
    });
  }

  container.querySelectorAll('[data-buy-unique]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openBuySimulatorForUnique(btn.dataset.buyUnique);
    });
  });
}

function renderAll() {
  const b = appState.build;
  const live = appState.live || {};
  const phase = getActivePhase();

  // Build dropdown
  const sel = $('buildSelect');
  sel.innerHTML = '';
  for (const item of appState.builds || []) {
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = item.name;
    if (b && item.id === b.id) opt.selected = true;
    sel.appendChild(opt);
  }

  $('charBadge').textContent = `${live.character ? live.character + ' · ' : ''}LV ${live.level || 1}`;
  $('actBadge').textContent = live.areaCode ? `${live.act} · ${live.areaCode}` : '--';

  // Phase picker: eye = follow the game automatically (Client.txt), list = pin a step
  const isAuto = !appState.settings.phaseOverride || appState.settings.phaseOverride === 'auto';
  const trackBtn = $('btnTrack');
  trackBtn.classList.toggle('active', isAuto);
  trackBtn.classList.toggle('online', isAuto && Boolean(live.connected));
  const phaseSel = $('phaseSelect');
  phaseSel.innerHTML = '';
  for (const p of (b && b.phases) || []) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.stage === 'alt' ? `${p.label} ◇` : p.label;
    if (phase && p.id === phase.id) opt.selected = true;
    phaseSel.appendChild(opt);
  }

  // Tab 1: Meu Set (Paperdoll + Inspector)
  $('phaseLabel').textContent = phase ? phaseTitle(phase) : '--';
  renderPaperdoll(phase);
  renderSlotInspector(phase);

  // Tab 2: Skills Matrix with Real 4K PoE 2 Skill Icons
  const sm = $('skillsMatrix');
  sm.innerHTML = '';
  const skills = (phase && phase.skills) || [];
  $('skillCount').textContent = phase ? `${phase.label} · ${skills.length}` : '0';

  for (const sk of skills) {
    const card = document.createElement('div');
    card.className = `skill-card${sk.role === 'main' ? ' skill-card-main' : ''}`;
    const skillIcon = sk.icon || window.POE_ICONS.getSkillIcon(sk.name);
    const rolePill = sk.role && sk.role !== 'skill'
      ? `<span class="pill ${sk.role === 'main' ? 'pill-em' : sk.role === 'boss' ? 'pill-gold' : sk.role === 'spirit' ? 'pill-cyan' : 'pill-purple'}">${ROLE_LABELS[sk.role] || ''}</span>`
      : '';
    const setPill = sk.weaponSet ? `<span class="pill pill-dim" title="Weapon set">${escapeHtml(sk.weaponSet.replace('set', 'W'))}</span>` : '';
    const supports = (sk.supports || []).map((s, i) => {
      const ico = (sk.supportIcons && sk.supportIcons[i]) || 'assets/icons/gem-uncut-support.webp';
      return `<span class="sup-badge"><img src="${escapeHtml(ico)}" alt="" /><span>${escapeHtml(s)}</span></span>`;
    }).join('');

    card.innerHTML = `
      <div class="skill-card-head">
        <img class="skill-art" src="${escapeHtml(skillIcon)}" alt="${escapeHtml(sk.name)}" />
        <div class="skill-card-info">
          <div class="skill-card-name">${escapeHtml(sk.name)}</div>
        </div>
        ${setPill}${rolePill}
      </div>
      ${supports ? `<div class="pill-cloud">${supports}</div>` : ''}
    `;
    sm.appendChild(card);
  }

  // Tab 3: Passive Tree / Build Planner
  const pInfo = appState.plannerInfo || {};
  const prog = appState.passiveProgress || { totalPlanned: 0, matchedAllocated: 0, nextNode: null, nextNotables: [], phases: [] };
  $('treeFileName').textContent = pInfo.synced ? `✓ ${pInfo.outputName || 'POE2_BuildHud.build'}` : 'Não sincronizado';
  $('treeProgress').textContent = `${prog.matchedAllocated} / ${prog.totalPlanned} nós`;
  const nextNot = (prog.nextNotables && prog.nextNotables[0]) || prog.nextNode;
  $('treeNextTarget').textContent = nextNot ? nextNot.name : '✓ Completo';
  $('treeInGameName').textContent = b ? `${b.name} [HUD]` : 'POE2_BuildHud';
  $('treeDirBadge').textContent = pInfo.files ? `${pInfo.files.length} .build na pasta` : '--';

  const tpm = $('treePhasesMatrix');
  tpm.innerHTML = '';
  // Side setups (alt) go last; the leveling path reads top to bottom.
  const treePhases = [...(prog.phases || [])].sort((a, b) => (a.stage === 'alt') - (b.stage === 'alt'));
  for (const ph of treePhases) {
    const card = document.createElement('div');
    card.className = 'card';
    const isComplete = ph.total > 0 && ph.allocated >= ph.total;
    const badgeCls = isComplete ? 'pill-em' : ph.allocated > 0 ? 'pill-gold' : 'pill-dim';
    const nextNotableId = nextNot ? nextNot.id : null;

    const chips = (ph.notables || []).map((n) => {
      const cls = n.allocated
        ? 'node-chip done'
        : n.id === nextNotableId
          ? 'node-chip next'
          : n.ascendancy
            ? 'node-chip asc'
            : 'node-chip';
      const prefix = n.allocated ? '✓ ' : n.id === nextNotableId ? '▶ ' : '';
      const icon = window.POE_ICONS.getPassiveIcon(n);
      return `<span class="${cls}" title="${escapeHtml(n.stats || n.id)}"><img src="${icon}" alt="" /><span>${prefix}${escapeHtml(n.name)}</span></span>`;
    }).join('');

    card.innerHTML = `
      <div class="card-title">
        <span>${escapeHtml(phaseTitle(ph))}</span>
        <span class="pill ${badgeCls}">${ph.allocated} / ${ph.total} pts</span>
      </div>
      <div class="pill-cloud">${chips || '<span class="pill pill-dim">—</span>'}</div>
    `;
    tpm.appendChild(card);
  }

  // Tab 4: Filter tab info (shows exact Build Uniques & Set Bases that trigger bell + light beam on drop)
  $('filterBase').textContent = (appState.filterInfo && appState.filterInfo.baseName) || 'Auto';
  $('filterPhase').textContent = phase ? `${phase.short} (${phase.label})` : '--';
  const autoSyncEl = $('filterAutoSyncToggle');
  if (autoSyncEl) autoSyncEl.checked = Boolean(appState.settings.autoSyncFilter);

  const fp = $('filterPreview');
  fp.innerHTML = '';
  if (phase) {
    const targets = appState.buildGearTargets;
    const allUniq = (targets && targets.allUniques) || [];
    const setWeapons = (targets && targets.activeWeapons) || [];
    const setGear = (targets && targets.activeArmourJewellery) || [];

    const uniqueGroupHtml = allUniq.length
      ? `<div class="filter-rule-group">
           <div class="filter-rule-head">
             <span class="pill pill-unique">★ UNIQUES DA BUILD (${allUniq.length})</span>
             <span class="filter-rule-desc">Sininho máximo + Feixe Laranja/Roxo + Estrela no Minimapa</span>
           </div>
           <div class="pill-cloud">
             ${allUniq.map((u) => {
               const ico = u.icon || window.POE_ICONS.getUniqueIcon(u.name);
               const ptPart = u.ptBrName && u.ptBrName.toLowerCase() !== u.name.toLowerCase() ? ` (${u.ptBrName})` : '';
               const basePart = u.primaryBase ? ` → ${u.primaryBase}` : '';
               const phTag = !u.inActivePhase && u.phases && u.phases[0] ? ` · ${u.phases[0].short}` : '';
               return `<span class="pill ${u.inActivePhase ? 'pill-unique' : 'pill-purple'}" title="Base no filtro: ${escapeHtml((u.filterBases || []).join(', ') || 'Classe')}"><img src="${escapeHtml(ico)}" alt="" /><span>${escapeHtml(u.name + ptPart + basePart + phTag)}</span></span>`;
             }).join('')}
           </div>
         </div>`
      : '';

    const setItems = [...setWeapons, ...setGear];
    const setGroupHtml = setItems.length
      ? `<div class="filter-rule-group">
           <div class="filter-rule-head">
             <span class="pill pill-em">★ EQUIPAMENTOS DO SET (${escapeHtml(phase.label)})</span>
             <span class="filter-rule-desc">Sininho + Feixe Verde (Armas) / Ciano (Armaduras e Joias)</span>
           </div>
           <div class="pill-cloud">
             ${setItems.map((it) => {
               const ico = it.icon || window.POE_ICONS.getSlotIcon(it.slotId, it.itemClass);
               const ptPart = it.ptBrName && it.ptBrName.toLowerCase() !== it.filterBase.toLowerCase() ? ` (${it.ptBrName})` : '';
               const cls = (it.slotId === 'weapon' || it.slotId === 'offhand') ? 'pill-em' : 'pill-gold';
               return `<span class="pill ${cls}" title="Slot: ${escapeHtml(it.slotId)} · Filtro: BaseType &quot;${escapeHtml(it.filterBase)}&quot;"><img src="${escapeHtml(ico)}" alt="" /><span>${escapeHtml(it.name + ptPart)}</span></span>`;
             }).join('')}
           </div>
         </div>`
      : '';

    const fallbackGroupHtml = `
      <div class="filter-rule-group">
        <div class="filter-rule-head">
          <span class="pill pill-cyan">CLASSES &amp; GEMAS DA ETAPA</span>
          <span class="filter-rule-desc">Fallback de armas da build, raros e gemas brutas</span>
        </div>
        <div class="pill-cloud">
          ${(phase.weaponClasses || []).map((w) => `<span class="pill pill-em"><img src="${/bow/i.test(w) ? 'assets/icons/slot-bow.webp' : 'assets/icons/slot-weapon.webp'}" alt="" /><span>${escapeHtml(w)}</span></span>`).join('')}
          <span class="pill pill-cyan"><img src="assets/icons/gem-uncut-skill.webp" alt="" /><span>Uncut Skill/Support/Spirit Gems</span></span>
          <span class="pill pill-gold"><img src="assets/icons/slot-body.webp" alt="" /><span>Rare Armour &amp; Jewellery</span></span>
        </div>
      </div>
    `;

    fp.innerHTML = `${uniqueGroupHtml}${setGroupHtml}${fallbackGroupHtml}`;
  }

  // Tab 6: Live tab info
  $('liveIndicator').classList.toggle('online', Boolean(live.connected));
  $('logPathLabel').textContent = live.logPath || 'Client.txt não encontrado';
}

function pushFeed(tag, text, tagClass) {
  const now = new Date().toTimeString().slice(0, 8);
  appState.events.unshift({ tag, text, tagClass: tagClass || '', now });
  appState.events = appState.events.slice(0, 40);

  const feed = $('eventFeed');
  feed.innerHTML = '';
  for (const ev of appState.events) {
    const row = document.createElement('div');
    row.className = 'feed-row';
    row.innerHTML = `
      <span><span class="feed-tag ${ev.tagClass}">${escapeHtml(ev.tag)}</span><strong>${escapeHtml(ev.text)}</strong></span>
      <span class="feed-time">${ev.now}</span>
    `;
    feed.appendChild(row);
  }
}

function setStatus(id, msg, isErr = false) {
  const el = $(id);
  el.textContent = msg;
  el.classList.toggle('err', isErr);
}

// Nav switching
function switchMainTab(tabId) {
  document.querySelectorAll('.nav-btn[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.id === `tab-${tabId}`));
}

function switchMarketSubView(viewId) {
  document.querySelectorAll('[data-mk-view]').forEach((b) => b.classList.toggle('active', b.dataset.mkView === viewId));
  document.querySelectorAll('.mk-view').forEach((v) => v.classList.toggle('active', v.id === `mkView-${viewId}`));
}

document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => switchMainTab(btn.dataset.tab));
});

document.querySelectorAll('[data-mk-view]').forEach((btn) => {
  btn.addEventListener('click', () => switchMarketSubView(btn.dataset.mkView));
});

/* ---------------- MARKET TAB (SELL, BUY SIMULATOR, LIVE RATES) ---------------- */

function renderMarketTopBar() {
  const meta = appState.marketMeta || {};
  const rates = meta.rates || {};
  $('mkDivEx').textContent = rates.divineToExalted ? `${Math.round(rates.divineToExalted)} Ex` : '-- Ex';
  $('mkDivChaos').textContent = rates.divineToChaos ? `${Math.round(rates.divineToChaos * 10) / 10} Chaos` : '-- Chaos';
  $('mkChaosEx').textContent = rates.chaosToExalted ? `${Math.round(rates.chaosToExalted * 10) / 10} Ex` : '-- Ex';

  const leagueSel = $('mkLeagueSelect');
  const leagues = meta.leagues || [];
  if (leagues.length) {
    const activeLeague = appState.settings.marketLeague || meta.activeLeague || leagues[0].id;
    leagueSel.innerHTML = leagues.map((l) => `<option value="${escapeHtml(l.id)}" ${l.id === activeLeague ? 'selected' : ''}>${escapeHtml(l.text || l.id)}</option>`).join('');
  }

  $('mkStatusSelect').value = appState.settings.marketStatus || meta.status || 'available';
  $('mkAutoCheckToggle').checked = appState.settings.marketAutoCheck !== false;

  // Populate Buy Simulator "Add Stat" catalog dropdown once
  const addSel = $('buyAddStatSelect');
  const catalog = meta.buyStatCatalog || [];
  if (catalog.length && !addSel.options.length) {
    addSel.innerHTML = catalog.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`).join('');
  }
}

function renderMarketHistory() {
  const list = $('mkHistoryList');
  const hist = appState.marketHistory || [];
  $('mkHistoryCount').textContent = String(hist.length);

  if (!hist.length) {
    list.innerHTML = '<div class="mk-empty"><span class="kbd">Ctrl+C</span></div>';
    return;
  }

  list.innerHTML = hist.map((h) => {
    const p = h.sellFair || { primary: '--', currency: 'exalted' };
    const ico = window.POE_ICONS.getCurrencyIcon(p.currency);
    const dt = h.checkedAt ? new Date(h.checkedAt).toTimeString().slice(0, 5) : '';
    return `
      <div class="mk-hist-row" data-open-trade="${escapeHtml(h.tradeUrl || '')}" title="Clique para abrir no Trade Oficial">
        <div class="mk-hist-left">
          <div class="mk-hist-name">${escapeHtml(h.itemName)}</div>
          <div class="mk-hist-sub">${escapeHtml(h.itemClass || h.rarity || '')} · ${escapeHtml(h.verdictLabel || '')} · ${dt}</div>
        </div>
        <div class="mk-hist-price">
          <img src="${ico}" alt="" />
          <span>${escapeHtml(p.primary)}</span>
        </div>
      </div>
    `;
  }).join('');

  list.querySelectorAll('.mk-hist-row[data-open-trade]').forEach((row) => {
    row.addEventListener('click', () => {
      if (row.dataset.openTrade) window.poeHud.openTradeUrl(row.dataset.openTrade);
    });
  });
}

function renderMarketListingsHtml(res) {
  if (!res) return '';
  if (res.source === 'poe.ninja') {
    const sf = res.sellFair || { primary: '--', currency: 'exalted' };
    const unit = res.unitPrice ? res.unitPrice.primary : sf.primary;
    const trend = Number(res.change7d) || 0;
    const trendCls = trend > 0 ? 'pill-em' : trend < 0 ? 'pill-red' : 'pill-dim';
    return `
      <div class="mk-listing-row">
        <span class="mk-listing-price"><img src="${window.POE_ICONS.getCurrencyIcon(sf.currency)}" alt="" />${escapeHtml(unit)}</span>
        <span class="mk-listing-name">Cotação direta poe.ninja · Pilha x${res.stackSize || 1} = <strong>${escapeHtml(sf.primary)}</strong></span>
        <span class="pill ${trendCls}">${trend > 0 ? '+' : ''}${trend}% (7d)</span>
      </div>
    `;
  }
  if (!Array.isArray(res.listings) || !res.listings.length) {
    return `<div class="mk-empty">${escapeHtml(res.error || '0 anúncios')}</div>`;
  }
  return res.listings.map((l) => {
    const ico = window.POE_ICONS.getCurrencyIcon(l.priceCurrency);
    const ib = l.instantBuyout ? '<span class="pill pill-em" style="font-size:9px;padding:1px 5px">INSTANT</span>' : '';
    return `
      <div class="mk-listing-row">
        <span class="mk-listing-price"><img src="${ico}" alt="" />${escapeHtml(l.displayPrice)}</span>
        <span class="mk-listing-name" title="${escapeHtml((l.mods || []).join(' | '))}">${escapeHtml(l.itemName || res.itemName || 'Item')}</span>
        <span class="mk-listing-meta">${ib}${l.itemLevel ? `iLv ${l.itemLevel}` : ''} · ${escapeHtml(l.ageText)}</span>
      </div>
    `;
  }).join('');
}

function renderMarketSellView(loadingInfo = null) {
  const body = $('mkSellBody');
  const header = $('mkSellHeader');

  if (loadingInfo) {
    header.textContent = `CONSULTANDO: ${loadingInfo.itemName || 'ITEM'}...`;
    body.innerHTML = '<div class="mk-empty">…</div>';
    return;
  }

  const res = appState.lastMarketResult;
  if (!res) {
    header.textContent = 'ÚLTIMO ITEM COPIADO (CTRL+C)';
    body.innerHTML = `
      <div class="mk-empty">
        <span class="kbd">Ctrl+C</span>
      </div>
    `;
    return;
  }

  header.textContent = `${res.itemName || 'ITEM'} · ${res.league || ''}`;
  appState.sellModFilters = (res.modFilters || []).map((m) => ({ ...m }));
  appState.sellEqFilters = { ...(res.equipmentFilters || {}) };

  const sf = res.sellFast || { primary: '--', secondary: '', currency: 'exalted' };
  const sm = res.sellFair || { primary: '--', secondary: '', currency: 'exalted' };
  const bm = res.buyMin || { primary: '--', secondary: '', currency: 'exalted' };

  const modRowsHtml = appState.sellModFilters.length
    ? `
      <div class="insp-section-title" style="margin-top:4px">ATRIBUTOS USADOS NA BUSCA (MARQUE/AJUSTE E CLIQUE EM REBUSCAR)</div>
      <div class="mk-mod-filter-box">
        ${appState.sellModFilters.map((m, idx) => `
          <div class="mk-mod-item ${m.enabled ? 'checked' : ''}">
            <label>
              <input type="checkbox" data-sell-mod="${idx}" ${m.enabled ? 'checked' : ''} />
              <span title="${escapeHtml(m.text)}">${escapeHtml(m.text)}</span>
            </label>
            ${m.rolledValue !== null && typeof m.rolledValue !== 'undefined'
              ? `<input class="mk-num-inp" type="number" step="any" data-sell-min="${idx}" value="${m.min !== null && typeof m.min !== 'undefined' ? m.min : ''}" placeholder="mín" />`
              : ''}
          </div>
        `).join('')}
      </div>
    `
    : '';

  body.innerHTML = `
    <div class="mk-price-cards">
      <div class="mk-pcard">
        <span class="mk-pcard-k">VENDA RÁPIDA</span>
        <div class="mk-pcard-v"><img src="${window.POE_ICONS.getCurrencyIcon(sf.currency)}" alt="" /><span>${escapeHtml(sf.primary)}</span></div>
        <span class="mk-pcard-s">${escapeHtml(sf.secondary || 'Para vender rápido')}</span>
      </div>
      <div class="mk-pcard highlight-sell">
        <span class="mk-pcard-k">PREÇO JUSTO (VENDA)</span>
        <div class="mk-pcard-v gold"><img src="${window.POE_ICONS.getCurrencyIcon(sm.currency)}" alt="" /><span>${escapeHtml(sm.primary)}</span></div>
        <span class="mk-pcard-s">${escapeHtml(sm.secondary ? `${sm.secondary} · ${res.verdictLabel || ''}` : (res.verdictLabel || 'Mediana'))}</span>
      </div>
      <div class="mk-pcard highlight-buy">
        <span class="mk-pcard-k">COMPRA MÍNIMA</span>
        <div class="mk-pcard-v cyan"><img src="${window.POE_ICONS.getCurrencyIcon(bm.currency)}" alt="" /><span>${escapeHtml(bm.primary)}</span></div>
        <span class="mk-pcard-s">${res.total || 0} anúncios reais</span>
      </div>
    </div>
    ${modRowsHtml}
    <div class="insp-section-title" style="margin-top:4px">ANÚNCIOS AO VIVO (${res.total || 0} encontrados)</div>
    ${renderMarketListingsHtml(res)}
  `;

  body.querySelectorAll('input[data-sell-mod]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const idx = Number(cb.dataset.sellMod);
      appState.sellModFilters[idx].enabled = cb.checked;
      cb.closest('.mk-mod-item').classList.toggle('checked', cb.checked);
    });
  });
  body.querySelectorAll('input[data-sell-min]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.sellMin);
      appState.sellModFilters[idx].min = inp.value === '' ? null : Number(inp.value);
    });
  });
}

function renderBuyStatsList() {
  const container = $('buyStatsList');
  if (!appState.buyFilters.length) {
    container.innerHTML = '<div class="mk-empty" style="padding:10px">—</div>';
    return;
  }

  container.innerHTML = appState.buyFilters.map((f, idx) => `
    <div class="buy-stat-row">
      <label>
        <input type="checkbox" data-buy-en="${idx}" ${f.enabled !== false ? 'checked' : ''} />
        <span title="${escapeHtml(f.label)}">${escapeHtml(f.label)}</span>
      </label>
      <input class="mk-num-inp" type="number" step="any" data-buy-min="${idx}" value="${f.min !== null && typeof f.min !== 'undefined' ? f.min : ''}" placeholder="mín" />
      <button type="button" class="buy-stat-rm" data-buy-rm="${idx}" title="Remover">✕</button>
    </div>
  `).join('');

  container.querySelectorAll('input[data-buy-en]').forEach((cb) => {
    cb.addEventListener('change', () => {
      appState.buyFilters[Number(cb.dataset.buyEn)].enabled = cb.checked;
    });
  });
  container.querySelectorAll('input[data-buy-min]').forEach((inp) => {
    inp.addEventListener('input', () => {
      appState.buyFilters[Number(inp.dataset.buyMin)].min = inp.value === '' ? null : Number(inp.value);
    });
  });
  container.querySelectorAll('[data-buy-rm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.buyFilters.splice(Number(btn.dataset.buyRm), 1);
      renderBuyStatsList();
    });
  });
}

async function loadBuyPresetForSlot(slotId) {
  const preset = await window.poeHud.getBuyPreset(slotId);
  if (!preset) return;
  const sel = $('buySlotSelect');
  const mappedSlot = (slotId === 'ring1' || slotId === 'ring2') ? 'ring' : slotId;
  if ([...sel.options].some((o) => o.value === mappedSlot)) {
    sel.value = mappedSlot;
  }
  $('buyUniqueInput').value = '';
  $('buyMinPdps').value = preset.minPdps || '';
  $('buyMinSpirit').value = '';
  $('buyMinIlvl').value = preset.minIlvl || '';
  appState.buyFilters = (preset.filters || []).map((f) => ({ ...f }));
  renderBuyStatsList();
}

async function runBuySimulatorSearch() {
  const slotId = $('buySlotSelect').value;
  const uniqueName = $('buyUniqueInput').value.trim();
  const slotMap = (appState.marketMeta && appState.marketMeta.slotCategories) || {};
  const category = (slotMap[slotId] && slotMap[slotId].category) || 'armour.boots';

  const spec = {
    league: $('mkLeagueSelect').value || undefined,
    status: $('mkStatusSelect').value || 'available',
    category: uniqueName ? undefined : category,
    uniqueName: uniqueName || undefined,
    minPdps: $('buyMinPdps').value ? Number($('buyMinPdps').value) : null,
    minSpirit: $('buyMinSpirit').value ? Number($('buyMinSpirit').value) : null,
    minIlvl: $('buyMinIlvl').value ? Number($('buyMinIlvl').value) : null,
    filters: uniqueName ? [] : appState.buyFilters.filter((f) => f.enabled !== false)
  };

  $('mkBuyResHeader').textContent = 'CONSULTANDO PREÇO DE COMPRA...';
  $('mkBuyResults').innerHTML = '<div class="mk-empty">…</div>';
  $('btnMkOpenBuyTrade').classList.add('hidden');

  const res = await window.poeHud.searchMarketBuy(spec);
  appState.lastBuyResult = res;

  if (!res || !res.ok) {
    $('mkBuyResHeader').textContent = 'ERRO NA CONSULTA';
    $('mkBuyResults').innerHTML = `<div class="mk-empty">${escapeHtml((res && res.error) || 'Erro no mercado')}</div>`;
    return;
  }

  $('mkBuyResHeader').textContent = `${uniqueName || (slotMap[slotId] ? slotMap[slotId].label : slotId)} · ${res.total || 0} à venda (${res.league || ''})`;
  if (res.tradeUrl) $('btnMkOpenBuyTrade').classList.remove('hidden');

  const bm = res.buyMin || { primary: '--', secondary: '', currency: 'exalted' };
  const bt = res.buyTypical || { primary: '--', secondary: '', currency: 'exalted' };
  const sh = res.sellHigh || { primary: '--', secondary: '', currency: 'exalted' };

  $('mkBuyResults').innerHTML = `
    <div class="mk-price-cards">
      <div class="mk-pcard highlight-buy">
        <span class="mk-pcard-k">MAIS BARATO (COMPRA)</span>
        <div class="mk-pcard-v cyan"><img src="${window.POE_ICONS.getCurrencyIcon(bm.currency)}" alt="" /><span>${escapeHtml(bm.primary)}</span></div>
        <span class="mk-pcard-s">${escapeHtml(bm.secondary || 'Menor preço real')}</span>
      </div>
      <div class="mk-pcard highlight-sell">
        <span class="mk-pcard-k">PREÇO MÉDIO DE COMPRA</span>
        <div class="mk-pcard-v gold"><img src="${window.POE_ICONS.getCurrencyIcon(bt.currency)}" alt="" /><span>${escapeHtml(bt.primary)}</span></div>
        <span class="mk-pcard-s">${escapeHtml(bt.secondary || 'Mediana do mercado')}</span>
      </div>
      <div class="mk-pcard">
        <span class="mk-pcard-k">ROLLS SUPERIORES</span>
        <div class="mk-pcard-v"><img src="${window.POE_ICONS.getCurrencyIcon(sh.currency)}" alt="" /><span>${escapeHtml(sh.primary)}</span></div>
        <span class="mk-pcard-s">${res.total || 0} resultados</span>
      </div>
    </div>
    <div class="insp-section-title" style="margin-top:4px">MENORES ANÚNCIOS DISPONÍVEIS AGORA</div>
    ${renderMarketListingsHtml(res)}
  `;
}

function renderRatesTable() {
  const container = $('mkRatesTable');
  const query = ($('mkRatesFilter').value || '').trim().toLowerCase();
  const items = (appState.marketMeta && appState.marketMeta.topItems) || [];
  const filtered = query
    ? items.filter((i) => i.name.toLowerCase().includes(query) || i.category.toLowerCase().includes(query))
    : items;

  if (!filtered.length) {
    container.innerHTML = '<div class="mk-empty">…</div>';
    return;
  }

  container.innerHTML = filtered.slice(0, 80).map((it) => {
    const ico = window.POE_ICONS.getCurrencyIcon(it.id);
    const disp = it.display || { primary: `${it.exalted} Ex`, secondary: '' };
    const chg = Number(it.change7d) || 0;
    const chgCls = chg > 1 ? 'up' : chg < -1 ? 'down' : 'flat';
    const chgTxt = chg === 0 ? '0%' : `${chg > 0 ? '+' : ''}${chg}%`;
    return `
      <div class="rate-card">
        <div class="rate-card-left">
          <img src="${ico}" alt="" />
          <div style="min-width:0">
            <div class="rate-card-name" title="${escapeHtml(it.name)}">${escapeHtml(it.name)}</div>
            <div class="rate-card-cat">${escapeHtml(it.category)}</div>
          </div>
        </div>
        <div class="rate-card-right">
          <div class="rate-card-val">${escapeHtml(disp.primary)}</div>
          <div class="rate-card-trend ${chgCls}">${escapeHtml(disp.secondary ? `${disp.secondary} · ${chgTxt}` : chgTxt)}</div>
        </div>
      </div>
    `;
  }).join('');
}

async function openBuySimulatorForSlot(slotId) {
  switchMainTab('market');
  switchMarketSubView('buy');
  await loadBuyPresetForSlot(slotId);
  runBuySimulatorSearch();
}

function openBuySimulatorForUnique(uniqueName) {
  switchMainTab('market');
  switchMarketSubView('buy');
  $('buyUniqueInput').value = uniqueName;
  $('buyMinPdps').value = '';
  $('buyMinSpirit').value = '';
  $('buyMinIlvl').value = '';
  runBuySimulatorSearch();
}

// Market Tab Event Listeners
$('mkLeagueSelect').addEventListener('change', async (e) => {
  const league = e.target.value;
  await window.poeHud.updateSettings({ marketLeague: league });
  const meta = await window.poeHud.refreshMarketEconomy(league);
  if (meta && !meta.error) {
    appState.marketMeta = meta;
    renderMarketTopBar();
    renderRatesTable();
  }
});

$('mkStatusSelect').addEventListener('change', (e) => {
  window.poeHud.updateSettings({ marketStatus: e.target.value });
});

$('mkAutoCheckToggle').addEventListener('change', (e) => {
  window.poeHud.updateSettings({ marketAutoCheck: e.target.checked });
});

$('btnRefreshMarket').addEventListener('click', async () => {
  $('btnRefreshMarket').disabled = true;
  $('btnRefreshMarket').textContent = '...';
  try {
    const meta = await window.poeHud.refreshMarketEconomy($('mkLeagueSelect').value || null);
    if (meta && !meta.error) {
      appState.marketMeta = meta;
      renderMarketTopBar();
      renderRatesTable();
      pushFeed('MERCADO', `Cotação atualizada (${meta.activeLeague})`, 'MATCH');
    }
  } finally {
    $('btnRefreshMarket').disabled = false;
    $('btnRefreshMarket').textContent = 'Atualizar';
  }
});

$('btnMkRequerySell').addEventListener('click', async () => {
  if (!appState.lastParsedItem) return;
  renderMarketSellView({ itemName: appState.lastParsedItem.name });
  await window.poeHud.checkMarketItem({
    parsedItem: appState.lastParsedItem,
    league: $('mkLeagueSelect').value || undefined,
    status: $('mkStatusSelect').value || 'available',
    modFilters: appState.sellModFilters,
    equipmentFilters: appState.sellEqFilters
  });
});

$('btnMkOpenSellTrade').addEventListener('click', () => {
  const url = appState.lastMarketResult && appState.lastMarketResult.tradeUrl;
  if (url) window.poeHud.openTradeUrl(url);
});

$('btnBuyLoadBuild').addEventListener('click', () => {
  loadBuyPresetForSlot($('buySlotSelect').value);
});

$('buySlotSelect').addEventListener('change', (e) => {
  if (!$('buyUniqueInput').value.trim()) {
    loadBuyPresetForSlot(e.target.value);
  }
});

$('btnBuyAddStat').addEventListener('click', () => {
  const id = $('buyAddStatSelect').value;
  const catalog = (appState.marketMeta && appState.marketMeta.buyStatCatalog) || [];
  const entry = catalog.find((c) => c.id === id);
  if (!entry) return;
  if (!appState.buyFilters.some((f) => f.id === entry.id)) {
    appState.buyFilters.push({ id: entry.id, label: entry.label, min: entry.defaultMin, max: null, enabled: true });
    renderBuyStatsList();
  }
});

$('btnBuyRunSearch').addEventListener('click', runBuySimulatorSearch);

$('btnMkOpenBuyTrade').addEventListener('click', () => {
  const url = appState.lastBuyResult && appState.lastBuyResult.tradeUrl;
  if (url) window.poeHud.openTradeUrl(url);
});

$('mkRatesFilter').addEventListener('input', renderRatesTable);

$('buildSelect').addEventListener('change', (e) => {
  window.poeHud.setActiveBuild(e.target.value);
});

$('btnToggleHud').addEventListener('click', () => window.poeHud.toggleOverlay());

$('btnClearAllGear').addEventListener('click', () => {
  window.poeHud.clearAllGear();
});

async function runFilterSync() {
  const res = await window.poeHud.syncFilter();
  if (res && res.ok) {
    setStatus('filterStatus', `✓ ${res.outputName} (${res.baseName} · ${res.phase})`);
    pushFeed('FILTRO', `Salvo: ${res.outputName}`, 'MATCH');
  } else {
    setStatus('filterStatus', `✕ ${(res && res.error) || 'Erro'}`, true);
  }
}

$('btnQuickFilter').addEventListener('click', runFilterSync);
$('btnGenerateFilter').addEventListener('click', runFilterSync);
$('btnOpenFilterDir').addEventListener('click', () => window.poeHud.openFilterDir());
$('btnTestBell').addEventListener('click', playTestBell);
$('filterAutoSyncToggle').addEventListener('change', (e) => {
  window.poeHud.updateSettings({ autoSyncFilter: e.target.checked });
});

async function runPlannerSync() {
  const res = await window.poeHud.syncPlanner();
  if (res && res.ok) {
    setStatus('plannerStatus', `✓ ${res.outputName} salvo (${res.passivesCount} passivas · ${res.skillsCount} skills · ${res.slotsCount} slots)`);
    pushFeed('ÁRVORE', `Sincronizada: ${res.buildDisplayName} (${res.passivesCount} nós)`, 'MATCH');
  } else {
    setStatus('plannerStatus', `✕ ${(res && res.error) || 'Erro'}`, true);
  }
}

async function runImportBuildFile() {
  const res = await window.poeHud.importBuildFile();
  if (res && res.canceled) return;
  if (res && res.ok) {
    const count = (res.sync && res.sync.passivesCount) || 0;
    setStatus('plannerStatus', `✓ Importado: ${res.build.name} (${count} passivas sincronizadas)`);
    setStatus('importStatus', `✓ Importado .build: ${res.build.name}`);
    pushFeed('BUILD', `Importada: ${res.build.name}`, 'MATCH');
  } else {
    setStatus('plannerStatus', `✕ ${(res && res.error) || 'Erro ao importar .build'}`, true);
    setStatus('importStatus', `✕ ${(res && res.error) || 'Erro ao importar .build'}`, true);
  }
}

$('btnTrack').addEventListener('click', () => window.poeHud.updateSettings({ phaseOverride: 'auto' }));
$('phaseSelect').addEventListener('change', (e) => window.poeHud.updateSettings({ phaseOverride: e.target.value }));

$('btnQuickTree').addEventListener('click', runPlannerSync);
$('btnSyncPlanner').addEventListener('click', runPlannerSync);
$('btnOpenPlannerDir').addEventListener('click', () => window.poeHud.openPlannerDir());
$('btnImportBuildFile').addEventListener('click', runImportBuildFile);
$('btnImportBuildFile2').addEventListener('click', runImportBuildFile);

$('btnOpenBrowser').addEventListener('click', () => {
  const url = $('urlInput').value.trim() || 'https://maxroll.gg/poe2/build-guides';
  window.poeHud.openMobalytics(url);
});

async function runImportUrl() {
  const url = $('urlInput').value.trim();
  if (!url) return;
  const btn = $('btnImportUrl');
  btn.disabled = true;
  setStatus('importStatus', 'Importando build…');
  try {
    const res = await window.poeHud.importBuildUrl(url);
    if (res && res.ok) {
      setStatus('importStatus', `✓ ${res.build.name} · ${res.build.phases} etapas`);
      pushFeed('BUILD', `Importada: ${res.build.name} (${res.build.phases} etapas)`, 'MATCH');
    } else {
      setStatus('importStatus', `✕ ${(res && res.error) || 'Erro'}`, true);
    }
  } finally {
    btn.disabled = false;
  }
}

$('btnImportUrl').addEventListener('click', runImportUrl);
$('urlInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') runImportUrl();
});

$('btnImportPaste').addEventListener('click', async () => {
  const raw = $('pasteInput').value.trim();
  if (!raw) return;
  setStatus('importStatus', 'Importando…');
  const res = await window.poeHud.importBuildText(raw, $('urlInput').value.trim());
  if (res && res.ok) {
    const phText = res.build && res.build.phases ? ` · ${res.build.phases} etapas` : '';
    setStatus('importStatus', `✓ ${res.build.name}${phText}`);
    $('pasteInput').value = '';
    pushFeed('BUILD', `Importada: ${res.build.name}`, 'MATCH');
  } else {
    setStatus('importStatus', `✕ ${(res && res.error) || 'Erro'}`, true);
  }
});

$('btnOpenPreset').addEventListener('click', async () => {
  const res = await window.poeHud.resetPreset();
  if (res && res.ok) {
    setStatus('importStatus', `✓ ${res.build.name}`);
  }
});

$('btnPickLog').addEventListener('click', () => window.poeHud.pickLogFile());

window.poeHud.onState((payload) => {
  if (payload.builds) appState.builds = payload.builds;
  if (payload.build) appState.build = payload.build;
  if ('buildGearTargets' in payload) appState.buildGearTargets = payload.buildGearTargets;
  if ('activePhaseId' in payload) appState.activePhaseId = payload.activePhaseId;
  if (payload.live) appState.live = payload.live;
  if (payload.settings) appState.settings = payload.settings;
  if (payload.equippedGear) appState.equippedGear = payload.equippedGear;
  if (payload.marketHistory) appState.marketHistory = payload.marketHistory;
  if (payload.filterInfo) appState.filterInfo = payload.filterInfo;
  if (payload.plannerInfo) appState.plannerInfo = payload.plannerInfo;
  if (payload.passiveProgress) appState.passiveProgress = payload.passiveProgress;
  renderAll();
  renderMarketTopBar();
  renderMarketHistory();
});

window.poeHud.onLiveEvent((ev) => {
  if (ev.type === 'level') pushFeed('LEVEL', `${ev.character} LV ${ev.level}`, 'MATCH');
  else if (ev.type === 'zone') pushFeed('ZONA', `${ev.act} · ${ev.areaCode} (Lv ${ev.areaLevel})`);
  else if (ev.type === 'passive') pushFeed('PASSIVA', ev.passiveName, 'FUTURE');
  else if (ev.type === 'passive_unalloc') pushFeed('RESPEC', `Removida: ${ev.passiveName}`, 'OK');
  else if (ev.type === 'filter') pushFeed('FILTRO', `PoE2 carregou ${ev.filterName}`, 'MATCH');
  else if (ev.type === 'planner') pushFeed('ÁRVORE', `Build Planner baixado: ${ev.buildName}`, 'MATCH');
  else if (ev.type === 'build') pushFeed('BUILD', ev.ok ? `${ev.buildName} · ${ev.phases} etapas` : `✕ ${ev.buildName}: ${ev.error}`, ev.ok ? 'MATCH' : 'OK');
});

window.poeHud.onEvaluation((res) => {
  if (res && res.item) appState.lastParsedItem = res.item;
  if (res && res.savedSlot) {
    appState.selectedSlot = res.savedSlot;
    renderAll();
  }
  pushFeed(res.badge || res.verdict, `${res.name} (${res.score}%)`, res.verdict);
});

window.poeHud.onMarketMeta((meta) => {
  appState.marketMeta = meta;
  if (meta && meta.history) appState.marketHistory = meta.history;
  if (meta && meta.lastItem && !appState.lastParsedItem) appState.lastParsedItem = meta.lastItem;
  if (meta && meta.lastResult && !appState.lastMarketResult) appState.lastMarketResult = meta.lastResult;
  renderMarketTopBar();
  renderMarketHistory();
  renderMarketSellView();
  renderRatesTable();
});

window.poeHud.onMarketLoading((info) => {
  renderMarketSellView(info);
});

window.poeHud.onMarketResult((res) => {
  appState.lastMarketResult = res;
  if (res && res.parsedItem) appState.lastParsedItem = res.parsedItem;
  renderMarketSellView();
  if (res && res.hasData && res.sellFair) {
    pushFeed('MERCADO', `${res.itemName}: Venda ~${res.sellFair.primary} · Compra ${res.buyMin ? res.buyMin.primary : '--'}`, res.verdictTier === 'JACKPOT' ? 'MATCH' : 'OK');
  }
});

window.poeHud.onHubSwitchTab((tabId) => {
  if (tabId) switchMainTab(tabId);
  if (tabId === 'market') switchMarketSubView('buy');
});

window.poeHud.getInitialState().then((payload) => {
  appState.builds = payload.builds;
  appState.build = payload.build;
  appState.buildGearTargets = payload.buildGearTargets || null;
  appState.activePhaseId = payload.activePhaseId || null;
  appState.live = payload.live;
  appState.settings = payload.settings;
  appState.equippedGear = payload.equippedGear || {};
  appState.marketHistory = payload.marketHistory || [];
  appState.filterInfo = payload.filterInfo;
  appState.plannerInfo = payload.plannerInfo;
  appState.passiveProgress = payload.passiveProgress;
  renderAll();
  renderMarketHistory();
});

window.poeHud.getMarketMeta().then((meta) => {
  if (meta) {
    appState.marketMeta = meta;
    if (meta.history) appState.marketHistory = meta.history;
    if (meta.lastItem) appState.lastParsedItem = meta.lastItem;
    if (meta.lastResult) appState.lastMarketResult = meta.lastResult;
    renderMarketTopBar();
    renderMarketHistory();
    renderMarketSellView();
    renderRatesTable();
  }
  loadBuyPresetForSlot('boots');
}).catch(() => {});

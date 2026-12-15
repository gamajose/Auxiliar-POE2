'use strict';

const PAPERDOLL_SLOTS = [
  { id: 'weapon', tall: true },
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
  live: null,
  settings: { phaseOverride: 'auto' },
  equippedGear: {},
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

function getActivePhase() {
  if (!appState.build || !appState.build.phases || !appState.build.phases.length) return null;
  const ov = appState.settings.phaseOverride;
  if (ov && ov !== 'auto') {
    const p = appState.build.phases.find((x) => x.id === ov);
    if (p) return p;
  }
  const lv = (appState.live && appState.live.level) || 1;
  return appState.build.phases.find((p) => lv >= p.minLevel && lv <= p.maxLevel) || appState.build.phases[appState.build.phases.length - 1];
}

function getSlotRecommendedUniques(phase, slotId) {
  if (!phase || !Array.isArray(phase.uniques)) return [];
  return phase.uniques.filter((u) => {
    const mapped = UNIQUE_SLOT_HINT[String(u).toLowerCase()];
    if (!mapped) return false;
    if (mapped === 'ring1' && (slotId === 'ring1' || slotId === 'ring2')) return true;
    return mapped === slotId;
  });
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

    const slotEl = document.createElement('button');
    slotEl.type = 'button';
    const verdictCls = eq ? `verdict-${eq.verdict}` : 'empty';
    const selCls = appState.selectedSlot === s.id ? 'selected' : '';
    const tallCls = s.tall ? 'slot-tall' : '';
    slotEl.className = `gear-slot area-${s.id} ${verdictCls} ${selCls} ${tallCls}`;

    // Determine real PoE 2 icon (unique art if matched unique, bow art if bow, otherwise slot art)
    let iconSrc = window.POE_ICONS.getSlotIcon(s.id, eq ? eq.slot : (phase && phase.weaponClasses && phase.weaponClasses[0]));
    if (eq && eq.rarity === 'Unique' && eq.verdict === 'MATCH') {
      iconSrc = window.POE_ICONS.getUniqueIcon(eq.name);
    }

    const badgeText = eq ? `${eq.score}%` : 'Ctrl+C';
    const badgeCls = eq ? eq.verdict : 'EMPTY';
    const subName = eq ? eq.name : (s.id === 'weapon' && phase ? (phase.weaponClasses || []).join(' / ') : meta.label);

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
    avgEl.textContent = 'Aguardando Ctrl+C';
    avgEl.className = 'pill pill-dim';
  }

  // Uniques bar for active phase
  const ub = $('uniquesBar');
  const uniques = (phase && phase.uniques) || [];
  if (uniques.length) {
    ub.classList.remove('hidden');
    ub.innerHTML = `<span class="insp-section-title" style="margin-right:4px">UNIQUES:</span>` + uniques.map((u) => {
      const ico = window.POE_ICONS.getUniqueIcon(u);
      return `<span class="unique-chip"><img src="${ico}" alt="" /><span>${escapeHtml(u)}</span></span>`;
    }).join('');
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

  const headerTitle = eq ? eq.name : `Nenhum item verificado em ${meta.label}`;
  const headerSub = eq
    ? `${eq.baseType || eq.slot || meta.label}${eq.itemLevel ? ` · iLv ${eq.itemLevel}` : ''} · ${eq.rarity || ''}`
    : (slotId === 'weapon' && phase
      ? `Classes aceitas: ${(phase.weaponClasses || []).join(', ')} — dê Ctrl+C na sua arma no jogo`
      : `Passe o mouse em ${meta.label} no PoE 2 e aperte Ctrl+C para validar`);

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
         <div class="insp-section-title" style="margin-bottom:6px">UNIQUE RECOMENDADO PARA ${meta.label.toUpperCase()}</div>
         <div class="pill-cloud">
           ${slotUniques.map((u) => `<span class="unique-chip"><img src="${window.POE_ICONS.getUniqueIcon(u)}" alt="" /><span>${escapeHtml(u)}</span></span>`).join('')}
         </div>
       </div>`
    : '';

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

  // Phase tabs
  const pt = $('phaseTabs');
  pt.innerHTML = '';
  const autoBtn = document.createElement('button');
  autoBtn.className = `seg-btn ${appState.settings.phaseOverride === 'auto' ? 'active' : ''}`;
  autoBtn.textContent = 'AUTO';
  autoBtn.onclick = () => window.poeHud.updateSettings({ phaseOverride: 'auto' });
  pt.appendChild(autoBtn);

  for (const p of (b && b.phases) || []) {
    const btn = document.createElement('button');
    btn.className = `seg-btn ${appState.settings.phaseOverride === p.id ? 'active' : ''}`;
    btn.textContent = p.short;
    btn.onclick = () => window.poeHud.updateSettings({ phaseOverride: p.id });
    pt.appendChild(btn);
  }

  // Tab 1: Meu Set (Paperdoll + Inspector)
  $('phaseLabel').textContent = phase ? `${phase.short} · ${phase.label}` : '--';
  renderPaperdoll(phase);
  renderSlotInspector(phase);

  // Tab 2: Skills Matrix with Real 4K PoE 2 Skill Icons
  const sm = $('skillsMatrix');
  sm.innerHTML = '';
  const skills = (phase && phase.skills) || [];
  $('skillCount').textContent = `${skills.length} skills`;

  for (const sk of skills) {
    const card = document.createElement('div');
    card.className = 'skill-card';
    const roleClass = sk.role === 'main' ? 'pill-em' : sk.role === 'boss' ? 'pill-gold' : sk.role === 'spirit' ? 'pill-cyan' : 'pill-purple';
    const roleText = ROLE_LABELS[sk.role] || 'SKILL';
    const skillIcon = window.POE_ICONS.getSkillIcon(sk.name);

    card.innerHTML = `
      <div class="skill-card-head">
        <img class="skill-art" src="${skillIcon}" alt="${escapeHtml(sk.name)}" />
        <div class="skill-card-info">
          <div class="skill-card-name">${escapeHtml(sk.name)}</div>
        </div>
        <span class="pill ${roleClass}">${roleText}</span>
      </div>
      <div class="pill-cloud">
        ${(sk.supports || []).map((s) => `<span class="sup-badge"><img src="assets/icons/gem-uncut-support.webp" alt="" /><span>${escapeHtml(s)}</span></span>`).join('')}
      </div>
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
  for (const ph of prog.phases || []) {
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
        <span>${ph.short} · ${ph.label}</span>
        <span class="pill ${badgeCls}">${ph.allocated} / ${ph.total} pts</span>
      </div>
      <div class="pill-cloud">${chips || '<span class="pill pill-dim">Sem passivas mapeadas nesta fase</span>'}</div>
    `;
    tpm.appendChild(card);
  }

  // Tab 4: Filter tab info (with real PoE 2 icons)
  $('filterBase').textContent = (appState.filterInfo && appState.filterInfo.baseName) || 'Auto';
  $('filterPhase').textContent = phase ? `${phase.short} (${phase.label})` : '--';
  const fp = $('filterPreview');
  fp.innerHTML = '';
  if (phase) {
    const chips = [
      ...(phase.weaponClasses || []).map((w) => ({
        t: w,
        c: 'pill-em',
        ico: /bow/i.test(w) ? 'assets/icons/slot-bow.webp' : 'assets/icons/slot-weapon.webp'
      })),
      ...(phase.uniques || []).map((u) => ({
        t: u,
        c: 'pill-purple',
        ico: window.POE_ICONS.getUniqueIcon(u)
      })),
      { t: 'Uncut Skill/Support Gems', c: 'pill-cyan', ico: 'assets/icons/gem-uncut-skill.webp' },
      { t: 'Rare Armour & Jewellery', c: 'pill-gold', ico: 'assets/icons/slot-body.webp' }
    ];
    for (const ch of chips) {
      const sp = document.createElement('span');
      sp.className = `pill ${ch.c}`;
      sp.innerHTML = `<img src="${ch.ico}" alt="" /><span>${escapeHtml(ch.t)}</span>`;
      fp.appendChild(sp);
    }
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
document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn[data-tab]').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    btn.classList.add('active');
    $(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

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

$('btnQuickTree').addEventListener('click', runPlannerSync);
$('btnSyncPlanner').addEventListener('click', runPlannerSync);
$('btnOpenPlannerDir').addEventListener('click', () => window.poeHud.openPlannerDir());
$('btnImportBuildFile').addEventListener('click', runImportBuildFile);
$('btnImportBuildFile2').addEventListener('click', runImportBuildFile);

$('btnOpenBrowser').addEventListener('click', () => {
  const url = $('urlInput').value.trim() || 'https://mobalytics.gg/poe-2/builds/acidic-concoction-pathfinder';
  window.poeHud.openMobalytics(url);
});

$('btnImportPaste').addEventListener('click', async () => {
  const raw = $('pasteInput').value.trim();
  if (!raw) return;
  const res = await window.poeHud.importBuildText(raw, $('urlInput').value.trim());
  if (res && res.ok) {
    setStatus('importStatus', `✓ ${res.build.name}`);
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
  if (payload.live) appState.live = payload.live;
  if (payload.settings) appState.settings = payload.settings;
  if (payload.equippedGear) appState.equippedGear = payload.equippedGear;
  if (payload.filterInfo) appState.filterInfo = payload.filterInfo;
  if (payload.plannerInfo) appState.plannerInfo = payload.plannerInfo;
  if (payload.passiveProgress) appState.passiveProgress = payload.passiveProgress;
  renderAll();
});

window.poeHud.onLiveEvent((ev) => {
  if (ev.type === 'level') pushFeed('LEVEL', `${ev.character} LV ${ev.level}`, 'MATCH');
  else if (ev.type === 'zone') pushFeed('ZONA', `${ev.act} · ${ev.areaCode} (Lv ${ev.areaLevel})`);
  else if (ev.type === 'passive') pushFeed('PASSIVA', ev.passiveName, 'FUTURE');
  else if (ev.type === 'passive_unalloc') pushFeed('RESPEC', `Removida: ${ev.passiveName}`, 'OK');
  else if (ev.type === 'filter') pushFeed('FILTRO', `PoE2 carregou ${ev.filterName}`, 'MATCH');
  else if (ev.type === 'planner') pushFeed('ÁRVORE', `Build Planner baixado: ${ev.buildName}`, 'MATCH');
});

window.poeHud.onEvaluation((res) => {
  if (res && res.savedSlot) {
    appState.selectedSlot = res.savedSlot;
    renderAll();
  }
  pushFeed(res.badge || res.verdict, `${res.name} (${res.score}%)`, res.verdict);
});

window.poeHud.getInitialState().then((payload) => {
  appState.builds = payload.builds;
  appState.build = payload.build;
  appState.live = payload.live;
  appState.settings = payload.settings;
  appState.equippedGear = payload.equippedGear || {};
  appState.filterInfo = payload.filterInfo;
  appState.plannerInfo = payload.plannerInfo;
  appState.passiveProgress = payload.passiveProgress;
  renderAll();
});

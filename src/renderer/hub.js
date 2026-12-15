'use strict';

const STAT_LABELS = {
  phys_dmg: '+Físico',
  chaos_dmg: '+Caos',
  attack_speed: '+Vel.Atq',
  poison: '+Veneno',
  skill_level: '+Lv Gem',
  life: '+Vida',
  evasion: '+Evasão',
  es: '+ES',
  res_ele: '+Res Ele',
  res_chaos: '+Res Caos',
  move_speed: '+Mov',
  dex: '+Dex',
  spirit: '+Espírito',
  mana: '+Mana',
  flask: '+Frasco',
  crit: '+Crit'
};

const appState = {
  builds: [],
  build: null,
  live: null,
  settings: { phaseOverride: 'auto' },
  filterInfo: null,
  plannerInfo: null,
  passiveProgress: null,
  events: []
};

const $ = (id) => document.getElementById(id);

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

  // Skills Matrix
  const sm = $('skillsMatrix');
  sm.innerHTML = '';
  const skills = (phase && phase.skills) || [];
  $('skillCount').textContent = String(skills.length);
  $('phaseLabel').textContent = phase ? phase.label : '--';

  for (const sk of skills) {
    const card = document.createElement('div');
    card.className = 'card';
    const roleClass = sk.role === 'main' ? 'pill-em' : sk.role === 'boss' ? 'pill-gold' : sk.role === 'spirit' ? 'pill-cyan' : 'pill-purple';
    card.innerHTML = `
      <div class="card-title">
        <span>${sk.name}</span>
        <span class="pill ${roleClass}">${(sk.role || 'skill').toUpperCase()}</span>
      </div>
      <div class="pill-cloud">
        ${(sk.supports || []).map((s) => `<span class="pill pill-dim">${s}</span>`).join('')}
      </div>
    `;
    sm.appendChild(card);
  }

  // Gear & Stats Matrix
  const gm = $('gearMatrix');
  gm.innerHTML = '';
  if (phase) {
    const statPills = (ids) => (ids || []).map((id) => `<span class="pill pill-em">${STAT_LABELS[id] || id}</span>`).join('');
    const avoidPills = (phase.avoidBases || []).map((a) => `<span class="pill pill-red">✕ ${a}</span>`).join('');

    const cards = [
      {
        title: `⚔ ${(phase.weaponClasses || []).join(' · ')}`,
        body: statPills(phase.statPriorities && phase.statPriorities.weapon) + avoidPills
      },
      {
        title: '🛡 ARMADURA',
        body: statPills(phase.statPriorities && phase.statPriorities.armour)
      },
      {
        title: '💍 JOIAS / FRASCOS',
        body: statPills(phase.statPriorities && phase.statPriorities.jewellery)
      }
    ];

    if (phase.uniques && phase.uniques.length) {
      cards.push({
        title: '★ UNIQUES',
        body: phase.uniques.map((u) => `<span class="pill pill-purple">${u}</span>`).join('')
      });
    }

    for (const c of cards) {
      const div = document.createElement('div');
      div.className = 'card';
      div.innerHTML = `<div class="card-title"><span>${c.title}</span></div><div class="pill-cloud">${c.body}</div>`;
      gm.appendChild(div);
    }
  }

  // Filter tab info
  $('filterBase').textContent = (appState.filterInfo && appState.filterInfo.baseName) || 'Auto';
  $('filterPhase').textContent = phase ? `${phase.short} (${phase.label})` : '--';
  const fp = $('filterPreview');
  fp.innerHTML = '';
  if (phase) {
    const chips = [
      ...(phase.weaponClasses || []).map((w) => ({ t: `⚔ ${w}`, c: 'pill-em' })),
      ...(phase.uniques || []).map((u) => ({ t: `★ ${u}`, c: 'pill-purple' })),
      { t: '💎 Uncut Gems', c: 'pill-cyan' },
      { t: '🛡 Rare Gear', c: 'pill-gold' }
    ];
    for (const ch of chips) {
      const sp = document.createElement('span');
      sp.className = `pill ${ch.c}`;
      sp.textContent = ch.t;
      fp.appendChild(sp);
    }
  }

  // Passive Tree / Build Planner tab info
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
      const prefix = n.allocated ? '✓ ' : n.id === nextNotableId ? '▶ ' : n.ascendancy ? '★ ' : '';
      const tip = (n.stats || n.id || '').replace(/"/g, '&quot;');
      return `<span class="${cls}" title="${tip}">${prefix}${n.name}</span>`;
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

  // Live tab info
  $('liveIndicator').classList.toggle('online', Boolean(live.connected));
  $('logPathLabel').textContent = live.logPath || 'Client.txt não encontrado';
}

function pushFeed(icon, text, badgeClass) {
  const now = new Date().toTimeString().slice(0, 8);
  appState.events.unshift({ icon, text, badgeClass, now });
  appState.events = appState.events.slice(0, 40);

  const feed = $('eventFeed');
  feed.innerHTML = '';
  for (const ev of appState.events) {
    const row = document.createElement('div');
    row.className = 'feed-row';
    row.innerHTML = `
      <span>${ev.icon} <strong>${ev.text}</strong></span>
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

async function runFilterSync() {
  const res = await window.poeHud.syncFilter();
  if (res && res.ok) {
    setStatus('filterStatus', `✓ ${res.outputName} (${res.baseName} · ${res.phase})`);
    pushFeed('🎯', `Filtro salvo: ${res.outputName}`);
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
    pushFeed('🌳', `Árvore sincronizada: ${res.buildDisplayName} (${res.passivesCount} nós)`);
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
    pushFeed('🌳', `Build .build importada: ${res.build.name}`);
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
    pushFeed('🌐', `Build importada: ${res.build.name}`);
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
  if (payload.filterInfo) appState.filterInfo = payload.filterInfo;
  if (payload.plannerInfo) appState.plannerInfo = payload.plannerInfo;
  if (payload.passiveProgress) appState.passiveProgress = payload.passiveProgress;
  renderAll();
});

window.poeHud.onLiveEvent((ev) => {
  if (ev.type === 'level') pushFeed('⬆', `${ev.character} LV ${ev.level}`);
  else if (ev.type === 'zone') pushFeed('🗺', `${ev.act} · ${ev.areaCode} (Lv ${ev.areaLevel})`);
  else if (ev.type === 'passive') pushFeed('✦', ev.passiveName);
  else if (ev.type === 'passive_unalloc') pushFeed('↩', `Removida: ${ev.passiveName}`);
  else if (ev.type === 'filter') pushFeed('🎯', `PoE2 carregou ${ev.filterName}`);
  else if (ev.type === 'planner') pushFeed('🌳', `Build Planner baixado: ${ev.buildName}`);
});

window.poeHud.onEvaluation((res) => {
  const ico = res.verdict === 'MATCH' ? '🟢' : res.verdict === 'FUTURE' ? '🔵' : res.verdict === 'OK' ? '🟡' : '🔴';
  pushFeed(ico, `${res.name} · ${res.badge} (${res.score}%)`);
});

window.poeHud.getInitialState().then((payload) => {
  appState.builds = payload.builds;
  appState.build = payload.build;
  appState.live = payload.live;
  appState.settings = payload.settings;
  appState.filterInfo = payload.filterInfo;
  appState.plannerInfo = payload.plannerInfo;
  appState.passiveProgress = payload.passiveProgress;
  renderAll();
});

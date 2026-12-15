'use strict';

const state = {
  build: null,
  live: null,
  passiveProgress: null,
  settings: { soundEnabled: true, locked: false, phaseOverride: 'auto' },
  selectedSkill: null,
  showPassives: false,
  verifiedGems: new Set(),
  hideTimer: null
};

const els = {
  hud: document.getElementById('hud'),
  liveDot: document.getElementById('liveDot'),
  buildShort: document.getElementById('buildShort'),
  levelPill: document.getElementById('levelPill'),
  phasePill: document.getElementById('phasePill'),
  zonePill: document.getElementById('zonePill'),
  passivePill: document.getElementById('passivePill'),
  btnSound: document.getElementById('btnSound'),
  btnLock: document.getElementById('btnLock'),
  btnHub: document.getElementById('btnHub'),
  btnHide: document.getElementById('btnHide'),
  skillsStrip: document.getElementById('skillsStrip'),
  supportsStrip: document.getElementById('supportsStrip'),
  passivesStrip: document.getElementById('passivesStrip'),
  evalCard: document.getElementById('evalCard'),
  ringFg: document.getElementById('ringFg'),
  scoreValue: document.getElementById('scoreValue'),
  evalName: document.getElementById('evalName'),
  evalBadge: document.getElementById('evalBadge'),
  evalSlot: document.getElementById('evalSlot'),
  evalTags: document.getElementById('evalTags')
};

function playChime(verdict) {
  if (!state.settings.soundEnabled) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;
    const notes = verdict === 'MATCH'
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
    els.passivePill.textContent = `✦ ${prog.matchedAllocated}/${prog.totalPlanned}`;
  } else {
    els.passivePill.textContent = `✦ ${(live.passives && live.passives.length) || 0}`;
  }
  els.passivePill.classList.toggle('active', Boolean(state.showPassives));

  els.btnSound.classList.toggle('active', Boolean(state.settings.soundEnabled));
  els.btnSound.textContent = state.settings.soundEnabled ? '🔊' : '🔇';
  els.btnLock.classList.toggle('active', Boolean(state.settings.locked));
  els.btnLock.textContent = state.settings.locked ? '🔒' : '🔓';
  els.hud.classList.toggle('locked', Boolean(state.settings.locked));

  // Render skills strip
  els.skillsStrip.innerHTML = '';
  if (phase && Array.isArray(phase.skills)) {
    for (const sk of phase.skills) {
      const chip = document.createElement('button');
      chip.className = 'skill-chip';
      const norm = sk.name.toLowerCase();
      if (state.verifiedGems.has(norm)) chip.classList.add('verified');
      if (state.selectedSkill === sk.name) chip.classList.add('selected');

      const dot = document.createElement('span');
      dot.className = `role-dot ${sk.role || ''}`;
      chip.appendChild(dot);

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
      for (const sup of sk.supports) {
        const s = document.createElement('span');
        s.className = 'sup-chip';
        if (state.verifiedGems.has(sup.toLowerCase())) s.classList.add('verified');
        s.textContent = sup;
        els.supportsStrip.appendChild(s);
      }
    } else {
      els.supportsStrip.classList.add('hidden');
    }
  } else {
    els.supportsStrip.classList.add('hidden');
  }

  // Render passive targets strip if ✦ pill is toggled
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
        sp.textContent = (n.allocated ? '✓ ' : (firstUnalloc && n.id === firstUnalloc.id ? '▶ ' : '')) + n.name;
        els.passivesStrip.appendChild(sp);
      }
    } else {
      els.passivesStrip.classList.add('hidden');
    }
  } else {
    els.passivesStrip.classList.add('hidden');
  }
}

function showEvaluation(res) {
  if (!res) return;

  if (res.verdict === 'MATCH' && (res.kind === 'skill' || res.kind === 'support')) {
    state.verifiedGems.add(String(res.name || '').toLowerCase());
    renderHud();
  }

  els.evalCard.className = `eval-card verdict-${res.verdict}`;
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
  els.scoreValue.textContent = res.kind === 'skill' || res.kind === 'support' ? (res.verdict === 'SKIP' ? '✕' : '✓') : `${pct}`;
  els.scoreValue.style.color = strokeColor;

  els.evalTags.innerHTML = '';
  for (const tag of res.matchedTags || []) {
    const sp = document.createElement('span');
    sp.className = 'stat-pill hit';
    sp.textContent = tag;
    els.evalTags.appendChild(sp);
  }
  for (const tag of res.missingTags || []) {
    const sp = document.createElement('span');
    sp.className = 'stat-pill miss';
    sp.textContent = tag;
    els.evalTags.appendChild(sp);
  }

  playChime(res.verdict);

  if (state.hideTimer) clearTimeout(state.hideTimer);
  state.hideTimer = setTimeout(() => {
    if (!els.evalCard.matches(':hover')) {
      els.evalCard.classList.add('hidden');
    }
  }, 7500);
}

els.evalCard.addEventListener('mouseleave', () => {
  if (state.hideTimer) clearTimeout(state.hideTimer);
  state.hideTimer = setTimeout(() => els.evalCard.classList.add('hidden'), 2500);
});

els.passivePill.addEventListener('click', () => {
  state.showPassives = !state.showPassives;
  if (state.showPassives) state.selectedSkill = null;
  renderHud();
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
  window.poeHud.toggleOverlay();
});

window.poeHud.onState((payload) => {
  if (payload.build) state.build = payload.build;
  if (payload.live) state.live = payload.live;
  if (payload.settings) state.settings = payload.settings;
  if (payload.passiveProgress) state.passiveProgress = payload.passiveProgress;
  renderHud();
});

window.poeHud.onEvaluation((res) => {
  showEvaluation(res);
});

window.poeHud.getInitialState().then((payload) => {
  state.build = payload.build;
  state.live = payload.live;
  state.settings = payload.settings;
  state.passiveProgress = payload.passiveProgress;
  renderHud();
});

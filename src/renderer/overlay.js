'use strict';

const SVG_SOUND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
const SVG_SOUND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
const SVG_LOCKED = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
const SVG_UNLOCKED = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>';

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
  passiveCountText: document.getElementById('passiveCountText'),
  btnSound: document.getElementById('btnSound'),
  btnLock: document.getElementById('btnLock'),
  btnHub: document.getElementById('btnHub'),
  btnHide: document.getElementById('btnHide'),
  skillsStrip: document.getElementById('skillsStrip'),
  supportsStrip: document.getElementById('supportsStrip'),
  passivesStrip: document.getElementById('passivesStrip'),
  evalCard: document.getElementById('evalCard'),
  evalIcon: document.getElementById('evalIcon'),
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
    els.passiveCountText.textContent = `${prog.matchedAllocated}/${prog.totalPlanned}`;
  } else {
    els.passiveCountText.textContent = String((live.passives && live.passives.length) || 0);
  }
  els.passivePill.classList.toggle('active', Boolean(state.showPassives));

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
      img.src = window.POE_ICONS.getSkillIcon(sk.name);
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
      for (const sup of sk.supports) {
        const s = document.createElement('span');
        s.className = 'sup-chip';
        if (state.verifiedGems.has(sup.toLowerCase())) s.classList.add('verified');
        s.innerHTML = `<img src="assets/icons/gem-uncut-support.webp" alt="" /><span>${sup}</span>`;
        els.supportsStrip.appendChild(s);
      }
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
        sp.innerHTML = `<img src="${icon}" alt="" /><span>${prefix}${n.name}</span>`;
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
  if (res.kind === 'skill') return window.POE_ICONS.getSkillIcon(res.name);
  if (res.kind === 'support') return 'assets/icons/gem-uncut-support.webp';
  if (res.kind === 'gem') return 'assets/icons/gem-uncut-skill.webp';
  if (res.kind === 'unique') return window.POE_ICONS.getUniqueIcon(res.name);
  return window.POE_ICONS.getSlotIcon(res.slotId || 'body', res.slot);
}

function showEvaluation(res) {
  if (!res) return;

  if (res.verdict === 'MATCH' && (res.kind === 'skill' || res.kind === 'support')) {
    state.verifiedGems.add(String(res.name || '').toLowerCase());
    renderHud();
  }

  els.evalCard.className = `eval-card verdict-${res.verdict}`;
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
  els.scoreValue.textContent = res.kind === 'skill' || res.kind === 'support' ? (res.verdict === 'SKIP' ? '✕' : '✓') : `${pct}%`;
  els.scoreValue.style.color = strokeColor;

  // Render crisp stat icon badges (green ✓ for hit, red ✕ for missing)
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

  playChime(res.verdict);

  if (state.hideTimer) clearTimeout(state.hideTimer);
  state.hideTimer = setTimeout(() => {
    if (!els.evalCard.matches(':hover')) {
      els.evalCard.classList.add('hidden');
    }
  }, 8500);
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

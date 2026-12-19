'use strict';

/**
 * Picks the build phase that matches where the character is now.
 *
 * Order of precedence:
 *  1. Manual override (settings.phaseOverride = phase id).
 *  2. Campaign: the phase whose `acts` include the current act (from Client.txt).
 *  3. Endgame: among endgame phases, the one whose level range holds the level.
 *  4. Level range over all sequential phases (older builds have no acts/stages).
 *
 * Phases with stage 'alt' (side setups listed by the guide) are only picked manually.
 */
function byLevel(phases, level) {
  if (!phases.length) return null;
  const lv = Number(level) || 1;
  const hit = phases.find((p) => lv >= (p.minLevel || 1) && lv <= (p.maxLevel || 100));
  if (hit) return hit;
  return lv < (phases[0].minLevel || 1) ? phases[0] : phases[phases.length - 1];
}

function selectActivePhase(build, live = {}, settings = {}) {
  const phases = (build && Array.isArray(build.phases)) ? build.phases : [];
  if (!phases.length) return null;

  const override = settings && settings.phaseOverride;
  if (override && override !== 'auto') {
    const forced = phases.find((p) => p.id === override);
    if (forced) return forced;
  }

  const sequential = phases.filter((p) => p.stage !== 'alt');
  const pool = sequential.length ? sequential : phases;
  const level = (live && live.level) || 1;

  if (live && live.isEndgame) {
    const endgame = pool.filter((p) => p.stage === 'endgame');
    if (endgame.length) return byLevel(endgame, level);
  } else if (live && live.actNum) {
    const forAct = pool.find((p) => Array.isArray(p.acts) && p.acts.includes(live.actNum));
    if (forAct) return forAct;
    const campaign = pool.filter((p) => Array.isArray(p.acts) && p.acts.length);
    const lastCampaign = campaign[campaign.length - 1];
    if (lastCampaign && live.actNum > Math.max(...lastCampaign.acts)) return lastCampaign;
  }

  return byLevel(pool, level);
}

module.exports = { selectActivePhase };

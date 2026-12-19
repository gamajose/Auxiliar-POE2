'use strict';

const fs = require('fs');
const path = require('path');
const { DEFAULT_BUILD } = require('./default-build');

class BuildStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, 'store.json');
    this.data = this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.builds) && parsed.builds.length) {
          this._migrateBuilds(parsed);
          return parsed;
        }
      }
    } catch (_) {}

    return {
      activeBuildId: DEFAULT_BUILD.id,
      builds: [DEFAULT_BUILD],
      equippedGear: {},
      marketHistory: [],
      settings: {
        soundEnabled: true,
        autoSyncFilter: false,
        autoSyncPlanner: true,
        autoCaptureGear: true,
        marketAutoCheck: true,
        marketLeague: '',
        marketStatus: 'available',
        customLogPath: '',
        overlayBounds: null,
        locked: false,
        phaseOverride: 'auto'
      }
    };
  }

  _migrateBuilds(parsed) {
    if (!parsed.settings) parsed.settings = {};
    if (typeof parsed.settings.autoSyncPlanner === 'undefined') {
      parsed.settings.autoSyncPlanner = true;
    }
    if (typeof parsed.settings.autoCaptureGear === 'undefined') {
      parsed.settings.autoCaptureGear = true;
    }
    if (typeof parsed.settings.marketAutoCheck === 'undefined') {
      parsed.settings.marketAutoCheck = true;
    }
    if (typeof parsed.settings.marketLeague === 'undefined') {
      parsed.settings.marketLeague = '';
    }
    if (typeof parsed.settings.marketStatus === 'undefined') {
      parsed.settings.marketStatus = 'available';
    }
    if (!parsed.equippedGear || typeof parsed.equippedGear !== 'object') {
      parsed.equippedGear = {};
    }
    if (!Array.isArray(parsed.marketHistory)) {
      parsed.marketHistory = [];
    }
    const preset = parsed.builds.find((b) => b && b.id === DEFAULT_BUILD.id);
    if (preset && Array.isArray(preset.phases)) {
      let mutated = false;
      for (const defPhase of DEFAULT_BUILD.phases) {
        const existing = preset.phases.find((p) => p.id === defPhase.id);
        if (existing && (!Array.isArray(existing.passiveNodes) || !existing.passiveNodes.length)) {
          existing.passiveNodes = defPhase.passiveNodes;
          mutated = true;
        }
      }
      if (mutated) {
        try {
          fs.mkdirSync(this.dataDir, { recursive: true });
          fs.writeFileSync(this.filePath, JSON.stringify(parsed, null, 2), 'utf8');
        } catch (_) {}
      }
    }
  }

  save() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf8');
  }

  getActiveBuild() {
    return this.data.builds.find((b) => b.id === this.data.activeBuildId) || this.data.builds[0] || DEFAULT_BUILD;
  }

  listBuilds() {
    return this.data.builds;
  }

  upsertBuild(build) {
    const idx = this.data.builds.findIndex((b) => b.id === build.id);
    if (idx >= 0) {
      this.data.builds[idx] = build;
    } else {
      this.data.builds.unshift(build);
    }
    this.data.activeBuildId = build.id;
    this.save();
    return build;
  }

  removeBuild(buildId) {
    const before = this.data.builds.length;
    this.data.builds = this.data.builds.filter((b) => b.id !== buildId);
    if (!this.data.builds.length) this.data.builds = [DEFAULT_BUILD];
    if (this.data.activeBuildId === buildId) this.data.activeBuildId = this.data.builds[0].id;
    if (this.data.builds.length !== before) this.save();
  }

  setActiveBuild(buildId) {
    if (this.data.builds.some((b) => b.id === buildId)) {
      this.data.activeBuildId = buildId;
      this.save();
    }
    return this.getActiveBuild();
  }

  getSettings() {
    return { ...this.data.settings };
  }

  updateSettings(patch) {
    this.data.settings = { ...this.data.settings, ...patch };
    this.save();
    return this.getSettings();
  }

  getEquippedGear() {
    return { ...(this.data.equippedGear || {}) };
  }

  saveEquippedItem(evalResult, preferredSlotId) {
    if (!evalResult || !evalResult.slotId || evalResult.kind === 'skill' || evalResult.kind === 'support' || evalResult.kind === 'gem') {
      return null;
    }
    if (!this.data.equippedGear) this.data.equippedGear = {};

    let targetSlot = evalResult.slotId;
    if (targetSlot === 'ring') {
      if (preferredSlotId === 'ring1' || preferredSlotId === 'ring2') {
        targetSlot = preferredSlotId;
      } else {
        const r1 = this.data.equippedGear.ring1;
        const r2 = this.data.equippedGear.ring2;
        if (!r1 || r1.name === evalResult.name) {
          targetSlot = 'ring1';
        } else if (!r2 || r2.name === evalResult.name) {
          targetSlot = 'ring2';
        } else {
          targetSlot = (r1.evaluatedAt || 0) <= (r2.evaluatedAt || 0) ? 'ring1' : 'ring2';
        }
      }
    }

    const validSlots = new Set(['weapon', 'offhand', 'helmet', 'body', 'gloves', 'boots', 'amulet', 'ring1', 'ring2', 'belt', 'flask']);
    if (!validSlots.has(targetSlot)) return null;

    this.data.equippedGear[targetSlot] = {
      slotId: targetSlot,
      name: evalResult.name,
      baseType: evalResult.baseType || '',
      rarity: evalResult.rarity || '',
      itemLevel: evalResult.itemLevel || null,
      slot: evalResult.slot || '',
      verdict: evalResult.verdict,
      score: evalResult.score,
      badge: evalResult.badge,
      matchedTags: evalResult.matchedTags || [],
      missingTags: evalResult.missingTags || [],
      statChecks: evalResult.statChecks || [],
      evaluatedAt: Date.now()
    };
    this.save();
    return targetSlot;
  }

  clearEquippedSlot(slotId) {
    if (this.data.equippedGear && this.data.equippedGear[slotId]) {
      delete this.data.equippedGear[slotId];
      this.save();
    }
    return this.getEquippedGear();
  }

  clearAllEquippedGear() {
    this.data.equippedGear = {};
    this.save();
    return {};
  }

  updateEquippedSlotMarketPrice(slotId, marketRes) {
    if (!slotId || !this.data.equippedGear || !this.data.equippedGear[slotId] || !marketRes || !marketRes.hasData) {
      return;
    }
    this.data.equippedGear[slotId].marketPrice = {
      sellFair: marketRes.sellFair,
      buyMin: marketRes.buyMin,
      verdictTier: marketRes.verdictTier,
      verdictLabel: marketRes.verdictLabel,
      league: marketRes.league,
      checkedAt: Date.now()
    };
    this.save();
  }

  getMarketHistory() {
    return Array.isArray(this.data.marketHistory) ? [...this.data.marketHistory] : [];
  }

  recordMarketCheck(marketRes) {
    if (!marketRes || !marketRes.ok) return;
    if (!Array.isArray(this.data.marketHistory)) this.data.marketHistory = [];
    const entry = {
      itemName: marketRes.itemName || 'Item',
      baseType: marketRes.baseType || '',
      rarity: marketRes.rarity || '',
      itemClass: marketRes.itemClass || '',
      league: marketRes.league || '',
      hasData: Boolean(marketRes.hasData),
      sellFair: marketRes.sellFair || null,
      buyMin: marketRes.buyMin || null,
      verdictTier: marketRes.verdictTier || 'UNKNOWN',
      verdictLabel: marketRes.verdictLabel || '',
      total: marketRes.total || 0,
      tradeUrl: marketRes.tradeUrl || '',
      checkedAt: Date.now()
    };
    // Deduplicate immediate same-item re-checks
    this.data.marketHistory = [
      entry,
      ...this.data.marketHistory.filter((h) => !(h.itemName === entry.itemName && (Date.now() - h.checkedAt) < 120000))
    ].slice(0, 25);
    this.save();
  }
}

module.exports = { BuildStore };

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
          return parsed;
        }
      }
    } catch (_) {}

    return {
      activeBuildId: DEFAULT_BUILD.id,
      builds: [DEFAULT_BUILD],
      settings: {
        soundEnabled: true,
        autoSyncFilter: false,
        customLogPath: '',
        overlayBounds: null,
        locked: false,
        phaseOverride: 'auto'
      }
    };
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
}

module.exports = { BuildStore };

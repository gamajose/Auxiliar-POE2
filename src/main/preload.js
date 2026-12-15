'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('poeHud', {
  getInitialState: () => ipcRenderer.invoke('state:get'),
  setActiveBuild: (buildId) => ipcRenderer.invoke('build:select', buildId),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  syncFilter: () => ipcRenderer.invoke('filter:sync'),
  openFilterDir: () => ipcRenderer.invoke('filter:openDir'),
  syncPlanner: () => ipcRenderer.invoke('planner:sync'),
  openPlannerDir: () => ipcRenderer.invoke('planner:openDir'),
  importBuildFile: () => ipcRenderer.invoke('planner:importFile'),
  clearGearSlot: (slotId) => ipcRenderer.invoke('gear:clearSlot', slotId),
  clearAllGear: () => ipcRenderer.invoke('gear:clearAll'),
  selectGearSlot: (slotId) => ipcRenderer.invoke('gear:selectSlot', slotId),
  openMobalytics: (url) => ipcRenderer.invoke('mobalytics:open', url),
  importBuildText: (rawText, sourceUrl) => ipcRenderer.invoke('build:importText', { rawText, sourceUrl }),
  resetPreset: () => ipcRenderer.invoke('build:resetPreset'),
  pickLogFile: () => ipcRenderer.invoke('log:pick'),
  openHub: () => ipcRenderer.send('window:openHub'),
  toggleOverlay: () => ipcRenderer.send('window:toggleOverlay'),
  toggleLock: () => ipcRenderer.send('window:toggleLock'),
  onState: (cb) => ipcRenderer.on('state:update', (_e, payload) => cb(payload)),
  onLiveEvent: (cb) => ipcRenderer.on('live:event', (_e, ev) => cb(ev)),
  onEvaluation: (cb) => ipcRenderer.on('eval:result', (_e, res) => cb(res))
});

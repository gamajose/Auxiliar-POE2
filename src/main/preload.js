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
  importMobalyticsUrl: (url) => ipcRenderer.invoke('mobalytics:importUrl', url),
  importBuildUrl: (url) => ipcRenderer.invoke('build:importUrl', url),
  importBuildText: (rawText, sourceUrl) => ipcRenderer.invoke('build:importText', { rawText, sourceUrl }),
  resetPreset: () => ipcRenderer.invoke('build:resetPreset'),
  pickLogFile: () => ipcRenderer.invoke('log:pick'),
  openHub: () => ipcRenderer.send('window:openHub'),
  openHubTab: (tabId) => ipcRenderer.send('window:openHubTab', tabId),
  toggleOverlay: () => ipcRenderer.send('window:toggleOverlay'),
  toggleLock: () => ipcRenderer.send('window:toggleLock'),
  setOverlayExpanded: (expanded) => ipcRenderer.send('overlay:setExpanded', Boolean(expanded)),
  openPricePopup: () => ipcRenderer.send('pricePopup:open'),
  closePricePopup: () => ipcRenderer.send('pricePopup:close'),
  setPricePopupPinned: (pinned) => ipcRenderer.send('pricePopup:setPinned', Boolean(pinned)),

  // Market Price Check & Buy/Sell Estimator
  getMarketMeta: () => ipcRenderer.invoke('market:getMeta'),
  refreshMarketEconomy: (league) => ipcRenderer.invoke('market:refreshEconomy', league),
  checkMarketItem: (payload) => ipcRenderer.invoke('market:checkItem', payload),
  searchMarketBuy: (spec) => ipcRenderer.invoke('market:searchBuy', spec),
  getBuyPreset: (slotId) => ipcRenderer.invoke('market:getBuyPreset', slotId),
  openTradeUrl: (url) => ipcRenderer.invoke('market:openTradeUrl', url),

  onState: (cb) => ipcRenderer.on('state:update', (_e, payload) => cb(payload)),
  onLiveEvent: (cb) => ipcRenderer.on('live:event', (_e, ev) => cb(ev)),
  onEvaluation: (cb) => ipcRenderer.on('eval:result', (_e, res) => cb(res)),
  onMarketMeta: (cb) => ipcRenderer.on('market:meta', (_e, meta) => cb(meta)),
  onMarketLoading: (cb) => ipcRenderer.on('market:loading', (_e, info) => cb(info)),
  onMarketResult: (cb) => ipcRenderer.on('market:result', (_e, res) => cb(res)),
  onTogglePriceDrawer: (cb) => ipcRenderer.on('overlay:togglePriceDrawer', (_e, payload) => cb(payload)),
  onPricePopupState: (cb) => ipcRenderer.on('pricePopup:state', (_e, payload) => cb(payload)),
  onHubSwitchTab: (cb) => ipcRenderer.on('hub:switchTab', (_e, tabId) => cb(tabId))
});

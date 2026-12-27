'use strict';

const fs = require('fs');
const path = require('path');
const {
  app,
  BrowserWindow,
  BaseWindow,
  WebContentsView,
  ipcMain,
  clipboard,
  globalShortcut,
  dialog,
  shell,
  screen
} = require('electron');

const { DEFAULT_BUILD } = require('../core/default-build');
const { BuildStore } = require('../core/build-store');
const { ClientWatcher } = require('../core/client-watcher');
const { isPoeClipboardText, parsePoeItem, evaluateClipboardItem, getPhaseForLevel } = require('../core/item-evaluator');
const {
  BUY_STAT_CATALOG,
  SLOT_TO_BUY_CATEGORY,
  buildBuyPresetForSlot,
  MarketPriceEngine
} = require('../core/market-price');
const { findPoe2DocsDir, findBaseFilterFile, generateHybridFilter } = require('../core/filter-generator');
const {
  OUTPUT_BUILD_FILENAME,
  findBuildPlannerDir,
  listBuildPlannerFiles,
  syncBuildPlanner,
  parseOfficialBuildFile,
  computePassiveProgress
} = require('../core/build-planner');
const { parseImportedPayload, normalizeBuildSchema, UNIVERSAL_CAPTURE_SCRIPT } = require('../core/mobalytics-importer');
const { isMaxrollUrl, fetchMaxrollBuild } = require('../core/maxroll-importer');
const { isPobbinUrl, isPobPayload, fetchPobbinBuild } = require('../core/pob-importer');
const { WinInputHelper } = require('./win-input-helper');
const { selectActivePhase } = require('../core/phase-selector');
const { collectBuildGearTargets } = require('../core/item-catalog');

let store;
let watcher;
let marketEngine;
let winHelper;
let overlayWin = null;
let pricePopupWin = null;
let hubWin = null;
let mobaWin = null;
let mobaBarView = null;
let mobaPageView = null;
let clipboardTimer = null;
let fgPollTimer = null;
let lastClipText = '';
let preferredGearSlot = null;
let lastCopiedItem = null;
let lastEvalResult = null;
let lastMarketResult = null;
let lastMarketMeta = null;
let marketRequestSeq = 0;
let overlayExpanded = false;
let pricePopupPinned = false;
let pricePopupOpenedAt = 0;
let lastPoeHwnd = null;
let ctrlDRegistered = false;
let escRegistered = false;
let priceCheckInFlight = false;
let suppressClipboardMonitorUntil = 0;
let lastAutoSyncedPhaseId = null;

function getEffectiveLevel() {
  const settings = store.getSettings();
  const build = store.getActiveBuild();
  if (settings.phaseOverride && settings.phaseOverride !== 'auto') {
    const p = (build.phases || []).find((x) => x.id === settings.phaseOverride);
    if (p) return p.minLevel;
  }
  return (watcher && watcher.getState().level) || 1;
}

/** Build phase for where the character is now (act/endgame from Client.txt, or manual pick). */
function getActivePhase() {
  return selectActivePhase(store.getActiveBuild(), watcher ? watcher.getState() : {}, store.getSettings());
}

const MOBALYTICS_BUILD_URL = /^https?:\/\/(?:www\.)?mobalytics\.gg\/poe-2\/(?:builds\/|profile\/[^/]+\/builds\/)/i;
const HTTP_URL_RX = /^https?:\/\/[^\s]+$/i;

function commitImportedBuild(build, replaceBuildId = null) {
  const normalized = normalizeBuildSchema(build);
  store.upsertBuild(normalized);
  if (replaceBuildId && replaceBuildId !== normalized.id) store.removeBuild(replaceBuildId);
  store.updateSettings({ phaseOverride: 'auto' });
  tryAutoSyncPlanner();
  tryAutoSyncFilter();
  broadcast('state:update', getFullState());
  return {
    ok: true,
    build: {
      id: normalized.id,
      name: normalized.name,
      phases: normalized.phases.length,
      source: normalized.source || 'web'
    }
  };
}

/**
 * Resolves a captured page snapshot (from embedded browser or hidden window) into a HUD build.
 */
async function resolveCapturedSnapshot(snapshot, fallbackUrl = '') {
  const sourceUrl = (snapshot && snapshot.url) || fallbackUrl || '';
  if (snapshot && snapshot.maxrollProfileId) {
    return fetchMaxrollBuild(sourceUrl, {
      cacheDir: store ? store.dataDir : null,
      profileIdOverride: snapshot.maxrollProfileId
    });
  }
  if (snapshot && snapshot.pobbinUrl) {
    return fetchPobbinBuild(snapshot.pobbinUrl);
  }
  return parseImportedPayload(snapshot, { sourceUrl });
}

/**
 * Imports a PoE 2 build from any supported URL:
 *  - Maxroll (`maxroll.gg/poe2/build-guides/...`, `maxroll.gg/poe2/planner/...`, `maxroll.gg/poe2/pob/...`)
 *  - Mobalytics (`mobalytics.gg/poe-2/builds/...`, `mobalytics.gg/poe-2/profile/.../builds/...`)
 *  - pobb.in (`pobb.in/<id>`)
 *  - Any other PoE 2 build guide URL (hidden BrowserWindow smart DOM / embedded planner capture)
 *
 * `replaceBuildId`: an older saved copy of the same guide to drop once the new one is in.
 */
async function importBuildUrl(url, replaceBuildId = null) {
  const target = String(url || '').trim();
  if (!target) {
    return { ok: false, error: 'Cole o link da build' };
  }

  // If the user pasted a raw PoB2 code in the URL field, parse it directly.
  if (isPobPayload(target)) {
    try {
      const build = parseImportedPayload(target);
      return commitImportedBuild(build, replaceBuildId);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  if (!HTTP_URL_RX.test(target)) {
    return { ok: false, error: 'Link inválido (use https://...)' };
  }

  // 1. Maxroll (fast direct API fetch — supports build guides, planner, PoB, passive tree)
  if (isMaxrollUrl(target)) {
    try {
      const build = await fetchMaxrollBuild(target, { cacheDir: store ? store.dataDir : null });
      return commitImportedBuild(build, replaceBuildId);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  // 2. pobb.in (fast direct raw PoB2 XML fetch)
  if (isPobbinUrl(target)) {
    try {
      const build = await fetchPobbinBuild(target);
      return commitImportedBuild(build, replaceBuildId);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  // 3. Mobalytics & any other PoE 2 build site (hidden BrowserWindow capture)
  const isMoba = MOBALYTICS_BUILD_URL.test(target);
  const win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 900,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  try {
    await win.loadURL(target).catch(() => {});
    let snapshot = null;

    if (isMoba) {
      for (let i = 0; i < 40 && !win.isDestroyed(); i++) {
        const ready = await win.webContents.executeJavaScript('Boolean(window.__PRELOADED_STATE__ && window.__PRELOADED_STATE__.poe2State)').catch(() => false);
        if (ready) {
          snapshot = await win.webContents.executeJavaScript(UNIVERSAL_CAPTURE_SCRIPT);
          break;
        }
        await waitMs(500);
      }
      // Fallback to rendered DOM capture for Mobalytics profile/community pages without poe2State
      if (!snapshot && !win.isDestroyed()) {
        snapshot = await win.webContents.executeJavaScript(UNIVERSAL_CAPTURE_SCRIPT).catch(() => null);
      }
    } else {
      // Allow client-rendered guides (React/Vue/Next) to hydrate briefly before capturing
      await waitMs(1500);
      if (!win.isDestroyed()) {
        snapshot = await win.webContents.executeJavaScript(UNIVERSAL_CAPTURE_SCRIPT).catch(() => null);
      }
    }

    if (!snapshot || (!snapshot.state && !snapshot.maxrollProfileId && !snapshot.pobbinUrl && !snapshot.text && !(snapshot.skills && snapshot.skills.length))) {
      return { ok: false, error: 'Página sem dados da build' };
    }

    const build = await resolveCapturedSnapshot(snapshot, target);
    return commitImportedBuild(build, replaceBuildId);
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

/**
 * Builds imported from Mobalytics before v0.6.0 kept 4 fixed phases and broken skills
 * ("presentation"). If the active build is one of those, re-import it from its link.
 */
async function upgradeLegacyMobalyticsBuild() {
  const active = store.getActiveBuild();
  if (!active || active.source === 'mobalytics' || !MOBALYTICS_BUILD_URL.test(active.sourceUrl || '')) return;
  const res = await importBuildUrl(active.sourceUrl, active.id);
  broadcast('live:event', { type: 'build', ok: res.ok, buildName: res.ok ? res.build.name : active.name, phases: res.ok ? res.build.phases : 0, error: res.error || '' });
}

function getFilterInfo() {
  const docsDir = findPoe2DocsDir();
  const base = findBaseFilterFile(docsDir);
  return {
    docsDir,
    baseName: base ? path.basename(base.path) : 'Standalone',
    basePath: base ? base.path : null
  };
}

function getPlannerInfo() {
  const docsDir = findPoe2DocsDir();
  const plannerDir = findBuildPlannerDir(docsDir);
  const files = listBuildPlannerFiles(docsDir);
  const synced = files.some((f) => f.name.toLowerCase() === OUTPUT_BUILD_FILENAME.toLowerCase());
  return {
    plannerDir,
    outputName: OUTPUT_BUILD_FILENAME,
    synced,
    files: files.map((f) => ({ name: f.name, size: f.size, mtimeMs: f.mtimeMs }))
  };
}

function tryAutoSyncPlanner() {
  try {
    const settings = store.getSettings();
    if (settings.autoSyncPlanner === false) return null;
    const build = store.getActiveBuild();
    if (!build) return null;
    return syncBuildPlanner(build);
  } catch (_) {
    return null;
  }
}

function getItemCatalogSafe() {
  return marketEngine ? marketEngine.getItemCatalog() : null;
}

function tryAutoSyncFilter() {
  try {
    const settings = store.getSettings();
    if (!settings.autoSyncFilter) return null;
    const build = store.getActiveBuild();
    if (!build) return null;
    return generateHybridFilter(build, getEffectiveLevel(), {
      activePhase: getActivePhase(),
      itemCatalog: getItemCatalogSafe()
    });
  } catch (_) {
    return null;
  }
}

function getFullState() {
  const build = store.getActiveBuild();
  const live = watcher ? watcher.getState() : null;
  const activePhase = getActivePhase();
  const itemCatalog = getItemCatalogSafe();
  return {
    builds: store.listBuilds(),
    build,
    live,
    activePhaseId: activePhase ? activePhase.id : null,
    buildGearTargets: collectBuildGearTargets(build, activePhase, itemCatalog),
    settings: store.getSettings(),
    equippedGear: store.getEquippedGear(),
    marketHistory: store.getMarketHistory(),
    filterInfo: getFilterInfo(),
    plannerInfo: getPlannerInfo(),
    passiveProgress: computePassiveProgress(build, live ? live.passives : [], activePhase ? activePhase.id : null)
  };
}

async function getMarketMetaPayload(forceRefresh = false, leagueOverride = null) {
  const settings = store.getSettings();
  const leagues = await marketEngine.getLeagues(forceRefresh);
  const preferred = leagueOverride || settings.marketLeague || '';
  const activeLeague = await marketEngine.resolveLeague(preferred);
  const economy = await marketEngine.getEconomy(activeLeague, forceRefresh);
  return {
    leagues,
    activeLeague,
    status: settings.marketStatus || 'available',
    autoCheck: settings.marketAutoCheck !== false,
    rates: economy.rates,
    updatedAt: economy.updatedAt,
    topItems: economy.topItems || [],
    buyStatCatalog: BUY_STAT_CATALOG,
    slotCategories: SLOT_TO_BUY_CATEGORY,
    history: store.getMarketHistory(),
    lastItem: lastCopiedItem,
    lastResult: lastMarketResult
  };
}

function shouldAutoPriceCheck(parsedItem) {
  if (!parsedItem) return false;
  if (parsedItem.rarity === 'Unique' || parsedItem.rarity === 'Rare' || parsedItem.rarity === 'Currency') return true;
  if (parsedItem.bucket === 'currency' || parsedItem.bucket === 'jewel' || parsedItem.bucket === 'map') return true;
  if (parsedItem.bucket === 'gem' && (/uncut|bruta/i.test(parsedItem.itemClass || '') || (parsedItem.gemLevel || 0) >= 14)) return true;
  if ((parsedItem.itemLevel || 0) >= 78) return true;
  return false;
}

async function runItemMarketCheck(parsedItem, options = {}) {
  if (!parsedItem || !marketEngine) return null;
  const reqId = ++marketRequestSeq;
  const settings = store.getSettings();
  const league = options.league || settings.marketLeague || undefined;
  const status = options.status || settings.marketStatus || 'available';

  broadcast('market:loading', {
    requestId: reqId,
    itemName: parsedItem.name,
    rarity: parsedItem.rarity
  });

  const marketRes = await marketEngine.checkItemPrice(parsedItem, {
    league,
    status,
    modFilters: options.modFilters,
    equipmentFilters: options.equipmentFilters,
    manual: Boolean(options.manual)
  });

  // Ignore stale automatic results if a newer item was already copied
  if (!options.manual && reqId !== marketRequestSeq) return marketRes;

  const enriched = {
    ...marketRes,
    requestId: reqId,
    savedSlot: options.savedSlot || null,
    parsedItem
  };
  lastMarketResult = enriched;

  if (enriched.ok && enriched.hasData) {
    store.recordMarketCheck(enriched);
    if (options.savedSlot) {
      store.updateEquippedSlotMarketPrice(options.savedSlot, enriched);
    }
    broadcast('state:update', getFullState());
  }

  broadcast('market:result', enriched);
  return enriched;
}

function setOverlayExpandedState(expanded) {
  overlayExpanded = Boolean(expanded);
  if (!overlayWin || overlayWin.isDestroyed()) return;
  const bounds = overlayWin.getBounds();
  const targetWidth = overlayExpanded ? 560 : 540;
  const targetHeight = overlayExpanded ? 660 : 290;
  overlayWin.setBounds({ x: bounds.x, y: bounds.y, width: targetWidth, height: targetHeight });

  if (overlayExpanded) {
    // Allow interactive clicking on the Overwolf-style Price Check drawer even when HUD is locked
    overlayWin.setIgnoreMouseEvents(false);
    overlayWin.show();
    overlayWin.setAlwaysOnTop(true, 'screen-saver');
  } else {
    const locked = Boolean(store.getSettings().locked);
    overlayWin.setIgnoreMouseEvents(locked, { forward: true });
  }
}

function broadcast(channel, payload) {
  for (const win of [overlayWin, hubWin, pricePopupWin]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }
}

function isPointOnAnyDisplay(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return screen.getAllDisplays().some((d) => {
    const b = d.bounds;
    return x >= b.x - 100 && x <= b.x + b.width - 60 && y >= b.y - 20 && y <= b.y + b.height - 40;
  });
}

function createPricePopupWindow() {
  if (pricePopupWin && !pricePopupWin.isDestroyed()) return pricePopupWin;

  pricePopupWin = new BrowserWindow({
    width: 444,
    height: 570,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    focusable: true,
    show: false,
    title: 'POE2 Price Check',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  pricePopupWin.setAlwaysOnTop(true, 'screen-saver');
  pricePopupWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  pricePopupWin.loadFile(path.join(__dirname, '../renderer/price-popup.html'));

  pricePopupWin.on('blur', () => {
    if (!pricePopupWin || pricePopupWin.isDestroyed()) return;
    if (pricePopupPinned) return;
    if (Date.now() - pricePopupOpenedAt < 450) return;
    hidePricePopup(false);
  });

  pricePopupWin.on('closed', () => {
    pricePopupWin = null;
    unregisterEscapeShortcut();
  });

  return pricePopupWin;
}

function registerEscapeShortcut() {
  if (escRegistered) return;
  try {
    escRegistered = globalShortcut.register('Escape', () => {
      if (pricePopupWin && !pricePopupWin.isDestroyed() && pricePopupWin.isVisible()) {
        hidePricePopup(true);
      } else {
        unregisterEscapeShortcut();
      }
    });
  } catch (_) {
    escRegistered = false;
  }
}

function unregisterEscapeShortcut() {
  if (!escRegistered) return;
  try {
    globalShortcut.unregister('Escape');
  } catch (_) {}
  escRegistered = false;
}

function positionPricePopupNearCursor(cursorPoint) {
  if (!pricePopupWin || pricePopupWin.isDestroyed()) return;
  const cursor = cursorPoint || screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor) || screen.getPrimaryDisplay();
  const bounds = display.bounds;
  const popupW = 444;
  const popupH = 570;
  const pad = 14;

  // Prefer placing to the right of cursor (like Overwolf / Awakened PoE Trade); flip left if near right edge
  let x = cursor.x + 28;
  if (x + popupW > bounds.x + bounds.width - pad) {
    x = cursor.x - popupW - 24;
  }
  x = Math.max(bounds.x + pad, Math.min(x, bounds.x + bounds.width - popupW - pad));

  let y = cursor.y - 90;
  y = Math.max(bounds.y + pad, Math.min(y, bounds.y + bounds.height - popupH - pad));

  pricePopupWin.setBounds({ x: Math.round(x), y: Math.round(y), width: popupW, height: popupH });
}

function showPricePopup(payload = {}, cursorPoint = null) {
  const win = createPricePopupWindow();
  positionPricePopupNearCursor(cursorPoint);
  pricePopupOpenedAt = Date.now();

  const settings = store.getSettings();
  const statePayload = {
    marketMeta: lastMarketMeta,
    status: settings.marketStatus || 'available',
    soundEnabled: settings.soundEnabled !== false,
    playLocalChime: Boolean(!overlayWin || overlayWin.isDestroyed()),
    pinned: pricePopupPinned,
    parsedItem: lastCopiedItem,
    evalResult: lastEvalResult,
    marketResult: lastMarketResult,
    loading: false,
    notice: '',
    noticeError: false,
    ...payload
  };

  const sendState = () => {
    if (win && !win.isDestroyed()) {
      win.webContents.send('pricePopup:state', statePayload);
    }
  };

  if (win.webContents.isLoading()) {
    win.webContents.once('did-finish-load', sendState);
  } else {
    sendState();
  }

  win.setAlwaysOnTop(true, 'screen-saver');
  win.show();
  win.focus();
  registerEscapeShortcut();
}

function hidePricePopup(restoreGameFocus = true) {
  unregisterEscapeShortcut();
  if (pricePopupWin && !pricePopupWin.isDestroyed() && pricePopupWin.isVisible()) {
    pricePopupWin.hide();
  }
  if (restoreGameFocus && lastPoeHwnd && winHelper) {
    winHelper.focusWindow(lastPoeHwnd).catch(() => {});
  }
}

function createOverlayWindow() {
  const primary = screen.getPrimaryDisplay();
  const workArea = primary.workArea;
  const saved = store.getSettings().overlayBounds;
  const validSaved = saved && isPointOnAnyDisplay(saved.x, saved.y);

  overlayWin = new BrowserWindow({
    width: 540,
    height: 290,
    x: validSaved ? saved.x : workArea.x + 18,
    y: validSaved ? saved.y : workArea.y + 18,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    focusable: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWin.loadFile(path.join(__dirname, '../renderer/overlay.html'));

  const locked = Boolean(store.getSettings().locked);
  if (locked) {
    overlayWin.setIgnoreMouseEvents(true, { forward: true });
  }

  overlayWin.on('moved', () => {
    if (!overlayWin || overlayWin.isDestroyed()) return;
    const b = overlayWin.getBounds();
    store.updateSettings({ overlayBounds: { x: b.x, y: b.y } });
  });

  overlayWin.on('closed', () => {
    overlayWin = null;
    if (!hubWin && pricePopupWin && !pricePopupWin.isDestroyed()) {
      pricePopupWin.destroy();
    }
  });
}

function createHubWindow() {
  if (hubWin && !hubWin.isDestroyed()) {
    hubWin.show();
    hubWin.focus();
    return;
  }

  hubWin = new BrowserWindow({
    width: 1000,
    height: 680,
    minWidth: 840,
    minHeight: 560,
    backgroundColor: '#080b10',
    autoHideMenuBar: true,
    title: 'POE2 Build HUD',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  hubWin.loadFile(path.join(__dirname, '../renderer/hub.html'));
  hubWin.on('closed', () => {
    hubWin = null;
    if (!overlayWin && pricePopupWin && !pricePopupWin.isDestroyed()) {
      pricePopupWin.destroy();
    }
  });
}

function openMobalyticsWindow(targetUrl) {
  const safeUrl = /^https?:\/\//i.test(targetUrl)
    ? targetUrl
    : 'https://mobalytics.gg/poe-2/builds/acidic-concoction-pathfinder';

  if (mobaWin && !mobaWin.isDestroyed()) {
    mobaWin.focus();
    if (mobaPageView) mobaPageView.webContents.loadURL(safeUrl);
    return;
  }

  mobaWin = new BaseWindow({
    width: 1180,
    height: 780,
    title: 'Navegador de Builds -> POE2 Build HUD',
    backgroundColor: '#0c1018',
    autoHideMenuBar: true
  });

  mobaBarView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'browser-preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mobaPageView = new WebContentsView({
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mobaWin.contentView.addChildView(mobaBarView);
  mobaWin.contentView.addChildView(mobaPageView);

  const layout = () => {
    if (!mobaWin || mobaWin.isDestroyed()) return;
    const [w, h] = mobaWin.getContentSize();
    const barH = 50;
    mobaBarView.setBounds({ x: 0, y: 0, width: w, height: barH });
    mobaPageView.setBounds({ x: 0, y: barH, width: w, height: Math.max(0, h - barH) });
  };

  layout();
  mobaWin.on('resize', layout);

  mobaBarView.webContents.loadFile(path.join(__dirname, '../renderer/browser-bar.html'));
  mobaPageView.webContents.loadURL(safeUrl);

  // Intercept official `.build` downloads from Mobalytics/Maxroll directly into PoE 2 BuildPlanner
  const mobaSession = mobaPageView.webContents.session;
  if (!mobaSession._poeHudDownloadHooked) {
    mobaSession._poeHudDownloadHooked = true;
    mobaSession.on('will-download', (_ev, item) => {
      const fileName = item.getFilename() || '';
      if (!fileName.toLowerCase().endsWith('.build')) return;
      const plannerDir = findBuildPlannerDir();
      if (!plannerDir) return;
      fs.mkdirSync(plannerDir, { recursive: true });
      const targetPath = path.join(plannerDir, fileName);
      item.setSavePath(targetPath);
      item.once('done', (_doneEv, state) => {
        if (state !== 'completed') return;
        try {
          const content = fs.readFileSync(targetPath, 'utf8');
          const imported = parseOfficialBuildFile(content, {
            sourceUrl: mobaPageView && !mobaPageView.webContents.isDestroyed() ? mobaPageView.webContents.getURL() : ''
          });
          store.upsertBuild(imported);
          tryAutoSyncPlanner();
          broadcast('state:update', getFullState());
          broadcast('live:event', { type: 'planner', fileName, buildName: imported.name });
        } catch (_) {}
      });
    });
  }

  const syncUrl = () => {
    if (mobaBarView && !mobaBarView.webContents.isDestroyed() && mobaPageView) {
      mobaBarView.webContents.send('mobalytics:url', mobaPageView.webContents.getURL());
    }
  };
  mobaPageView.webContents.on('did-navigate', syncUrl);
  mobaPageView.webContents.on('did-navigate-in-page', syncUrl);
  mobaBarView.webContents.on('did-finish-load', syncUrl);

  mobaWin.on('closed', () => {
    mobaWin = null;
    mobaBarView = null;
    mobaPageView = null;
  });
}

function toggleLock() {
  const nextLocked = !Boolean(store.getSettings().locked);
  store.updateSettings({ locked: nextLocked });
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.setIgnoreMouseEvents(nextLocked, { forward: true });
  }
  broadcast('state:update', getFullState());
}

function toggleOverlay() {
  if (!overlayWin || overlayWin.isDestroyed()) {
    createOverlayWindow();
    return;
  }
  if (overlayWin.isVisible()) {
    overlayWin.hide();
  } else {
    overlayWin.showInactive();
    overlayWin.setAlwaysOnTop(true, 'screen-saver');
  }
}

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function copyHoveredItemFromPoe2() {
  const prevClip = clipboard.readText() || '';
  suppressClipboardMonitorUntil = Date.now() + 950;
  clipboard.writeText('');

  const sent = winHelper ? await winHelper.sendCtrlC() : false;
  if (!sent) {
    clipboard.writeText(prevClip);
    return { copied: false, text: '', prevClip };
  }

  const deadline = Date.now() + 360;
  while (Date.now() < deadline) {
    const txt = clipboard.readText() || '';
    if (txt && isPoeClipboardText(txt)) {
      lastClipText = txt;
      return { copied: true, text: txt, prevClip };
    }
    await waitMs(20);
  }

  // Restore previous clipboard so we never clobber user data when hovering empty space
  clipboard.writeText(prevClip);
  return { copied: false, text: '', prevClip };
}

async function triggerQuickPriceCheckShortcut(source = 'hotkey') {
  if (priceCheckInFlight) return;
  priceCheckInFlight = true;

  try {
    const cursor = screen.getCursorScreenPoint();
    const fg = winHelper ? await winHelper.getForegroundWindow() : { isPoe2: false, isSelf: false, hwnd: '0' };
    if (fg.isPoe2 && fg.hwnd && fg.hwnd !== '0') {
      lastPoeHwnd = fg.hwnd;
    }

    // If user pressed Ctrl+D on a second item while our price popup still had focus, return focus to PoE 2 first
    if (!fg.isPoe2 && fg.isSelf && source === 'hotkey' && lastPoeHwnd && winHelper) {
      if (pricePopupWin && !pricePopupWin.isDestroyed() && pricePopupWin.isVisible()) {
        pricePopupWin.hide();
      }
      await winHelper.focusWindow(lastPoeHwnd);
      await waitMs(45);
      fg.isPoe2 = true;
    }

    // If triggered inside PoE 2 via Ctrl+D / Alt+D, automatically send Ctrl+C to capture the hovered item
    if (fg.isPoe2 && source === 'hotkey') {
      const { copied, text, prevClip } = await copyHoveredItemFromPoe2();

      if (copied && text) {
        const evalRes = evaluateClipboardItem(text, store.getActiveBuild(), getEffectiveLevel(), getActivePhase(), getItemCatalogSafe());
        const parsed = (evalRes && evalRes.item) || parsePoeItem(text);
        if (parsed) {
          lastCopiedItem = parsed;
          lastEvalResult = evalRes || null;
          let savedSlot = null;
          if (evalRes && store.getSettings().autoCaptureGear !== false && evalRes.slotId) {
            savedSlot = store.saveEquippedItem(evalRes, preferredGearSlot);
            if (savedSlot) {
              evalRes.savedSlot = savedSlot;
              broadcast('state:update', getFullState());
            }
          }
          if (evalRes) broadcast('eval:result', evalRes);

          showPricePopup({
            parsedItem: parsed,
            evalResult: evalRes || null,
            marketResult: null,
            loading: true,
            notice: ''
          }, cursor);

          runItemMarketCheck(parsed, { savedSlot, manual: true }).catch(() => {});
          return;
        }
      }

      // Nothing copied under cursor (e.g. unpicked ground label or empty area)
      if (isPoeClipboardText(prevClip)) {
        const parsedPrev = parsePoeItem(prevClip);
        if (parsedPrev && (!lastCopiedItem || lastCopiedItem.raw !== prevClip)) {
          lastCopiedItem = parsedPrev;
          lastEvalResult = evaluateClipboardItem(prevClip, store.getActiveBuild(), getEffectiveLevel(), getActivePhase(), getItemCatalogSafe());
          showPricePopup({
            parsedItem: parsedPrev,
            evalResult: lastEvalResult,
            marketResult: null,
            loading: true,
            notice: 'Nenhum item novo sob o cursor — avaliando o último item copiado. Dica: itens no chão precisam ser pegos (inventário/baú/chat) antes do Ctrl+D.'
          }, cursor);
          runItemMarketCheck(parsedPrev, { manual: true }).catch(() => {});
          return;
        }
      }

      showPricePopup({
        notice: lastCopiedItem
          ? 'Nenhum item novo sob o cursor (mostrando o último avaliado). Dica: no PoE 2, itens no chão precisam ser pegos no inventário ou com tooltip aberto antes de apertar Ctrl+D.'
          : 'Nenhum item detectado sob o cursor! No PoE 2, passe o mouse sobre um item no inventário, baú, equipamento ou chat e aperte Ctrl+D (itens no chão precisam ser pegos primeiro).'
      }, cursor);
      return;
    }

    // Triggered from desktop / HUD button / overlay click
    const clip = clipboard.readText() || '';
    if (isPoeClipboardText(clip)) {
      const parsed = parsePoeItem(clip);
      if (parsed && (!lastCopiedItem || lastCopiedItem.raw !== clip)) {
        lastCopiedItem = parsed;
        lastEvalResult = evaluateClipboardItem(clip, store.getActiveBuild(), getEffectiveLevel(), getActivePhase(), getItemCatalogSafe());
        if (lastEvalResult) broadcast('eval:result', lastEvalResult);
        showPricePopup({
          parsedItem: parsed,
          evalResult: lastEvalResult,
          marketResult: null,
          loading: true,
          notice: ''
        }, cursor);
        runItemMarketCheck(parsed, { manual: true }).catch(() => {});
        return;
      }
      if (parsed && !lastMarketResult) {
        showPricePopup({
          parsedItem: parsed,
          evalResult: lastEvalResult,
          marketResult: null,
          loading: true,
          notice: ''
        }, cursor);
        runItemMarketCheck(parsed, { manual: true }).catch(() => {});
        return;
      }
    }

    showPricePopup({ notice: '' }, cursor);
  } finally {
    priceCheckInFlight = false;
  }
}

function startForegroundWatcher() {
  if (process.platform !== 'win32' || !winHelper) return;
  const syncCtrlD = async () => {
    try {
      const fg = await winHelper.getForegroundWindow();
      const shouldBind = Boolean(fg.isPoe2 || fg.isSelf);
      if (fg.isPoe2 && fg.hwnd && fg.hwnd !== '0') {
        lastPoeHwnd = fg.hwnd;
      }
      if (shouldBind && !ctrlDRegistered) {
        ctrlDRegistered = globalShortcut.register('CommandOrControl+D', () => {
          triggerQuickPriceCheckShortcut('hotkey');
        });
      } else if (!shouldBind && ctrlDRegistered) {
        globalShortcut.unregister('CommandOrControl+D');
        ctrlDRegistered = false;
      }
    } catch (_) {}
  };

  syncCtrlD();
  fgPollTimer = setInterval(syncCtrlD, 450);
}

function startClipboardMonitor() {
  lastClipText = clipboard.readText() || '';
  clipboardTimer = setInterval(() => {
    try {
      if (Date.now() < suppressClipboardMonitorUntil) return;
      const current = clipboard.readText() || '';
      if (!current || current === lastClipText) return;
      lastClipText = current;

      if (!isPoeClipboardText(current)) return;

      const result = evaluateClipboardItem(current, store.getActiveBuild(), getEffectiveLevel(), getActivePhase(), getItemCatalogSafe());
      if (result) {
        lastCopiedItem = result.item || parsePoeItem(current);
        lastEvalResult = result;
        let savedSlot = null;
        if (store.getSettings().autoCaptureGear !== false && result.slotId) {
          savedSlot = store.saveEquippedItem(result, preferredGearSlot);
          if (savedSlot) {
            result.savedSlot = savedSlot;
            broadcast('state:update', getFullState());
          }
        }
        if (overlayWin && !overlayWin.isDestroyed() && !overlayWin.isVisible()) {
          overlayWin.showInactive();
        }
        broadcast('eval:result', result);

        // Automatic live market price check on Ctrl+C (if enabled)
        const settings = store.getSettings();
        if (settings.marketAutoCheck !== false && shouldAutoPriceCheck(lastCopiedItem)) {
          runItemMarketCheck(lastCopiedItem, { savedSlot }).catch(() => {});
        }
      }
    } catch (_) {}
  }, 350);
}

function registerIpc() {
  ipcMain.handle('state:get', () => getFullState());

  ipcMain.handle('build:select', (_e, buildId) => {
    store.setActiveBuild(buildId);
    tryAutoSyncPlanner();
    tryAutoSyncFilter();
    broadcast('state:update', getFullState());
    return { ok: true };
  });

  ipcMain.handle('settings:update', (_e, patch) => {
    store.updateSettings(patch || {});
    if (patch && ('phaseOverride' in patch || 'autoSyncFilter' in patch)) {
      tryAutoSyncFilter();
    }
    broadcast('state:update', getFullState());
    return { ok: true };
  });

  ipcMain.handle('filter:sync', () => {
    try {
      const res = generateHybridFilter(store.getActiveBuild(), getEffectiveLevel(), {
        activePhase: getActivePhase(),
        itemCatalog: getItemCatalogSafe()
      });
      broadcast('state:update', getFullState());
      return res;
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('filter:openDir', () => {
    const dir = findPoe2DocsDir();
    if (dir) shell.openPath(dir);
    return { ok: Boolean(dir) };
  });

  ipcMain.handle('planner:sync', () => {
    try {
      const res = syncBuildPlanner(store.getActiveBuild());
      broadcast('state:update', getFullState());
      return res;
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('planner:openDir', () => {
    const dir = findBuildPlannerDir();
    if (dir) {
      fs.mkdirSync(dir, { recursive: true });
      shell.openPath(dir);
    }
    return { ok: Boolean(dir) };
  });

  ipcMain.handle('gear:clearSlot', (_e, slotId) => {
    store.clearEquippedSlot(slotId);
    broadcast('state:update', getFullState());
    return { ok: true };
  });

  ipcMain.handle('gear:clearAll', () => {
    store.clearAllEquippedGear();
    broadcast('state:update', getFullState());
    return { ok: true };
  });

  ipcMain.handle('gear:selectSlot', (_e, slotId) => {
    preferredGearSlot = slotId || null;
    return { ok: true };
  });

  ipcMain.handle('planner:importFile', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Importar arquivo .build do Path of Exile 2',
      filters: [
        { name: 'PoE 2 Build Planner (*.build)', extensions: ['build', 'json'] }
      ],
      properties: ['openFile']
    });
    if (res.canceled || !res.filePaths[0]) {
      return { ok: false, canceled: true };
    }
    try {
      const filePath = res.filePaths[0];
      const raw = fs.readFileSync(filePath, 'utf8');
      const build = parseImportedPayload(raw);
      store.upsertBuild(build);
      const syncRes = syncBuildPlanner(build);
      broadcast('state:update', getFullState());
      return { ok: true, build, sync: syncRes };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('mobalytics:open', (_e, url) => {
    openMobalyticsWindow(url);
    return { ok: true };
  });

  ipcMain.on('mobalytics:navigate', (_e, url) => {
    if (mobaPageView && !mobaPageView.webContents.isDestroyed()) {
      const safe = /^https?:\/\//i.test(url) ? url : `https://${url}`;
      mobaPageView.webContents.loadURL(safe);
    }
  });

  ipcMain.on('mobalytics:reload', () => {
    if (mobaPageView && !mobaPageView.webContents.isDestroyed()) {
      mobaPageView.webContents.reload();
    }
  });

  ipcMain.handle('mobalytics:capture', async () => {
    if (!mobaPageView || mobaPageView.webContents.isDestroyed()) {
      return { ok: false, error: 'Janela fechada' };
    }
    try {
      const currentUrl = mobaPageView.webContents.getURL() || '';
      if (isMaxrollUrl(currentUrl)) {
        const build = await fetchMaxrollBuild(currentUrl, { cacheDir: store ? store.dataDir : null });
        return commitImportedBuild(build);
      }
      if (isPobbinUrl(currentUrl)) {
        const build = await fetchPobbinBuild(currentUrl);
        return commitImportedBuild(build);
      }
      const snapshot = await mobaPageView.webContents.executeJavaScript(UNIVERSAL_CAPTURE_SCRIPT);
      const build = await resolveCapturedSnapshot(snapshot, currentUrl);
      return commitImportedBuild(build);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('mobalytics:importUrl', (_e, url) => importBuildUrl(url));
  ipcMain.handle('build:importUrl', (_e, url) => importBuildUrl(url));

  ipcMain.handle('build:importText', async (_e, { rawText, sourceUrl }) => {
    try {
      const trimmed = String(rawText || '').trim();
      if (HTTP_URL_RX.test(trimmed)) {
        return await importBuildUrl(trimmed);
      }
      const build = parseImportedPayload(trimmed, { sourceUrl });
      return commitImportedBuild(build);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('build:resetPreset', () => {
    store.upsertBuild(DEFAULT_BUILD);
    tryAutoSyncPlanner();
    broadcast('state:update', getFullState());
    return { ok: true, build: DEFAULT_BUILD };
  });

  ipcMain.handle('log:pick', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Client.txt',
      filters: [{ name: 'Client.txt', extensions: ['txt'] }],
      properties: ['openFile']
    });
    if (!res.canceled && res.filePaths[0]) {
      store.updateSettings({ customLogPath: res.filePaths[0] });
      watcher.setLogPath(res.filePaths[0]);
      broadcast('state:update', getFullState());
    }
    return { ok: true };
  });

  ipcMain.handle('market:getMeta', async () => {
    try {
      const meta = await getMarketMetaPayload(false);
      lastMarketMeta = meta;
      return meta;
    } catch (err) {
      return { error: err.message, leagues: [], activeLeague: 'Standard', rates: null, topItems: [] };
    }
  });

  ipcMain.handle('market:refreshEconomy', async (_e, league) => {
    try {
      if (league) store.updateSettings({ marketLeague: league });
      const meta = await getMarketMetaPayload(true, league || null);
      lastMarketMeta = meta;
      broadcast('market:meta', meta);
      broadcast('state:update', getFullState());
      return meta;
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('market:checkItem', async (_e, payload = {}) => {
    try {
      const targetItem = payload.parsedItem || (payload.rawText ? parsePoeItem(payload.rawText) : lastCopiedItem);
      if (!targetItem) {
        return { ok: false, error: 'Nenhum item copiado ainda. Passe o mouse em um item no PoE 2 e aperte Ctrl+C.' };
      }
      lastCopiedItem = targetItem;
      return await runItemMarketCheck(targetItem, {
        league: payload.league,
        status: payload.status,
        modFilters: payload.modFilters,
        equipmentFilters: payload.equipmentFilters,
        manual: true
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('market:searchBuy', async (_e, spec = {}) => {
    try {
      const settings = store.getSettings();
      return await marketEngine.estimateBuyPrice({
        ...spec,
        league: spec.league || settings.marketLeague || undefined,
        status: spec.status || settings.marketStatus || 'available'
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('market:getBuyPreset', (_e, slotId) => {
    const build = store.getActiveBuild();
    const phase = getActivePhase() || getPhaseForLevel(build, getEffectiveLevel());
    return buildBuyPresetForSlot(slotId, phase);
  });

  ipcMain.handle('market:openTradeUrl', (_e, url) => {
    if (typeof url === 'string' && /^https:\/\/(?:www|br)\.pathofexile\.com\/trade2\//i.test(url)) {
      shell.openExternal(url);
      return { ok: true };
    }
    return { ok: false, error: 'URL inválida' };
  });

  ipcMain.on('window:openHub', () => createHubWindow());
  ipcMain.on('window:openHubTab', (_e, tabId) => {
    const existed = Boolean(hubWin && !hubWin.isDestroyed());
    createHubWindow();
    if (hubWin && !hubWin.isDestroyed()) {
      if (existed) {
        hubWin.webContents.send('hub:switchTab', tabId);
      } else {
        hubWin.webContents.once('did-finish-load', () => {
          if (hubWin && !hubWin.isDestroyed()) {
            hubWin.webContents.send('hub:switchTab', tabId);
          }
        });
      }
    }
  });
  ipcMain.on('window:toggleOverlay', () => toggleOverlay());
  ipcMain.on('window:toggleLock', () => toggleLock());
  ipcMain.on('overlay:setExpanded', (_e, expanded) => setOverlayExpandedState(expanded));
  ipcMain.on('pricePopup:open', () => triggerQuickPriceCheckShortcut('ui'));
  ipcMain.on('pricePopup:close', () => hidePricePopup(true));
  ipcMain.on('pricePopup:setPinned', (_e, pinned) => {
    pricePopupPinned = Boolean(pinned);
  });
}

app.whenReady().then(() => {
  const dataDir = path.join(app.getPath('userData'), 'poe2-build-hud');
  store = new BuildStore(dataDir);
  watcher = new ClientWatcher({ logPath: store.getSettings().customLogPath });
  marketEngine = new MarketPriceEngine({ cacheDir: dataDir });
  winHelper = new WinInputHelper();
  winHelper.start();

  watcher.on('state', () => {
    const activePhase = getActivePhase();
    const nextPhaseId = activePhase ? activePhase.id : null;
    if (nextPhaseId && nextPhaseId !== lastAutoSyncedPhaseId) {
      lastAutoSyncedPhaseId = nextPhaseId;
      tryAutoSyncFilter();
    }
    broadcast('state:update', getFullState());
  });
  watcher.on('event', (ev) => {
    broadcast('live:event', ev);
  });
  watcher.start();
  tryAutoSyncPlanner();

  registerIpc();
  createOverlayWindow();
  createPricePopupWindow();
  createHubWindow();
  setTimeout(() => upgradeLegacyMobalyticsBuild().catch(() => {}), 3000);
  startClipboardMonitor();
  startForegroundWatcher();

  // Warm up PoE 2 live leagues, item translations & poe.ninja exchange rates in background
  getMarketMetaPayload(false)
    .then((meta) => {
      lastMarketMeta = meta;
      broadcast('market:meta', meta);
    })
    .catch(() => {});
  marketEngine.ensureItemTranslationMap()
    .then(() => {
      tryAutoSyncFilter();
      broadcast('state:update', getFullState());
    })
    .catch(() => {});

  globalShortcut.register('Alt+H', () => toggleOverlay());
  globalShortcut.register('Alt+L', () => toggleLock());
  globalShortcut.register('Alt+D', () => triggerQuickPriceCheckShortcut('hotkey'));
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (clipboardTimer) clearInterval(clipboardTimer);
  if (fgPollTimer) clearInterval(fgPollTimer);
  if (winHelper) winHelper.stop();
  if (watcher) watcher.stop();
});

app.on('window-all-closed', () => {
  app.quit();
});

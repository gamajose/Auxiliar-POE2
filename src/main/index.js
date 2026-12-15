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
const { isPoeClipboardText, evaluateClipboardItem } = require('../core/item-evaluator');
const { findPoe2DocsDir, findBaseFilterFile, generateHybridFilter } = require('../core/filter-generator');
const {
  OUTPUT_BUILD_FILENAME,
  findBuildPlannerDir,
  listBuildPlannerFiles,
  syncBuildPlanner,
  parseOfficialBuildFile,
  computePassiveProgress
} = require('../core/build-planner');
const { parseImportedPayload, MOBALYTICS_CAPTURE_SCRIPT } = require('../core/mobalytics-importer');

let store;
let watcher;
let overlayWin = null;
let hubWin = null;
let mobaWin = null;
let mobaBarView = null;
let mobaPageView = null;
let clipboardTimer = null;
let lastClipText = '';
let preferredGearSlot = null;

function getEffectiveLevel() {
  const settings = store.getSettings();
  const build = store.getActiveBuild();
  if (settings.phaseOverride && settings.phaseOverride !== 'auto') {
    const p = (build.phases || []).find((x) => x.id === settings.phaseOverride);
    if (p) return p.minLevel;
  }
  return (watcher && watcher.getState().level) || 1;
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

function getFullState() {
  const build = store.getActiveBuild();
  const live = watcher ? watcher.getState() : null;
  return {
    builds: store.listBuilds(),
    build,
    live,
    settings: store.getSettings(),
    equippedGear: store.getEquippedGear(),
    filterInfo: getFilterInfo(),
    plannerInfo: getPlannerInfo(),
    passiveProgress: computePassiveProgress(build, live ? live.passives : [])
  };
}

function broadcast(channel, payload) {
  for (const win of [overlayWin, hubWin]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }
}

function createOverlayWindow() {
  const primary = screen.getPrimaryDisplay();
  const workArea = primary.workArea;
  const saved = store.getSettings().overlayBounds;

  overlayWin = new BrowserWindow({
    width: 500,
    height: 245,
    x: saved && Number.isFinite(saved.x) ? saved.x : workArea.x + 18,
    y: saved && Number.isFinite(saved.y) ? saved.y : workArea.y + 18,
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
    title: 'Mobalytics -> POE2 Build HUD',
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

function startClipboardMonitor() {
  lastClipText = clipboard.readText() || '';
  clipboardTimer = setInterval(() => {
    try {
      const current = clipboard.readText() || '';
      if (!current || current === lastClipText) return;
      lastClipText = current;

      if (!isPoeClipboardText(current)) return;

      const result = evaluateClipboardItem(current, store.getActiveBuild(), getEffectiveLevel());
      if (result) {
        if (store.getSettings().autoCaptureGear !== false && result.slotId) {
          const savedSlot = store.saveEquippedItem(result, preferredGearSlot);
          if (savedSlot) {
            result.savedSlot = savedSlot;
            broadcast('state:update', getFullState());
          }
        }
        if (overlayWin && !overlayWin.isDestroyed() && !overlayWin.isVisible()) {
          overlayWin.showInactive();
        }
        broadcast('eval:result', result);
      }
    } catch (_) {}
  }, 350);
}

function registerIpc() {
  ipcMain.handle('state:get', () => getFullState());

  ipcMain.handle('build:select', (_e, buildId) => {
    store.setActiveBuild(buildId);
    tryAutoSyncPlanner();
    broadcast('state:update', getFullState());
    return { ok: true };
  });

  ipcMain.handle('settings:update', (_e, patch) => {
    store.updateSettings(patch || {});
    broadcast('state:update', getFullState());
    return { ok: true };
  });

  ipcMain.handle('filter:sync', () => {
    try {
      const res = generateHybridFilter(store.getActiveBuild(), getEffectiveLevel());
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
      const snapshot = await mobaPageView.webContents.executeJavaScript(MOBALYTICS_CAPTURE_SCRIPT);
      const build = parseImportedPayload(snapshot, { sourceUrl: snapshot.url });
      store.upsertBuild(build);
      tryAutoSyncPlanner();
      broadcast('state:update', getFullState());
      return { ok: true, build };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('build:importText', (_e, { rawText, sourceUrl }) => {
    try {
      const build = parseImportedPayload(rawText, { sourceUrl });
      store.upsertBuild(build);
      tryAutoSyncPlanner();
      broadcast('state:update', getFullState());
      return { ok: true, build };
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

  ipcMain.on('window:openHub', () => createHubWindow());
  ipcMain.on('window:toggleOverlay', () => toggleOverlay());
  ipcMain.on('window:toggleLock', () => toggleLock());
}

app.whenReady().then(() => {
  store = new BuildStore(path.join(app.getPath('userData'), 'poe2-build-hud'));
  watcher = new ClientWatcher({ logPath: store.getSettings().customLogPath });

  watcher.on('state', () => {
    broadcast('state:update', getFullState());
  });
  watcher.on('event', (ev) => {
    broadcast('live:event', ev);
  });
  watcher.start();
  tryAutoSyncPlanner();

  registerIpc();
  createOverlayWindow();
  createHubWindow();
  startClipboardMonitor();

  globalShortcut.register('Alt+H', () => toggleOverlay());
  globalShortcut.register('Alt+L', () => toggleLock());
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (clipboardTimer) clearInterval(clipboardTimer);
  if (watcher) watcher.stop();
});

app.on('window-all-closed', () => {
  app.quit();
});

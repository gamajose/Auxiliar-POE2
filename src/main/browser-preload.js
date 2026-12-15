'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('poeBrowser', {
  navigate: (url) => ipcRenderer.send('mobalytics:navigate', url),
  reload: () => ipcRenderer.send('mobalytics:reload'),
  capture: () => ipcRenderer.invoke('mobalytics:capture'),
  onUrl: (cb) => ipcRenderer.on('mobalytics:url', (_e, url) => cb(url))
});

'use strict';

const urlBox = document.getElementById('urlBox');
const statusEl = document.getElementById('status');

window.poeBrowser.onUrl((url) => {
  urlBox.value = url || '';
});

document.getElementById('btnReload').addEventListener('click', () => {
  window.poeBrowser.reload();
});

document.getElementById('btnGo').addEventListener('click', () => {
  if (urlBox.value.trim()) window.poeBrowser.navigate(urlBox.value.trim());
});

urlBox.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && urlBox.value.trim()) {
    window.poeBrowser.navigate(urlBox.value.trim());
  }
});

document.getElementById('btnCapture').addEventListener('click', async () => {
  statusEl.textContent = '...';
  const res = await window.poeBrowser.capture();
  statusEl.textContent = res && res.ok ? '✓ OK' : '✕ Erro';
});

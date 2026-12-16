'use strict';

const path = require('path');
const { spawn } = require('child_process');

const POE2_PROC_RX = /^PathOfExile/i;
const POE2_TITLE_RX = /Path of Exile\s*2/i;

class WinInputHelper {
  constructor() {
    this.proc = null;
    this.ready = false;
    this.stopped = false;
    this.buffer = '';
    this.queue = [];
    this.pending = null;
    this.readyResolvers = [];
  }

  start() {
    if (process.platform !== 'win32') return;
    if (this.proc) return;
    this.stopped = false;

    const scriptPath = path.join(__dirname, 'win-input-helper.ps1');
    this.proc = spawn(
      'powershell.exe',
      ['-NoProfile', '-NoLogo', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }
    );

    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (chunk) => this._onStdout(chunk));
    this.proc.stderr.on('data', () => {});
    this.proc.on('exit', () => {
      this.proc = null;
      this.ready = false;
      this._flushPending(null);
      if (!this.stopped) {
        setTimeout(() => {
          if (!this.stopped && !this.proc) this.start();
        }, 1500);
      }
    });
  }

  stop() {
    this.stopped = true;
    this._flushPending(null);
    if (this.proc) {
      try {
        this.proc.stdin.write('EXIT\n');
      } catch (_) {}
      try {
        this.proc.kill();
      } catch (_) {}
      this.proc = null;
      this.ready = false;
    }
  }

  _flushPending(val) {
    if (this.pending) {
      clearTimeout(this.pending.timer);
      this.pending.resolve(val);
      this.pending = null;
    }
    while (this.queue.length) {
      const item = this.queue.shift();
      item.resolve(val);
    }
  }

  _onStdout(chunk) {
    this.buffer += chunk;
    let nl = this.buffer.indexOf('\n');
    while (nl !== -1) {
      const line = this.buffer.slice(0, nl).trim();
      this.buffer = this.buffer.slice(nl + 1);
      nl = this.buffer.indexOf('\n');

      if (!line) continue;
      if (line === 'READY') {
        this.ready = true;
        while (this.readyResolvers.length) {
          this.readyResolvers.shift()(true);
        }
        this._drain();
        continue;
      }
      if (line.startsWith('RES:') && this.pending) {
        const res = line.slice(4);
        const cur = this.pending;
        this.pending = null;
        clearTimeout(cur.timer);
        cur.resolve(res);
        this._drain();
      }
    }
  }

  _sendCommand(cmd, timeoutMs = 1500) {
    if (process.platform !== 'win32' || this.stopped) {
      return Promise.resolve(null);
    }
    if (!this.proc) this.start();

    return new Promise((resolve) => {
      this.queue.push({ cmd, timeoutMs, resolve });
      this._drain();
    });
  }

  _drain() {
    if (!this.ready || !this.proc || this.pending || !this.queue.length) return;
    const item = this.queue.shift();
    const timer = setTimeout(() => {
      if (this.pending === cur) {
        this.pending = null;
        item.resolve(null);
        this._drain();
      }
    }, item.timeoutMs);

    const cur = { resolve: item.resolve, timer };
    this.pending = cur;

    try {
      this.proc.stdin.write(`${item.cmd}\n`);
    } catch (_) {
      clearTimeout(timer);
      this.pending = null;
      item.resolve(null);
      this._drain();
    }
  }

  async getForegroundWindow() {
    const raw = await this._sendCommand('FG', 1000);
    if (!raw || typeof raw !== 'string') {
      return { hwnd: '0', processName: '', title: '', isPoe2: false, isSelf: false };
    }
    const parts = raw.split('|');
    const hwnd = parts[0] || '0';
    const processName = parts[1] || '';
    const title = parts.slice(2).join('|') || '';
    const isPoe2 = POE2_PROC_RX.test(processName) || POE2_TITLE_RX.test(title);
    const isSelf = /^electron$/i.test(processName) || /POE2 (Build HUD|HUD|Price Check)/i.test(title);
    return { hwnd, processName, title, isPoe2, isSelf };
  }

  async sendCtrlC() {
    const raw = await this._sendCommand('COPY', 1500);
    return raw === 'OK';
  }

  async focusWindow(hwnd) {
    if (!hwnd || hwnd === '0') return false;
    const raw = await this._sendCommand(`FOCUS ${hwnd}`, 1000);
    return raw === 'OK';
  }
}

module.exports = {
  WinInputHelper,
  POE2_PROC_RX,
  POE2_TITLE_RX
};

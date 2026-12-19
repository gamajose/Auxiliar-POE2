'use strict';

const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const { parseZoneAct } = require('./ptbr-dict');

const DEFAULT_LOG_CANDIDATES = [
  'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt',
  'D:\\SteamLibrary\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt',
  'E:\\SteamLibrary\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt',
  'C:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2\\logs\\Client.txt',
  'D:\\Games\\Path of Exile 2\\logs\\Client.txt'
];

function findActiveClientLog(customPath) {
  const candidates = [];
  if (customPath && fs.existsSync(customPath)) {
    candidates.push(customPath);
  }
  for (const p of DEFAULT_LOG_CANDIDATES) {
    if (fs.existsSync(p) && !candidates.includes(p)) {
      candidates.push(p);
    }
  }
  if (!candidates.length) return null;

  // Pick the most recently modified Client.txt
  candidates.sort((a, b) => {
    const sa = fs.statSync(a);
    const sb = fs.statSync(b);
    return sb.mtimeMs - sa.mtimeMs;
  });
  return candidates[0];
}

function parseLogLine(line) {
  if (!line || typeof line !== 'string') return null;

  // 1. Level-up (PT-BR and EN)
  // Example PT-BR: : Kurtocombain (Patrulheira) chegou ao nível 10
  // Example EN:    : Name (Ranger) is now level 10
  const levelMatch = line.match(/\]\s*:\s*([^\(]+?)\s*\(([^)]+)\)\s+(?:chegou ao n[íi]vel|is now level)\s+(\d+)/i);
  if (levelMatch) {
    return {
      type: 'level',
      character: levelMatch[1].trim(),
      charClass: levelMatch[2].trim(),
      level: parseInt(levelMatch[3], 10)
    };
  }

  // 2. Area / Zone generation
  // Example: Generating level 7 area "G1_7" with seed 1111578947
  const zoneMatch = line.match(/Generating level\s+(\d+)\s+area\s+"([^"]+)"/i);
  if (zoneMatch) {
    const areaLevel = parseInt(zoneMatch[1], 10);
    const areaCode = zoneMatch[2].trim();
    const { act, actNum, isEndgame, transient } = parseZoneAct(areaCode);
    return {
      type: 'zone',
      areaLevel,
      areaCode,
      act,
      actNum,
      isEndgame,
      transient
    };
  }

  // 3. Passive skill allocated / refunded
  // Example: Successfully allocated passive skill id: exploiting_elemental_ailments10, name: Feridas Perversas
  const passiveMatch = line.match(/Successfully allocated passive skill id:\s*([^,]+),\s*name:\s*(.+)$/i);
  if (passiveMatch) {
    return {
      type: 'passive',
      passiveId: passiveMatch[1].trim(),
      passiveName: passiveMatch[2].trim()
    };
  }

  const unallocMatch = line.match(/Successfully (?:unallocated|refunded) passive skill id:\s*([^,]+),\s*name:\s*(.+)$/i);
  if (unallocMatch) {
    return {
      type: 'passive_unalloc',
      passiveId: unallocMatch[1].trim(),
      passiveName: unallocMatch[2].trim()
    };
  }

  // 4. Filter reloaded
  const filterMatch = line.match(/Finished reloading (?:online )?filter\s+([^\.]+)\.\s*Result:\s*(true|false)/i);
  if (filterMatch) {
    return {
      type: 'filter',
      filterName: filterMatch[1].trim(),
      ok: filterMatch[2].toLowerCase() === 'true'
    };
  }

  return null;
}

class ClientWatcher extends EventEmitter {
  constructor(options = {}) {
    super();
    this.logPath = findActiveClientLog(options.logPath);
    this.pollIntervalMs = options.pollIntervalMs || 700;
    this.offset = 0;
    this.timer = null;
    this.state = {
      connected: false,
      logPath: this.logPath,
      character: null,
      charClass: null,
      level: 1,
      areaCode: null,
      areaLevel: null,
      act: 'A1',
      actNum: null,
      isEndgame: false,
      passives: [],
      lastEventAt: null
    };
  }

  start() {
    this.stop();
    if (!this.logPath) {
      this.logPath = findActiveClientLog();
      this.state.logPath = this.logPath;
    }
    if (!this.logPath || !fs.existsSync(this.logPath)) {
      this.state.connected = false;
      this.emit('state', this.getState());
      return;
    }

    this.state.connected = true;
    this._bootstrapFromTail();
    this.timer = setInterval(() => this._readNewBytes(), this.pollIntervalMs);
    this.emit('state', this.getState());
  }

  setLogPath(newPath) {
    this.logPath = findActiveClientLog(newPath);
    this.state.logPath = this.logPath;
    this.start();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  getState() {
    return {
      ...this.state,
      passives: [...this.state.passives]
    };
  }

  _bootstrapFromTail() {
    try {
      const stat = fs.statSync(this.logPath);
      const maxRead = 8 * 1024 * 1024; // last 8MB captures passives allocated across recent sessions
      const start = Math.max(0, stat.size - maxRead);
      const length = stat.size - start;
      const buf = Buffer.alloc(length);
      const fd = fs.openSync(this.logPath, 'r');
      fs.readSync(fd, buf, 0, length, start);
      fs.closeSync(fd);
      this.offset = stat.size;

      const lines = buf.toString('utf8').split(/\r?\n/);
      for (const line of lines) {
        const ev = parseLogLine(line);
        if (ev) this._applyEvent(ev, true);
      }
    } catch (err) {
      this.emit('error', err);
    }
  }

  _readNewBytes() {
    if (!this.logPath || !fs.existsSync(this.logPath)) return;
    try {
      const stat = fs.statSync(this.logPath);
      if (stat.size < this.offset) {
        // Log file rotated/truncated
        this.offset = 0;
      }
      if (stat.size === this.offset) return;

      const length = stat.size - this.offset;
      const buf = Buffer.alloc(length);
      const fd = fs.openSync(this.logPath, 'r');
      fs.readSync(fd, buf, 0, length, this.offset);
      fs.closeSync(fd);
      this.offset = stat.size;

      const lines = buf.toString('utf8').split(/\r?\n/);
      let changed = false;
      for (const line of lines) {
        const ev = parseLogLine(line);
        if (ev) {
          this._applyEvent(ev, false);
          this.emit('event', ev);
          changed = true;
        }
      }
      if (changed) {
        this.emit('state', this.getState());
      }
    } catch (err) {
      this.emit('error', err);
    }
  }

  _applyEvent(ev, isBootstrap) {
    if (!isBootstrap) {
      this.state.lastEventAt = Date.now();
    }
    if (ev.type === 'level') {
      this.state.character = ev.character;
      this.state.charClass = ev.charClass;
      this.state.level = ev.level;
    } else if (ev.type === 'zone') {
      this.state.areaCode = ev.areaCode;
      this.state.areaLevel = ev.areaLevel;
      if (!ev.transient) {
        this.state.act = ev.act;
        if (ev.actNum) this.state.actNum = ev.actNum;
        this.state.isEndgame = Boolean(ev.isEndgame);
      }
    } else if (ev.type === 'passive') {
      if (!this.state.passives.some((p) => p.id === ev.passiveId)) {
        this.state.passives.push({ id: ev.passiveId, name: ev.passiveName });
      }
    } else if (ev.type === 'passive_unalloc') {
      this.state.passives = this.state.passives.filter((p) => p.id !== ev.passiveId);
    }
  }
}

module.exports = {
  ClientWatcher,
  findActiveClientLog,
  parseLogLine
};

import fs from 'fs';
import path from 'path';
import type { SaveBoxAlert, SaveBoxConfig, TelemetryRecord } from '../src/shared/telemetry.ts';
import { DEFAULT_CONFIG } from '../src/shared/telemetry.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const TELEMETRY_FILE = path.join(DATA_DIR, 'telemetry.ndjson');
const ALERTS_FILE = path.join(DATA_DIR, 'alerts.json');

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadConfig(): SaveBoxConfig {
  ensureDataDir();
  if (!fs.existsSync(CONFIG_FILE)) {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(DEFAULT_CONFIG, null, 2), 'utf8');
    return structuredClone(DEFAULT_CONFIG);
  }
  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SaveBoxConfig>;
    const migratedName =
      !parsed.deviceName || parsed.deviceName === 'SAVE BOX Unit 01'
        ? DEFAULT_CONFIG.deviceName
        : parsed.deviceName;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      deviceName: migratedName,
      battery: {
        ...DEFAULT_CONFIG.battery,
        ...(parsed.battery ?? {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

export function saveConfig(next: SaveBoxConfig): SaveBoxConfig {
  ensureDataDir();
  const merged: SaveBoxConfig = {
    ...DEFAULT_CONFIG,
    ...next,
    battery: {
      ...DEFAULT_CONFIG.battery,
      ...(next.battery ?? {}),
    },
  };
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

export function appendTelemetryRecord(record: TelemetryRecord): void {
  ensureDataDir();
  fs.appendFileSync(TELEMETRY_FILE, `${JSON.stringify(record)}\n`, 'utf8');
}

export function queryTelemetryRecords(options: {
  fromMs?: number;
  toMs?: number;
  includeSimulated?: boolean;
  limit?: number;
}): TelemetryRecord[] {
  ensureDataDir();
  if (!fs.existsSync(TELEMETRY_FILE)) {
    return [];
  }
  const content = fs.readFileSync(TELEMETRY_FILE, 'utf8');
  if (!content.trim()) return [];

  const fromMs = options.fromMs ?? 0;
  const toMs = options.toMs ?? Number.MAX_SAFE_INTEGER;
  const includeSimulated = Boolean(options.includeSimulated);
  const limit = options.limit ?? 5000;

  const lines = content.split('\n');
  const results: TelemetryRecord[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    try {
      const rec = JSON.parse(line) as TelemetryRecord;
      if (!includeSimulated && rec.isSimulated) continue;
      if (rec.receivedAt >= fromMs && rec.receivedAt <= toMs) {
        results.push(rec);
      }
    } catch {
      // Skip malformed line
    }
  }

  if (results.length > limit) {
    return results.slice(results.length - limit);
  }
  return results;
}

export function pruneTelemetryByRetention(retentionDays: number): { kept: number; removed: number } {
  ensureDataDir();
  if (!fs.existsSync(TELEMETRY_FILE)) {
    return { kept: 0, removed: 0 };
  }
  const cutoffMs = Date.now() - Math.max(1, retentionDays) * 86400 * 1000;
  const lines = fs.readFileSync(TELEMETRY_FILE, 'utf8').split('\n');
  const keptLines: string[] = [];
  let removed = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const rec = JSON.parse(trimmed) as TelemetryRecord;
      if (rec.receivedAt >= cutoffMs) {
        keptLines.push(trimmed);
      } else {
        removed++;
      }
    } catch {
      removed++;
    }
  }

  fs.writeFileSync(
    TELEMETRY_FILE,
    keptLines.length > 0 ? `${keptLines.join('\n')}\n` : '',
    'utf8'
  );
  return { kept: keptLines.length, removed };
}

export function clearTelemetryRecords(onlySimulated: boolean): void {
  ensureDataDir();
  if (!fs.existsSync(TELEMETRY_FILE)) return;
  if (!onlySimulated) {
    fs.writeFileSync(TELEMETRY_FILE, '', 'utf8');
    return;
  }
  const lines = fs.readFileSync(TELEMETRY_FILE, 'utf8').split('\n');
  const realLines = lines.filter((line) => {
    const trimmed = line.trim();
    if (!trimmed) return false;
    try {
      const rec = JSON.parse(trimmed) as TelemetryRecord;
      return !rec.isSimulated;
    } catch {
      return false;
    }
  });
  fs.writeFileSync(
    TELEMETRY_FILE,
    realLines.length > 0 ? `${realLines.join('\n')}\n` : '',
    'utf8'
  );
}

const ALERTS_META_FILE = path.join(DATA_DIR, 'alerts_meta.json');
export const ALERT_STORAGE_WIPE_THRESHOLD = 100;

export interface AlertsStorageMeta {
  wipeCount: number;
  lastWipedAt: number | null;
}

export function loadAlertsMeta(): AlertsStorageMeta {
  ensureDataDir();
  if (!fs.existsSync(ALERTS_META_FILE)) {
    return { wipeCount: 0, lastWipedAt: null };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(ALERTS_META_FILE, 'utf8')) as Partial<AlertsStorageMeta>;
    return {
      wipeCount: typeof parsed.wipeCount === 'number' && Number.isFinite(parsed.wipeCount) ? parsed.wipeCount : 0,
      lastWipedAt:
        typeof parsed.lastWipedAt === 'number' && Number.isFinite(parsed.lastWipedAt)
          ? parsed.lastWipedAt
          : null,
    };
  } catch {
    return { wipeCount: 0, lastWipedAt: null };
  }
}

export function recordAlertWipeMeta(): AlertsStorageMeta {
  ensureDataDir();
  const prev = loadAlertsMeta();
  const next: AlertsStorageMeta = {
    wipeCount: prev.wipeCount + 1,
    lastWipedAt: Date.now(),
  };
  fs.writeFileSync(ALERTS_META_FILE, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

export function loadAlerts(): SaveBoxAlert[] {
  ensureDataDir();
  if (!fs.existsSync(ALERTS_FILE)) {
    return [];
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(ALERTS_FILE, 'utf8'));
    return Array.isArray(parsed) ? (parsed as SaveBoxAlert[]) : [];
  } catch {
    return [];
  }
}

export function saveAlerts(alerts: SaveBoxAlert[]): { wiped: boolean; count: number; meta: AlertsStorageMeta } {
  ensureDataDir();
  if (alerts.length >= ALERT_STORAGE_WIPE_THRESHOLD) {
    fs.writeFileSync(ALERTS_FILE, JSON.stringify([], null, 2), 'utf8');
    const meta = recordAlertWipeMeta();
    return { wiped: true, count: 0, meta };
  }
  fs.writeFileSync(ALERTS_FILE, JSON.stringify(alerts, null, 2), 'utf8');
  return { wiped: false, count: alerts.length, meta: loadAlertsMeta() };
}

export function appendAlertWithAutoWipe(
  alert: SaveBoxAlert
): { alerts: SaveBoxAlert[]; wiped: boolean; count: number; meta: AlertsStorageMeta } {
  const existing = loadAlerts();
  const deduped = [alert, ...existing.filter((a) => a.id !== alert.id)];
  if (deduped.length >= ALERT_STORAGE_WIPE_THRESHOLD) {
    fs.writeFileSync(ALERTS_FILE, JSON.stringify([], null, 2), 'utf8');
    const meta = recordAlertWipeMeta();
    return { alerts: [], wiped: true, count: 0, meta };
  }
  fs.writeFileSync(ALERTS_FILE, JSON.stringify(deduped, null, 2), 'utf8');
  return { alerts: deduped, wiped: false, count: deduped.length, meta: loadAlertsMeta() };
}

export function clearAllAlertsLocal(): void {
  ensureDataDir();
  fs.writeFileSync(ALERTS_FILE, JSON.stringify([], null, 2), 'utf8');
}


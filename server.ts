import 'dotenv/config';
import fs from 'fs';
import express from 'express';
import http from 'http';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import type { AlertSeverity, SaveBoxAlert, SaveBoxConfig, TelemetryRecord } from './src/shared/telemetry.ts';
import { parseTelemetryPayload } from './src/shared/telemetry.ts';
import {
  ALERT_STORAGE_WIPE_THRESHOLD,
  appendAlertWithAutoWipe,
  appendTelemetryRecord,
  clearAllAlertsLocal,
  clearTelemetryRecords,
  loadAlerts,
  loadAlertsMeta,
  loadConfig,
  pruneTelemetryByRetention,
  queryTelemetryRecords,
  recordAlertWipeMeta,
  saveAlerts,
  saveConfig,
} from './server/storage.ts';
import {
  acknowledgeAllSupabaseAlerts,
  acknowledgeSupabaseAlert,
  clearAllSupabaseAlerts,
  deleteAcknowledgedSupabaseAlerts,
  fetchSupabaseAlerts,
  insertSupabaseAlertWithAutoWipe,
  isSupabaseConfigured,
  resolveSupabaseFault,
  syncAllSupabaseAlertsWithAutoWipe,
} from './server/supabase.ts';
import { buildZipBuffer, collectDirectoryZipEntries } from './server/zipExport.ts';

const PORT = Number(process.env.PORT || 3000);

function isAllowedEsp32Host(host: string): boolean {
  const trimmed = host.trim();
  if (!trimmed || trimmed.length > 253) return false;
  // Block cloud metadata IP range
  if (trimmed === '169.254.169.254' || trimmed.startsWith('169.254.')) return false;
  // Allow IPv4, hostname, or mDNS .local
  return /^[a-zA-Z0-9.-]+$/.test(trimmed);
}

function validatePort(port: unknown): number | null {
  const num = Number(port);
  if (!Number.isInteger(num) || num < 1 || num > 65535) return null;
  return num;
}

const VALID_SEVERITIES = new Set<AlertSeverity>(['CRITICAL', 'WARNING', 'INFO']);

function isValidAlertId(id: string): boolean {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

function validateAlertPayload(raw: unknown): SaveBoxAlert | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const faultKey = typeof obj.faultKey === 'string' ? obj.faultKey.trim().slice(0, 80) : '';
  const severity = typeof obj.severity === 'string' ? (obj.severity as AlertSeverity) : 'INFO';
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 160) : '';
  const message = typeof obj.message === 'string' ? obj.message.trim().slice(0, 600) : '';
  const timestamp =
    typeof obj.timestamp === 'number' && Number.isFinite(obj.timestamp) && obj.timestamp > 0
      ? Math.round(obj.timestamp)
      : Date.now();

  if (!isValidAlertId(id) || !faultKey || !VALID_SEVERITIES.has(severity) || !title || !message) {
    return null;
  }

  return {
    id,
    faultKey,
    severity,
    title,
    message,
    timestamp,
    acknowledged: Boolean(obj.acknowledged),
    acknowledgedAt:
      typeof obj.acknowledgedAt === 'number' && Number.isFinite(obj.acknowledgedAt)
        ? Math.round(obj.acknowledgedAt)
        : null,
    isSimulated: Boolean(obj.isSimulated),
    resolved: Boolean(obj.resolved),
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Initial retention prune on boot
  const bootConfig = loadConfig();
  pruneTelemetryByRetention(bootConfig.retentionDays);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'save-box-server', timestamp: Date.now() });
  });

  app.get('/api/config', (_req, res) => {
    res.json(loadConfig());
  });

  app.put('/api/config', (req, res) => {
    const incoming = req.body as Partial<SaveBoxConfig>;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'Invalid configuration payload.' });
      return;
    }
    if (incoming.esp32Ip !== undefined && !isAllowedEsp32Host(String(incoming.esp32Ip))) {
      res.status(400).json({ error: 'Invalid ESP32 IP or hostname.' });
      return;
    }
    if (incoming.wsPort !== undefined && validatePort(incoming.wsPort) === null) {
      res.status(400).json({ error: 'WebSocket port must be between 1 and 65535.' });
      return;
    }
    const current = loadConfig();
    const updated = saveConfig({
      ...current,
      ...incoming,
      battery: {
        ...current.battery,
        ...(incoming.battery ?? {}),
      },
    });
    pruneTelemetryByRetention(updated.retentionDays);
    res.json(updated);
  });

  app.get('/api/telemetry', (req, res) => {
    const now = Date.now();
    const range = String(req.query.range || '1h');
    const includeSimulated = req.query.includeSimulated === 'true';

    let fromMs = now - 3600 * 1000;
    let toMs = now;

    if (range === '6h') fromMs = now - 6 * 3600 * 1000;
    else if (range === '24h') fromMs = now - 24 * 3600 * 1000;
    else if (range === '7d') fromMs = now - 7 * 86400 * 1000;
    else if (range === 'custom') {
      const qFrom = Number(req.query.from);
      const qTo = Number(req.query.to);
      if (Number.isFinite(qFrom)) fromMs = qFrom;
      if (Number.isFinite(qTo)) toMs = qTo;
    }

    const records = queryTelemetryRecords({ fromMs, toMs, includeSimulated, limit: 5000 });
    res.json({ records, count: records.length, fromMs, toMs, includeSimulated });
  });

  app.post('/api/telemetry', (req, res) => {
    const body = req.body as TelemetryRecord;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Telemetry record required.' });
      return;
    }
    const validated = parseTelemetryPayload(
      JSON.stringify(body),
      typeof body.device_id === 'string' && body.device_id.trim() ? body.device_id : loadConfig().deviceId
    );
    if (!validated.ok || !validated.packet) {
      res.status(400).json({ error: validated.error ?? 'Invalid telemetry payload.' });
      return;
    }
    const record: TelemetryRecord = {
      ...validated.packet,
      id: typeof body.id === 'string' && body.id ? body.id : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      receivedAt: typeof body.receivedAt === 'number' && Number.isFinite(body.receivedAt) ? body.receivedAt : Date.now(),
      isSimulated: Boolean(body.isSimulated),
      calibratedVoltage: typeof body.calibratedVoltage === 'number' ? body.calibratedVoltage : null,
      estimatedSocPct: typeof body.estimatedSocPct === 'number' ? body.estimatedSocPct : null,
      estimatedBackupHours: typeof body.estimatedBackupHours === 'number' ? body.estimatedBackupHours : null,
    };
    appendTelemetryRecord(record);
    res.status(201).json({ ok: true });
  });

  app.delete('/api/telemetry', (req, res) => {
    const onlySimulated = req.query.onlySimulated === 'true';
    clearTelemetryRecords(onlySimulated);
    res.json({ ok: true, onlySimulated });
  });

  app.get('/api/telemetry/export.csv', (req, res) => {
    const includeSimulated = req.query.includeSimulated === 'true';
    const fromMs = Number.isFinite(Number(req.query.from)) ? Number(req.query.from) : 0;
    const toMs = Number.isFinite(Number(req.query.to)) ? Number(req.query.to) : Date.now();
    const records = queryTelemetryRecords({ fromMs, toMs, includeSimulated, limit: 25000 });

    const header = [
      'timestamp_iso',
      'device_id',
      'temperature_c',
      'temperature_valid',
      'battery_voltage_raw',
      'battery_voltage_calibrated',
      'estimated_soc_pct',
      'estimated_backup_hours',
      'low_battery',
      'sensor_error',
      'peltier',
      'fan',
      'cooldown',
      'cooldown_seconds',
      'mode',
      'wifi_rssi',
      'uptime_ms',
      'is_simulated',
    ].join(',');

    const rows = records.map((r) =>
      [
        new Date(r.receivedAt).toISOString(),
        JSON.stringify(r.device_id),
        r.temperature_c ?? '',
        r.temperature_valid,
        r.battery_voltage ?? '',
        r.calibratedVoltage ?? '',
        r.estimatedSocPct ?? '',
        r.estimatedBackupHours ?? '',
        r.low_battery,
        r.sensor_error,
        r.peltier,
        r.fan,
        r.cooldown,
        r.cooldown_seconds,
        JSON.stringify(r.mode),
        r.wifi_rssi ?? '',
        r.uptime_ms,
        r.isSimulated,
      ].join(',')
    );

    const csv = `${header}\n${rows.join('\n')}`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="savebox-telemetry-${Date.now()}.csv"`);
    res.send(csv);
  });

  app.get('/api/alerts', async (_req, res) => {
    const supabaseConfigured = isSupabaseConfigured();
    const meta = loadAlertsMeta();

    if (supabaseConfigured) {
      try {
        const remote = await fetchSupabaseAlerts();
        if (remote.count >= ALERT_STORAGE_WIPE_THRESHOLD) {
          await clearAllSupabaseAlerts();
          clearAllAlertsLocal();
          const nextMeta = recordAlertWipeMeta();
          res.json({
            alerts: [],
            count: 0,
            threshold: ALERT_STORAGE_WIPE_THRESHOLD,
            wiped: true,
            storageProvider: 'supabase',
            supabaseConfigured: true,
            wipeCount: nextMeta.wipeCount,
            lastWipedAt: nextMeta.lastWipedAt,
          });
          return;
        }
        saveAlerts(remote.alerts);
        res.json({
          alerts: remote.alerts,
          count: remote.count,
          threshold: ALERT_STORAGE_WIPE_THRESHOLD,
          wiped: false,
          storageProvider: 'supabase',
          supabaseConfigured: true,
          wipeCount: meta.wipeCount,
          lastWipedAt: meta.lastWipedAt,
        });
        return;
      } catch (err) {
        console.error('[Alerts] Failed to read from Supabase:', err instanceof Error ? err.message : err);
        const localAlerts = loadAlerts();
        res.json({
          alerts: localAlerts,
          count: localAlerts.length,
          threshold: ALERT_STORAGE_WIPE_THRESHOLD,
          wiped: false,
          storageProvider: 'local',
          supabaseConfigured: true,
          wipeCount: meta.wipeCount,
          lastWipedAt: meta.lastWipedAt,
          syncWarning: 'Could not reach Supabase right now; showing local backup.',
        });
        return;
      }
    }

    const localAlerts = loadAlerts();
    res.json({
      alerts: localAlerts,
      count: localAlerts.length,
      threshold: ALERT_STORAGE_WIPE_THRESHOLD,
      wiped: false,
      storageProvider: 'local',
      supabaseConfigured: false,
      wipeCount: meta.wipeCount,
      lastWipedAt: meta.lastWipedAt,
    });
  });

  app.post('/api/alerts/events', async (req, res) => {
    const validAlert = validateAlertPayload(req.body?.alert);
    if (!validAlert) {
      res.status(400).json({ error: 'Invalid alert event payload.' });
      return;
    }
    const rawDeviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId.trim().slice(0, 80) : '';
    const deviceId = rawDeviceId || loadConfig().deviceId || 'BOX-VACCINATION-01';
    const supabaseConfigured = isSupabaseConfigured();

    if (supabaseConfigured) {
      try {
        const result = await insertSupabaseAlertWithAutoWipe(validAlert, deviceId);
        if (result.wiped) {
          clearAllAlertsLocal();
          const nextMeta = recordAlertWipeMeta();
          res.status(201).json({
            ok: true,
            wiped: true,
            count: 0,
            threshold: ALERT_STORAGE_WIPE_THRESHOLD,
            storageProvider: 'supabase',
            supabaseConfigured: true,
            wipeCount: nextMeta.wipeCount,
            lastWipedAt: nextMeta.lastWipedAt,
          });
          return;
        }
        appendAlertWithAutoWipe(validAlert);
        const meta = loadAlertsMeta();
        res.status(201).json({
          ok: true,
          wiped: false,
          count: result.count,
          threshold: ALERT_STORAGE_WIPE_THRESHOLD,
          storageProvider: 'supabase',
          supabaseConfigured: true,
          wipeCount: meta.wipeCount,
          lastWipedAt: meta.lastWipedAt,
        });
        return;
      } catch (err) {
        console.error('[Alerts] Failed to store alert in Supabase:', err instanceof Error ? err.message : err);
        const localRes = appendAlertWithAutoWipe(validAlert);
        res.status(201).json({
          ok: true,
          wiped: localRes.wiped,
          count: localRes.count,
          threshold: ALERT_STORAGE_WIPE_THRESHOLD,
          storageProvider: 'local',
          supabaseConfigured: true,
          wipeCount: localRes.meta.wipeCount,
          lastWipedAt: localRes.meta.lastWipedAt,
          syncWarning: 'Could not sync alert to Supabase right now; stored locally.',
        });
        return;
      }
    }

    const localRes = appendAlertWithAutoWipe(validAlert);
    res.status(201).json({
      ok: true,
      wiped: localRes.wiped,
      count: localRes.count,
      threshold: ALERT_STORAGE_WIPE_THRESHOLD,
      storageProvider: 'local',
      supabaseConfigured: false,
      wipeCount: localRes.meta.wipeCount,
      lastWipedAt: localRes.meta.lastWipedAt,
    });
  });

  app.patch('/api/alerts/:id/ack', async (req, res) => {
    const id = String(req.params.id ?? '').trim();
    if (!isValidAlertId(id)) {
      res.status(400).json({ error: 'Invalid alert ID.' });
      return;
    }
    const ackAt = Date.now();
    const updatedLocal = loadAlerts().map((a) =>
      a.id === id ? { ...a, acknowledged: true, acknowledgedAt: ackAt } : a
    );
    saveAlerts(updatedLocal);

    if (isSupabaseConfigured()) {
      try {
        await acknowledgeSupabaseAlert(id, ackAt);
      } catch (err) {
        console.error('[Alerts] Supabase acknowledge failed:', err instanceof Error ? err.message : err);
      }
    }
    res.json({ ok: true, id, acknowledgedAt: ackAt });
  });

  app.post('/api/alerts/ack-all', async (_req, res) => {
    const ackAt = Date.now();
    const updatedLocal = loadAlerts().map((a) =>
      a.acknowledged ? a : { ...a, acknowledged: true, acknowledgedAt: ackAt }
    );
    saveAlerts(updatedLocal);

    if (isSupabaseConfigured()) {
      try {
        await acknowledgeAllSupabaseAlerts(ackAt);
      } catch (err) {
        console.error('[Alerts] Supabase acknowledge-all failed:', err instanceof Error ? err.message : err);
      }
    }
    res.json({ ok: true, acknowledgedAt: ackAt });
  });

  app.post('/api/alerts/resolve', async (req, res) => {
    const faultKey = typeof req.body?.faultKey === 'string' ? req.body.faultKey.trim().slice(0, 80) : '';
    if (!faultKey) {
      res.status(400).json({ error: 'faultKey is required.' });
      return;
    }
    const updatedLocal = loadAlerts().map((a) =>
      a.faultKey === faultKey && !a.resolved ? { ...a, resolved: true } : a
    );
    saveAlerts(updatedLocal);

    if (isSupabaseConfigured()) {
      try {
        await resolveSupabaseFault(faultKey);
      } catch (err) {
        console.error('[Alerts] Supabase resolve-fault failed:', err instanceof Error ? err.message : err);
      }
    }
    res.json({ ok: true, faultKey });
  });

  app.delete('/api/alerts/acknowledged', async (_req, res) => {
    const remainingLocal = loadAlerts().filter((a) => !a.acknowledged);
    const savedLocal = saveAlerts(remainingLocal);
    let count = savedLocal.count;
    let storageProvider: 'supabase' | 'local' = 'local';

    if (isSupabaseConfigured()) {
      try {
        count = await deleteAcknowledgedSupabaseAlerts();
        storageProvider = 'supabase';
      } catch (err) {
        console.error('[Alerts] Supabase delete-acknowledged failed:', err instanceof Error ? err.message : err);
      }
    }
    res.json({
      ok: true,
      count,
      threshold: ALERT_STORAGE_WIPE_THRESHOLD,
      storageProvider,
      supabaseConfigured: isSupabaseConfigured(),
    });
  });

  app.delete('/api/alerts/all', async (_req, res) => {
    clearAllAlertsLocal();
    const meta = recordAlertWipeMeta();
    let storageProvider: 'supabase' | 'local' = 'local';

    if (isSupabaseConfigured()) {
      try {
        await clearAllSupabaseAlerts();
        storageProvider = 'supabase';
      } catch (err) {
        console.error('[Alerts] Supabase clear-all failed:', err instanceof Error ? err.message : err);
      }
    }
    res.json({
      ok: true,
      wiped: true,
      count: 0,
      threshold: ALERT_STORAGE_WIPE_THRESHOLD,
      storageProvider,
      supabaseConfigured: isSupabaseConfigured(),
      wipeCount: meta.wipeCount,
      lastWipedAt: meta.lastWipedAt,
    });
  });

  app.put('/api/alerts', async (req, res) => {
    const rawAlerts = req.body?.alerts;
    if (!Array.isArray(rawAlerts)) {
      res.status(400).json({ error: 'alerts array required' });
      return;
    }
    const validAlerts = rawAlerts
      .map((item) => validateAlertPayload(item))
      .filter((item): item is SaveBoxAlert => item !== null);
    const supabaseConfigured = isSupabaseConfigured();

    if (supabaseConfigured) {
      try {
        const result = await syncAllSupabaseAlertsWithAutoWipe(validAlerts, loadConfig().deviceId);
        if (result.wiped) {
          clearAllAlertsLocal();
          const nextMeta = recordAlertWipeMeta();
          res.json({
            ok: true,
            wiped: true,
            count: 0,
            threshold: ALERT_STORAGE_WIPE_THRESHOLD,
            storageProvider: 'supabase',
            supabaseConfigured: true,
            wipeCount: nextMeta.wipeCount,
            lastWipedAt: nextMeta.lastWipedAt,
          });
          return;
        }
        saveAlerts(validAlerts);
        const meta = loadAlertsMeta();
        res.json({
          ok: true,
          wiped: false,
          count: result.count,
          threshold: ALERT_STORAGE_WIPE_THRESHOLD,
          storageProvider: 'supabase',
          supabaseConfigured: true,
          wipeCount: meta.wipeCount,
          lastWipedAt: meta.lastWipedAt,
        });
        return;
      } catch (err) {
        console.error('[Alerts] Supabase bulk sync failed:', err instanceof Error ? err.message : err);
      }
    }

    const localRes = saveAlerts(validAlerts);
    res.json({
      ok: true,
      wiped: localRes.wiped,
      count: localRes.count,
      threshold: ALERT_STORAGE_WIPE_THRESHOLD,
      storageProvider: 'local',
      supabaseConfigured,
      wipeCount: localRes.meta.wipeCount,
      lastWipedAt: localRes.meta.lastWipedAt,
    });
  });

  app.post('/api/esp32/probe', async (req, res) => {
    const ip = String(req.body?.ip ?? '').trim();
    if (!isAllowedEsp32Host(ip)) {
      res.status(400).json({ reachable: false, error: 'Invalid ESP32 IP or hostname.' });
      return;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const started = Date.now();
    try {
      const response = await fetch(`http://${ip}/`, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const latencyMs = Date.now() - started;
      res.json({
        reachable: true,
        status: response.status,
        latencyMs,
      });
    } catch (err) {
      clearTimeout(timeout);
      res.json({
        reachable: false,
        error: err instanceof Error ? err.message : 'Unable to reach ESP32 HTTP endpoint from server host.',
      });
    }
  });

  app.get('/api/android/export.zip', (_req, res) => {
    const androidDir = path.resolve(process.cwd(), 'android');
    if (!fs.existsSync(androidDir)) {
      res.status(404).json({ error: 'Android source directory not found.' });
      return;
    }
    const entries = collectDirectoryZipEntries(androidDir, 'savebox-android/android');
    const workflowPath = path.resolve(process.cwd(), '.github/workflows/build-android-apk.yml');
    if (fs.existsSync(workflowPath)) {
      entries.push({
        archivePath: 'savebox-android/.github/workflows/build-android-apk.yml',
        data: fs.readFileSync(workflowPath),
        mtime: fs.statSync(workflowPath).mtime,
      });
    }
    const zipBuffer = buildZipBuffer(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="savebox-smart-automated-vaccination-enclosure-android.zip"'
    );
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
  });

  // Vite integration in development, static dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);

  // Local WebSocket Relay for ESP32 LAN bridge (solves HTTPS/Mixed Content when hosted on LAN gateway)
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const urlStr = request.url || '';
    if (!urlStr.startsWith('/ws/esp32-relay')) {
      return;
    }
    wss.handleUpgrade(request, socket, head, (clientWs) => {
      wss.emit('connection', clientWs, request);
    });
  });

  wss.on('connection', (clientWs, request) => {
    const reqUrl = new URL(request.url || '/ws/esp32-relay', `http://localhost:${PORT}`);
    const targetIp = String(reqUrl.searchParams.get('ip') || '').trim();
    const targetPort = validatePort(reqUrl.searchParams.get('port') || '81');

    if (!isAllowedEsp32Host(targetIp) || targetPort === null) {
      clientWs.close(1008, 'Invalid ESP32 IP or port parameter');
      return;
    }

    const espUrl = `ws://${targetIp}:${targetPort}/`;
    const espWs = new WebSocket(espUrl, { handshakeTimeout: 5000 });

    espWs.on('open', () => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ __relay_event: 'ESP32_CONNECTED', target: espUrl }));
      }
    });

    espWs.on('message', (data) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        const text =
          typeof data === 'string'
            ? data
            : Buffer.isBuffer(data)
            ? data.toString('utf8')
            : Array.isArray(data)
            ? Buffer.concat(data).toString('utf8')
            : Buffer.from(data).toString('utf8');
        clientWs.send(text);
      }
    });

    espWs.on('error', (err) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            __relay_event: 'ESP32_ERROR',
            message: err.message || 'ESP32 WebSocket relay error',
          })
        );
        clientWs.close(1011, 'ESP32 upstream error');
      }
    });

    espWs.on('close', (code, reason) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close(1000, reason.toString() || `ESP32 closed (${code})`);
      }
    });

    clientWs.on('message', (data) => {
      if (espWs.readyState === WebSocket.OPEN) {
        espWs.send(data.toString());
      }
    });

    clientWs.on('close', () => {
      if (espWs.readyState === WebSocket.OPEN || espWs.readyState === WebSocket.CONNECTING) {
        espWs.terminate();
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SAVE BOX server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SAVE BOX server:', err);
  process.exit(1);
});

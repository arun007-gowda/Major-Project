import type { SaveBoxAlert } from '../src/shared/telemetry.ts';

export const ALERT_STORAGE_WIPE_THRESHOLD = 100;

interface SupabaseConfig {
  url: string;
  serviceRoleKey: string;
  table: string;
}

interface SupabaseAlertRow {
  id: string;
  device_id?: string | null;
  fault_key: string;
  severity: SaveBoxAlert['severity'];
  title: string;
  message: string;
  event_timestamp: number;
  acknowledged: boolean;
  acknowledged_at: number | null;
  is_simulated: boolean;
  resolved: boolean;
}

function getSupabaseConfig(): SupabaseConfig | null {
  const rawUrl = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  const rawTable = (process.env.SUPABASE_ALERTS_TABLE ?? 'savebox_alerts').trim();

  if (!rawUrl || !serviceRoleKey) {
    return null;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    console.error('[Supabase] Invalid SUPABASE_URL format.');
    return null;
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    console.error('[Supabase] SUPABASE_URL must use https:// or http://.');
    return null;
  }

  if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(rawTable)) {
    console.error('[Supabase] Invalid SUPABASE_ALERTS_TABLE identifier.');
    return null;
  }

  return {
    url: `${parsedUrl.origin}${parsedUrl.pathname.replace(/\/+$/, '')}`,
    serviceRoleKey,
    table: rawTable,
  };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

function buildHeaders(cfg: SupabaseConfig, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: cfg.serviceRoleKey,
    'Content-Type': 'application/json',
    ...extra,
  };
  // Legacy service_role JWT keys use Authorization: Bearer; newer sb_secret_ keys use apikey only.
  if (!cfg.serviceRoleKey.startsWith('sb_')) {
    headers.Authorization = `Bearer ${cfg.serviceRoleKey}`;
  }
  return headers;
}

async function supabaseFetch(
  cfg: SupabaseConfig,
  queryPath: string,
  init: RequestInit & { extraHeaders?: Record<string, string> }
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const endpoint = `${cfg.url}/rest/v1/${encodeURIComponent(cfg.table)}${queryPath}`;
    return await fetch(endpoint, {
      ...init,
      headers: buildHeaders(cfg, init.extraHeaders),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

function mapRowToAlert(row: SupabaseAlertRow): SaveBoxAlert {
  return {
    id: String(row.id),
    faultKey: String(row.fault_key),
    severity:
      row.severity === 'CRITICAL' || row.severity === 'WARNING' || row.severity === 'INFO'
        ? row.severity
        : 'INFO',
    title: String(row.title),
    message: String(row.message),
    timestamp: Number(row.event_timestamp) || Date.now(),
    acknowledged: Boolean(row.acknowledged),
    acknowledgedAt: row.acknowledged_at !== null && row.acknowledged_at !== undefined ? Number(row.acknowledged_at) : null,
    isSimulated: Boolean(row.is_simulated),
    resolved: Boolean(row.resolved),
  };
}

function mapAlertToRow(alert: SaveBoxAlert, deviceId: string): SupabaseAlertRow {
  return {
    id: alert.id,
    device_id: deviceId,
    fault_key: alert.faultKey,
    severity: alert.severity,
    title: alert.title,
    message: alert.message,
    event_timestamp: alert.timestamp,
    acknowledged: alert.acknowledged,
    acknowledged_at: alert.acknowledgedAt,
    is_simulated: alert.isSimulated,
    resolved: alert.resolved,
  };
}

export async function countSupabaseAlerts(): Promise<number> {
  const cfg = getSupabaseConfig();
  if (!cfg) return 0;

  const res = await supabaseFetch(cfg, '?select=id', {
    method: 'HEAD',
    extraHeaders: { Prefer: 'count=exact' },
  });

  if (!res.ok) {
    throw new Error(`Supabase count request failed (HTTP ${res.status}).`);
  }

  const rangeHeader = res.headers.get('content-range') ?? '';
  const match = rangeHeader.match(/\/(\d+)$/);
  return match ? Number(match[1]) : 0;
}

export async function fetchSupabaseAlerts(): Promise<{ alerts: SaveBoxAlert[]; count: number }> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error('Supabase is not configured.');
  }

  const res = await supabaseFetch(
    cfg,
    `?select=*&order=event_timestamp.desc&limit=${ALERT_STORAGE_WIPE_THRESHOLD}`,
    {
      method: 'GET',
      extraHeaders: { Prefer: 'count=exact' },
    }
  );

  if (!res.ok) {
    throw new Error(`Supabase read request failed (HTTP ${res.status}).`);
  }

  const rows = (await res.json()) as SupabaseAlertRow[];
  const rangeHeader = res.headers.get('content-range') ?? '';
  const match = rangeHeader.match(/\/(\d+)$/);
  const totalCount = match ? Number(match[1]) : rows.length;

  return {
    alerts: Array.isArray(rows) ? rows.map(mapRowToAlert) : [],
    count: totalCount,
  };
}

export async function clearAllSupabaseAlerts(): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg) return;

  const res = await supabaseFetch(cfg, '?id=not.is.null', {
    method: 'DELETE',
    extraHeaders: { Prefer: 'return=minimal' },
  });

  if (!res.ok) {
    throw new Error(`Supabase delete-all request failed (HTTP ${res.status}).`);
  }
}

export async function insertSupabaseAlertWithAutoWipe(
  alert: SaveBoxAlert,
  deviceId: string
): Promise<{ wiped: boolean; count: number }> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error('Supabase is not configured.');
  }

  const insertRes = await supabaseFetch(cfg, '?on_conflict=id', {
    method: 'POST',
    extraHeaders: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(mapAlertToRow(alert, deviceId)),
  });

  if (!insertRes.ok) {
    throw new Error(`Supabase insert request failed (HTTP ${insertRes.status}).`);
  }

  const count = await countSupabaseAlerts();
  if (count >= ALERT_STORAGE_WIPE_THRESHOLD) {
    await clearAllSupabaseAlerts();
    return { wiped: true, count: 0 };
  }

  return { wiped: false, count };
}

export async function acknowledgeSupabaseAlert(id: string, acknowledgedAt: number): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg) return;

  const res = await supabaseFetch(cfg, `?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    extraHeaders: { Prefer: 'return=minimal' },
    body: JSON.stringify({ acknowledged: true, acknowledged_at: acknowledgedAt }),
  });

  if (!res.ok) {
    throw new Error(`Supabase acknowledge request failed (HTTP ${res.status}).`);
  }
}

export async function acknowledgeAllSupabaseAlerts(acknowledgedAt: number): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg) return;

  const res = await supabaseFetch(cfg, '?acknowledged=eq.false', {
    method: 'PATCH',
    extraHeaders: { Prefer: 'return=minimal' },
    body: JSON.stringify({ acknowledged: true, acknowledged_at: acknowledgedAt }),
  });

  if (!res.ok) {
    throw new Error(`Supabase acknowledge-all request failed (HTTP ${res.status}).`);
  }
}

export async function resolveSupabaseFault(faultKey: string): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg) return;

  const res = await supabaseFetch(
    cfg,
    `?fault_key=eq.${encodeURIComponent(faultKey)}&resolved=eq.false`,
    {
      method: 'PATCH',
      extraHeaders: { Prefer: 'return=minimal' },
      body: JSON.stringify({ resolved: true }),
    }
  );

  if (!res.ok) {
    throw new Error(`Supabase resolve-fault request failed (HTTP ${res.status}).`);
  }
}

export async function deleteAcknowledgedSupabaseAlerts(): Promise<number> {
  const cfg = getSupabaseConfig();
  if (!cfg) return 0;

  const res = await supabaseFetch(cfg, '?acknowledged=eq.true', {
    method: 'DELETE',
    extraHeaders: { Prefer: 'return=minimal' },
  });

  if (!res.ok) {
    throw new Error(`Supabase delete-acknowledged request failed (HTTP ${res.status}).`);
  }

  return await countSupabaseAlerts();
}

export async function syncAllSupabaseAlertsWithAutoWipe(
  alerts: SaveBoxAlert[],
  deviceId: string
): Promise<{ wiped: boolean; count: number }> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error('Supabase is not configured.');
  }

  if (alerts.length >= ALERT_STORAGE_WIPE_THRESHOLD) {
    await clearAllSupabaseAlerts();
    return { wiped: true, count: 0 };
  }

  if (alerts.length > 0) {
    const res = await supabaseFetch(cfg, '?on_conflict=id', {
      method: 'POST',
      extraHeaders: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(alerts.map((a) => mapAlertToRow(a, deviceId))),
    });
    if (!res.ok) {
      throw new Error(`Supabase upsert request failed (HTTP ${res.status}).`);
    }
  }

  const count = await countSupabaseAlerts();
  if (count >= ALERT_STORAGE_WIPE_THRESHOLD) {
    await clearAllSupabaseAlerts();
    return { wiped: true, count: 0 };
  }

  return { wiped: false, count };
}

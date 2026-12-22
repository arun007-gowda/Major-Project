import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  analyzeBattery,
  analyzeTemperature,
  DEFAULT_CONFIG,
  deriveOperatingMode,
  parseTelemetryPayload,
  type BatteryAnalysis,
  type ConnectionState,
  type CoolingCycleRecord,
  type FanCycleRecord,
  type OperatingMode,
  type SaveBoxAlert,
  type SaveBoxConfig,
  type TelemetryRecord,
  type TemperatureAnalysis,
} from '../shared/telemetry';

const CONFIG_STORAGE_KEY = 'savebox_config_v1';
const ALERTS_STORAGE_KEY = 'savebox_alerts_v1';
const DEFAULT_ALERT_WIPE_THRESHOLD = 100;

export type SimulationScenario =
  | 'NORMAL_COOLING'
  | 'HIGH_TEMP_ALARM'
  | 'LOW_BATTERY_FAULT'
  | 'SENSOR_ERROR'
  | 'FAN_COOLDOWN'
  | 'WEAK_WIFI'
  | 'STALE_FREEZE'
  | 'MALFORMED_JSON'
  | 'DEVICE_RESTART';

export interface TelemetryStats {
  packetsReceived: number;
  malformedPackets: number;
  reconnectAttempts: number;
  lastProtocolError: string | null;
  lastRawFrame: string | null;
  lastPacketAt: number | null;
  lastConnectedAt: number | null;
}

export interface AlertStorageInfo {
  count: number;
  threshold: number;
  storageProvider: 'supabase' | 'local';
  supabaseConfigured: boolean;
  wipeCount: number;
  lastWipedAt: number | null;
  syncWarning: string | null;
}

export interface UseSaveBoxTelemetryReturn {
  config: SaveBoxConfig;
  updateConfig: (next: SaveBoxConfig) => Promise<void>;
  connectionState: ConnectionState;
  operatingMode: OperatingMode;
  latest: TelemetryRecord | null;
  records: TelemetryRecord[];
  alerts: SaveBoxAlert[];
  alertStorage: AlertStorageInfo;
  coolingCycles: CoolingCycleRecord[];
  fanCycles: FanCycleRecord[];
  batteryAnalysis: BatteryAnalysis;
  temperatureAnalysis: TemperatureAnalysis;
  stats: TelemetryStats;
  manualReconnect: () => void;
  disconnect: () => void;
  acknowledgeAlert: (id: string) => void;
  acknowledgeAllAlerts: () => void;
  clearAcknowledgedAlerts: () => void;
  clearAllAlerts: () => Promise<void>;
  probeEsp32Http: () => Promise<{ reachable: boolean; status?: number; latencyMs?: number; error?: string }>;
  clearHistory: (onlySimulated: boolean) => Promise<void>;
  // Isolated Development & Testing Simulator controls
  simulationActive: boolean;
  simulationScenario: SimulationScenario;
  toggleSimulation: (active: boolean) => void;
  setSimulationScenario: (scenario: SimulationScenario) => void;
  triggerMalformedPacketTest: () => void;
  triggerRestartTest: () => void;
}

function loadLocalConfig(): SaveBoxConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<SaveBoxConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      battery: {
        ...DEFAULT_CONFIG.battery,
        ...(parsed.battery ?? {}),
      },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function loadLocalAlerts(): SaveBoxAlert[] {
  try {
    const raw = localStorage.getItem(ALERTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useSaveBoxTelemetry(): UseSaveBoxTelemetryReturn {
  const [config, setConfig] = useState<SaveBoxConfig>(() => loadLocalConfig());
  const [connectionState, setConnectionState] = useState<ConnectionState>('DISCONNECTED');
  const [records, setRecords] = useState<TelemetryRecord[]>([]);
  const [latest, setLatest] = useState<TelemetryRecord | null>(null);
  const [alerts, setAlerts] = useState<SaveBoxAlert[]>(() => loadLocalAlerts());
  const [alertStorage, setAlertStorage] = useState<AlertStorageInfo>(() => ({
    count: loadLocalAlerts().length,
    threshold: DEFAULT_ALERT_WIPE_THRESHOLD,
    storageProvider: 'local',
    supabaseConfigured: false,
    wipeCount: 0,
    lastWipedAt: null,
    syncWarning: null,
  }));
  const [coolingCycles, setCoolingCycles] = useState<CoolingCycleRecord[]>([]);
  const [fanCycles, setFanCycles] = useState<FanCycleRecord[]>([]);
  const [stats, setStats] = useState<TelemetryStats>({
    packetsReceived: 0,
    malformedPackets: 0,
    reconnectAttempts: 0,
    lastProtocolError: null,
    lastRawFrame: null,
    lastPacketAt: null,
    lastConnectedAt: null,
  });

  // Development/testing simulator state (OFF by default)
  const [simulationActive, setSimulationActive] = useState<boolean>(false);
  const [simulationScenario, setSimulationScenario] = useState<SimulationScenario>('NORMAL_COOLING');

  const configRef = useRef(config);
  configRef.current = config;
  const simulationActiveRef = useRef(simulationActive);
  simulationActiveRef.current = simulationActive;

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const connectTimeoutRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const manualDisconnectRef = useRef<boolean>(false);
  const prevRecordRef = useRef<TelemetryRecord | null>(null);
  const activeFaultsRef = useRef<Set<string>>(new Set());
  const simStateRef = useRef({
    tempC: 16.4,
    voltage: 7.95,
    uptimeMs: 42000,
    peltier: true,
    fan: true,
    cooldown: false,
    cooldownSec: 0,
  });

  const emitAlert = useCallback(
    (
      faultKey: string,
      severity: SaveBoxAlert['severity'],
      title: string,
      message: string,
      isSimulated: boolean,
      oneShotEvent = false
    ) => {
      if (!oneShotEvent && activeFaultsRef.current.has(faultKey)) {
        return; // Deduplicate ongoing faults
      }
      if (!oneShotEvent) {
        activeFaultsRef.current.add(faultKey);
      }

      const newAlert: SaveBoxAlert = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        faultKey,
        severity,
        title,
        message,
        timestamp: Date.now(),
        acknowledged: false,
        acknowledgedAt: null,
        isSimulated,
        resolved: false,
      };

      setAlerts((prev) => {
        const next = [newAlert, ...prev];
        if (next.length >= DEFAULT_ALERT_WIPE_THRESHOLD) {
          try {
            localStorage.removeItem(ALERTS_STORAGE_KEY);
          } catch {
            // ignore storage errors
          }
          setAlertStorage((info) => ({
            ...info,
            count: 0,
            wipeCount: info.wipeCount + 1,
            lastWipedAt: Date.now(),
          }));
          return [];
        }
        try {
          localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        setAlertStorage((info) => ({ ...info, count: next.length }));
        return next;
      });

      fetch('/api/alerts/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alert: newAlert, deviceId: configRef.current.deviceId }),
      })
        .then(async (res) => {
          if (!res.ok) return;
          const data = (await res.json()) as {
            wiped?: boolean;
            count?: number;
            threshold?: number;
            storageProvider?: 'supabase' | 'local';
            supabaseConfigured?: boolean;
            wipeCount?: number;
            lastWipedAt?: number | null;
            syncWarning?: string;
          };
          setAlertStorage((prev) => ({
            count: typeof data.count === 'number' ? data.count : prev.count,
            threshold: typeof data.threshold === 'number' ? data.threshold : prev.threshold,
            storageProvider: data.storageProvider ?? prev.storageProvider,
            supabaseConfigured:
              typeof data.supabaseConfigured === 'boolean'
                ? data.supabaseConfigured
                : prev.supabaseConfigured,
            wipeCount: typeof data.wipeCount === 'number' ? data.wipeCount : prev.wipeCount,
            lastWipedAt: data.lastWipedAt ?? prev.lastWipedAt,
            syncWarning: data.syncWarning ?? null,
          }));
          if (data.wiped) {
            setAlerts([]);
            try {
              localStorage.removeItem(ALERTS_STORAGE_KEY);
            } catch {
              // ignore storage errors
            }
          }
        })
        .catch(() => {
          // Offline tolerance: local state & 100-record local wipe remain active
        });

      if (
        configRef.current.notificationsEnabled &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        severity !== 'INFO'
      ) {
        try {
          new Notification(`SAVE BOX ${severity}: ${title}`, { body: message });
        } catch {
          // ignore browser notification failures
        }
      }
    },
    []
  );

  const resolveFault = useCallback((faultKey: string) => {
    if (activeFaultsRef.current.has(faultKey)) {
      activeFaultsRef.current.delete(faultKey);
      setAlerts((prev) => {
        const next = prev.map((a) =>
          a.faultKey === faultKey && !a.resolved ? { ...a, resolved: true } : a
        );
        try {
          localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      fetch('/api/alerts/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ faultKey }),
      }).catch(() => {});
    }
  }, []);

  const processIncomingPacket = useCallback(
    (rawText: string, isSimulated: boolean) => {
      // Ignore internal relay control events
      if (rawText.includes('__relay_event')) {
        try {
          const evt = JSON.parse(rawText) as { __relay_event?: string; message?: string };
          if (evt.__relay_event === 'ESP32_ERROR') {
            setStats((s) => ({
              ...s,
              lastProtocolError: evt.message ?? 'Relay upstream error',
            }));
            setConnectionState('ERROR');
          } else if (evt.__relay_event === 'ESP32_CONNECTED') {
            setConnectionState('CONNECTED');
          }
        } catch {
          // ignore
        }
        return;
      }

      const framePreview = rawText.replace(/\0/g, '').trim().slice(0, 240);
      const parsed = parseTelemetryPayload(rawText, configRef.current.deviceId);
      if (!parsed.ok || !parsed.packet) {
        setStats((s) => ({
          ...s,
          malformedPackets: s.malformedPackets + 1,
          lastProtocolError: parsed.error ?? 'Malformed JSON packet.',
          lastRawFrame: framePreview || '(empty frame)',
        }));
        return;
      }

      const now = Date.now();
      const cfg = configRef.current;
      const packet = parsed.packet;
      const provisionalRecord: TelemetryRecord = {
        ...packet,
        id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
        receivedAt: now,
        isSimulated,
        calibratedVoltage: null,
        estimatedSocPct: null,
        estimatedBackupHours: null,
      };

      const bat = analyzeBattery(provisionalRecord, cfg.battery);
      const record: TelemetryRecord = {
        ...provisionalRecord,
        calibratedVoltage: bat.calibratedVoltage,
        estimatedSocPct: bat.estimatedSocPct,
        estimatedBackupHours: bat.estimatedRuntimeHours,
      };

      const prev = prevRecordRef.current;
      prevRecordRef.current = record;

      // Detect ESP32 restart
      if (prev && record.uptime_ms < prev.uptime_ms) {
        emitAlert(
          'ESP32_RESTARTED',
          'INFO',
          'ESP32 Device Restarted',
          `Uptime counter reset from ${Math.round(prev.uptime_ms / 1000)}s to ${Math.round(record.uptime_ms / 1000)}s.`,
          isSimulated,
          true
        );
      }

      // Peltier cycle tracking
      if (!prev && record.peltier) {
        setCoolingCycles((cycles) => [
          {
            id: `cool-${now}`,
            startedAt: now,
            endedAt: null,
            durationSec: 0,
            tempBeforeC: record.temperature_valid ? record.temperature_c : null,
            tempAfterC: record.temperature_valid ? record.temperature_c : null,
            responseTimeSec: null,
            isSimulated,
          },
          ...cycles,
        ]);
      } else if (prev && !prev.peltier && record.peltier) {
        emitAlert(
          'COOLING_STARTED',
          'INFO',
          'Peltier Cooling Started',
          `Active cooling engaged${record.temperature_c !== null ? ` at ${record.temperature_c.toFixed(1)}°C` : ''}.`,
          isSimulated,
          true
        );
        setCoolingCycles((cycles) => [
          {
            id: `cool-${now}`,
            startedAt: now,
            endedAt: null,
            durationSec: 0,
            tempBeforeC: record.temperature_valid ? record.temperature_c : null,
            tempAfterC: record.temperature_valid ? record.temperature_c : null,
            responseTimeSec: null,
            isSimulated,
          },
          ...cycles,
        ]);
      } else if (prev && prev.peltier && !record.peltier) {
        emitAlert(
          'COOLING_STOPPED',
          'INFO',
          'Peltier Cooling Stopped',
          `Peltier deactivated${record.temperature_c !== null ? ` at ${record.temperature_c.toFixed(1)}°C` : ''}.`,
          isSimulated,
          true
        );
        setCoolingCycles((cycles) =>
          cycles.map((c, idx) =>
            idx === 0 && c.endedAt === null
              ? {
                  ...c,
                  endedAt: now,
                  durationSec: Math.max(1, Math.round((now - c.startedAt) / 1000)),
                  tempAfterC: record.temperature_valid ? record.temperature_c : c.tempAfterC,
                }
              : c
          )
        );
      } else if (record.peltier) {
        setCoolingCycles((cycles) =>
          cycles.map((c, idx) => {
            if (idx !== 0 || c.endedAt !== null) return c;
            const inRange =
              record.temperature_valid &&
              record.temperature_c !== null &&
              record.temperature_c <= cfg.tempMaxC;
            return {
              ...c,
              durationSec: Math.max(0, Math.round((now - c.startedAt) / 1000)),
              tempAfterC: record.temperature_valid ? record.temperature_c : c.tempAfterC,
              responseTimeSec:
                c.responseTimeSec === null && inRange
                  ? Math.max(1, Math.round((now - c.startedAt) / 1000))
                  : c.responseTimeSec,
            };
          })
        );
      }

      // Fan & cooldown cycle tracking
      if ((!prev && record.fan) || (prev && !prev.fan && record.fan)) {
        setFanCycles((cycles) => [
          {
            id: `fan-${now}`,
            startedAt: now,
            endedAt: null,
            durationSec: 0,
            cooldownTriggered: record.cooldown,
            maxCooldownSec: record.cooldown_seconds,
            isSimulated,
          },
          ...cycles,
        ]);
      } else if (prev && prev.fan && !record.fan) {
        setFanCycles((cycles) =>
          cycles.map((c, idx) =>
            idx === 0 && c.endedAt === null
              ? {
                  ...c,
                  endedAt: now,
                  durationSec: Math.max(1, Math.round((now - c.startedAt) / 1000)),
                }
              : c
          )
        );
      } else if (record.fan) {
        setFanCycles((cycles) =>
          cycles.map((c, idx) =>
            idx === 0 && c.endedAt === null
              ? {
                  ...c,
                  durationSec: Math.max(0, Math.round((now - c.startedAt) / 1000)),
                  cooldownTriggered: c.cooldownTriggered || record.cooldown,
                  maxCooldownSec: Math.max(c.maxCooldownSec, record.cooldown_seconds),
                }
              : c
          )
        );
      }

      if (prev && !prev.cooldown && record.cooldown) {
        emitAlert(
          'COOLDOWN_STARTED',
          'INFO',
          'Fan Cooldown Started',
          `Post-cooling fan purge active (${record.cooldown_seconds}s remaining).`,
          isSimulated,
          true
        );
      } else if (prev && prev.cooldown && !record.cooldown) {
        emitAlert(
          'COOLDOWN_COMPLETED',
          'INFO',
          'Fan Cooldown Completed',
          'Cooling fan cooldown cycle finished.',
          isSimulated,
          true
        );
      }

      // Fault Evaluation
      resolveFault('DEVICE_OFFLINE');

      if (record.low_battery || (bat.calibratedVoltage !== null && bat.calibratedVoltage <= cfg.battery.lowVoltageThreshold)) {
        emitAlert(
          'LOW_BATTERY',
          'CRITICAL',
          'Low Battery Voltage',
          `Pack voltage ${bat.calibratedVoltage?.toFixed(2) ?? record.battery_voltage?.toFixed(2) ?? '--'}V reached low-voltage threshold (${cfg.battery.lowVoltageThreshold.toFixed(2)}V).`,
          isSimulated
        );
      } else {
        resolveFault('LOW_BATTERY');
      }

      if (record.sensor_error || !record.temperature_valid || record.temperature_c === null) {
        emitAlert(
          'SENSOR_ERROR',
          'CRITICAL',
          'Temperature Sensor Failure',
          'ESP32 reported DS18B20 sensor error or invalid temperature reading.',
          isSimulated
        );
        resolveFault('HIGH_TEMP');
        resolveFault('TEMP_APPROACHING');
      } else {
        resolveFault('SENSOR_ERROR');
        if (record.temperature_c > cfg.tempMaxC) {
          emitAlert(
            'HIGH_TEMP',
            'CRITICAL',
            'High Temperature Threshold Exceeded',
            `Enclosure temperature ${record.temperature_c.toFixed(1)}°C is above max target ${cfg.tempMaxC.toFixed(1)}°C.`,
            isSimulated
          );
          resolveFault('TEMP_APPROACHING');
        } else {
          resolveFault('HIGH_TEMP');
          if (cfg.tempMaxC - record.temperature_c <= cfg.tempApproachMarginC) {
            emitAlert(
              'TEMP_APPROACHING',
              'WARNING',
              'Temperature Approaching Upper Limit',
              `Enclosure temperature ${record.temperature_c.toFixed(1)}°C is within ${cfg.tempApproachMarginC.toFixed(1)}°C of ${cfg.tempMaxC.toFixed(1)}°C.`,
              isSimulated
            );
          } else {
            resolveFault('TEMP_APPROACHING');
          }
        }

        if (record.temperature_c < cfg.tempMinC && record.peltier) {
          emitAlert(
            'UNEXPECTED_COOLING',
            'WARNING',
            'Unexpected Cooling Below Minimum',
            `Peltier remains active at ${record.temperature_c.toFixed(1)}°C below minimum threshold ${cfg.tempMinC.toFixed(1)}°C.`,
            isSimulated
          );
        } else {
          resolveFault('UNEXPECTED_COOLING');
        }
      }

      if (record.wifi_rssi !== null && record.wifi_rssi < -80) {
        emitAlert(
          'WEAK_WIFI',
          'WARNING',
          'Weak Wi-Fi Signal',
          `ESP32 Wi-Fi RSSI dropped to ${record.wifi_rssi} dBm.`,
          isSimulated
        );
      } else {
        resolveFault('WEAK_WIFI');
      }

      if (bat.estimatedRuntimeHours !== null && bat.estimatedRuntimeHours < 0.75) {
        emitAlert(
          'LOW_BACKUP_ESTIMATE',
          'WARNING',
          'Low Estimated Backup Time',
          `Estimated runtime dropped to ${bat.estimatedRuntimeHours.toFixed(2)} hours under current load.`,
          isSimulated
        );
      } else {
        resolveFault('LOW_BACKUP_ESTIMATE');
      }

      setLatest(record);
      setRecords((prevList) => {
        const nextList = [...prevList, record];
        return nextList.length > 3600 ? nextList.slice(nextList.length - 3600) : nextList;
      });
      setStats((s) => ({
        ...s,
        packetsReceived: s.packetsReceived + 1,
        lastPacketAt: now,
        lastProtocolError: null,
        lastRawFrame: framePreview,
      }));
      setConnectionState('CONNECTED');

      // Persist to local Express backend
      fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
      }).catch(() => {
        // Offline tolerance: keep in-memory state if backend temporarily unavailable
      });
    },
    [emitAlert, resolveFault]
  );

  // Initial hydration from local backend
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [cfgRes, histRes, alertRes] = await Promise.all([
          fetch('/api/config'),
          fetch('/api/telemetry?range=24h&includeSimulated=false'),
          fetch('/api/alerts'),
        ]);
        if (!active) return;
        if (cfgRes.ok) {
          const serverCfg = (await cfgRes.json()) as SaveBoxConfig;
          const localCfg = configRef.current;
          const hasCustomLocalIp =
            localCfg.esp32Ip !== DEFAULT_CONFIG.esp32Ip &&
            serverCfg.esp32Ip === DEFAULT_CONFIG.esp32Ip;

          if (hasCustomLocalIp) {
            // Preserve user's saved local IP and push it to server storage
            fetch('/api/config', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(localCfg),
            }).catch(() => {});
          } else {
            const endpointChanged =
              serverCfg.esp32Ip !== localCfg.esp32Ip ||
              serverCfg.wsPort !== localCfg.wsPort ||
              serverCfg.transportMode !== localCfg.transportMode;

            configRef.current = serverCfg;
            setConfig(serverCfg);
            localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(serverCfg));

            if (endpointChanged && !simulationActiveRef.current && !manualDisconnectRef.current) {
              reconnectAttemptRef.current = 0;
              connectWebSocket();
            }
          }
        }
        if (histRes.ok) {
          const hist = (await histRes.json()) as { records: TelemetryRecord[] };
          if (Array.isArray(hist.records) && hist.records.length > 0) {
            setRecords(hist.records);
            setLatest(hist.records[hist.records.length - 1]);
          }
        }
        if (alertRes.ok) {
          const al = (await alertRes.json()) as {
            alerts: SaveBoxAlert[];
            count?: number;
            threshold?: number;
            wiped?: boolean;
            storageProvider?: 'supabase' | 'local';
            supabaseConfigured?: boolean;
            wipeCount?: number;
            lastWipedAt?: number | null;
            syncWarning?: string;
          };
          const serverAlerts = Array.isArray(al.alerts) ? al.alerts : [];
          if (al.wiped || al.storageProvider === 'supabase' || serverAlerts.length > 0) {
            setAlerts(serverAlerts);
            try {
              if (serverAlerts.length === 0) {
                localStorage.removeItem(ALERTS_STORAGE_KEY);
              } else {
                localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(serverAlerts));
              }
            } catch {
              // ignore storage errors
            }
          }
          setAlertStorage({
            count: typeof al.count === 'number' ? al.count : serverAlerts.length,
            threshold: typeof al.threshold === 'number' ? al.threshold : DEFAULT_ALERT_WIPE_THRESHOLD,
            storageProvider: al.storageProvider ?? 'local',
            supabaseConfigured: Boolean(al.supabaseConfigured),
            wipeCount: typeof al.wipeCount === 'number' ? al.wipeCount : 0,
            lastWipedAt: al.lastWipedAt ?? null,
            syncWarning: al.syncWarning ?? null,
          });
        }
      } catch {
        // Use localStorage cache if API unreachable
      }
    })();
    return () => {
      active = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Periodically sync alerts so records emitted by the Android APK appear live on the webpage
  useEffect(() => {
    let active = true;
    const refreshAlerts = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch('/api/alerts');
        if (!res.ok || !active) return;
        const al = (await res.json()) as {
          alerts: SaveBoxAlert[];
          count?: number;
          threshold?: number;
          wiped?: boolean;
          storageProvider?: 'supabase' | 'local';
          supabaseConfigured?: boolean;
          wipeCount?: number;
          lastWipedAt?: number | null;
          syncWarning?: string;
        };
        const serverAlerts = Array.isArray(al.alerts) ? al.alerts : [];
        setAlerts(serverAlerts);
        try {
          if (serverAlerts.length === 0) {
            localStorage.removeItem(ALERTS_STORAGE_KEY);
          } else {
            localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(serverAlerts));
          }
        } catch {
          // ignore storage errors
        }
        setAlertStorage({
          count: typeof al.count === 'number' ? al.count : serverAlerts.length,
          threshold: typeof al.threshold === 'number' ? al.threshold : DEFAULT_ALERT_WIPE_THRESHOLD,
          storageProvider: al.storageProvider ?? 'local',
          supabaseConfigured: Boolean(al.supabaseConfigured),
          wipeCount: typeof al.wipeCount === 'number' ? al.wipeCount : 0,
          lastWipedAt: al.lastWipedAt ?? null,
          syncWarning: al.syncWarning ?? null,
        });
      } catch {
        // Keep current state when offline
      }
    };
    const interval = window.setInterval(() => {
      void refreshAlerts();
    }, 15000);
    const onVisibility = () => {
      if (!document.hidden) void refreshAlerts();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const clearTimers = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (connectTimeoutRef.current !== null) {
      clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
  }, []);

  const connectWebSocket = useCallback(() => {
    if (simulationActive) return;

    clearTimers();
    if (wsRef.current) {
      try {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.onmessage = null;
        wsRef.current.onopen = null;
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    const cfg = configRef.current;
    const isHttpsOrigin = window.location.protocol === 'https:';

    let targetUrl = `ws://${cfg.esp32Ip}:${cfg.wsPort}/`;
    if (cfg.transportMode === 'LOCAL_RELAY') {
      const wsProto = isHttpsOrigin ? 'wss:' : 'ws:';
      targetUrl = `${wsProto}//${window.location.host}/ws/esp32-relay?ip=${encodeURIComponent(
        cfg.esp32Ip
      )}&port=${encodeURIComponent(String(cfg.wsPort))}`;
    }

    setConnectionState('CONNECTING');

    let ws: WebSocket;
    try {
      ws = new WebSocket(targetUrl);
    } catch (err) {
      const isMixedContent =
        isHttpsOrigin &&
        cfg.transportMode === 'DIRECT_WS' &&
        (err instanceof DOMException ||
          (err instanceof Error && /insecure|mixed|websocket/i.test(err.message)));
      setConnectionState('MIXED_CONTENT_BLOCKED');
      setStats((s) => ({
        ...s,
        lastProtocolError: isMixedContent
          ? `Browser blocked unencrypted ws://${cfg.esp32Ip}:${cfg.wsPort}/ from an HTTPS page. Connect via the Android APK (Android & Docs tab), run this dashboard locally over http://localhost:3000 on your Wi-Fi, or allow "Insecure content" in Chrome Site Settings for this site and click Reconnect.`
          : err instanceof Error
          ? err.message
          : 'Failed to open WebSocket.',
      }));
      return;
    }

    wsRef.current = ws;

    connectTimeoutRef.current = window.setTimeout(() => {
      if (ws.readyState === WebSocket.CONNECTING) {
        ws.close();
        setConnectionState('ERROR');
        setStats((s) => ({
          ...s,
          lastProtocolError: `Connection timed out after ${cfg.connectionTimeoutMs}ms (${targetUrl}).`,
        }));
      }
    }, cfg.connectionTimeoutMs);

    ws.onopen = () => {
      clearTimers();
      const wasOffline = activeFaultsRef.current.has('DEVICE_OFFLINE');
      reconnectAttemptRef.current = 0;
      setConnectionState('CONNECTED');
      setStats((s) => ({
        ...s,
        lastConnectedAt: Date.now(),
        lastProtocolError: null,
      }));
      if (wasOffline) {
        resolveFault('DEVICE_OFFLINE');
        emitAlert(
          'DEVICE_RECONNECTED',
          'INFO',
          'ESP32 Reconnected',
          `WebSocket stream established with ${cfg.esp32Ip}:${cfg.wsPort}.`,
          false,
          true
        );
      }
    };

    ws.onmessage = async (event) => {
      try {
        let rawText: string;
        if (typeof event.data === 'string') {
          rawText = event.data;
        } else if (event.data instanceof Blob) {
          rawText = await event.data.text();
        } else if (event.data instanceof ArrayBuffer) {
          rawText = new TextDecoder().decode(event.data);
        } else {
          rawText = String(event.data);
        }
        processIncomingPacket(rawText, false);
      } catch {
        setStats((s) => ({
          ...s,
          malformedPackets: s.malformedPackets + 1,
          lastProtocolError: 'Failed to decode binary/text WebSocket frame from ESP32.',
        }));
      }
    };

    ws.onerror = () => {
      setStats((s) => ({
        ...s,
        lastProtocolError: `WebSocket connection error reaching ${cfg.esp32Ip}:${cfg.wsPort}.`,
      }));
    };

    ws.onclose = () => {
      clearTimers();
      if (manualDisconnectRef.current) {
        setConnectionState('DISCONNECTED');
        return;
      }

      setConnectionState('DISCONNECTED');
      emitAlert(
        'DEVICE_OFFLINE',
        'CRITICAL',
        'ESP32 Device Offline',
        `Lost WebSocket connection to ${cfg.esp32Ip}:${cfg.wsPort}. Attempting automatic recovery.`,
        false
      );

      const attempt = reconnectAttemptRef.current;
      reconnectAttemptRef.current = attempt + 1;
      const backoffMs = Math.min(
        30000,
        cfg.reconnectIntervalMs * Math.pow(2, Math.min(attempt, 4))
      );

      setStats((s) => ({ ...s, reconnectAttempts: s.reconnectAttempts + 1 }));
      reconnectTimerRef.current = window.setTimeout(() => {
        connectWebSocket();
      }, backoffMs);
    };
  }, [clearTimers, emitAlert, processIncomingPacket, resolveFault, simulationActive]);

  // Connect on boot when not simulating
  useEffect(() => {
    manualDisconnectRef.current = false;
    if (!simulationActive) {
      connectWebSocket();
    }
    return () => {
      clearTimers();
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [connectWebSocket, clearTimers, simulationActive]);

  // Stale telemetry watchdog (only triggers after packets have started flowing in current connection)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (
        connectionState === 'CONNECTED' &&
        stats.lastPacketAt !== null &&
        (stats.lastConnectedAt === null || stats.lastPacketAt >= stats.lastConnectedAt)
      ) {
        if (Date.now() - stats.lastPacketAt > configRef.current.staleThresholdMs) {
          setConnectionState('STALE');
          emitAlert(
            'DEVICE_OFFLINE',
            'CRITICAL',
            'Stale Telemetry Detected',
            `No valid telemetry received for over ${Math.round(
              configRef.current.staleThresholdMs / 1000
            )} seconds.`,
            simulationActive
          );
        }
      }
    }, 1000);
    return () => clearInterval(id);
  }, [connectionState, stats.lastPacketAt, stats.lastConnectedAt, emitAlert, simulationActive]);

  // Isolated Development & Testing Simulator loop (ONLY runs when user explicitly enables it)
  useEffect(() => {
    if (!simulationActive) return;

    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    clearTimers();
    setConnectionState('CONNECTED');

    const tick = () => {
      const s = simStateRef.current;
      s.uptimeMs += 1000;

      if (simulationScenario === 'STALE_FREEZE') {
        return; // Intentionally stop sending to test stale detection
      }

      if (simulationScenario === 'NORMAL_COOLING') {
        s.tempC = Math.max(12.3, Number((s.tempC + (s.peltier ? -0.18 : 0.14)).toFixed(2)));
        if (s.tempC <= 12.5 && s.peltier) {
          s.peltier = false;
          s.cooldown = true;
          s.cooldownSec = 60;
        } else if (s.tempC >= 14.8 && !s.peltier && !s.cooldown) {
          s.peltier = true;
          s.fan = true;
        }
        if (s.cooldown) {
          s.cooldownSec = Math.max(0, s.cooldownSec - 1);
          if (s.cooldownSec === 0) {
            s.cooldown = false;
            s.fan = false;
          }
        }
        s.voltage = Math.max(7.2, Number((s.voltage - 0.002).toFixed(3)));
      } else if (simulationScenario === 'HIGH_TEMP_ALARM') {
        s.tempC = 17.6;
        s.peltier = true;
        s.fan = true;
        s.cooldown = false;
        s.cooldownSec = 0;
      } else if (simulationScenario === 'LOW_BATTERY_FAULT') {
        s.voltage = 6.15;
        s.peltier = false;
        s.fan = false;
      } else if (simulationScenario === 'FAN_COOLDOWN') {
        s.peltier = false;
        s.fan = true;
        s.cooldown = true;
        s.cooldownSec = s.cooldownSec > 0 ? s.cooldownSec - 1 : 60;
      }

      const payload = {
        device_id: configRef.current.deviceId || 'BOX-VACCINATION-01',
        temperature_c: simulationScenario === 'SENSOR_ERROR' ? -127.0 : s.tempC,
        temperature_valid: simulationScenario !== 'SENSOR_ERROR',
        battery_voltage: s.voltage,
        low_battery: simulationScenario === 'LOW_BATTERY_FAULT',
        sensor_error: simulationScenario === 'SENSOR_ERROR',
        peltier: s.peltier,
        fan: s.fan,
        cooldown: s.cooldown,
        cooldown_seconds: s.cooldownSec,
        mode:
          simulationScenario === 'SENSOR_ERROR'
            ? 'SENSOR ERROR'
            : simulationScenario === 'LOW_BATTERY_FAULT'
            ? 'LOW BATTERY'
            : s.cooldown
            ? 'FAN COOLDOWN'
            : s.peltier
            ? 'COOLING'
            : 'NORMAL',
        wifi_rssi: simulationScenario === 'WEAK_WIFI' ? -86 : -54,
        uptime_ms: s.uptimeMs,
      };

      processIncomingPacket(JSON.stringify(payload), true);
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [simulationActive, simulationScenario, clearTimers, processIncomingPacket]);

  const updateConfig = useCallback(
    async (next: SaveBoxConfig) => {
      const prevIp = configRef.current.esp32Ip;
      const prevPort = configRef.current.wsPort;
      const prevTransport = configRef.current.transportMode;

      setConfig(next);
      configRef.current = next;
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(next));

      try {
        await fetch('/api/config', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(next),
        });
      } catch {
        // keep local storage persisted
      }

      if (
        !simulationActive &&
        (next.esp32Ip !== prevIp ||
          next.wsPort !== prevPort ||
          next.transportMode !== prevTransport)
      ) {
        manualDisconnectRef.current = false;
        reconnectAttemptRef.current = 0;
        connectWebSocket();
      }
    },
    [connectWebSocket, simulationActive]
  );

  const manualReconnect = useCallback(() => {
    manualDisconnectRef.current = false;
    reconnectAttemptRef.current = 0;
    if (simulationActive) {
      setSimulationActive(false);
    } else {
      connectWebSocket();
    }
  }, [connectWebSocket, simulationActive]);

  const disconnect = useCallback(() => {
    manualDisconnectRef.current = true;
    clearTimers();
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setSimulationActive(false);
    setConnectionState('DISCONNECTED');
  }, [clearTimers]);

  const acknowledgeAlert = useCallback((id: string) => {
    setAlerts((prev) => {
      const next = prev.map((a) =>
        a.id === id ? { ...a, acknowledged: true, acknowledgedAt: Date.now() } : a
      );
      localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    fetch(`/api/alerts/${encodeURIComponent(id)}/ack`, { method: 'PATCH' }).catch(() => {});
  }, []);

  const acknowledgeAllAlerts = useCallback(() => {
    const now = Date.now();
    setAlerts((prev) => {
      const next = prev.map((a) =>
        a.acknowledged ? a : { ...a, acknowledged: true, acknowledgedAt: now }
      );
      localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    fetch('/api/alerts/ack-all', { method: 'POST' }).catch(() => {});
  }, []);

  const clearAcknowledgedAlerts = useCallback(() => {
    setAlerts((prev) => {
      const next = prev.filter((a) => !a.acknowledged);
      try {
        if (next.length === 0) {
          localStorage.removeItem(ALERTS_STORAGE_KEY);
        } else {
          localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next));
        }
      } catch {
        // ignore storage errors
      }
      setAlertStorage((info) => ({ ...info, count: next.length }));
      return next;
    });
    fetch('/api/alerts/acknowledged', { method: 'DELETE' })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as {
          count?: number;
          threshold?: number;
          storageProvider?: 'supabase' | 'local';
          supabaseConfigured?: boolean;
        };
        setAlertStorage((prev) => ({
          ...prev,
          count: typeof data.count === 'number' ? data.count : prev.count,
          threshold: typeof data.threshold === 'number' ? data.threshold : prev.threshold,
          storageProvider: data.storageProvider ?? prev.storageProvider,
          supabaseConfigured:
            typeof data.supabaseConfigured === 'boolean'
              ? data.supabaseConfigured
              : prev.supabaseConfigured,
        }));
      })
      .catch(() => {});
  }, []);

  const clearAllAlerts = useCallback(async () => {
    setAlerts([]);
    try {
      localStorage.removeItem(ALERTS_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setAlertStorage((prev) => ({
      ...prev,
      count: 0,
      wipeCount: prev.wipeCount + 1,
      lastWipedAt: Date.now(),
    }));
    try {
      const res = await fetch('/api/alerts/all', { method: 'DELETE' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        count?: number;
        threshold?: number;
        storageProvider?: 'supabase' | 'local';
        supabaseConfigured?: boolean;
        wipeCount?: number;
        lastWipedAt?: number | null;
      };
      setAlertStorage((prev) => ({
        count: typeof data.count === 'number' ? data.count : 0,
        threshold: typeof data.threshold === 'number' ? data.threshold : prev.threshold,
        storageProvider: data.storageProvider ?? prev.storageProvider,
        supabaseConfigured:
          typeof data.supabaseConfigured === 'boolean'
            ? data.supabaseConfigured
            : prev.supabaseConfigured,
        wipeCount: typeof data.wipeCount === 'number' ? data.wipeCount : prev.wipeCount,
        lastWipedAt: data.lastWipedAt ?? prev.lastWipedAt,
        syncWarning: null,
      }));
    } catch {
      // keep cleared local state
    }
  }, []);

  const probeEsp32Http = useCallback(async () => {
    const res = await fetch('/api/esp32/probe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ip: configRef.current.esp32Ip }),
    });
    return (await res.json()) as {
      reachable: boolean;
      status?: number;
      latencyMs?: number;
      error?: string;
    };
  }, []);

  const clearHistory = useCallback(async (onlySimulated: boolean) => {
    await fetch(`/api/telemetry?onlySimulated=${onlySimulated}`, { method: 'DELETE' });
    if (onlySimulated) {
      setRecords((prev) => prev.filter((r) => !r.isSimulated));
    } else {
      setRecords([]);
      setLatest(null);
      setCoolingCycles([]);
      setFanCycles([]);
    }
  }, []);

  const toggleSimulation = useCallback(
    (active: boolean) => {
      if (active) {
        manualDisconnectRef.current = true;
        if (wsRef.current) {
          wsRef.current.onclose = null;
          wsRef.current.close();
          wsRef.current = null;
        }
        setSimulationActive(true);
      } else {
        setSimulationActive(false);
        manualDisconnectRef.current = false;
        setRecords((prev) => prev.filter((r) => !r.isSimulated));
        setLatest(null);
        connectWebSocket();
      }
    },
    [connectWebSocket]
  );

  const triggerMalformedPacketTest = useCallback(() => {
    processIncomingPacket('{"device_id": "BOX-VACCINATION-01", "temperature_c": "NaN_CORRUPT', true);
  }, [processIncomingPacket]);

  const triggerRestartTest = useCallback(() => {
    simStateRef.current.uptimeMs = 800;
    processIncomingPacket(
      JSON.stringify({
        device_id: configRef.current.deviceId,
        temperature_c: simStateRef.current.tempC,
        temperature_valid: true,
        battery_voltage: simStateRef.current.voltage,
        low_battery: false,
        sensor_error: false,
        peltier: false,
        fan: false,
        cooldown: false,
        cooldown_seconds: 0,
        mode: 'NORMAL',
        wifi_rssi: -52,
        uptime_ms: 800,
      }),
      true
    );
  }, [processIncomingPacket]);

  const batteryAnalysis = useMemo(
    () => analyzeBattery(latest, config.battery),
    [latest, config.battery]
  );

  const temperatureAnalysis = useMemo(
    () => analyzeTemperature(records, latest, config),
    [records, latest, config]
  );

  const operatingMode = useMemo(
    () => deriveOperatingMode(latest, connectionState),
    [latest, connectionState]
  );

  return {
    config,
    updateConfig,
    connectionState,
    operatingMode,
    latest,
    records,
    alerts,
    alertStorage,
    coolingCycles,
    fanCycles,
    batteryAnalysis,
    temperatureAnalysis,
    stats,
    manualReconnect,
    disconnect,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    clearAcknowledgedAlerts,
    clearAllAlerts,
    probeEsp32Http,
    clearHistory,
    simulationActive,
    simulationScenario,
    toggleSimulation,
    setSimulationScenario,
    triggerMalformedPacketTest,
    triggerRestartTest,
  };
}

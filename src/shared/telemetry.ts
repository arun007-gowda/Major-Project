export type OperatingMode =
  | 'NORMAL'
  | 'COOLING'
  | 'FAN COOLDOWN'
  | 'LOW BATTERY'
  | 'SENSOR ERROR'
  | 'DEVICE OFFLINE';

export type ConnectionState =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'STALE'
  | 'ERROR'
  | 'MIXED_CONTENT_BLOCKED';

export type ConnectionTransport = 'DIRECT_WS' | 'LOCAL_RELAY';

export type ConfidenceLevel =
  | 'Confirmed telemetry'
  | 'Calculated estimate'
  | 'Insufficient data';

export type BatteryChemistry =
  | 'Li-ion'
  | 'LiFePO4'
  | 'NiMH'
  | 'Lead-Acid'
  | 'Custom';

export type BackgroundThemeId =
  | 'obsidian-navy'
  | 'deep-charcoal'
  | 'midnight-slate'
  | 'clinical-light'
  | 'custom';

export interface Esp32TelemetryPacket {
  device_id: string;
  temperature_c: number | null;
  temperature_valid: boolean;
  battery_voltage: number | null;
  low_battery: boolean;
  sensor_error: boolean;
  peltier: boolean;
  fan: boolean;
  cooldown: boolean;
  cooldown_seconds: number;
  mode: string;
  wifi_rssi: number | null;
  uptime_ms: number;
}

export interface TelemetryRecord extends Esp32TelemetryPacket {
  id: string;
  receivedAt: number; // epoch ms
  isSimulated: boolean;
  calibratedVoltage: number | null;
  estimatedSocPct: number | null;
  estimatedBackupHours: number | null;
}

export interface BatteryConfig {
  cellCount: number;
  cellCapacityMah: number;
  seriesCount: number;
  parallelCount: number;
  chemistry: BatteryChemistry;
  nominalCellVoltage: number;
  fullChargeCellVoltage: number;
  dischargeCutoffCellVoltage: number;
  voltageCalibrationFactor: number;
  batteryHealthPct: number;
  socProfileValidated: boolean;
  lowVoltageThreshold: number;
  measuredAvgLoadW: number | null;
  estimatedPeltierLoadW: number;
  estimatedFanLoadW: number;
  estimatedBaseLoadW: number;
}

export interface SaveBoxConfig {
  deviceName: string;
  deviceId: string;
  esp32Ip: string;
  wsPort: number;
  transportMode: ConnectionTransport;
  connectionTimeoutMs: number;
  reconnectIntervalMs: number;
  staleThresholdMs: number;
  tempMaxC: number;
  tempMinC: number;
  tempApproachMarginC: number;
  firmwareCooldownSeconds: number;
  chartUpdateIntervalMs: number;
  retentionDays: number;
  notificationsEnabled: boolean;
  backgroundTheme: BackgroundThemeId;
  customBackgroundColor: string;
  battery: BatteryConfig;
}

export type AlertSeverity = 'CRITICAL' | 'WARNING' | 'INFO';

export interface SaveBoxAlert {
  id: string;
  faultKey: string;
  severity: AlertSeverity;
  title: string;
  message: string;
  timestamp: number;
  acknowledged: boolean;
  acknowledgedAt: number | null;
  isSimulated: boolean;
  resolved: boolean;
}

export interface CoolingCycleRecord {
  id: string;
  startedAt: number;
  endedAt: number | null;
  durationSec: number;
  tempBeforeC: number | null;
  tempAfterC: number | null;
  responseTimeSec: number | null;
  isSimulated: boolean;
}

export interface FanCycleRecord {
  id: string;
  startedAt: number;
  endedAt: number | null;
  durationSec: number;
  cooldownTriggered: boolean;
  maxCooldownSec: number;
  isSimulated: boolean;
}

export interface BatteryAnalysis {
  wiringValid: boolean;
  wiringWarning: string | null;
  aggregateCellCapacityMah: number;
  packNominalVoltage: number;
  packFullVoltage: number;
  packCutoffVoltage: number;
  packEffectiveAh: number;
  nominalPackEnergyWh: number;
  healthAdjustedEnergyWh: number;
  calibratedVoltage: number | null;
  estimatedSocPct: number | null;
  socConfidence: ConfidenceLevel;
  socNote: string;
  remainingEnergyWh: number | null;
  activeLoadW: number;
  loadConfidence: ConfidenceLevel;
  loadNote: string;
  estimatedRuntimeHours: number | null;
  idleRuntimeHours: number | null;
  runtimeConfidence: ConfidenceLevel;
  runtimeNote: string;
  chargingStatusText: string;
  lowBatteryRisk: 'LOW' | 'MODERATE' | 'HIGH' | 'UNKNOWN';
}

export interface TemperatureAnalysis {
  currentC: number | null;
  minC: number | null;
  maxC: number | null;
  avgC: number | null;
  stdDevC: number | null;
  rateOfChangeCPerMin: number | null;
  targetCompliancePct: number | null;
  rangeState: 'WITHIN_RANGE' | 'ABOVE_RANGE' | 'BELOW_RANGE' | 'SENSOR_ERROR' | 'NO_DATA';
  summary: string;
  confidence: ConfidenceLevel;
}

export const DEFAULT_CONFIG: SaveBoxConfig = {
  deviceName: 'SAVE BOX Smart Automated Vaccination Enclosure',
  deviceId: 'BOX-VACCINATION-01',
  esp32Ip: '192.168.4.1',
  wsPort: 81,
  transportMode: 'DIRECT_WS',
  connectionTimeoutMs: 5000,
  reconnectIntervalMs: 3000,
  staleThresholdMs: 10000,
  tempMaxC: 15.0,
  tempMinC: 12.0,
  tempApproachMarginC: 0.8,
  firmwareCooldownSeconds: 60,
  chartUpdateIntervalMs: 1000,
  retentionDays: 14,
  notificationsEnabled: false,
  backgroundTheme: 'obsidian-navy',
  customBackgroundColor: '#070B14',
  battery: {
    cellCount: 8,
    cellCapacityMah: 2000,
    seriesCount: 2,
    parallelCount: 4,
    chemistry: 'Li-ion',
    nominalCellVoltage: 3.7,
    fullChargeCellVoltage: 4.2,
    dischargeCutoffCellVoltage: 3.0,
    voltageCalibrationFactor: 1.0,
    batteryHealthPct: 100,
    socProfileValidated: false,
    lowVoltageThreshold: 6.4,
    measuredAvgLoadW: null,
    estimatedPeltierLoadW: 36.0,
    estimatedFanLoadW: 2.4,
    estimatedBaseLoadW: 1.2,
  },
};

export interface ParsedTelemetryResult {
  ok: boolean;
  packet?: Esp32TelemetryPacket;
  error?: string;
}

function readFirstKey(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, key) && obj[key] !== undefined) {
      return obj[key];
    }
  }
  return undefined;
}

function parseOptionalNumber(
  obj: Record<string, unknown>,
  keys: string[],
  fieldLabel: string
): { value: number | null; error?: string } {
  const raw = readFirstKey(obj, keys);
  if (raw === undefined || raw === null || raw === '') {
    return { value: null };
  }
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN;
  if (!Number.isFinite(num)) {
    return { value: null, error: `Invalid "${fieldLabel}" numeric value.` };
  }
  return { value: num };
}

function parseOptionalBoolean(obj: Record<string, unknown>, keys: string[]): boolean | undefined {
  const raw = readFirstKey(obj, keys);
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw !== 0;
  if (typeof raw === 'string') {
    const s = raw.trim().toLowerCase();
    if (s === 'true' || s === '1' || s === 'on' || s === 'yes') return true;
    if (s === 'false' || s === '0' || s === 'off' || s === 'no') return false;
  }
  return Boolean(raw);
}

export function parseTelemetryPayload(
  raw: string,
  fallbackDeviceId = 'ESP32-SAVEBOX'
): ParsedTelemetryResult {
  const cleaned = raw.replace(/\0/g, '').trim();
  if (!cleaned) {
    return { ok: false, error: 'Empty WebSocket frame received from ESP32 stream.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false, error: 'Malformed JSON packet received from ESP32 stream.' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, error: 'Telemetry payload must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;

  const rawDeviceId = readFirstKey(obj, ['device_id', 'deviceId', 'id']);
  const deviceId =
    typeof rawDeviceId === 'string' && rawDeviceId.trim().length > 0
      ? rawDeviceId.trim()
      : fallbackDeviceId.trim() || 'ESP32-SAVEBOX';

  const tempParsed = parseOptionalNumber(
    obj,
    ['temperature_c', 'temperature', 'temp_c', 'temp'],
    'temperature_c'
  );
  if (tempParsed.error) {
    return { ok: false, error: tempParsed.error };
  }

  let temperatureC: number | null = tempParsed.value;
  let ds18b20Disconnected = false;

  if (temperatureC !== null) {
    if (temperatureC <= -126) {
      // Standard DS18B20 DEVICE_DISCONNECTED_C (-127.0°C) sentinel
      temperatureC = null;
      ds18b20Disconnected = true;
    } else if (temperatureC < -55 || temperatureC > 125) {
      return { ok: false, error: `Out-of-range DS18B20 temperature value: ${temperatureC}` };
    }
  }

  const explicitSensorError = parseOptionalBoolean(obj, ['sensor_error', 'sensorError', 'probe_error']) ?? false;
  const sensorError = explicitSensorError || ds18b20Disconnected;

  const explicitTempValid = parseOptionalBoolean(obj, ['temperature_valid', 'temperatureValid', 'temp_valid']);
  const temperatureValid =
    explicitTempValid !== undefined
      ? explicitTempValid && !sensorError && temperatureC !== null
      : !sensorError && temperatureC !== null;

  const voltParsed = parseOptionalNumber(
    obj,
    ['battery_voltage', 'batteryVoltage', 'voltage', 'vbat', 'battery_v', 'batt_v'],
    'battery_voltage'
  );
  if (voltParsed.error) {
    return { ok: false, error: voltParsed.error };
  }
  const batteryVoltage = voltParsed.value;
  if (batteryVoltage !== null && (batteryVoltage < 0 || batteryVoltage > 100)) {
    return { ok: false, error: `Implausible battery_voltage value: ${batteryVoltage}` };
  }

  const rssiParsed = parseOptionalNumber(obj, ['wifi_rssi', 'rssi', 'wifiRssi'], 'wifi_rssi');
  const wifiRssi = rssiParsed.error ? null : rssiParsed.value;

  const cooldownParsed = parseOptionalNumber(
    obj,
    ['cooldown_seconds', 'cooldownSeconds', 'cooldown_sec', 'cooldown_remaining'],
    'cooldown_seconds'
  );
  const cooldownSeconds =
    cooldownParsed.value !== null && cooldownParsed.value >= 0 ? Math.round(cooldownParsed.value) : 0;

  const uptimeMsParsed = parseOptionalNumber(obj, ['uptime_ms', 'uptimeMs'], 'uptime_ms');
  const uptimeSecParsed = parseOptionalNumber(obj, ['uptime_s', 'uptime_sec'], 'uptime_s');
  const uptimeGenericParsed = parseOptionalNumber(obj, ['uptime'], 'uptime');
  const uptimeMs =
    uptimeMsParsed.value !== null && uptimeMsParsed.value >= 0
      ? Math.round(uptimeMsParsed.value)
      : uptimeSecParsed.value !== null && uptimeSecParsed.value >= 0
      ? Math.round(uptimeSecParsed.value * 1000)
      : uptimeGenericParsed.value !== null && uptimeGenericParsed.value >= 0
      ? Math.round(uptimeGenericParsed.value)
      : 0;

  const rawMode = readFirstKey(obj, ['mode', 'state', 'status']);
  const mode = typeof rawMode === 'string' && rawMode.trim().length > 0 ? rawMode.trim() : 'UNKNOWN';

  return {
    ok: true,
    packet: {
      device_id: deviceId,
      temperature_c: temperatureC,
      temperature_valid: temperatureValid,
      battery_voltage: batteryVoltage,
      low_battery: parseOptionalBoolean(obj, ['low_battery', 'lowBattery']) ?? false,
      sensor_error: sensorError,
      peltier: parseOptionalBoolean(obj, ['peltier', 'peltier_on', 'cooling', 'peltierState']) ?? false,
      fan: parseOptionalBoolean(obj, ['fan', 'fan_on', 'fanState']) ?? false,
      cooldown: parseOptionalBoolean(obj, ['cooldown', 'fan_cooldown', 'cooldown_active']) ?? false,
      cooldown_seconds: cooldownSeconds,
      mode,
      wifi_rssi: wifiRssi,
      uptime_ms: uptimeMs,
    },
  };
}

function interpolateCurve(cellV: number, points: Array<[number, number]>): number {
  if (cellV <= points[0][0]) return points[0][1];
  if (cellV >= points[points.length - 1][0]) return points[points.length - 1][1];
  for (let i = 0; i < points.length - 1; i++) {
    const [v0, s0] = points[i];
    const [v1, s1] = points[i + 1];
    if (cellV >= v0 && cellV <= v1) {
      const ratio = (cellV - v0) / (v1 - v0);
      return s0 + ratio * (s1 - s0);
    }
  }
  return 0;
}

const CHEMISTRY_OCV_CURVES: Record<Exclude<BatteryChemistry, 'Custom'>, Array<[number, number]>> = {
  'Li-ion': [
    [3.0, 0],
    [3.3, 5],
    [3.5, 12],
    [3.65, 25],
    [3.75, 45],
    [3.85, 65],
    [3.98, 82],
    [4.1, 94],
    [4.2, 100],
  ],
  LiFePO4: [
    [2.5, 0],
    [3.0, 10],
    [3.2, 20],
    [3.26, 40],
    [3.3, 65],
    [3.33, 85],
    [3.4, 95],
    [3.65, 100],
  ],
  NiMH: [
    [1.0, 0],
    [1.12, 10],
    [1.18, 25],
    [1.22, 50],
    [1.26, 75],
    [1.32, 90],
    [1.42, 100],
  ],
  'Lead-Acid': [
    [1.75, 0],
    [1.92, 20],
    [1.98, 40],
    [2.02, 60],
    [2.07, 80],
    [2.12, 100],
  ],
};

export function analyzeBattery(
  latest: TelemetryRecord | null,
  battery: BatteryConfig
): BatteryAnalysis {
  const aggregateCellCapacityMah = battery.cellCount * battery.cellCapacityMah;
  const wiringMatch = battery.seriesCount * battery.parallelCount === battery.cellCount;
  const wiringWarning = wiringMatch
    ? null
    : `Configured ${battery.seriesCount}S × ${battery.parallelCount}P (${battery.seriesCount * battery.parallelCount} cells) does not equal total cell count (${battery.cellCount}).`;

  const packNominalVoltage = battery.seriesCount * battery.nominalCellVoltage;
  const packFullVoltage = battery.seriesCount * battery.fullChargeCellVoltage;
  const packCutoffVoltage = battery.seriesCount * battery.dischargeCutoffCellVoltage;
  const packEffectiveAh = (battery.parallelCount * battery.cellCapacityMah) / 1000;
  const nominalPackEnergyWh = packNominalVoltage * packEffectiveAh;
  const healthFactor = Math.max(0.1, Math.min(1, battery.batteryHealthPct / 100));
  const healthAdjustedEnergyWh = nominalPackEnergyWh * healthFactor;

  const rawVoltage = latest?.battery_voltage ?? null;
  const calibratedVoltage =
    rawVoltage !== null ? Number((rawVoltage * battery.voltageCalibrationFactor).toFixed(3)) : null;

  let estimatedSocPct: number | null = null;
  let socConfidence: ConfidenceLevel = 'Insufficient data';
  let socNote =
    'State of charge is withheld until the battery chemistry and OCV profile are validated in Settings.';

  if (calibratedVoltage === null) {
    socConfidence = 'Insufficient data';
    socNote = 'No live battery voltage telemetry received from ESP32.';
  } else if (!battery.socProfileValidated || battery.chemistry === 'Custom') {
    socConfidence = 'Insufficient data';
    socNote =
      'Voltage-only SoC disabled: confirm series/parallel wiring and validate the chemistry voltage profile in Settings before enabling SoC estimation.';
  } else {
    const perCellV = calibratedVoltage / Math.max(1, battery.seriesCount);
    const curve = CHEMISTRY_OCV_CURVES[battery.chemistry];
    const pct = interpolateCurve(perCellV, curve);
    estimatedSocPct = Number(Math.max(0, Math.min(100, pct)).toFixed(1));
    socConfidence = 'Calculated estimate';
    socNote = `Voltage-curve estimate for ${battery.seriesCount}S ${battery.chemistry}. Note: active Peltier load introduces voltage sag that can under-report true resting SoC.`;
  }

  const remainingEnergyWh =
    estimatedSocPct !== null
      ? Number(((healthAdjustedEnergyWh * estimatedSocPct) / 100).toFixed(2))
      : null;

  const hasMeasuredLoad =
    battery.measuredAvgLoadW !== null && Number.isFinite(battery.measuredAvgLoadW) && battery.measuredAvgLoadW > 0;

  const configuredActiveLoadW =
    (latest?.peltier ? battery.estimatedPeltierLoadW : 0) +
    (latest?.fan ? battery.estimatedFanLoadW : 0) +
    battery.estimatedBaseLoadW;

  const activeLoadW = hasMeasuredLoad
    ? Number(battery.measuredAvgLoadW!.toFixed(2))
    : Number(configuredActiveLoadW.toFixed(2));

  const loadConfidence: ConfidenceLevel = hasMeasuredLoad
    ? 'Confirmed telemetry'
    : 'Calculated estimate';

  const loadNote = hasMeasuredLoad
    ? 'Using administrator-entered measured average load power.'
    : 'Estimated from configured Peltier, fan, and controller wattage. ESP32 voltage divider does not directly measure battery current (A) or power (W).';

  let estimatedRuntimeHours: number | null = null;
  let idleRuntimeHours: number | null = null;
  let runtimeConfidence: ConfidenceLevel = 'Insufficient data';
  let runtimeNote = 'Insufficient energy or load data to predict remaining backup runtime.';

  if (remainingEnergyWh !== null && activeLoadW > 0) {
    estimatedRuntimeHours = Number((remainingEnergyWh / activeLoadW).toFixed(2));
    const idleW = Math.max(0.5, battery.estimatedBaseLoadW);
    idleRuntimeHours = Number((remainingEnergyWh / idleW).toFixed(2));
    runtimeConfidence = 'Calculated estimate';
    runtimeNote = hasMeasuredLoad
      ? 'Remaining Usable Energy (Wh) / Measured Average Load (W).'
      : 'Remaining Usable Energy (Wh) / Configured Estimated Load (W). Treat as an estimate.';
  } else if (calibratedVoltage !== null && !battery.socProfileValidated) {
    runtimeNote =
      'Enable validated chemistry voltage profile in Settings to compute Remaining Usable Energy (Wh) and runtime prediction.';
  }

  let lowBatteryRisk: BatteryAnalysis['lowBatteryRisk'] = 'UNKNOWN';
  if (latest?.low_battery) {
    lowBatteryRisk = 'HIGH';
  } else if (calibratedVoltage !== null) {
    if (calibratedVoltage <= battery.lowVoltageThreshold) {
      lowBatteryRisk = 'HIGH';
    } else if (calibratedVoltage <= battery.lowVoltageThreshold + 0.35 * battery.seriesCount) {
      lowBatteryRisk = 'MODERATE';
    } else {
      lowBatteryRisk = 'LOW';
    }
  }

  return {
    wiringValid: wiringMatch,
    wiringWarning,
    aggregateCellCapacityMah,
    packNominalVoltage: Number(packNominalVoltage.toFixed(2)),
    packFullVoltage: Number(packFullVoltage.toFixed(2)),
    packCutoffVoltage: Number(packCutoffVoltage.toFixed(2)),
    packEffectiveAh: Number(packEffectiveAh.toFixed(2)),
    nominalPackEnergyWh: Number(nominalPackEnergyWh.toFixed(2)),
    healthAdjustedEnergyWh: Number(healthAdjustedEnergyWh.toFixed(2)),
    calibratedVoltage,
    estimatedSocPct,
    socConfidence,
    socNote,
    remainingEnergyWh,
    activeLoadW,
    loadConfidence,
    loadNote,
    estimatedRuntimeHours,
    idleRuntimeHours,
    runtimeConfidence,
    runtimeNote,
    chargingStatusText:
      'Unavailable — ESP32 telemetry reports voltage only (no current/shunt sensing hardware configured).',
    lowBatteryRisk,
  };
}

export function analyzeTemperature(
  records: TelemetryRecord[],
  latest: TelemetryRecord | null,
  config: SaveBoxConfig
): TemperatureAnalysis {
  if (!latest) {
    return {
      currentC: null,
      minC: null,
      maxC: null,
      avgC: null,
      stdDevC: null,
      rateOfChangeCPerMin: null,
      targetCompliancePct: null,
      rangeState: 'NO_DATA',
      summary: 'Waiting for temperature telemetry from ESP32.',
      confidence: 'Insufficient data',
    };
  }

  if (latest.sensor_error || !latest.temperature_valid || latest.temperature_c === null) {
    return {
      currentC: latest.temperature_c,
      minC: null,
      maxC: null,
      avgC: null,
      stdDevC: null,
      rateOfChangeCPerMin: null,
      targetCompliancePct: null,
      rangeState: 'SENSOR_ERROR',
      summary: 'Temperature sensor fault reported by ESP32 (sensor_error or invalid DS18B20 reading).',
      confidence: 'Confirmed telemetry',
    };
  }

  const valid = records.filter(
    (r) => r.temperature_valid && !r.sensor_error && r.temperature_c !== null
  );

  const values = valid.map((r) => r.temperature_c as number);
  const currentC = latest.temperature_c;
  const minC = values.length > 0 ? Math.min(...values) : currentC;
  const maxC = values.length > 0 ? Math.max(...values) : currentC;
  const avgC =
    values.length > 0
      ? Number((values.reduce((acc, v) => acc + v, 0) / values.length).toFixed(2))
      : currentC;

  let stdDevC: number | null = null;
  if (values.length >= 2 && avgC !== null) {
    const variance =
      values.reduce((acc, v) => acc + Math.pow(v - avgC, 2), 0) / values.length;
    stdDevC = Number(Math.sqrt(variance).toFixed(3));
  }

  let rateOfChangeCPerMin: number | null = null;
  const recent = valid.slice(-20);
  if (recent.length >= 3) {
    const t0 = recent[0].receivedAt;
    const xs = recent.map((r) => (r.receivedAt - t0) / 60000);
    const ys = recent.map((r) => r.temperature_c as number);
    const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
    const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
    const num = xs.reduce((acc, x, idx) => acc + (x - meanX) * (ys[idx] - meanY), 0);
    const den = xs.reduce((acc, x) => acc + Math.pow(x - meanX, 2), 0);
    if (den > 0.0001) {
      rateOfChangeCPerMin = Number((num / den).toFixed(3));
    }
  }

  const inRangeCount = values.filter(
    (v) => v >= config.tempMinC && v <= config.tempMaxC
  ).length;
  const targetCompliancePct =
    values.length > 0 ? Number(((inRangeCount / values.length) * 100).toFixed(1)) : null;

  let rangeState: TemperatureAnalysis['rangeState'] = 'WITHIN_RANGE';
  let summary = 'Temperature is stable within the configured range.';

  if (currentC > config.tempMaxC) {
    rangeState = 'ABOVE_RANGE';
    summary = `Temperature (${currentC.toFixed(1)}°C) exceeds configured upper limit (${config.tempMaxC.toFixed(1)}°C).`;
  } else if (currentC < config.tempMinC) {
    rangeState = 'BELOW_RANGE';
    summary = `Temperature (${currentC.toFixed(1)}°C) is below configured lower limit (${config.tempMinC.toFixed(1)}°C).`;
  } else if (
    config.tempMaxC - currentC <= config.tempApproachMarginC ||
    currentC - config.tempMinC <= config.tempApproachMarginC
  ) {
    summary = `Temperature (${currentC.toFixed(1)}°C) is within range but approaching a configured boundary.`;
  } else if (rateOfChangeCPerMin !== null && Math.abs(rateOfChangeCPerMin) > 0.35) {
    summary =
      rateOfChangeCPerMin > 0
        ? `Temperature is within range but rising (+${rateOfChangeCPerMin.toFixed(2)}°C/min).`
        : `Temperature is within range and actively cooling (${rateOfChangeCPerMin.toFixed(2)}°C/min).`;
  }

  return {
    currentC,
    minC,
    maxC,
    avgC,
    stdDevC,
    rateOfChangeCPerMin,
    targetCompliancePct,
    rangeState,
    summary,
    confidence: 'Confirmed telemetry',
  };
}

export function deriveOperatingMode(
  latest: TelemetryRecord | null,
  connectionState: ConnectionState
): OperatingMode {
  if (!latest || connectionState === 'DISCONNECTED' || connectionState === 'ERROR' || connectionState === 'MIXED_CONTENT_BLOCKED') {
    return 'DEVICE OFFLINE';
  }
  if (connectionState === 'STALE') {
    return 'DEVICE OFFLINE';
  }
  if (latest.sensor_error || !latest.temperature_valid) {
    return 'SENSOR ERROR';
  }
  if (latest.low_battery) {
    return 'LOW BATTERY';
  }
  if (latest.cooldown) {
    return 'FAN COOLDOWN';
  }
  if (latest.peltier) {
    return 'COOLING';
  }
  return 'NORMAL';
}

export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0s';
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatRuntimeHours(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return 'Insufficient data';
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

export function getWifiQualityLabel(rssi: number | null): {
  label: string;
  bars: number;
  tone: 'emerald' | 'cyan' | 'amber' | 'rose' | 'slate';
} {
  if (rssi === null) return { label: 'Unknown', bars: 0, tone: 'slate' };
  if (rssi >= -60) return { label: 'Excellent', bars: 4, tone: 'emerald' };
  if (rssi >= -70) return { label: 'Good', bars: 3, tone: 'cyan' };
  if (rssi >= -80) return { label: 'Fair', bars: 2, tone: 'amber' };
  return { label: 'Weak', bars: 1, tone: 'rose' };
}

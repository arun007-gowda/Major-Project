import React from 'react';
import {
  Activity,
  AlertTriangle,
  Battery,
  ChevronRight,
  Clock,
  Fan,
  Hourglass,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Wifi,
  Zap,
} from 'lucide-react';
import {
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TemperatureGauge } from '../components/TemperatureGauge';
import {
  ConfidenceText,
  ModeIndicator,
  Panel,
  PanelHeader,
} from '../components/UiPrimitives';
import type { UseSaveBoxTelemetryReturn } from '../hooks/useSaveBoxTelemetry';
import {
  formatDurationMs,
  formatRuntimeHours,
  getWifiQualityLabel,
} from '../shared/telemetry';

interface OverviewViewProps {
  telemetry: UseSaveBoxTelemetryReturn;
  onNavigate: (tab: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({ telemetry, onNavigate }) => {
  const {
    config,
    connectionState,
    operatingMode,
    latest,
    records,
    alerts,
    coolingCycles,
    fanCycles,
    batteryAnalysis,
    temperatureAnalysis,
    stats,
    simulationActive,
    manualReconnect,
    disconnect,
  } = telemetry;

  const [nowMs, setNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isOffline = operatingMode === 'DEVICE OFFLINE';
  const wifi = getWifiQualityLabel(latest?.wifi_rssi ?? null);
  const unackAlerts = alerts.filter((a) => !a.acknowledged);

  const recentChartData = records.slice(-60).map((r) => ({
    time: new Date(r.receivedAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    temp: r.temperature_valid && !r.sensor_error ? r.temperature_c : null,
  }));

  const packetAgeText = stats.lastPacketAt
    ? `${Math.max(0, Math.round((nowMs - stats.lastPacketAt) / 1000))}s ago`
    : 'No packet';

  const perCellV =
    batteryAnalysis.calibratedVoltage !== null
      ? (batteryAnalysis.calibratedVoltage / Math.max(1, config.battery.seriesCount)).toFixed(2)
      : null;

  const socPct = batteryAnalysis.estimatedSocPct;
  const fanSpinning = Boolean(latest?.fan) && !isOffline;
  const peltierActive = Boolean(latest?.peltier) && !isOffline;

  const isLinkActive =
    connectionState === 'CONNECTED' || connectionState === 'CONNECTING' || connectionState === 'STALE';
  const isConnectedAwaitingFrames = connectionState === 'CONNECTED' && !latest;

  return (
    <div className="space-y-5">
      {/* Critical Sensor / Offline / Connected-Awaiting-Frames Diagnostic Banner */}
      {(operatingMode === 'SENSOR ERROR' || operatingMode === 'DEVICE OFFLINE') && (
        <div
          role="alert"
          className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border px-4 py-3 ${
            isConnectedAwaitingFrames && stats.malformedPackets === 0
              ? 'border-amber-500/40 bg-amber-500/10'
              : 'border-rose-500/40 bg-rose-500/10'
          }`}
        >
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <AlertTriangle
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                isConnectedAwaitingFrames && stats.malformedPackets === 0
                  ? 'text-amber-500 dark:text-amber-400'
                  : 'text-rose-500 dark:text-rose-400'
              }`}
            />
            <div className="min-w-0 flex-1">
              <div
                className={`text-sm font-semibold ${
                  isConnectedAwaitingFrames && stats.malformedPackets === 0
                    ? 'text-amber-700 dark:text-amber-200'
                    : 'text-rose-700 dark:text-rose-200'
                }`}
              >
                {operatingMode === 'SENSOR ERROR'
                  ? 'Temperature Sensor Failure Reported'
                  : isConnectedAwaitingFrames && stats.malformedPackets > 0
                  ? `WebSocket Connected — Telemetry Frame Rejected (${stats.malformedPackets})`
                  : isConnectedAwaitingFrames
                  ? 'WebSocket Connected — Awaiting Live ESP32 Telemetry Frames'
                  : connectionState === 'MIXED_CONTENT_BLOCKED'
                  ? 'Browser Blocked Unencrypted ws:// Connection'
                  : 'ESP32 Device Offline or Telemetry Stale'}
              </div>
              <div
                className={`text-xs ${
                  isConnectedAwaitingFrames && stats.malformedPackets === 0
                    ? 'text-amber-700/90 dark:text-amber-200/85'
                    : 'text-rose-600 dark:text-rose-300/85'
                }`}
              >
                {operatingMode === 'SENSOR ERROR'
                  ? 'DS18B20 temperature telemetry flagged invalid. Cooling safety requires sensor verification.'
                  : isConnectedAwaitingFrames && stats.malformedPackets > 0
                  ? stats.lastProtocolError || 'Incoming WebSocket payload did not match telemetry JSON format.'
                  : isConnectedAwaitingFrames
                  ? `Open socket on ws://${config.esp32Ip}:${config.wsPort}/ with 0 packets received. Ensure ESP32 loop() broadcasts JSON periodically without blocking delays.`
                  : stats.lastProtocolError ||
                    `Unable to receive live telemetry from ws://${config.esp32Ip}:${config.wsPort}/.`}
              </div>
              {stats.lastRawFrame && stats.malformedPackets > 0 && (
                <div className="mt-1.5 truncate rounded border border-rose-500/30 bg-sb-input px-2 py-1 font-mono-tabular text-[11px] text-sb-secondary">
                  Last frame: {stats.lastRawFrame}
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {connectionState === 'MIXED_CONTENT_BLOCKED' && (
              <button
                type="button"
                onClick={() => onNavigate('mobile')}
                className="rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap shrink-0"
              >
                Android App &amp; Setup
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="rounded-lg border border-sb bg-sb-surface-alt px-3.5 py-2 text-xs font-medium text-sb-primary hover:border-cyan-500/50 whitespace-nowrap shrink-0"
            >
              Inspect Connection
            </button>
          </div>
        </div>
      )}

      {/* Main Two-Column Industrial Console Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN: Identity Telemetry + Core Chamber Gauge + Enclosure Schematic */}
        <div className="space-y-5 lg:col-span-5">
          {/* Device Identity & 2x2 Link Telemetry Grid */}
          <Panel>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Snowflake className="h-4 w-4 shrink-0 text-cyan-500 dark:text-cyan-400" />
                  <h1 className="truncate font-mono-tabular text-sm font-bold tracking-tight text-sb-primary sm:text-base">
                    {latest?.device_id || config.deviceId}
                  </h1>
                </div>
                <p className="mt-0.5 text-xs text-sb-muted">{config.deviceName}</p>
              </div>
              <ModeIndicator mode={operatingMode} />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-sb bg-sb-surface-alt p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-sb-muted">
                  <Wifi className="h-3.5 w-3.5 text-cyan-500 dark:text-cyan-400" />
                  <span>Link RSSI</span>
                </div>
                <div className="mt-1 font-mono-tabular text-xs font-semibold text-sb-primary">
                  {latest?.wifi_rssi !== null && latest?.wifi_rssi !== undefined && !isOffline
                    ? `${latest.wifi_rssi} dBm (${wifi.label})`
                    : '-- dBm'}
                </div>
              </div>

              <div className="rounded-lg border border-sb bg-sb-surface-alt p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-sb-muted">
                  <ChevronRight className="h-3.5 w-3.5 text-cyan-500 dark:text-cyan-400" />
                  <span>Packet Age</span>
                </div>
                <div className="mt-1 font-mono-tabular text-xs font-semibold text-cyan-600 dark:text-cyan-300">
                  {packetAgeText}
                </div>
              </div>

              <div className="rounded-lg border border-sb bg-sb-surface-alt p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-sb-muted">
                  <Clock className="h-3.5 w-3.5 text-cyan-500 dark:text-cyan-400" />
                  <span>System Uptime</span>
                </div>
                <div className="mt-1 font-mono-tabular text-xs font-semibold text-sb-primary">
                  {latest && !isOffline ? formatDurationMs(latest.uptime_ms) : '--'}
                </div>
              </div>

              <div className="rounded-lg border border-sb bg-sb-surface-alt p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-sb-muted">
                  <Radio className="h-3.5 w-3.5 text-cyan-500 dark:text-cyan-400" />
                  <span>Protocol</span>
                </div>
                <div className="mt-1 font-mono-tabular text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {config.transportMode === 'LOCAL_RELAY'
                    ? `Relay :${config.wsPort}`
                    : `ESP32 WS :${config.wsPort}`}
                </div>
              </div>
            </div>
          </Panel>

          {/* Focal Anchor: Core Chamber Temperature Gauge */}
          <Panel>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Snowflake className="h-4 w-4 text-cyan-500 dark:text-cyan-400" />
                <span className="text-xs font-semibold tracking-wide text-sb-secondary">
                  Core Chamber Temp
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('temperature')}
                className="font-mono-tabular text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                {temperatureAnalysis.rateOfChangeCPerMin !== null
                  ? `${temperatureAnalysis.rateOfChangeCPerMin >= 0 ? '+' : ''}${temperatureAnalysis.rateOfChangeCPerMin.toFixed(2)}°C/m`
                  : 'Details'}
              </button>
            </div>

            <div className="mt-3 flex justify-center">
              <TemperatureGauge
                temperatureC={latest?.temperature_c ?? null}
                temperatureValid={latest?.temperature_valid ?? false}
                sensorError={latest?.sensor_error ?? false}
                minTargetC={config.tempMinC}
                maxTargetC={config.tempMaxC}
                operatingMode={operatingMode}
                size={232}
              />
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2.5">
              <div className="rounded-lg border border-sb bg-sb-surface-alt px-3 py-2.5 text-center">
                <div className="text-[11px] text-sb-muted">Min</div>
                <div className="mt-0.5 font-mono-tabular text-sm font-bold text-sb-primary">
                  {temperatureAnalysis.minC !== null ? `${temperatureAnalysis.minC.toFixed(1)}°C` : '--'}
                </div>
              </div>
              <div className="rounded-lg border border-sb bg-sb-surface-alt px-3 py-2.5 text-center">
                <div className="text-[11px] text-sb-muted">Avg</div>
                <div className="mt-0.5 font-mono-tabular text-sm font-bold text-cyan-600 dark:text-cyan-400">
                  {temperatureAnalysis.avgC !== null ? `${temperatureAnalysis.avgC.toFixed(1)}°C` : '--'}
                </div>
              </div>
              <div className="rounded-lg border border-sb bg-sb-surface-alt px-3 py-2.5 text-center">
                <div className="text-[11px] text-sb-muted">Max</div>
                <div className="mt-0.5 font-mono-tabular text-sm font-bold text-cyan-600 dark:text-cyan-400">
                  {temperatureAnalysis.maxC !== null ? `${temperatureAnalysis.maxC.toFixed(1)}°C` : '--'}
                </div>
              </div>
            </div>
          </Panel>

          {/* Cold Enclosure Thermal Overview Card (Grounded CSS/SVG hardware schematic) */}
          <Panel className="overflow-hidden">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-sb-primary">
                  Vaccination Enclosure Unit
                </div>
                <div className="text-xs text-sb-muted">
                  DS18B20 Chamber Probe · {config.tempMinC.toFixed(1)}°C–{config.tempMaxC.toFixed(1)}°C Target
                </div>
              </div>
              <span
                className={`font-mono-tabular text-xs font-semibold ${
                  isOffline
                    ? 'text-sb-muted'
                    : latest?.sensor_error || !latest?.temperature_valid
                    ? 'text-rose-500 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {isOffline
                  ? 'STREAM OFFLINE'
                  : latest?.sensor_error || !latest?.temperature_valid
                  ? 'SENSOR FAULT'
                  : 'PROBE VERIFIED'}
              </span>
            </div>

            <div className="mt-3 rounded-lg border border-sb bg-sb-surface-alt p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-sb-secondary">{temperatureAnalysis.summary}</span>
                <button
                  type="button"
                  onClick={() => onNavigate('charts')}
                  className="ml-3 shrink-0 font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                >
                  Open Charts
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-sb pt-2 text-[11px] text-sb-muted">
                <span>Packets: {stats.packetsReceived}</span>
                <ConfidenceText level={temperatureAnalysis.confidence} />
              </div>
            </div>
          </Panel>
        </div>

        {/* RIGHT COLUMN: Actuator Status, Battery Energy Cell, Operational Strips & Live Trend */}
        <div className="space-y-5 lg:col-span-7">
          {/* Actuator Status Header */}
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm font-semibold tracking-tight text-sb-primary">
              Actuator Status
            </h2>
            <span className="text-xs font-medium text-sb-muted">Thermal Subsystem</span>
          </div>

          {/* Peltier Array & Cooling Fan Side-by-Side on Tablet/Desktop */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Peltier Array Card */}
            <Panel className="flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10">
                    <Zap
                      className={`h-4 w-4 ${
                        peltierActive ? 'text-cyan-500 dark:text-cyan-400' : 'text-sb-muted'
                      }`}
                    />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-sb-primary">Peltier Array</div>
                    <div className="text-[11px] text-sb-muted">TEC Thermoelectric Module</div>
                  </div>
                </div>
                <span
                  className={`font-mono-tabular text-xs font-semibold ${
                    isOffline
                      ? 'text-sb-muted'
                      : peltierActive
                      ? 'text-cyan-600 dark:text-cyan-400'
                      : 'text-sb-muted'
                  }`}
                >
                  {isOffline ? 'OFFLINE' : peltierActive ? 'COOLING' : 'STANDBY'}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-sb bg-sb-surface-alt p-3">
                  <div className="text-[11px] text-sb-muted">SSR Output</div>
                  <div className="mt-1 font-mono-tabular text-sm font-bold text-sb-primary">
                    {isOffline ? 'OFFLINE' : peltierActive ? 'ON' : 'OFF'}
                  </div>
                </div>
                <div className="rounded-lg border border-sb bg-sb-surface-alt p-3">
                  <div className="text-[11px] text-sb-muted">Thermal Shift</div>
                  <div className="mt-1 font-mono-tabular text-sm font-bold text-cyan-600 dark:text-cyan-400">
                    Cycle #{coolingCycles.length}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-sb pt-2.5 text-[11px]">
                <span className="text-emerald-600 dark:text-emerald-400">
                  ESP32 Autonomous Control
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('cooling')}
                  className="font-mono-tabular text-sb-secondary hover:text-cyan-500"
                >
                  Cooldown:{' '}
                  {latest?.cooldown ? `${latest.cooldown_seconds}s` : 'Ready'}
                </button>
              </div>
            </Panel>

            {/* Cooling Fan Card */}
            <Panel className="flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10">
                    <Fan
                      className={`h-4 w-4 ${
                        latest?.cooldown && !isOffline
                          ? 'animate-fan-cooldown text-amber-500 dark:text-amber-400'
                          : fanSpinning
                          ? 'animate-fan-active text-cyan-500 dark:text-cyan-400'
                          : 'text-sb-muted'
                      }`}
                    />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-sb-primary">Cooling Fan</div>
                    <div className="text-[11px] text-sb-muted">Enclosure Exhaust Blower</div>
                  </div>
                </div>
                <span
                  className={`font-mono-tabular text-xs font-semibold ${
                    isOffline
                      ? 'text-sb-muted'
                      : latest?.cooldown
                      ? 'text-amber-500 dark:text-amber-400'
                      : fanSpinning
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-sb-muted'
                  }`}
                >
                  {isOffline
                    ? 'OFFLINE'
                    : latest?.cooldown
                    ? 'COOLDOWN'
                    : fanSpinning
                    ? 'RUNNING'
                    : 'STOPPED'}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-sb bg-sb-surface-alt p-3">
                  <div className="text-[11px] text-sb-muted">Fan State</div>
                  <div className="mt-1 font-mono-tabular text-sm font-bold text-sb-primary">
                    {isOffline ? 'OFFLINE' : fanSpinning ? 'ACTIVE ON' : 'OFF'}
                  </div>
                </div>
                <div className="rounded-lg border border-sb bg-sb-surface-alt p-3">
                  <div className="text-[11px] text-sb-muted">Fan Cycles</div>
                  <div className="mt-1 font-mono-tabular text-sm font-bold text-cyan-600 dark:text-cyan-400">
                    Cycle #{fanCycles.length}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-sb pt-2.5 text-[11px]">
                <span className="text-sb-muted">Cooldown Buffer</span>
                <span className="font-mono-tabular text-sb-secondary">
                  {latest?.cooldown
                    ? `${latest.cooldown_seconds}s active`
                    : `${config.firmwareCooldownSeconds}s ref`}
                </span>
              </div>
            </Panel>
          </div>

          {/* Internal Energy Cell Card (Battery Backup) */}
          <Panel>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10">
                  <Battery className="h-5 w-5 text-emerald-500 dark:text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-sb-primary">Internal Energy Cell</h3>
                  <div className="text-xs text-sb-muted">
                    {config.battery.seriesCount}S{config.battery.parallelCount}P Array ·{' '}
                    {config.battery.cellCount} × {config.battery.cellCapacityMah}mAh (
                    {config.battery.chemistry})
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="font-mono-tabular text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                  {!isOffline && socPct !== null ? `${socPct.toFixed(0)}%` : '--%'}
                </div>
                <div className="text-[11px] text-sb-muted">
                  {socPct !== null ? 'Est. SoC' : 'Uncalibrated'}
                </div>
              </div>
            </div>

            {/* State-of-Charge Gradient Bar */}
            <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full border border-sb bg-sb-input">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 transition-all duration-300"
                style={{ width: `${!isOffline && socPct !== null ? Math.max(4, Math.min(100, socPct)) : 0}%` }}
              />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-lg border border-sb bg-sb-surface-alt p-3">
                <div className="text-[11px] text-sb-muted">Pack Terminal</div>
                <div className="mt-1 font-mono-tabular text-sm font-bold text-sb-primary">
                  {batteryAnalysis.calibratedVoltage !== null && !isOffline
                    ? `${batteryAnalysis.calibratedVoltage.toFixed(2)} V`
                    : '--.-- V'}
                  {perCellV && !isOffline && (
                    <span className="ml-1.5 text-xs font-normal text-sb-muted">
                      ({perCellV}V/c)
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-sb bg-sb-surface-alt p-3">
                <div className="text-[11px] text-sb-muted">Usable Energy</div>
                <div className="mt-1 font-mono-tabular text-sm font-bold text-cyan-600 dark:text-cyan-400">
                  {batteryAnalysis.remainingEnergyWh !== null && !isOffline
                    ? `${batteryAnalysis.remainingEnergyWh.toFixed(1)} Wh`
                    : `${batteryAnalysis.healthAdjustedEnergyWh.toFixed(1)} Wh nom`}
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sb bg-sb-surface-alt px-3.5 py-2.5">
              <div className="flex items-center gap-2.5">
                <Hourglass className="h-4 w-4 shrink-0 text-cyan-500 dark:text-cyan-400" />
                <div>
                  <div className="text-[11px] text-sb-muted">Remaining Cold Hold</div>
                  <div className="font-mono-tabular text-sm font-semibold text-sb-primary">
                    {!isOffline
                      ? formatRuntimeHours(batteryAnalysis.estimatedRuntimeHours)
                      : 'Device Offline'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono-tabular text-[11px] text-sb-secondary">
                  @ {batteryAnalysis.activeLoadW.toFixed(1)}W Load
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('battery')}
                  className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                >
                  Analyze &rarr;
                </button>
              </div>
            </div>

            <p className="mt-3 text-center text-[11px] italic text-sb-muted">
              {batteryAnalysis.socNote}
            </p>
          </Panel>

          {/* Operational Action & Diagnostic Strips */}
          <div className="space-y-2.5">
            {/* Thermostat Profile Strip */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-sb bg-sb-surface px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sb bg-sb-surface-alt">
                  <SlidersHorizontal className="h-4 w-4 text-cyan-500 dark:text-cyan-400" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-sb-muted">Thermostat Profile</div>
                  <div className="truncate text-xs font-semibold text-cyan-600 dark:text-cyan-300">
                    Automatic Control ({config.tempMinC.toFixed(1)}°C–{config.tempMaxC.toFixed(1)}°C)
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0"
              >
                <span>Config</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Fault Diagnostics Strip */}
            <button
              type="button"
              onClick={() => onNavigate(unackAlerts.length > 0 ? 'alerts' : 'health')}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-sb bg-sb-surface px-4 py-3 text-left transition-colors hover:border-cyan-500/40"
            >
              <div className="flex min-w-0 items-center gap-3">
                {unackAlerts.length === 0 ? (
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
                )}
                <span className="truncate text-xs font-medium text-sb-primary">
                  {unackAlerts.length === 0
                    ? 'Zero unacknowledged critical faults detected'
                    : `${unackAlerts.length} unacknowledged system ${
                        unackAlerts.length === 1 ? 'alert' : 'alerts'
                      } active`}
                </span>
              </div>
              <span
                className={`font-mono-tabular text-xs font-semibold whitespace-nowrap shrink-0 ${
                  unackAlerts.length === 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {unackAlerts.length === 0 ? 'STATUS: OK' : 'REVIEW >'}
              </span>
            </button>

            {/* Direct ESP32 Link Strip */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-sb bg-sb-surface px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <Activity className="h-4 w-4 shrink-0 text-cyan-500 dark:text-cyan-400" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-sb-primary">Direct ESP32 Link</div>
                  <div className="truncate font-mono-tabular text-[11px] text-sb-muted">
                    ws://{config.esp32Ip}:{config.wsPort}/ · {connectionState}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={isLinkActive ? disconnect : manualReconnect}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isLinkActive
                    ? 'border border-sb bg-sb-surface-alt text-sb-primary hover:border-amber-500/50'
                    : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                }`}
              >
                {isLinkActive ? 'Pause' : 'Connect'}
              </button>
            </div>
          </div>

          {/* Live Temperature Stream Sparkline */}
          <Panel>
            <PanelHeader
              title="Live Temperature Stream"
              subtitle={
                simulationActive
                  ? 'Displaying isolated simulation test stream'
                  : 'Recent valid telemetry packets received from ESP32'
              }
              right={
                <button
                  type="button"
                  onClick={() => onNavigate('charts')}
                  className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                >
                  Full History
                </button>
              }
            />
            {recentChartData.length === 0 ? (
              <div className="flex h-44 items-center justify-center text-xs text-sb-muted">
                No telemetry packets recorded in current session yet.
              </div>
            ) : (
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={recentChartData}
                    margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="time"
                      stroke="#64748b"
                      tick={{ fontSize: 11, fill: 'var(--sb-text-muted)' }}
                      minTickGap={28}
                    />
                    <YAxis
                      stroke="#64748b"
                      tick={{ fontSize: 11, fill: 'var(--sb-text-muted)' }}
                      domain={['auto', 'auto']}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--sb-surface)',
                        borderColor: 'var(--sb-border)',
                        color: 'var(--sb-text-primary)',
                        fontSize: '12px',
                      }}
                    />
                    <ReferenceLine
                      y={config.tempMaxC}
                      stroke="#F59E0B"
                      strokeDasharray="4 4"
                    />
                    <ReferenceLine
                      y={config.tempMinC}
                      stroke="#14B8A6"
                      strokeDasharray="4 4"
                    />
                    <Line
                      type="monotone"
                      dataKey="temp"
                      name="Temp (°C)"
                      stroke="#22D3EE"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
};

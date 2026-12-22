import React from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import { Panel, PanelHeader } from '../components/UiPrimitives';
import type { UseSaveBoxTelemetryReturn } from '../hooks/useSaveBoxTelemetry';
import { getWifiQualityLabel } from '../shared/telemetry';

interface HealthViewProps {
  telemetry: UseSaveBoxTelemetryReturn;
}

type SubsystemState = 'HEALTHY' | 'WARNING' | 'CRITICAL' | 'UNVERIFIED';

export const HealthView: React.FC<HealthViewProps> = ({ telemetry }) => {
  const {
    config,
    connectionState,
    operatingMode,
    latest,
    stats,
    batteryAnalysis,
    coolingCycles,
  } = telemetry;

  const [nowMs, setNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const isOffline = operatingMode === 'DEVICE OFFLINE';
  const wifi = getWifiQualityLabel(latest?.wifi_rssi ?? null);
  const freshnessMs = stats.lastPacketAt ? Math.max(0, nowMs - stats.lastPacketAt) : null;

  const activeCycle = coolingCycles.find((c) => c.endedAt === null);
  const peltierThermalDropConfirmed =
    activeCycle &&
    activeCycle.tempBeforeC !== null &&
    activeCycle.tempAfterC !== null &&
    activeCycle.tempAfterC <= activeCycle.tempBeforeC - 0.2;

  const checks: Array<{
    component: string;
    state: SubsystemState;
    commandedStatus: string;
    verificationBasis: string;
    detail: string;
  }> = [
    {
      component: 'DS18B20 Temperature Sensor',
      state: isOffline
        ? 'UNVERIFIED'
        : latest?.sensor_error || !latest?.temperature_valid
        ? 'CRITICAL'
        : 'HEALTHY',
      commandedStatus: latest?.temperature_valid ? 'Valid Flag True' : 'Invalid / Fault',
      verificationBasis: 'Independently verified by 1-Wire CRC/range check in ESP32',
      detail: isOffline
        ? 'Cannot verify sensor while device is offline.'
        : latest?.sensor_error || !latest?.temperature_valid
        ? 'Sensor reported fault or disconnected (-127°C).'
        : `Reading ${latest?.temperature_c?.toFixed(2)}°C cleanly.`,
    },
    {
      component: 'Battery Voltage Monitor',
      state: isOffline
        ? 'UNVERIFIED'
        : latest?.low_battery || batteryAnalysis.lowBatteryRisk === 'HIGH'
        ? 'CRITICAL'
        : batteryAnalysis.lowBatteryRisk === 'MODERATE'
        ? 'WARNING'
        : 'HEALTHY',
      commandedStatus:
        batteryAnalysis.calibratedVoltage !== null && !isOffline
          ? `${batteryAnalysis.calibratedVoltage.toFixed(2)} V`
          : 'Unavailable',
      verificationBasis: 'ADC voltage divider reading only (no current/shunt verification)',
      detail:
        batteryAnalysis.lowBatteryRisk === 'HIGH'
          ? `Voltage at or below ${config.battery.lowVoltageThreshold.toFixed(2)}V cutoff warning.`
          : 'Pack voltage within nominal operating band.',
    },
    {
      component: 'Peltier Cooling Module',
      state: isOffline
        ? 'UNVERIFIED'
        : latest?.peltier
        ? peltierThermalDropConfirmed
          ? 'HEALTHY'
          : 'UNVERIFIED'
        : 'HEALTHY',
      commandedStatus: isOffline ? 'Offline' : latest?.peltier ? 'GPIO Commanded ON' : 'GPIO Standby OFF',
      verificationBasis: latest?.peltier
        ? peltierThermalDropConfirmed
          ? 'Thermal drop observed across chamber DS18B20'
          : 'Commanded ON via telemetry; no current sensor to verify Peltier draw directly'
        : 'Output inactive',
      detail: latest?.peltier
        ? peltierThermalDropConfirmed
          ? 'Chamber temperature dropped during active cycle, corroborating cooling.'
          : 'GPIO state is active. Monitor temperature trend to verify physical heat transfer.'
        : 'Peltier SSR output is off.',
    },
    {
      component: 'Cooling Fan Assembly',
      state: isOffline ? 'UNVERIFIED' : latest?.fan ? 'UNVERIFIED' : 'HEALTHY',
      commandedStatus: isOffline
        ? 'Offline'
        : latest?.cooldown
        ? `Cooldown (${latest.cooldown_seconds}s)`
        : latest?.fan
        ? 'GPIO Commanded ON'
        : 'GPIO OFF',
      verificationBasis: latest?.fan
        ? 'Controller output active — no tachometer/RPM sensor in ESP32 protocol'
        : 'Output inactive',
      detail: latest?.fan
        ? 'ESP32 reports fan output energized. Physical impeller spin is not directly sensed via tachometer.'
        : 'Fan output is de-energized.',
    },
    {
      component: 'ESP32 WebSocket Connectivity',
      state:
        connectionState === 'CONNECTED'
          ? stats.packetsReceived === 0
            ? 'WARNING'
            : 'HEALTHY'
          : connectionState === 'STALE' || connectionState === 'CONNECTING'
          ? 'WARNING'
          : 'CRITICAL',
      commandedStatus: connectionState,
      verificationBasis: 'Live WebSocket frame reception & heartbeat timeout',
      detail:
        stats.lastProtocolError ||
        (connectionState === 'CONNECTED' && stats.packetsReceived === 0
          ? `Socket open to ws://${config.esp32Ip}:${config.wsPort}/, awaiting first JSON telemetry broadcast from ESP32.`
          : `Connected to ws://${config.esp32Ip}:${config.wsPort}/ (${stats.packetsReceived} packets received).`),
    },
    {
      component: 'Wi-Fi Signal Strength',
      state:
        isOffline || latest?.wifi_rssi === null
          ? 'UNVERIFIED'
          : (latest?.wifi_rssi ?? -100) < -80
          ? 'WARNING'
          : 'HEALTHY',
      commandedStatus:
        latest?.wifi_rssi !== null && latest?.wifi_rssi !== undefined && !isOffline
          ? `${latest.wifi_rssi} dBm (${wifi.label})`
          : 'Unavailable',
      verificationBasis: 'ESP32 STA RSSI telemetry',
      detail:
        (latest?.wifi_rssi ?? 0) < -80
          ? 'Signal weak (< -80 dBm); packet loss or disconnects more likely.'
          : 'Wi-Fi link margin adequate for WebSocket streaming.',
    },
    {
      component: 'Telemetry Data Freshness',
      state:
        freshnessMs === null
          ? 'CRITICAL'
          : freshnessMs > config.staleThresholdMs
          ? 'CRITICAL'
          : freshnessMs > config.staleThresholdMs * 0.6
          ? 'WARNING'
          : 'HEALTHY',
      commandedStatus:
        freshnessMs !== null ? `${Math.round(freshnessMs / 1000)}s since packet` : 'Never received',
      verificationBasis: `Threshold ${Math.round(config.staleThresholdMs / 1000)}s`,
      detail:
        stats.malformedPackets > 0
          ? `${stats.malformedPackets} malformed JSON packets rejected.${stats.lastRawFrame ? ` Last frame: ${stats.lastRawFrame}` : ''}`
          : stats.lastRawFrame
          ? `Last valid frame: ${stats.lastRawFrame}`
          : 'No telemetry frames received in current session.',
    },
    {
      component: 'Overall Cooling System',
      state:
        operatingMode === 'SENSOR ERROR' ||
        operatingMode === 'LOW BATTERY' ||
        operatingMode === 'DEVICE OFFLINE'
          ? 'CRITICAL'
          : operatingMode === 'FAN COOLDOWN'
          ? 'WARNING'
          : 'HEALTHY',
      commandedStatus: operatingMode,
      verificationBasis: 'Composite telemetry evaluation',
      detail: `Current derived operational mode: ${operatingMode}.`,
    },
  ];

  const renderBadge = (state: SubsystemState) => {
    if (state === 'HEALTHY') {
      return (
        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Healthy
        </span>
      );
    }
    if (state === 'WARNING') {
      return (
        <span className="inline-flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
          <AlertTriangle className="h-3.5 w-3.5" />
          Warning
        </span>
      );
    }
    if (state === 'CRITICAL') {
      return (
        <span className="inline-flex items-center gap-1.5 font-medium text-rose-600 dark:text-rose-400">
          <XCircle className="h-3.5 w-3.5" />
          Fault / Offline
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-cyan-600 dark:text-cyan-300">
        <HelpCircle className="h-3.5 w-3.5" />
        Unverified Output
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader
          title="Subsystem Health & Verification Matrix"
          subtitle="Explicitly distinguishes controller GPIO output flags from independently verified physical operation"
        />

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-sb text-sb-muted">
                <th className="py-2.5 pr-4 font-medium">Subsystem</th>
                <th className="py-2.5 pr-4 font-medium">Health State</th>
                <th className="py-2.5 pr-4 font-medium">Reported Telemetry</th>
                <th className="py-2.5 pr-4 font-medium">Verification Basis</th>
                <th className="py-2.5 font-medium">Diagnostic Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-500/20">
              {checks.map((row) => (
                <tr key={row.component} className="align-top">
                  <td className="py-3 pr-4 font-medium text-sb-primary whitespace-nowrap">
                    {row.component}
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap">{renderBadge(row.state)}</td>
                  <td className="py-3 pr-4 font-mono-tabular text-sb-secondary whitespace-nowrap">
                    {row.commandedStatus}
                  </td>
                  <td className="py-3 pr-4 text-sb-secondary">{row.verificationBasis}</td>
                  <td className="py-3 text-sb-muted">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};

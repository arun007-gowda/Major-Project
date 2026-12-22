import React, { useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Database, FlaskConical, Info, Trash2, XCircle } from 'lucide-react';
import { Panel, PanelHeader } from '../components/UiPrimitives';
import type { SimulationScenario, UseSaveBoxTelemetryReturn } from '../hooks/useSaveBoxTelemetry';
import type { AlertSeverity } from '../shared/telemetry';

interface AlertsAndTestViewProps {
  telemetry: UseSaveBoxTelemetryReturn;
}

export const AlertsAndTestView: React.FC<AlertsAndTestViewProps> = ({ telemetry }) => {
  const {
    alerts,
    alertStorage,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    clearAcknowledgedAlerts,
    clearAllAlerts,
    simulationActive,
    simulationScenario,
    toggleSimulation,
    setSimulationScenario,
    triggerMalformedPacketTest,
    triggerRestartTest,
    stats,
  } = telemetry;

  const [severityFilter, setSeverityFilter] = useState<'ALL' | AlertSeverity | 'UNACK'>('ALL');

  const filteredAlerts = alerts.filter((a) => {
    if (severityFilter === 'UNACK') return !a.acknowledged;
    if (severityFilter === 'ALL') return true;
    return a.severity === severityFilter;
  });

  const storagePct = Math.min(
    100,
    Math.round((alertStorage.count / Math.max(1, alertStorage.threshold)) * 100)
  );
  const storageBarColor =
    storagePct >= 90
      ? '[&::-webkit-progress-value]:bg-rose-500 [&::-moz-progress-bar]:bg-rose-500'
      : storagePct >= 75
      ? '[&::-webkit-progress-value]:bg-amber-500 [&::-moz-progress-bar]:bg-amber-500'
      : '[&::-webkit-progress-value]:bg-cyan-500 [&::-moz-progress-bar]:bg-cyan-500';
  const storageLabel =
    alertStorage.storageProvider === 'supabase' ? 'Cloud: Supabase' : 'Storage: Local Backup';

  const scenarios: Array<{ id: SimulationScenario; label: string; detail: string }> = [
    {
      id: 'NORMAL_COOLING',
      label: 'Normal Cooling Cycle',
      detail: 'Alternates Peltier active cooling (16.4°C → 12.5°C) and 60s fan cooldown.',
    },
    {
      id: 'HIGH_TEMP_ALARM',
      label: 'High Temperature Fault',
      detail: 'Sends 17.6°C above 15°C threshold while Peltier attempts recovery.',
    },
    {
      id: 'LOW_BATTERY_FAULT',
      label: 'Low Battery Fault',
      detail: 'Simulates 6.15V pack voltage and low_battery=true flag.',
    },
    {
      id: 'SENSOR_ERROR',
      label: 'DS18B20 Sensor Error',
      detail: 'Simulates -127.0°C, temperature_valid=false, sensor_error=true.',
    },
    {
      id: 'FAN_COOLDOWN',
      label: '60s Fan Cooldown',
      detail: 'Simulates Peltier OFF with active 60-second fan purge countdown.',
    },
    {
      id: 'WEAK_WIFI',
      label: 'Weak Wi-Fi RSSI',
      detail: 'Simulates -86 dBm weak Wi-Fi link warning.',
    },
    {
      id: 'STALE_FREEZE',
      label: 'Stale Telemetry Freeze',
      detail: 'Halts simulated packets so stale watchdog triggers after threshold.',
    },
  ];

  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader
          title="System Alert Center"
          subtitle="Deduplicated fault & operational event log (ongoing faults trigger once until cleared)"
          right={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={acknowledgeAllAlerts}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sb bg-sb-surface-alt px-3 py-1.5 text-xs font-medium text-sb-primary hover:border-cyan-500/50 whitespace-nowrap shrink-0"
              >
                <Check className="h-3.5 w-3.5" />
                Acknowledge All
              </button>
              <button
                type="button"
                onClick={clearAcknowledgedAlerts}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sb bg-sb-surface-alt px-3 py-1.5 text-xs font-medium text-sb-secondary hover:border-cyan-500/50 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Acknowledged
              </button>
              <button
                type="button"
                onClick={() => {
                  void clearAllAlerts();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear All
              </button>
            </div>
          }
        />

        <div className="mb-4 rounded-lg border border-sb bg-sb-input px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-medium text-sb-primary">
              <Database className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span>Stored Risk &amp; Alert Logs</span>
              <span className="font-mono-tabular font-semibold">
                {alertStorage.count} / {alertStorage.threshold}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-sb-muted">
              <span className="font-medium text-sb-secondary">{storageLabel}</span>
              <span aria-hidden="true">·</span>
              <span>Auto-deletes all stored records at {alertStorage.threshold} entries</span>
              {alertStorage.wipeCount > 0 && alertStorage.lastWipedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    Last auto-clear: {new Date(alertStorage.lastWipedAt).toLocaleString()}
                  </span>
                </>
              )}
            </div>
          </div>
          <progress
            value={Math.min(alertStorage.count, alertStorage.threshold)}
            max={Math.max(1, alertStorage.threshold)}
            aria-label={`Stored risk and alert logs: ${alertStorage.count} of ${alertStorage.threshold}`}
            className={`mt-2 block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-slate-500/20 [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:transition-all [&::-webkit-progress-value]:duration-300 [&::-moz-progress-bar]:rounded-full ${storageBarColor}`}
          />
          {alertStorage.syncWarning && (
            <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300">
              {alertStorage.syncWarning}
            </p>
          )}
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-1 rounded-lg border border-sb bg-sb-input p-1 w-fit">
          {(['ALL', 'UNACK', 'CRITICAL', 'WARNING', 'INFO'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSeverityFilter(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                severityFilter === tab
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-sb-muted hover:text-sb-primary'
              }`}
            >
              {tab === 'ALL'
                ? `All (${alerts.length})`
                : tab === 'UNACK'
                ? `Unacknowledged (${alerts.filter((a) => !a.acknowledged).length})`
                : tab}
            </button>
          ))}
        </div>

        <div className="divide-y divide-slate-500/20">
          {filteredAlerts.length === 0 ? (
            <div className="py-10 text-center text-xs text-sb-muted">
              No alerts match the active filter.
            </div>
          ) : (
            filteredAlerts.slice(0, 50).map((alert) => {
              const Icon =
                alert.severity === 'CRITICAL'
                  ? XCircle
                  : alert.severity === 'WARNING'
                  ? AlertTriangle
                  : Info;
              const tone =
                alert.severity === 'CRITICAL'
                  ? 'text-rose-600 dark:text-rose-400'
                  : alert.severity === 'WARNING'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-cyan-600 dark:text-cyan-400';

              return (
                <div
                  key={alert.id}
                  className="flex flex-wrap items-start justify-between gap-4 py-3 text-xs"
                >
                  <div className="flex items-start gap-3">
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`font-semibold ${tone}`}>{alert.severity}</span>
                        <span className="text-sb-muted" aria-hidden="true">·</span>
                        <span className="font-semibold text-sb-primary">{alert.title}</span>
                        <span className="text-sb-muted" aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-sb-muted">
                          {new Date(alert.timestamp).toLocaleString()}
                        </span>
                        {alert.isSimulated && (
                          <>
                            <span className="text-sb-muted" aria-hidden="true">·</span>
                            <span className="text-amber-600 dark:text-amber-400">Simulated Test</span>
                          </>
                        )}
                        {alert.resolved && (
                          <>
                            <span className="text-sb-muted" aria-hidden="true">·</span>
                            <span className="text-emerald-600 dark:text-emerald-400">Cleared</span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 text-sb-secondary">{alert.message}</p>
                    </div>
                  </div>

                  {alert.acknowledged ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-sb-muted whitespace-nowrap">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Acknowledged
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => acknowledgeAlert(alert.id)}
                      className="rounded-md border border-sb bg-sb-surface-alt px-3 py-1 text-xs font-medium text-sb-primary hover:border-cyan-500/50 whitespace-nowrap shrink-0"
                    >
                      Acknowledge
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title="Development & Protocol Verification Simulator"
          subtitle="Isolated test harness for verifying UI, alerts, and fault detection without live ESP32 hardware"
          right={
            <button
              type="button"
              onClick={() => toggleSimulation(!simulationActive)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                simulationActive
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'border border-sb bg-sb-surface-alt text-sb-primary hover:border-cyan-500/50'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              {simulationActive ? 'Stop Simulation & Reconnect Hardware' : 'Enable Simulation Test Mode'}
            </button>
          }
        />

        <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
          Simulation mode is strictly tagged (<code>isSimulated=true</code>) and isolated from real
          hardware telemetry exports by default. Turn off Simulation Mode to resume live Wi-Fi WebSocket
          connection to your ESP32.
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {scenarios.map((sc) => {
            const selected = simulationActive && simulationScenario === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                disabled={!simulationActive}
                onClick={() => setSimulationScenario(sc.id)}
                className={`rounded-lg border p-3.5 text-left transition-colors ${
                  selected
                    ? 'border-cyan-500 bg-cyan-500/15'
                    : simulationActive
                    ? 'border-sb bg-sb-input hover:border-cyan-500/50'
                    : 'border-sb bg-sb-input opacity-55 cursor-not-allowed'
                }`}
              >
                <div className="text-xs font-semibold text-sb-primary">{sc.label}</div>
                <div className="mt-1 text-[11px] leading-relaxed text-sb-muted">{sc.detail}</div>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-sb pt-4">
          <button
            type="button"
            disabled={!simulationActive}
            onClick={triggerMalformedPacketTest}
            className="rounded-lg border border-sb bg-sb-surface-alt px-3.5 py-2 text-xs font-medium text-sb-primary hover:border-cyan-500/50 disabled:opacity-45"
          >
            Inject Malformed JSON Frame
          </button>
          <button
            type="button"
            disabled={!simulationActive}
            onClick={triggerRestartTest}
            className="rounded-lg border border-sb bg-sb-surface-alt px-3.5 py-2 text-xs font-medium text-sb-primary hover:border-cyan-500/50 disabled:opacity-45"
          >
            Inject ESP32 Uptime Reset
          </button>
          <span className="ml-auto font-mono-tabular text-xs text-sb-muted">
            Malformed rejected: {stats.malformedPackets} · Reconnect attempts: {stats.reconnectAttempts}
          </span>
        </div>
      </Panel>
    </div>
  );
};

import React from 'react';
import { AnalysisPieCard, type PieSliceItem } from '../components/AnalysisPieCard';
import { CoolingFanVisual, PeltierVisual } from '../components/CoolingVisuals';
import { ConfidenceText, Panel, PanelHeader } from '../components/UiPrimitives';
import type { UseSaveBoxTelemetryReturn } from '../hooks/useSaveBoxTelemetry';
import { formatDurationMs } from '../shared/telemetry';

interface CoolingViewProps {
  telemetry: UseSaveBoxTelemetryReturn;
}

export const CoolingView: React.FC<CoolingViewProps> = ({ telemetry }) => {
  const { config, latest, records, operatingMode, coolingCycles, fanCycles } = telemetry;
  const isOffline = operatingMode === 'DEVICE OFFLINE';

  const activeCoolingCycle = coolingCycles.find((c) => c.endedAt === null) ?? null;
  const activeFanCycle = fanCycles.find((c) => c.endedAt === null) ?? null;
  const cooldownPct =
    latest?.cooldown && config.firmwareCooldownSeconds > 0
      ? Math.min(100, Math.round((latest.cooldown_seconds / config.firmwareCooldownSeconds) * 100))
      : 0;

  const dutySlices = React.useMemo<PieSliceItem[]>(() => {
    let activeCool = 0;
    let fanCooldownOnly = 0;
    let standby = 0;
    for (const r of records) {
      if (r.peltier) activeCool++;
      else if (r.cooldown || r.fan) fanCooldownOnly++;
      else standby++;
    }
    return [
      { name: 'Active Peltier Cooling', value: activeCool, color: '#06B6D4' },
      { name: 'Fan / Cooldown Purge', value: fanCooldownOnly, color: '#F59E0B' },
      { name: 'Idle Standby', value: standby, color: '#10B981' },
    ];
  }, [records]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sb bg-sb-surface-alt px-4 py-3 text-xs text-sb-secondary">
        <span>
          Peltier and cooling fan states are driven exclusively by live ESP32 hardware telemetry.
          Manual GPIO override commands are disabled because the firmware operates autonomously without bidirectional command acknowledgment.
        </span>
        <ConfidenceText level={isOffline ? 'Insufficient data' : 'Confirmed telemetry'} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Peltier Thermoelectric Module"
            subtitle="Active SSR-switched cooling element telemetry"
          />
          <PeltierVisual active={Boolean(latest?.peltier)} offline={isOffline} />

          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-sb pt-4 text-xs">
            <div>
              <dt className="text-sb-muted">Peltier Output</dt>
              <dd className="mt-0.5 font-mono-tabular font-semibold text-sb-primary">
                {isOffline ? 'OFFLINE' : latest?.peltier ? 'ON (Active)' : 'OFF (Standby)'}
              </dd>
            </div>
            <div>
              <dt className="text-sb-muted">Cooling Cycles Recorded</dt>
              <dd className="mt-0.5 font-mono-tabular font-semibold text-sb-primary">
                {coolingCycles.length}
              </dd>
            </div>
            <div>
              <dt className="text-sb-muted">Activation Time</dt>
              <dd className="mt-0.5 font-mono-tabular text-sb-secondary">
                {activeCoolingCycle
                  ? new Date(activeCoolingCycle.startedAt).toLocaleTimeString()
                  : coolingCycles[0]
                  ? new Date(coolingCycles[0].startedAt).toLocaleTimeString()
                  : '--'}
              </dd>
            </div>
            <div>
              <dt className="text-sb-muted">Current / Last Duration</dt>
              <dd className="mt-0.5 font-mono-tabular text-sb-secondary">
                {activeCoolingCycle
                  ? formatDurationMs(activeCoolingCycle.durationSec * 1000)
                  : coolingCycles[0]
                  ? formatDurationMs(coolingCycles[0].durationSec * 1000)
                  : '--'}
              </dd>
            </div>
            <div>
              <dt className="text-sb-muted">Temp Before / After</dt>
              <dd className="mt-0.5 font-mono-tabular text-sb-secondary">
                {coolingCycles[0]
                  ? `${coolingCycles[0].tempBeforeC?.toFixed(1) ?? '--'}°C → ${
                      coolingCycles[0].tempAfterC?.toFixed(1) ?? '--'
                    }°C`
                  : '--'}
              </dd>
            </div>
            <div>
              <dt className="text-sb-muted">Cooling Response Time</dt>
              <dd className="mt-0.5 font-mono-tabular text-sb-secondary">
                {coolingCycles[0]?.responseTimeSec !== null &&
                coolingCycles[0]?.responseTimeSec !== undefined
                  ? `${coolingCycles[0].responseTimeSec}s to band`
                  : 'Pending target'}
              </dd>
            </div>
          </dl>
        </Panel>

        <Panel>
          <PanelHeader
            title="Cooling Fan & Cooldown Timer"
            subtitle={`Firmware reference cooldown duration: ${config.firmwareCooldownSeconds}s`}
          />
          <CoolingFanVisual
            fanOn={Boolean(latest?.fan)}
            cooldown={Boolean(latest?.cooldown)}
            cooldownSeconds={latest?.cooldown_seconds ?? 0}
            offline={isOffline}
          />

          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-sb-muted">Cooldown Purge Progress</span>
              <span className="font-mono-tabular text-amber-600 dark:text-amber-300">
                {latest?.cooldown ? `${latest.cooldown_seconds}s remaining` : 'Inactive'}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-sb-input border border-sb">
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${cooldownPct}%` }}
              />
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-sb pt-4 text-xs">
            <div>
              <dt className="text-sb-muted">Fan Status</dt>
              <dd className="mt-0.5 font-mono-tabular font-semibold text-sb-primary">
                {isOffline ? 'OFFLINE' : latest?.fan ? 'ON (Running)' : 'OFF (Static)'}
              </dd>
            </div>
            <div>
              <dt className="text-sb-muted">Total Fan Cycles</dt>
              <dd className="mt-0.5 font-mono-tabular font-semibold text-sb-primary">
                {fanCycles.length}
              </dd>
            </div>
            <div>
              <dt className="text-sb-muted">Active / Last Duration</dt>
              <dd className="mt-0.5 font-mono-tabular text-sb-secondary">
                {activeFanCycle
                  ? formatDurationMs(activeFanCycle.durationSec * 1000)
                  : fanCycles[0]
                  ? formatDurationMs(fanCycles[0].durationSec * 1000)
                  : '--'}
              </dd>
            </div>
            <div>
              <dt className="text-sb-muted">Firmware Parameter</dt>
              <dd className="mt-0.5 text-sb-secondary">
                {config.firmwareCooldownSeconds}s reference (read-only)
              </dd>
            </div>
          </dl>
        </Panel>
      </div>

      <AnalysisPieCard
        title="Thermal Actuator Duty Cycle Analysis"
        subtitle={`Proportional cooling vs. fan cooldown vs. standby across ${records.length} telemetry frames`}
        slices={dutySlices}
        unit="pkts"
        centerValue={records.length > 0 ? `${records.length}` : '0'}
        centerLabel="Samples"
        emptyMessage="Waiting for ESP32 telemetry packets to chart actuator duty share."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Peltier Cooling Activity History" subtitle="Detected Peltier ON/OFF cycles" />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-sb text-sb-muted">
                  <th className="py-2 pr-3 font-medium">Started</th>
                  <th className="py-2 pr-3 font-medium text-right">Duration</th>
                  <th className="py-2 pr-3 font-medium text-right">Before</th>
                  <th className="py-2 font-medium text-right">After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-500/20 font-mono-tabular">
                {coolingCycles.slice(0, 10).map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 pr-3 text-sb-secondary">
                      {new Date(c.startedAt).toLocaleTimeString()}
                    </td>
                    <td className="py-2 pr-3 text-right text-sb-primary">
                      {c.durationSec}s
                    </td>
                    <td className="py-2 pr-3 text-right text-sb-secondary">
                      {c.tempBeforeC !== null ? `${c.tempBeforeC.toFixed(1)}°C` : '--'}
                    </td>
                    <td className="py-2 text-right text-cyan-600 dark:text-cyan-300">
                      {c.tempAfterC !== null ? `${c.tempAfterC.toFixed(1)}°C` : '--'}
                    </td>
                  </tr>
                ))}
                {coolingCycles.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center font-sans text-sb-muted">
                      No cooling cycles observed in this session yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Fan Activation History" subtitle="Detected fan & cooldown intervals" />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-sb text-sb-muted">
                  <th className="py-2 pr-3 font-medium">Started</th>
                  <th className="py-2 pr-3 font-medium text-right">Duration</th>
                  <th className="py-2 pr-3 font-medium">Cooldown</th>
                  <th className="py-2 font-medium text-right">Peak Rem.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-500/20 font-mono-tabular">
                {fanCycles.slice(0, 10).map((f) => (
                  <tr key={f.id}>
                    <td className="py-2 pr-3 text-sb-secondary">
                      {new Date(f.startedAt).toLocaleTimeString()}
                    </td>
                    <td className="py-2 pr-3 text-right text-sb-primary">{f.durationSec}s</td>
                    <td className="py-2 pr-3 text-sb-secondary">
                      {f.cooldownTriggered ? 'Yes' : 'No'}
                    </td>
                    <td className="py-2 text-right text-amber-600 dark:text-amber-300">{f.maxCooldownSec}s</td>
                  </tr>
                ))}
                {fanCycles.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center font-sans text-sb-muted">
                      No fan activations observed in this session yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
};

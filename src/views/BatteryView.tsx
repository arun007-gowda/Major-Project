import React, { useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnalysisPieCard, type PieSliceItem } from '../components/AnalysisPieCard';
import { ConfidenceText, Panel, PanelHeader } from '../components/UiPrimitives';
import type { UseSaveBoxTelemetryReturn } from '../hooks/useSaveBoxTelemetry';
import { formatRuntimeHours } from '../shared/telemetry';

interface BatteryViewProps {
  telemetry: UseSaveBoxTelemetryReturn;
  onNavigate: (tab: string) => void;
}

export const BatteryView: React.FC<BatteryViewProps> = ({ telemetry, onNavigate }) => {
  const { config, updateConfig, latest, records, batteryAnalysis, operatingMode } = telemetry;
  const isOffline = operatingMode === 'DEVICE OFFLINE';

  const [measuredLoadInput, setMeasuredLoadInput] = useState<string>(
    config.battery.measuredAvgLoadW !== null ? String(config.battery.measuredAvgLoadW) : ''
  );

  const chartData = records.slice(-180).map((r) => ({
    time: new Date(r.receivedAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    voltage: r.calibratedVoltage,
    runtime: r.estimatedBackupHours,
  }));

  const energySlices = React.useMemo<PieSliceItem[]>(() => {
    if (batteryAnalysis.remainingEnergyWh === null || isOffline) return [];
    const remaining = Math.max(0, batteryAnalysis.remainingEnergyWh);
    const discharged = Math.max(0, batteryAnalysis.healthAdjustedEnergyWh - remaining);
    const sohLoss = Math.max(0, batteryAnalysis.nominalPackEnergyWh - batteryAnalysis.healthAdjustedEnergyWh);
    const list: PieSliceItem[] = [
      {
        name: 'Remaining Usable Energy',
        value: Number(remaining.toFixed(2)),
        color: '#10B981',
        displayValue: `${remaining.toFixed(1)} Wh`,
      },
      {
        name: 'Discharged Capacity',
        value: Number(discharged.toFixed(2)),
        color: '#475569',
        displayValue: `${discharged.toFixed(1)} Wh`,
      },
    ];
    if (sohLoss > 0.05) {
      list.push({
        name: 'SOH Health Loss',
        value: Number(sohLoss.toFixed(2)),
        color: '#F59E0B',
        displayValue: `${sohLoss.toFixed(1)} Wh`,
      });
    }
    return list;
  }, [batteryAnalysis, isOffline]);

  const loadSlices = React.useMemo<PieSliceItem[]>(() => {
    const peltierW = !isOffline && latest?.peltier ? config.battery.estimatedPeltierLoadW : 0;
    const fanW = !isOffline && latest?.fan ? config.battery.estimatedFanLoadW : 0;
    const baseW = config.battery.estimatedBaseLoadW;
    return [
      {
        name: 'Peltier TEC Array',
        value: Number(peltierW.toFixed(2)),
        color: '#06B6D4',
        displayValue: `${peltierW.toFixed(1)} W`,
      },
      {
        name: 'Cooling Exhaust Fan',
        value: Number(fanW.toFixed(2)),
        color: '#F59E0B',
        displayValue: `${fanW.toFixed(1)} W`,
      },
      {
        name: 'ESP32 Controller Base',
        value: Number(baseW.toFixed(2)),
        color: '#10B981',
        displayValue: `${baseW.toFixed(1)} W`,
      },
    ];
  }, [config.battery, latest, isOffline]);

  const handleApplyMeasuredLoad = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = measuredLoadInput.trim() === '' ? null : Number(measuredLoadInput);
    if (val !== null && (!Number.isFinite(val) || val <= 0)) return;
    await updateConfig({
      ...config,
      battery: {
        ...config.battery,
        measuredAvgLoadW: val,
      },
    });
  };

  return (
    <div className="space-y-6">
      {!batteryAnalysis.wiringValid && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <div className="font-semibold">Battery Topology Mismatch</div>
            <p className="mt-0.5 opacity-90">{batteryAnalysis.wiringWarning}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Panel>
          <div className="text-xs text-sb-muted">Pack Voltage (Calibrated)</div>
          <div className="mt-2 flex items-baseline">
            <span className="font-mono-tabular text-3xl font-semibold text-sb-primary">
              {batteryAnalysis.calibratedVoltage !== null && !isOffline
                ? batteryAnalysis.calibratedVoltage.toFixed(2)
                : '--.--'}
            </span>
            <span className="ml-1.5 font-mono text-xs text-sb-muted">V</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-sb-muted">
            <span>Factor ×{config.battery.voltageCalibrationFactor.toFixed(3)}</span>
            <ConfidenceText level={batteryAnalysis.calibratedVoltage !== null ? 'Confirmed telemetry' : 'Insufficient data'} />
          </div>
        </Panel>

        <Panel>
          <div className="text-xs text-sb-muted">Configured Pack Energy</div>
          <div className="mt-2 flex items-baseline">
            <span className="font-mono-tabular text-3xl font-semibold text-cyan-600 dark:text-cyan-300">
              {batteryAnalysis.healthAdjustedEnergyWh.toFixed(1)}
            </span>
            <span className="ml-1.5 font-mono text-xs text-sb-muted">Wh</span>
          </div>
          <div className="mt-2 text-[11px] text-sb-muted">
            <span className="font-mono-tabular">
              {config.battery.seriesCount}S{config.battery.parallelCount}P ·{' '}
              {batteryAnalysis.packNominalVoltage.toFixed(1)}V · {batteryAnalysis.packEffectiveAh.toFixed(1)}Ah
            </span>
          </div>
        </Panel>

        <Panel>
          <div className="text-xs text-sb-muted">Estimated State of Charge</div>
          <div className="mt-2 flex items-baseline">
            <span className="font-mono-tabular text-3xl font-semibold text-emerald-600 dark:text-emerald-300">
              {batteryAnalysis.estimatedSocPct !== null && !isOffline
                ? batteryAnalysis.estimatedSocPct.toFixed(1)
                : '--.-'}
            </span>
            <span className="ml-1.5 font-mono text-xs text-sb-muted">%</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px]">
            <span className="text-sb-muted">
              {batteryAnalysis.remainingEnergyWh !== null
                ? `${batteryAnalysis.remainingEnergyWh.toFixed(1)} Wh remaining`
                : 'Profile unvalidated'}
            </span>
            <ConfidenceText level={batteryAnalysis.socConfidence} />
          </div>
        </Panel>

        <Panel>
          <div className="text-xs text-sb-muted">Estimated Backup Runtime</div>
          <div className="mt-2 font-mono-tabular text-3xl font-semibold text-sb-primary">
            {!isOffline ? formatRuntimeHours(batteryAnalysis.estimatedRuntimeHours) : 'Offline'}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px]">
            <span className="text-sb-muted">
              Load: {batteryAnalysis.activeLoadW.toFixed(1)} W
            </span>
            <ConfidenceText level={batteryAnalysis.runtimeConfidence} />
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <AnalysisPieCard
          title="Pack Energy Reserve Breakdown"
          subtitle="Remaining usable vs. discharged energy (Wh)"
          slices={energySlices}
          unit="Wh"
          centerValue={
            batteryAnalysis.estimatedSocPct !== null && !isOffline
              ? `${batteryAnalysis.estimatedSocPct.toFixed(0)}%`
              : '--%'
          }
          centerLabel="Est. SoC"
          emptyMessage="Connect ESP32 and validate S/P battery chemistry profile below to view energy split."
          right={<ConfidenceText level={batteryAnalysis.socConfidence} />}
        />

        <AnalysisPieCard
          title="Active Subsystem Power Share"
          subtitle="Configured power draw allocation under current actuator state"
          slices={loadSlices}
          unit="W"
          centerValue={`${batteryAnalysis.activeLoadW.toFixed(1)}W`}
          centerLabel="Total Load"
          right={<ConfidenceText level={batteryAnalysis.loadConfidence} />}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-6">
          <PanelHeader
            title="Battery Pack Geometry & Health"
            subtitle="Separates individual cell aggregate capacity from actual S/P pack energy"
            right={
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                Edit Pack Config
              </button>
            }
          />
          <dl className="divide-y divide-slate-500/20 text-xs">
            <div className="flex justify-between py-2.5">
              <dt className="text-sb-muted">Cell Count &amp; Rating</dt>
              <dd className="font-mono-tabular text-sb-primary">
                {config.battery.cellCount} × {config.battery.cellCapacityMah} mAh
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-sb-muted">
                Aggregate Cell Capacity (at single-cell nominal V)
              </dt>
              <dd className="font-mono-tabular text-sb-secondary">
                {batteryAnalysis.aggregateCellCapacityMah.toLocaleString()} mAh (not pack Ah)
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-sb-muted">Series / Parallel Arrangement</dt>
              <dd className="font-mono-tabular text-sb-primary">
                {config.battery.seriesCount}S × {config.battery.parallelCount}P ({config.battery.chemistry})
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-sb-muted">Pack Voltage Window (Cutoff – Nominal – Full)</dt>
              <dd className="font-mono-tabular text-sb-primary">
                {batteryAnalysis.packCutoffVoltage.toFixed(1)}V ·{' '}
                {batteryAnalysis.packNominalVoltage.toFixed(1)}V ·{' '}
                {batteryAnalysis.packFullVoltage.toFixed(1)}V
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-sb-muted">Configured Battery Health (SOH)</dt>
              <dd className="font-mono-tabular text-sb-primary">
                {config.battery.batteryHealthPct}% ({batteryAnalysis.healthAdjustedEnergyWh.toFixed(1)} Wh usable)
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-sb-muted">Low Battery Risk</dt>
              <dd
                className={`font-semibold ${
                  batteryAnalysis.lowBatteryRisk === 'HIGH'
                    ? 'text-rose-600 dark:text-rose-400'
                    : batteryAnalysis.lowBatteryRisk === 'MODERATE'
                    ? 'text-amber-600 dark:text-amber-400'
                    : batteryAnalysis.lowBatteryRisk === 'LOW'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-sb-muted'
                }`}
              >
                {batteryAnalysis.lowBatteryRisk}
              </dd>
            </div>
            <div className="py-2.5">
              <dt className="text-sb-muted">Charging / Discharging Sensing</dt>
              <dd className="mt-1 text-sb-secondary">{batteryAnalysis.chargingStatusText}</dd>
            </div>
          </dl>
        </Panel>

        <Panel className="lg:col-span-6">
          <PanelHeader
            title="Estimated Backup-Time Calculator"
            subtitle="Runtime (h) = Remaining Usable Energy (Wh) / Average Load Power (W)"
            right={<ConfidenceText level={batteryAnalysis.runtimeConfidence} />}
          />

          <div className="rounded-lg border border-sb bg-sb-surface-alt p-3.5 text-xs text-sb-secondary">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-500 dark:text-cyan-400" />
              <div className="space-y-1">
                <p>{batteryAnalysis.socNote}</p>
                <p className="text-sb-muted">{batteryAnalysis.loadNote}</p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
            <div className="rounded-lg border border-sb p-3">
              <div className="text-sb-muted">Under Current Cooling Load</div>
              <div className="mt-1 font-mono-tabular text-xl font-semibold text-sb-primary">
                {formatRuntimeHours(batteryAnalysis.estimatedRuntimeHours)}
              </div>
              <div className="mt-1 font-mono-tabular text-[11px] text-sb-muted">
                At {batteryAnalysis.activeLoadW.toFixed(1)} W{' '}
                {latest?.peltier ? '(Peltier + Fan + Base)' : latest?.fan ? '(Fan + Base)' : '(Base)'}
              </div>
            </div>

            <div className="rounded-lg border border-sb p-3">
              <div className="text-sb-muted">Standby Idle Estimate</div>
              <div className="mt-1 font-mono-tabular text-xl font-semibold text-sb-primary">
                {formatRuntimeHours(batteryAnalysis.idleRuntimeHours)}
              </div>
              <div className="mt-1 font-mono-tabular text-[11px] text-sb-muted">
                At {config.battery.estimatedBaseLoadW.toFixed(1)} W controller base load
              </div>
            </div>
          </div>

          <form onSubmit={handleApplyMeasuredLoad} className="mt-4 flex flex-wrap items-end gap-3 border-t border-sb pt-4">
            <div className="flex-1 min-w-[200px]">
              <label htmlFor="measuredLoad" className="block text-xs text-sb-muted">
                Measured Average Load Power (W) — leave empty to use configured Peltier/Fan/Base estimates
              </label>
              <input
                id="measuredLoad"
                type="number"
                step="0.1"
                min="0.1"
                placeholder={`Auto (${batteryAnalysis.activeLoadW.toFixed(1)} W)`}
                value={measuredLoadInput}
                onChange={(e) => setMeasuredLoadInput(e.target.value)}
                className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-1.5 font-mono-tabular text-sm text-sb-primary focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap shrink-0"
            >
              Apply Load Value
            </button>
          </form>

          {!config.battery.socProfileValidated && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
              <span>
                SoC voltage profile is currently marked unvalidated. Validate in Settings after confirming S/P wiring.
              </span>
              <button
                type="button"
                onClick={() =>
                  updateConfig({
                    ...config,
                    battery: { ...config.battery, socProfileValidated: true },
                  })
                }
                className="rounded-md border border-amber-500/50 bg-amber-500/15 px-3 py-1 text-xs font-medium hover:bg-amber-500/25 whitespace-nowrap shrink-0"
              >
                Confirm {config.battery.seriesCount}S {config.battery.chemistry} Profile
              </button>
            </div>
          )}
        </Panel>
      </div>

      <Panel>
        <PanelHeader
          title="Battery Voltage & Runtime Trend"
          subtitle="Historical ESP32 battery voltage with low-voltage warning line"
        />
        {chartData.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-xs text-sb-muted">
            No voltage samples recorded yet.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="var(--sb-chart-grid)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 11, fill: 'var(--sb-text-muted)' }} minTickGap={30} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11, fill: 'var(--sb-text-muted)' }} domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--sb-surface)',
                    borderColor: 'var(--sb-border)',
                    color: 'var(--sb-text-primary)',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  y={config.battery.lowVoltageThreshold}
                  stroke="#EF4444"
                  strokeDasharray="4 4"
                  label={{
                    value: `Low ${config.battery.lowVoltageThreshold}V`,
                    fill: '#EF4444',
                    fontSize: 10,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="voltage"
                  name="Pack Voltage (V)"
                  stroke="#10B981"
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
  );
};

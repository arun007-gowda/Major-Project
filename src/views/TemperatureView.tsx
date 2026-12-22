import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnalysisPieCard, type PieSliceItem } from '../components/AnalysisPieCard';
import { TemperatureGauge } from '../components/TemperatureGauge';
import { ConfidenceText, Panel, PanelHeader } from '../components/UiPrimitives';
import type { UseSaveBoxTelemetryReturn } from '../hooks/useSaveBoxTelemetry';

interface TemperatureViewProps {
  telemetry: UseSaveBoxTelemetryReturn;
}

export const TemperatureView: React.FC<TemperatureViewProps> = ({ telemetry }) => {
  const { config, updateConfig, latest, records, operatingMode, temperatureAnalysis } = telemetry;
  const [minInput, setMinInput] = useState(String(config.tempMinC));
  const [maxInput, setMaxInput] = useState(String(config.tempMaxC));
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const chartData = records.slice(-180).map((r) => ({
    time: new Date(r.receivedAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    temp: r.temperature_valid && !r.sensor_error ? r.temperature_c : null,
  }));

  const thermalBreakdown = React.useMemo<PieSliceItem[]>(() => {
    let within = 0;
    let above = 0;
    let below = 0;
    let fault = 0;
    for (const r of records) {
      if (r.sensor_error || !r.temperature_valid || r.temperature_c === null) {
        fault++;
      } else if (r.temperature_c > config.tempMaxC) {
        above++;
      } else if (r.temperature_c < config.tempMinC) {
        below++;
      } else {
        within++;
      }
    }
    return [
      { name: `Within Target (${config.tempMinC.toFixed(1)}–${config.tempMaxC.toFixed(1)}°C)`, value: within, color: '#10B981' },
      { name: `Above Max (>${config.tempMaxC.toFixed(1)}°C)`, value: above, color: '#EF4444' },
      { name: `Below Min (<${config.tempMinC.toFixed(1)}°C)`, value: below, color: '#06B6D4' },
      { name: 'Sensor Fault / Invalid', value: fault, color: '#F59E0B' },
    ];
  }, [records, config.tempMinC, config.tempMaxC]);

  const handleThresholdSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const minVal = Number(minInput);
    const maxVal = Number(maxInput);
    if (!Number.isFinite(minVal) || !Number.isFinite(maxVal) || minVal >= maxVal) {
      setSavedNotice('Minimum temperature must be strictly less than maximum temperature.');
      return;
    }
    await updateConfig({ ...config, tempMinC: minVal, tempMaxC: maxVal });
    setSavedNotice('Dashboard monitoring thresholds updated (ESP32 firmware thresholds unchanged).');
    window.setTimeout(() => setSavedNotice(null), 4000);
  };

  const rangeBadgeText =
    temperatureAnalysis.rangeState === 'ABOVE_RANGE'
      ? 'Above target range'
      : temperatureAnalysis.rangeState === 'BELOW_RANGE'
      ? 'Below target range'
      : temperatureAnalysis.rangeState === 'WITHIN_RANGE'
      ? 'Within configured range'
      : temperatureAnalysis.rangeState === 'SENSOR_ERROR'
      ? 'Sensor fault detected'
      : 'Awaiting telemetry';

  const rangeBadgeColor =
    temperatureAnalysis.rangeState === 'WITHIN_RANGE'
      ? 'text-emerald-600 dark:text-emerald-400'
      : temperatureAnalysis.rangeState === 'ABOVE_RANGE' ||
        temperatureAnalysis.rangeState === 'SENSOR_ERROR'
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-amber-600 dark:text-amber-400';

  return (
    <div className="space-y-6">
      {(latest?.sensor_error || (latest && !latest.temperature_valid)) && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/50 bg-rose-500/10 p-4"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500 dark:text-rose-400" />
          <div>
            <h2 className="text-sm font-semibold text-rose-700 dark:text-rose-200">
              DS18B20 Temperature Sensor Fault
            </h2>
            <p className="mt-1 text-xs text-rose-600 dark:text-rose-300/85">
              The ESP32 telemetry reports <code>sensor_error={String(latest.sensor_error)}</code> and{' '}
              <code>temperature_valid={String(latest.temperature_valid)}</code>. Check 1-Wire probe
              continuity, pull-up resistor, and waterproofing before relying on chamber readings.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Panel className="flex flex-col items-center justify-between lg:col-span-4">
          <div className="w-full">
            <PanelHeader
              title="Live Temperature Gauge"
              subtitle="Reference firmware defaults: 12.0°C – 15.0°C"
            />
          </div>
          <TemperatureGauge
            temperatureC={latest?.temperature_c ?? null}
            temperatureValid={latest?.temperature_valid ?? false}
            sensorError={latest?.sensor_error ?? false}
            minTargetC={config.tempMinC}
            maxTargetC={config.tempMaxC}
            operatingMode={operatingMode}
            size={236}
          />
          <div className="mt-4 w-full border-t border-sb pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-sb-muted">Range Evaluation</span>
              <span className={`font-semibold ${rangeBadgeColor}`}>{rangeBadgeText}</span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-sb-muted">
              Note: 12°C–15°C thresholds are configurable operational reference values and do not
              certify storage suitability for any specific pharmaceutical or biological payload.
            </p>
          </div>
        </Panel>

        <div className="space-y-6 lg:col-span-8">
          <Panel>
            <PanelHeader
              title="Temperature Stability & Statistics"
              subtitle="Computed over valid non-error readings in the active buffer"
              right={<ConfidenceText level={temperatureAnalysis.confidence} />}
            />
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              <div>
                <div className="text-[11px] text-sb-muted">Current</div>
                <div className="mt-1 font-mono-tabular text-2xl font-semibold text-sb-primary">
                  {temperatureAnalysis.currentC !== null
                    ? `${temperatureAnalysis.currentC.toFixed(1)}°C`
                    : '--'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-sb-muted">Minimum</div>
                <div className="mt-1 font-mono-tabular text-2xl font-semibold text-cyan-600 dark:text-cyan-300">
                  {temperatureAnalysis.minC !== null
                    ? `${temperatureAnalysis.minC.toFixed(1)}°C`
                    : '--'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-sb-muted">Maximum</div>
                <div className="mt-1 font-mono-tabular text-2xl font-semibold text-amber-600 dark:text-amber-300">
                  {temperatureAnalysis.maxC !== null
                    ? `${temperatureAnalysis.maxC.toFixed(1)}°C`
                    : '--'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-sb-muted">Average</div>
                <div className="mt-1 font-mono-tabular text-2xl font-semibold text-sb-primary">
                  {temperatureAnalysis.avgC !== null
                    ? `${temperatureAnalysis.avgC.toFixed(2)}°C`
                    : '--'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-sb-muted">Stability (σ)</div>
                <div className="mt-1 font-mono-tabular text-2xl font-semibold text-sb-primary">
                  {temperatureAnalysis.stdDevC !== null
                    ? `±${temperatureAnalysis.stdDevC.toFixed(2)}°`
                    : '--'}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-6 border-t border-sb pt-3 text-xs text-sb-secondary">
              <span>
                Thermal Drift:{' '}
                <strong className="font-mono-tabular text-sb-primary">
                  {temperatureAnalysis.rateOfChangeCPerMin !== null
                    ? `${temperatureAnalysis.rateOfChangeCPerMin >= 0 ? '+' : ''}${temperatureAnalysis.rateOfChangeCPerMin.toFixed(3)} °C/min`
                    : 'Insufficient samples'}
                </strong>
              </span>
              <span>
                In-Band Compliance:{' '}
                <strong className="font-mono-tabular text-sb-primary">
                  {temperatureAnalysis.targetCompliancePct !== null
                    ? `${temperatureAnalysis.targetCompliancePct.toFixed(1)}%`
                    : '--'}
                </strong>
              </span>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Dashboard Alert Thresholds"
              subtitle="Applied locally in dashboard alerts and visualizations (does not overwrite ESP32 firmware)"
            />
            <form onSubmit={handleThresholdSave} className="flex flex-wrap items-end gap-4">
              <div>
                <label className="block text-xs text-sb-muted" htmlFor="tempMin">
                  Min Threshold (°C)
                </label>
                <input
                  id="tempMin"
                  type="number"
                  step="0.5"
                  value={minInput}
                  onChange={(e) => setMinInput(e.target.value)}
                  className="mt-1 w-32 rounded-lg border border-sb bg-sb-input px-3 py-1.5 font-mono-tabular text-sm text-sb-primary focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-sb-muted" htmlFor="tempMax">
                  Max Threshold (°C)
                </label>
                <input
                  id="tempMax"
                  type="number"
                  step="0.5"
                  value={maxInput}
                  onChange={(e) => setMaxInput(e.target.value)}
                  className="mt-1 w-32 rounded-lg border border-sb bg-sb-input px-3 py-1.5 font-mono-tabular text-sm text-sb-primary focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap shrink-0"
              >
                Save Thresholds
              </button>
              {savedNotice && (
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {savedNotice}
                </span>
              )}
            </form>
          </Panel>
        </div>
      </div>

      <AnalysisPieCard
        title="Temperature Distribution Analysis"
        subtitle={`Share of ${records.length} recorded packets across configured thermal envelope`}
        slices={thermalBreakdown}
        unit="pkts"
        centerValue={
          temperatureAnalysis.targetCompliancePct !== null
            ? `${temperatureAnalysis.targetCompliancePct.toFixed(0)}%`
            : '--%'
        }
        centerLabel="In Target"
        emptyMessage="Waiting for temperature telemetry packets to render thermal distribution pie chart."
        right={<ConfidenceText level={temperatureAnalysis.confidence} />}
      />

      <Panel>
        <PanelHeader
          title="Temperature Trend Graph"
          subtitle="Real-time received DS18B20 temperature points with target envelope"
        />
        {chartData.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-xs text-sb-muted">
            Waiting for valid temperature samples.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="tempFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                  </linearGradient>
                </defs>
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
                <ReferenceLine y={config.tempMaxC} stroke="#EF4444" strokeDasharray="4 4" />
                <ReferenceLine y={config.tempMinC} stroke="#14B8A6" strokeDasharray="4 4" />
                <Area
                  type="monotone"
                  dataKey="temp"
                  name="Temperature (°C)"
                  stroke="#06B6D4"
                  strokeWidth={2}
                  fill="url(#tempFill)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      <Panel>
        <PanelHeader
          title="Recent Temperature History"
          subtitle="Latest 15 telemetry observations"
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-sb text-sb-muted">
                <th className="py-2 pr-4 font-medium">Timestamp</th>
                <th className="py-2 pr-4 font-medium text-right">Temp (°C)</th>
                <th className="py-2 pr-4 font-medium">Sensor Valid</th>
                <th className="py-2 pr-4 font-medium">Peltier</th>
                <th className="py-2 pr-4 font-medium">Mode</th>
                <th className="py-2 font-medium">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-500/20 font-mono-tabular">
              {records.slice(-15).reverse().map((r) => (
                <tr key={r.id}>
                  <td className="py-2 pr-4 text-sb-secondary">
                    {new Date(r.receivedAt).toLocaleTimeString()}
                  </td>
                  <td className="py-2 pr-4 text-right font-semibold text-sb-primary">
                    {r.temperature_valid && r.temperature_c !== null
                      ? `${r.temperature_c.toFixed(2)}°C`
                      : 'ERR'}
                  </td>
                  <td className={`py-2 pr-4 ${r.temperature_valid && !r.sensor_error ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {r.temperature_valid && !r.sensor_error ? 'Valid' : 'Fault'}
                  </td>
                  <td className="py-2 pr-4 text-sb-secondary">{r.peltier ? 'ON' : 'OFF'}</td>
                  <td className="py-2 pr-4 text-sb-secondary">{r.mode}</td>
                  <td className="py-2 text-sb-muted">
                    {r.isSimulated ? 'Simulated' : 'ESP32 Live'}
                  </td>
                </tr>
              ))}
              {records.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center font-sans text-sb-muted">
                    No temperature observations recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};

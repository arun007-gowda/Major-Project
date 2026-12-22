import React, { useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import {
  Bar,
  BarChart,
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
import { Panel, PanelHeader } from '../components/UiPrimitives';
import type { UseSaveBoxTelemetryReturn } from '../hooks/useSaveBoxTelemetry';
import type { TelemetryRecord } from '../shared/telemetry';

type TimeRange = '1h' | '6h' | '24h' | '7d' | 'custom';

interface ChartsViewProps {
  telemetry: UseSaveBoxTelemetryReturn;
}

export const ChartsView: React.FC<ChartsViewProps> = ({ telemetry }) => {
  const { config, records: liveRecords, coolingCycles, simulationActive } = telemetry;
  const [range, setRange] = useState<TimeRange>('1h');
  const [includeSimulated, setIncludeSimulated] = useState<boolean>(false);
  const [customFrom, setCustomFrom] = useState<string>(() => {
    const d = new Date(Date.now() - 3600 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [customTo, setCustomTo] = useState<string>(() => new Date().toISOString().slice(0, 16));
  const [queriedRecords, setQueriedRecords] = useState<TelemetryRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  const fetchRange = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        range,
        includeSimulated: String(includeSimulated || simulationActive),
      });
      if (range === 'custom') {
        params.set('from', String(new Date(customFrom).getTime()));
        params.set('to', String(new Date(customTo).getTime()));
      }
      const res = await fetch(`/api/telemetry?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as { records: TelemetryRecord[] };
        setQueriedRecords(data.records);
      }
    } catch {
      // Fallback to in-memory buffer
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRange();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, includeSimulated, simulationActive]);

  const displayRecords = React.useMemo(() => {
    const base = queriedRecords.length > 0 ? queriedRecords : liveRecords;
    const filtered = base.filter((r) =>
      includeSimulated || simulationActive ? true : !r.isSimulated
    );
    return filtered.slice(-600);
  }, [queriedRecords, liveRecords, includeSimulated, simulationActive]);

  const chartData = displayRecords.map((r) => ({
    time: new Date(r.receivedAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    temp: r.temperature_valid && !r.sensor_error ? r.temperature_c : null,
    voltage: r.calibratedVoltage ?? r.battery_voltage,
    soc: r.estimatedSocPct,
    backupHours: r.estimatedBackupHours,
    peltierState: r.peltier ? 1 : 0,
    fanState: r.fan ? 1 : 0,
  }));

  const cycleChartData = coolingCycles
    .slice(0, 20)
    .reverse()
    .map((c, idx) => ({
      cycle: `#${idx + 1}`,
      durationSec: c.durationSec,
    }));

  const exportUrl = `/api/telemetry/export.csv?includeSimulated=${String(
    includeSimulated
  )}&from=${range === 'custom' ? new Date(customFrom).getTime() : 0}&to=${
    range === 'custom' ? new Date(customTo).getTime() : Date.now()
  }`;

  const pieAnalytics = React.useMemo(() => {
    let mNormal = 0;
    let mCool = 0;
    let mCooldown = 0;
    let mLowBat = 0;
    let mErr = 0;

    let tWithin = 0;
    let tAbove = 0;
    let tBelow = 0;
    let tFault = 0;

    let dCool = 0;
    let dFan = 0;
    let dIdle = 0;

    for (const r of displayRecords) {
      if (r.sensor_error || !r.temperature_valid) mErr++;
      else if (r.low_battery) mLowBat++;
      else if (r.cooldown) mCooldown++;
      else if (r.peltier) mCool++;
      else mNormal++;

      if (r.sensor_error || !r.temperature_valid || r.temperature_c === null) tFault++;
      else if (r.temperature_c > config.tempMaxC) tAbove++;
      else if (r.temperature_c < config.tempMinC) tBelow++;
      else tWithin++;

      if (r.peltier) dCool++;
      else if (r.cooldown || r.fan) dFan++;
      else dIdle++;
    }

    const modeSlices: PieSliceItem[] = [
      { name: 'NORMAL', value: mNormal, color: '#10B981' },
      { name: 'COOLING', value: mCool, color: '#06B6D4' },
      { name: 'FAN COOLDOWN', value: mCooldown, color: '#F59E0B' },
      { name: 'LOW BATTERY', value: mLowBat, color: '#F97316' },
      { name: 'SENSOR ERROR', value: mErr, color: '#EF4444' },
    ];
    const tempSlices: PieSliceItem[] = [
      { name: 'Within Target', value: tWithin, color: '#10B981' },
      { name: 'Above Max', value: tAbove, color: '#EF4444' },
      { name: 'Below Min', value: tBelow, color: '#06B6D4' },
      { name: 'Sensor Fault', value: tFault, color: '#F59E0B' },
    ];
    const dutySlices: PieSliceItem[] = [
      { name: 'Peltier Active', value: dCool, color: '#06B6D4' },
      { name: 'Fan / Cooldown', value: dFan, color: '#F59E0B' },
      { name: 'Standby', value: dIdle, color: '#10B981' },
    ];

    const compliancePct =
      displayRecords.length > 0 ? Math.round((tWithin / displayRecords.length) * 100) : 0;

    return { modeSlices, tempSlices, dutySlices, compliancePct };
  }, [displayRecords, config.tempMaxC, config.tempMinC]);

  const tooltipStyle = {
    backgroundColor: 'var(--sb-surface)',
    borderColor: 'var(--sb-border)',
    color: 'var(--sb-text-primary)',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-sb bg-sb-input p-1">
              {(['1h', '6h', '24h', '7d', 'custom'] as TimeRange[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    range === r
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-sb-muted hover:text-sb-primary'
                  }`}
                >
                  {r === '1h'
                    ? 'Last 1 hour'
                    : r === '6h'
                    ? 'Last 6 hours'
                    : r === '24h'
                    ? 'Last 24 hours'
                    : r === '7d'
                    ? 'Last 7 days'
                    : 'Custom range'}
                </button>
              ))}
            </div>

            {range === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="datetime-local"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="rounded-lg border border-sb bg-sb-input px-2.5 py-1.5 font-mono-tabular text-xs text-sb-primary"
                />
                <span className="text-sb-muted">to</span>
                <input
                  type="datetime-local"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="rounded-lg border border-sb bg-sb-input px-2.5 py-1.5 font-mono-tabular text-xs text-sb-primary"
                />
                <button
                  type="button"
                  onClick={fetchRange}
                  className="rounded-lg border border-sb bg-sb-surface-alt px-3 py-1.5 text-xs font-medium text-sb-primary hover:border-cyan-500/50"
                >
                  Apply
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-sb-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={includeSimulated}
                onChange={(e) => setIncludeSimulated(e.target.checked)}
                className="rounded border-sb bg-sb-input text-cyan-500"
              />
              <span>Include test simulator records</span>
            </label>

            <button
              type="button"
              onClick={fetchRange}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sb bg-sb-surface-alt px-3 py-1.5 text-xs font-medium text-sb-primary hover:border-cyan-500/50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <a
              href={exportUrl}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>
          </div>
        </div>
      </Panel>

      {chartData.length === 0 ? (
        <Panel>
          <div className="py-12 text-center text-xs text-sb-muted">
            No historical telemetry records match the selected range and filter. Connect to an ESP32
            device on your Wi-Fi network to begin recording real historical data.
          </div>
        </Panel>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <AnalysisPieCard
              title="Operating Mode Distribution"
              subtitle="Telemetry packet share by derived operating state"
              slices={pieAnalytics.modeSlices}
              unit="pkts"
              centerValue={`${displayRecords.length}`}
              centerLabel="Frames"
            />
            <AnalysisPieCard
              title="Thermal Target Compliance"
              subtitle={`${config.tempMinC.toFixed(1)}°C – ${config.tempMaxC.toFixed(1)}°C safe band adherence`}
              slices={pieAnalytics.tempSlices}
              unit="pkts"
              centerValue={`${pieAnalytics.compliancePct}%`}
              centerLabel="Compliant"
            />
            <AnalysisPieCard
              title="Actuator Duty Cycle"
              subtitle="Peltier cooling vs. fan purge vs. idle standby"
              slices={pieAnalytics.dutySlices}
              unit="pkts"
              centerValue={`${displayRecords.length}`}
              centerLabel="Samples"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Panel>
            <PanelHeader
              title="Temperature History (°C)"
              subtitle={`${chartData.length} plotted observations`}
            />
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="var(--sb-chart-grid)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: 'var(--sb-text-muted)' }} minTickGap={30} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 10, fill: 'var(--sb-text-muted)' }} domain={['auto', 'auto']} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <ReferenceLine y={config.tempMaxC} stroke="#EF4444" strokeDasharray="4 4" />
                  <ReferenceLine y={config.tempMinC} stroke="#14B8A6" strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="temp" name="Temp (°C)" stroke="#06B6D4" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Battery Voltage & Estimated SoC History"
              subtitle="Calibrated pack voltage (V) and validated SoC (%)"
            />
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="var(--sb-chart-grid)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: 'var(--sb-text-muted)' }} minTickGap={30} />
                  <YAxis yAxisId="v" stroke="#10B981" tick={{ fontSize: 10, fill: 'var(--sb-text-muted)' }} domain={['auto', 'auto']} />
                  <YAxis yAxisId="soc" orientation="right" stroke="#06B6D4" tick={{ fontSize: 10, fill: 'var(--sb-text-muted)' }} domain={[0, 100]} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Line yAxisId="v" type="monotone" dataKey="voltage" name="Voltage (V)" stroke="#10B981" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line yAxisId="soc" type="monotone" dataKey="soc" name="Est. SoC (%)" stroke="#06B6D4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Peltier & Cooling Fan Activity Timeline"
              subtitle="Binary GPIO state timeline (1 = ON, 0 = OFF)"
            />
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="var(--sb-chart-grid)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: 'var(--sb-text-muted)' }} minTickGap={30} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 10, fill: 'var(--sb-text-muted)' }} domain={[0, 1.2]} ticks={[0, 1]} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Line type="stepAfter" dataKey="peltierState" name="Peltier" stroke="#06B6D4" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="stepAfter" dataKey="fanState" name="Cooling Fan" stroke="#F59E0B" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Estimated Backup Time (Hours)"
              subtitle="Predicted runtime over recorded samples (requires validated SoC profile)"
            />
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="var(--sb-chart-grid)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10, fill: 'var(--sb-text-muted)' }} minTickGap={30} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 10, fill: 'var(--sb-text-muted)' }} domain={[0, 'auto']} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Line type="monotone" dataKey="backupHours" name="Est. Runtime (h)" stroke="#14B8A6" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          </div>
        </div>
      )}

      {cycleChartData.length > 0 && (
        <Panel>
          <PanelHeader
            title="Cooling Cycle Duration History"
            subtitle="Duration (seconds) of detected Peltier cooling intervals"
          />
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cycleChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="var(--sb-chart-grid)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="cycle" stroke="#64748b" tick={{ fontSize: 11, fill: 'var(--sb-text-muted)' }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11, fill: 'var(--sb-text-muted)' }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="durationSec" name="Duration (s)" fill="#06B6D4" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      )}
    </div>
  );
};

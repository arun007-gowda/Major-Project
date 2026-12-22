import React from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Panel, PanelHeader } from './UiPrimitives';

export interface PieSliceItem {
  name: string;
  value: number;
  color: string;
  displayValue?: string;
}

interface AnalysisPieCardProps {
  title: string;
  subtitle?: string;
  slices: PieSliceItem[];
  centerLabel?: string;
  centerValue?: string;
  emptyMessage?: string;
  unit?: string;
  right?: React.ReactNode;
  className?: string;
}

export const AnalysisPieCard: React.FC<AnalysisPieCardProps> = ({
  title,
  subtitle,
  slices,
  centerLabel,
  centerValue,
  emptyMessage = 'Waiting for telemetry data to compute distribution.',
  unit = '',
  right,
  className = '',
}) => {
  const positiveSlices = slices.filter((s) => Number.isFinite(s.value) && s.value > 0);
  const total = positiveSlices.reduce((acc, s) => acc + s.value, 0);

  return (
    <Panel className={className}>
      <PanelHeader title={title} subtitle={subtitle} right={right} />

      {total <= 0 ? (
        <div className="flex h-48 items-center justify-center rounded-lg border border-sb bg-sb-surface-alt px-4 text-center text-xs text-sb-muted">
          {emptyMessage}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
          <div className="relative h-48 sm:col-span-5">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={positiveSlices}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={positiveSlices.length > 1 ? 2 : 0}
                  stroke="var(--sb-surface)"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {positiveSlices.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown, name: unknown) => {
                    const num = typeof value === 'number' ? value : Number(value);
                    const pct = total > 0 ? ((num / total) * 100).toFixed(1) : '0.0';
                    const formatted = Number.isInteger(num) ? `${num}` : num.toFixed(2);
                    return [`${formatted}${unit ? ` ${unit}` : ''} (${pct}%)`, String(name)];
                  }}
                  contentStyle={{
                    backgroundColor: 'var(--sb-surface)',
                    borderColor: 'var(--sb-border)',
                    color: 'var(--sb-text-primary)',
                    fontSize: '12px',
                    borderRadius: '8px',
                  }}
                  itemStyle={{ color: 'var(--sb-text-primary)' }}
                />
              </PieChart>
            </ResponsiveContainer>
            {(centerValue || centerLabel) && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                {centerValue && (
                  <div className="font-mono-tabular text-base font-bold text-sb-primary">
                    {centerValue}
                  </div>
                )}
                {centerLabel && (
                  <div className="text-[10px] font-medium text-sb-muted">{centerLabel}</div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2 sm:col-span-7">
            {slices.map((slice) => {
              const pct = total > 0 && slice.value > 0 ? (slice.value / total) * 100 : 0;
              const formatted =
                slice.displayValue ??
                `${Number.isInteger(slice.value) ? slice.value : slice.value.toFixed(1)}${
                  unit ? ` ${unit}` : ''
                }`;
              return (
                <div
                  key={slice.name}
                  className="flex items-center justify-between gap-3 rounded-lg border border-sb bg-sb-surface-alt px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="truncate text-sb-secondary">{slice.name}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 font-mono-tabular">
                    <span className="text-sb-muted">{formatted}</span>
                    <span className="w-12 text-right font-semibold text-sb-primary">
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Panel>
  );
};

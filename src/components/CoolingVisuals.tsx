import React from 'react';

interface PeltierVisualProps {
  active: boolean;
  offline: boolean;
}

export const PeltierVisual: React.FC<PeltierVisualProps> = ({ active, offline }) => {
  const isCooling = active && !offline;

  return (
    <div className="relative flex flex-col items-center justify-center rounded-xl border border-sb bg-sb-surface-alt p-6">
      <div className="relative flex h-36 w-56 flex-col items-center justify-between">
        {/* Cold-side chamber plate */}
        <div
          className={`flex h-10 w-full items-center justify-between rounded-md border px-3 transition-colors duration-200 ${
            isCooling
              ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-600 dark:text-cyan-200'
              : 'border-sb bg-sb-surface text-sb-muted'
          }`}
        >
          <span className="text-xs font-medium">Cold Plate (TEC-)</span>
          <span className="font-mono-tabular text-xs">
            {offline ? 'OFFLINE' : isCooling ? 'ABSORBING HEAT' : 'STANDBY'}
          </span>
        </div>

        {/* Thermoelectric semiconductor array */}
        <div className="flex w-44 items-center justify-between px-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex flex-col items-center gap-1">
              <div
                className={`h-2.5 w-0.5 transition-opacity ${
                  isCooling ? 'bg-cyan-400 opacity-100' : 'bg-slate-500 opacity-40'
                }`}
              />
              <div
                className={`h-5 w-4 rounded-xs border transition-colors ${
                  isCooling
                    ? 'border-cyan-400/70 bg-cyan-500/20'
                    : 'border-sb bg-sb-surface'
                }`}
              />
              <div
                className={`h-2.5 w-0.5 transition-opacity ${
                  isCooling ? 'bg-amber-400/80 opacity-100' : 'bg-slate-500 opacity-40'
                }`}
              />
            </div>
          ))}
        </div>

        {/* Hot-side heatsink plate */}
        <div
          className={`flex h-10 w-full items-center justify-between rounded-md border px-3 transition-colors duration-200 ${
            isCooling
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-200'
              : 'border-sb bg-sb-surface text-sb-muted'
          }`}
        >
          <span className="text-xs font-medium">Heatsink (TEC+)</span>
          <span className="font-mono-tabular text-xs">
            {offline ? 'OFFLINE' : isCooling ? 'REJECTING HEAT' : 'INACTIVE'}
          </span>
        </div>
      </div>

      {/* Airflow & state legend */}
      <div className="mt-4 flex items-center gap-2 text-xs text-sb-muted">
        <span
          className={`h-2 w-2 rounded-full ${
            isCooling ? 'bg-cyan-400' : 'bg-slate-500'
          }`}
        />
        <span>
          {offline
            ? 'Device offline — telemetry unavailable'
            : isCooling
            ? 'Peltier thermoelectric module powered ON'
            : 'Peltier module inactive'}
        </span>
      </div>
    </div>
  );
};

interface CoolingFanVisualProps {
  fanOn: boolean;
  cooldown: boolean;
  cooldownSeconds: number;
  offline: boolean;
}

export const CoolingFanVisual: React.FC<CoolingFanVisualProps> = ({
  fanOn,
  cooldown,
  cooldownSeconds,
  offline,
}) => {
  const isSpinning = fanOn && !offline;
  const spinClass = !isSpinning
    ? ''
    : cooldown
    ? 'animate-fan-cooldown'
    : 'animate-fan-active';

  const strokeColor = offline
    ? '#64748B'
    : cooldown
    ? '#F59E0B'
    : isSpinning
    ? '#06B6D4'
    : '#64748B';

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-sb bg-sb-surface-alt p-6">
      <div className="relative flex h-36 w-36 items-center justify-center">
        {/* Outer shroud */}
        <svg viewBox="0 0 120 120" className="h-36 w-36" aria-label="Cooling fan graphic">
          <circle
            cx="60"
            cy="60"
            r="54"
            fill="var(--sb-bg)"
            stroke={strokeColor}
            strokeOpacity="0.45"
            strokeWidth="2"
          />
          <circle
            cx="60"
            cy="60"
            r="46"
            fill="none"
            stroke="var(--sb-border)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
        </svg>

        {/* Rotating impeller */}
        <svg
          viewBox="0 0 120 120"
          className={`absolute inset-0 h-36 w-36 ${spinClass}`}
          aria-hidden="true"
        >
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <path
              key={deg}
              d="M60 60 C53 40, 62 22, 74 24 C81 26, 77 45, 60 60 Z"
              fill={strokeColor}
              fillOpacity={isSpinning ? 0.8 : 0.45}
              transform={`rotate(${deg} 60 60)`}
            />
          ))}
          <circle cx="60" cy="60" r="11" fill="var(--sb-surface)" stroke={strokeColor} strokeWidth="2.2" />
          <circle cx="60" cy="60" r="4" fill={strokeColor} />
        </svg>
      </div>

      <div className="mt-4 text-center">
        <div className="text-xs font-medium text-sb-primary">
          {offline
            ? 'Fan Status Unknown (Offline)'
            : cooldown
            ? `Cooldown Purge Active (${cooldownSeconds}s remaining)`
            : isSpinning
            ? 'Cooling Fan Running'
            : 'Cooling Fan Stopped'}
        </div>
        <div className="mt-1 text-[11px] text-sb-muted">
          {isSpinning
            ? 'Hardware GPIO output active'
            : 'Static blade state — fan output OFF'}
        </div>
      </div>
    </div>
  );
};

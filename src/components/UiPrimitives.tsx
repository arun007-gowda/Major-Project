import React from 'react';
import { AlertTriangle, CheckCircle2, Info, WifiOff, XCircle } from 'lucide-react';
import type { ConfidenceLevel, ConnectionState, OperatingMode } from '../shared/telemetry';

export const Panel: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <section
    className={`rounded-xl border border-sb bg-sb-surface p-5 ${className}`}
  >
    {children}
  </section>
);

export const PanelHeader: React.FC<{
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}> = ({ title, subtitle, right }) => (
  <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-sb pb-3">
    <div>
      <h2 className="text-sm font-semibold tracking-tight text-sb-primary">{title}</h2>
      {subtitle && <p className="mt-0.5 text-xs text-sb-muted">{subtitle}</p>}
    </div>
    {right && <div className="shrink-0">{right}</div>}
  </div>
);

export const ConfidenceText: React.FC<{ level: ConfidenceLevel }> = ({ level }) => {
  const color =
    level === 'Confirmed telemetry'
      ? 'text-emerald-600 dark:text-emerald-400'
      : level === 'Calculated estimate'
      ? 'text-cyan-600 dark:text-cyan-400'
      : 'text-amber-600 dark:text-amber-400';
  return (
    <span className={`text-[11px] font-medium ${color}`}>
      {level}
    </span>
  );
};

export const ModeIndicator: React.FC<{ mode: OperatingMode }> = ({ mode }) => {
  const map: Record<
    OperatingMode,
    { color: string; Icon: React.ComponentType<{ className?: string }> }
  > = {
    NORMAL: { color: 'text-emerald-600 dark:text-emerald-400', Icon: CheckCircle2 },
    COOLING: { color: 'text-cyan-600 dark:text-cyan-400', Icon: Info },
    'FAN COOLDOWN': { color: 'text-amber-600 dark:text-amber-400', Icon: AlertTriangle },
    'LOW BATTERY': { color: 'text-rose-600 dark:text-rose-400', Icon: AlertTriangle },
    'SENSOR ERROR': { color: 'text-rose-600 dark:text-rose-400', Icon: XCircle },
    'DEVICE OFFLINE': { color: 'text-sb-muted', Icon: WifiOff },
  };
  const { color, Icon } = map[mode];

  return (
    <span className={`inline-flex items-center gap-1.5 font-mono-tabular text-xs font-semibold ${color}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="whitespace-nowrap">{mode}</span>
    </span>
  );
};

export const ConnectionIndicator: React.FC<{
  state: ConnectionState;
  isSimulated: boolean;
}> = ({ state, isSimulated }) => {
  if (isSimulated) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span className="whitespace-nowrap">Simulation Mode (Test Data)</span>
      </span>
    );
  }

  const labelMap: Record<ConnectionState, { text: string; color: string; dot: string }> = {
    CONNECTED: { text: 'Live WebSocket', color: 'text-emerald-600 dark:text-emerald-400', dot: 'bg-emerald-500' },
    CONNECTING: { text: 'Connecting...', color: 'text-cyan-600 dark:text-cyan-400', dot: 'bg-cyan-500' },
    STALE: { text: 'Stale Telemetry', color: 'text-amber-600 dark:text-amber-400', dot: 'bg-amber-500' },
    DISCONNECTED: { text: 'Disconnected', color: 'text-sb-muted', dot: 'bg-slate-500' },
    ERROR: { text: 'Connection Error', color: 'text-rose-600 dark:text-rose-400', dot: 'bg-rose-500' },
    MIXED_CONTENT_BLOCKED: {
      text: 'Blocked (HTTPS Mixed Content)',
      color: 'text-rose-600 dark:text-rose-400',
      dot: 'bg-rose-500',
    },
  };

  const info = labelMap[state];

  return (
    <span className={`inline-flex items-center gap-2 text-xs font-medium ${info.color}`}>
      <span className={`h-2 w-2 rounded-full ${info.dot}`} />
      <span className="whitespace-nowrap">{info.text}</span>
    </span>
  );
};

export const EmptyTelemetryState: React.FC<{
  title: string;
  description: string;
  onConfigure?: () => void;
  onEnableSim?: () => void;
}> = ({ title, description, onConfigure, onEnableSim }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-sb bg-sb-surface-alt px-6 py-12 text-center">
    <WifiOff className="h-7 w-7 text-sb-muted" />
    <h3 className="mt-3 text-sm font-semibold text-sb-primary">{title}</h3>
    <p className="mt-1.5 max-w-md text-xs leading-relaxed text-sb-muted">{description}</p>
    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
      {onConfigure && (
        <button
          type="button"
          onClick={onConfigure}
          className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0"
        >
          Configure ESP32 Connection
        </button>
      )}
      {onEnableSim && (
        <button
          type="button"
          onClick={onEnableSim}
          className="rounded-lg border border-sb bg-sb-surface px-4 py-2 text-xs font-medium text-sb-primary transition-colors hover:border-cyan-500/50 whitespace-nowrap shrink-0"
        >
          Open Test Simulator
        </button>
      )}
    </div>
  </div>
);

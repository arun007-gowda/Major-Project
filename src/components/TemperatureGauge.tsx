import React from 'react';
import { AlertTriangle, CheckCircle2, Snowflake, WifiOff } from 'lucide-react';
import type { OperatingMode } from '../shared/telemetry';

interface TemperatureGaugeProps {
  temperatureC: number | null;
  temperatureValid: boolean;
  sensorError: boolean;
  minTargetC: number;
  maxTargetC: number;
  operatingMode: OperatingMode;
  size?: number;
}

export const TemperatureGauge: React.FC<TemperatureGaugeProps> = ({
  temperatureC,
  temperatureValid,
  sensorError,
  minTargetC,
  maxTargetC,
  operatingMode,
  size = 240,
}) => {
  const gaugeMin = 0;
  const gaugeMax = 35;
  const strokeWidth = 15;
  const radius = (size - strokeWidth * 2 - 8) / 2;
  const cx = size / 2;
  const cy = size / 2;

  const startAngle = 135;
  const sweepAngle = 270;

  const polarToCartesian = (angleDeg: number, r: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const describeArc = (startDeg: number, endDeg: number, r: number) => {
    const start = polarToCartesian(endDeg, r);
    const end = polarToCartesian(startDeg, r);
    const largeArcFlag = endDeg - startDeg <= 180 ? '0' : '1';
    return ['M', start.x, start.y, 'A', r, r, 0, largeArcFlag, 0, end.x, end.y].join(' ');
  };

  const clampRatio = (val: number) =>
    Math.max(0, Math.min(1, (val - gaugeMin) / (gaugeMax - gaugeMin)));

  const minTargetDeg = startAngle + clampRatio(minTargetC) * sweepAngle;
  const maxTargetDeg = startAngle + clampRatio(maxTargetC) * sweepAngle;

  const isOffline = operatingMode === 'DEVICE OFFLINE';
  const hasFault = sensorError || !temperatureValid || temperatureC === null;

  const valueDeg =
    !isOffline && !hasFault
      ? startAngle + clampRatio(temperatureC) * sweepAngle
      : startAngle;

  let arcColor = '#22D3EE';
  let statusText = 'Within Target';
  let statusColor = 'text-emerald-500 dark:text-emerald-400';
  let StatusIcon = CheckCircle2;

  if (isOffline) {
    arcColor = '#475569';
    statusText = 'Device Offline';
    statusColor = 'text-sb-muted';
    StatusIcon = WifiOff;
  } else if (hasFault) {
    arcColor = '#EF4444';
    statusText = 'Sensor Error';
    statusColor = 'text-rose-500 dark:text-rose-400';
    StatusIcon = AlertTriangle;
  } else if (temperatureC > maxTargetC) {
    arcColor = '#EF4444';
    statusText = 'Above Target';
    statusColor = 'text-rose-500 dark:text-rose-400';
    StatusIcon = AlertTriangle;
  } else if (temperatureC < minTargetC) {
    arcColor = '#F59E0B';
    statusText = 'Below Target';
    statusColor = 'text-amber-500 dark:text-amber-400';
    StatusIcon = AlertTriangle;
  } else if (operatingMode === 'COOLING') {
    arcColor = '#22D3EE';
    statusText = 'Within Target';
    statusColor = 'text-cyan-600 dark:text-cyan-400';
    StatusIcon = Snowflake;
  }

  const pointerPos =
    !isOffline && !hasFault ? polarToCartesian(valueDeg, radius) : null;

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label="Enclosure temperature gauge"
      >
        <defs>
          <filter id="saveboxArcGlow" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Background track */}
        <path
          d={describeArc(startAngle, startAngle + sweepAngle, radius)}
          fill="none"
          stroke="var(--sb-border)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />

        {/* Target band overlay */}
        <path
          d={describeArc(minTargetDeg, maxTargetDeg, radius)}
          fill="none"
          stroke="#14B8A6"
          strokeOpacity="0.22"
          strokeWidth={strokeWidth + 4}
        />

        {/* Active reading arc */}
        {!isOffline && !hasFault && valueDeg > startAngle && (
          <path
            d={describeArc(startAngle, valueDeg, radius)}
            fill="none"
            stroke={arcColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            filter="url(#saveboxArcGlow)"
          />
        )}

        {/* Active endpoint dot */}
        {pointerPos && (
          <circle
            cx={pointerPos.x}
            cy={pointerPos.y}
            r={5.5}
            fill="#F8FAFC"
            stroke={arcColor}
            strokeWidth={3}
          />
        )}
      </svg>

      {/* Centered readout */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
        <div className="flex items-baseline">
          <span className="font-mono-tabular text-4xl font-bold tracking-tight text-sb-primary sm:text-[42px]">
            {isOffline || hasFault || temperatureC === null ? '--.-' : temperatureC.toFixed(1)}
          </span>
          <span className="ml-1 font-mono text-lg font-semibold text-cyan-500 dark:text-cyan-400">
            °C
          </span>
        </div>
        <div className={`mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold ${statusColor}`}>
          <StatusIcon className="h-3.5 w-3.5 shrink-0" />
          <span>{statusText}</span>
        </div>
        <span className="mt-1 font-mono-tabular text-[11px] text-sb-muted">
          Safe: {minTargetC.toFixed(1)}°C – {maxTargetC.toFixed(1)}°C
        </span>
      </div>
    </div>
  );
};

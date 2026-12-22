import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCircle2, Network, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import { BackgroundThemePicker } from '../components/BackgroundThemePicker';
import { Panel, PanelHeader } from '../components/UiPrimitives';
import type { UseSaveBoxTelemetryReturn } from '../hooks/useSaveBoxTelemetry';
import type {
  BackgroundThemeId,
  BatteryChemistry,
  ConnectionTransport,
  SaveBoxConfig,
} from '../shared/telemetry';

interface SettingsViewProps {
  telemetry: UseSaveBoxTelemetryReturn;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ telemetry }) => {
  const { config, updateConfig, manualReconnect, disconnect, probeEsp32Http, clearHistory, connectionState, stats } =
    telemetry;

  const [draft, setDraft] = useState<SaveBoxConfig>(() => structuredClone(config));
  const dirtyRef = useRef(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [probeResult, setProbeResult] = useState<string | null>(null);
  const [probing, setProbing] = useState<boolean>(false);

  useEffect(() => {
    if (!dirtyRef.current) {
      setDraft(structuredClone(config));
    }
  }, [config]);

  const setDraftDirty: React.Dispatch<React.SetStateAction<SaveBoxConfig>> = (updater) => {
    dirtyRef.current = true;
    setDraft(updater);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    dirtyRef.current = false;
    await updateConfig(draft);
    setSaveStatus('Configuration saved locally and persisted.');
    window.setTimeout(() => setSaveStatus(null), 4000);
  };

  const handleReconnectWithDraft = async () => {
    const endpointChanged =
      draft.esp32Ip !== config.esp32Ip ||
      draft.wsPort !== config.wsPort ||
      draft.transportMode !== config.transportMode;
    dirtyRef.current = false;
    await updateConfig(draft);
    if (!endpointChanged) {
      manualReconnect();
    }
  };

  const handleThemeSelect = async (
    backgroundTheme: BackgroundThemeId,
    customBackgroundColor: string
  ) => {
    const next = { ...draft, backgroundTheme, customBackgroundColor };
    setDraft(next);
    await updateConfig({ ...config, backgroundTheme, customBackgroundColor });
  };

  const handleProbe = async () => {
    setProbing(true);
    setProbeResult(null);
    try {
      await updateConfig(draft);
      const res = await probeEsp32Http();
      if (res.reachable) {
        setProbeResult(`HTTP http://${draft.esp32Ip}/ reachable (HTTP ${res.status}, ${res.latencyMs}ms).`);
      } else {
        setProbeResult(`Unreachable from server host: ${res.error}`);
      }
    } catch {
      setProbeResult('Probe request failed.');
    } finally {
      setProbing(false);
    }
  };

  const handleNotificationToggle = async (enabled: boolean) => {
    if (enabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    setDraft((d) => ({ ...d, notificationsEnabled: enabled }));
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Appearance & Background Color */}
      <Panel>
        <PanelHeader
          title="Appearance & Background Color"
          subtitle="Choose a calibrated industrial background preset or pick any custom background color"
        />
        <BackgroundThemePicker
          themeId={draft.backgroundTheme}
          customColor={draft.customBackgroundColor}
          onChange={handleThemeSelect}
        />
      </Panel>

      {/* Scope Clarification Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-sb bg-sb-surface-alt p-4 text-xs text-sb-secondary">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-cyan-500 dark:text-cyan-400" />
        <div>
          <span className="font-semibold text-sb-primary">
            Dashboard Configuration vs. ESP32 Firmware Scope:
          </span>{' '}
          Connection, battery geometry, alert thresholds, and retention settings below are applied in
          the SAVE BOX dashboard and local storage. Modifying dashboard thresholds or cooldown
          reference values does not alter ESP32 cooling firmware logic unless a firmware command and
          acknowledgment handler is deployed.
        </div>
      </div>

      {/* ESP32 Wi-Fi & WebSocket Connection Settings */}
      <Panel>
        <PanelHeader
          title="ESP32 Wi-Fi & WebSocket Connection"
          subtitle="Configure target LAN address, port 81 stream, transport mode, and recovery timing"
          right={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleProbe}
                disabled={probing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sb bg-sb-surface-alt px-3 py-1.5 text-xs font-medium text-sb-primary hover:border-cyan-500/50 whitespace-nowrap shrink-0"
              >
                <Network className="h-3.5 w-3.5" />
                {probing ? 'Probing...' : 'Probe HTTP /'}
              </button>
              <button
                type="button"
                onClick={handleReconnectWithDraft}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Save &amp; Connect
              </button>
              {connectionState === 'CONNECTED' && (
                <button
                  type="button"
                  onClick={disconnect}
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-200 hover:bg-rose-500/20 whitespace-nowrap shrink-0"
                >
                  Disconnect
                </button>
              )}
            </div>
          }
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="deviceName" className="block text-xs text-sb-muted">
              Device Name (Dashboard Label)
            </label>
            <input
              id="deviceName"
              type="text"
              value={draft.deviceName}
              onChange={(e) => setDraftDirty({ ...draft, deviceName: e.target.value })}
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 text-sm text-sb-primary focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="deviceId" className="block text-xs text-sb-muted">
              Expected ESP32 Device ID
            </label>
            <input
              id="deviceId"
              type="text"
              value={draft.deviceId}
              onChange={(e) => setDraftDirty({ ...draft, deviceId: e.target.value })}
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="esp32Ip" className="block text-xs text-sb-muted">
              ESP32 IP Address / mDNS Host
            </label>
            <input
              id="esp32Ip"
              type="text"
              value={draft.esp32Ip}
              onChange={(e) => {
                let raw = e.target.value.trim();
                raw = raw.replace(/^(wss?|https?):\/\//i, '').replace(/\/.*$/, '');
                const portMatch = raw.match(/^([^:]+):(\d{1,5})$/);
                if (portMatch) {
                  const parsedPort = Number(portMatch[2]);
                  setDraftDirty({
                    ...draft,
                    esp32Ip: portMatch[1],
                    wsPort: parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : draft.wsPort,
                  });
                } else {
                  setDraftDirty({ ...draft, esp32Ip: raw });
                }
              }}
              placeholder="10.132.115.14"
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wsPort" className="block text-xs text-sb-muted">
              WebSocket Port (Default 81)
            </label>
            <input
              id="wsPort"
              type="number"
              min={1}
              max={65535}
              value={draft.wsPort}
              onChange={(e) => setDraft({ ...draft, wsPort: Number(e.target.value) || 81 })}
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="transportMode" className="block text-xs text-sb-muted">
              WebSocket Transport Mode
            </label>
            <select
              id="transportMode"
              value={draft.transportMode}
              onChange={(e) =>
                setDraft({ ...draft, transportMode: e.target.value as ConnectionTransport })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 text-sm text-sb-primary focus:border-cyan-500 focus:outline-none"
            >
              <option value="DIRECT_WS">Direct Browser WebSocket (ws://ESP32-IP:81/)</option>
              <option value="LOCAL_RELAY">Local Server Relay (/ws/esp32-relay)</option>
            </select>
          </div>

          <div>
            <label htmlFor="reconnectMs" className="block text-xs text-sb-muted">
              Reconnect Base Interval (ms)
            </label>
            <input
              id="reconnectMs"
              type="number"
              min={1000}
              step={500}
              value={draft.reconnectIntervalMs}
              onChange={(e) =>
                setDraft({ ...draft, reconnectIntervalMs: Number(e.target.value) || 3000 })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="timeoutMs" className="block text-xs text-sb-muted">
              Connection Timeout (ms)
            </label>
            <input
              id="timeoutMs"
              type="number"
              min={1000}
              step={500}
              value={draft.connectionTimeoutMs}
              onChange={(e) =>
                setDraft({ ...draft, connectionTimeoutMs: Number(e.target.value) || 5000 })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="staleMs" className="block text-xs text-sb-muted">
              Stale Telemetry Threshold (ms)
            </label>
            <input
              id="staleMs"
              type="number"
              min={3000}
              step={1000}
              value={draft.staleThresholdMs}
              onChange={(e) =>
                setDraft({ ...draft, staleThresholdMs: Number(e.target.value) || 10000 })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-3 rounded-lg border border-sb bg-sb-surface-alt px-3 py-2 font-mono-tabular text-xs text-sb-secondary">
          <div>
            Target: ws://{config.esp32Ip}:{config.wsPort}/ · State: {connectionState} · Valid Packets:{' '}
            {stats.packetsReceived}
            {stats.malformedPackets > 0 ? ` · Rejected: ${stats.malformedPackets}` : ''}
          </div>
          {stats.lastProtocolError && (
            <div className="mt-1 text-rose-500 dark:text-rose-400">Error: {stats.lastProtocolError}</div>
          )}
          {stats.lastRawFrame && (
            <div className="mt-1 truncate text-sb-muted">Last frame: {stats.lastRawFrame}</div>
          )}
        </div>

        {probeResult && (
          <div className="mt-3 rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-xs text-cyan-600 dark:text-cyan-300">
            {probeResult}
          </div>
        )}

        <p className="mt-3 text-[11px] leading-relaxed text-sb-muted">
          Mixed-Content &amp; LAN Deployment Note: When accessing this dashboard from an HTTPS origin,
          modern browsers block direct unencrypted <code>ws://192.168.x.x:81/</code> connections. Run
          the SAVE BOX Node.js server on your local Wi-Fi host and use <strong>Local Server Relay</strong>{' '}
          or access the dashboard via local HTTP / WSS reverse proxy. Never expose raw port 81 directly to the public internet.
        </p>
      </Panel>

      {/* Battery Pack Configuration */}
      <Panel>
        <PanelHeader
          title="Administrator Battery Pack Configuration"
          subtitle="8 × 2000mAh = 16000mAh nominal cell aggregate before S/P wiring; configure actual wiring below"
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs text-sb-muted">Number of Cells</label>
            <input
              type="number"
              min={1}
              value={draft.battery.cellCount}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  battery: { ...draft.battery, cellCount: Number(e.target.value) || 1 },
                })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-sb-muted">Capacity per Cell (mAh)</label>
            <input
              type="number"
              min={100}
              step={50}
              value={draft.battery.cellCapacityMah}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  battery: { ...draft.battery, cellCapacityMah: Number(e.target.value) || 2000 },
                })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-sb-muted">Series Count (S)</label>
            <input
              type="number"
              min={1}
              value={draft.battery.seriesCount}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  battery: { ...draft.battery, seriesCount: Number(e.target.value) || 1 },
                })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-sb-muted">Parallel Count (P)</label>
            <input
              type="number"
              min={1}
              value={draft.battery.parallelCount}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  battery: { ...draft.battery, parallelCount: Number(e.target.value) || 1 },
                })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>

          <div>
            <label className="block text-xs text-sb-muted">Battery Chemistry</label>
            <select
              value={draft.battery.chemistry}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  battery: { ...draft.battery, chemistry: e.target.value as BatteryChemistry },
                })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 text-sm text-sb-primary"
            >
              <option value="Li-ion">Li-ion (3.7V nom / 4.2V full)</option>
              <option value="LiFePO4">LiFePO4 (3.2V nom / 3.65V full)</option>
              <option value="NiMH">NiMH (1.2V nom / 1.42V full)</option>
              <option value="Lead-Acid">Lead-Acid (2.0V/cell)</option>
              <option value="Custom">Custom (SoC withheld)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-sb-muted">Nominal Cell Voltage (V)</label>
            <input
              type="number"
              step="0.05"
              value={draft.battery.nominalCellVoltage}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  battery: { ...draft.battery, nominalCellVoltage: Number(e.target.value) || 3.7 },
                })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-sb-muted">Full-Charge Cell Voltage (V)</label>
            <input
              type="number"
              step="0.05"
              value={draft.battery.fullChargeCellVoltage}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  battery: { ...draft.battery, fullChargeCellVoltage: Number(e.target.value) || 4.2 },
                })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-sb-muted">Discharge Cutoff Cell (V)</label>
            <input
              type="number"
              step="0.05"
              value={draft.battery.dischargeCutoffCellVoltage}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  battery: {
                    ...draft.battery,
                    dischargeCutoffCellVoltage: Number(e.target.value) || 3.0,
                  },
                })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>

          <div>
            <label className="block text-xs text-sb-muted">Low-Voltage Threshold (Pack V)</label>
            <input
              type="number"
              step="0.1"
              value={draft.battery.lowVoltageThreshold}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  battery: { ...draft.battery, lowVoltageThreshold: Number(e.target.value) || 6.4 },
                })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-sb-muted">ADC Voltage Calibration Factor</label>
            <input
              type="number"
              step="0.001"
              value={draft.battery.voltageCalibrationFactor}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  battery: {
                    ...draft.battery,
                    voltageCalibrationFactor: Number(e.target.value) || 1.0,
                  },
                })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-sb-muted">Battery Health SOH (%)</label>
            <input
              type="number"
              min={10}
              max={100}
              value={draft.battery.batteryHealthPct}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  battery: { ...draft.battery, batteryHealthPct: Number(e.target.value) || 100 },
                })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-sb-muted">Est. Peltier Load (W)</label>
            <input
              type="number"
              step="0.5"
              value={draft.battery.estimatedPeltierLoadW}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  battery: {
                    ...draft.battery,
                    estimatedPeltierLoadW: Number(e.target.value) || 36,
                  },
                })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>
        </div>

        <label className="mt-4 flex items-start gap-2.5 text-xs text-sb-secondary cursor-pointer">
          <input
            type="checkbox"
            checked={draft.battery.socProfileValidated}
            onChange={(e) =>
              setDraft({
                ...draft,
                battery: { ...draft.battery, socProfileValidated: e.target.checked },
              })
            }
            className="mt-0.5 rounded border-sb bg-sb-input text-cyan-500"
          />
          <span>
            I confirm the series/parallel cell arrangement and battery chemistry above match the
            physical pack and support voltage-curve SoC estimation (acknowledging voltage sag under
            active Peltier load).
          </span>
        </label>
      </Panel>

      {/* Dashboard Thresholds, Retention & Notifications */}
      <Panel>
        <PanelHeader
          title="Thresholds, Retention & Notifications"
          subtitle="Dashboard-only alert bounds and local telemetry storage lifecycle"
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs text-sb-muted">Temp Minimum (°C)</label>
            <input
              type="number"
              step="0.5"
              value={draft.tempMinC}
              onChange={(e) => setDraft({ ...draft, tempMinC: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-sb-muted">Temp Maximum (°C)</label>
            <input
              type="number"
              step="0.5"
              value={draft.tempMaxC}
              onChange={(e) => setDraft({ ...draft, tempMaxC: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-sb-muted">Firmware Cooldown Ref (s)</label>
            <input
              type="number"
              min={0}
              value={draft.firmwareCooldownSeconds}
              onChange={(e) =>
                setDraft({ ...draft, firmwareCooldownSeconds: Number(e.target.value) || 60 })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>
          <div>
            <label className="block text-xs text-sb-muted">History Retention (Days)</label>
            <input
              type="number"
              min={1}
              max={365}
              value={draft.retentionDays}
              onChange={(e) =>
                setDraft({ ...draft, retentionDays: Number(e.target.value) || 14 })
              }
              className="mt-1 w-full rounded-lg border border-sb bg-sb-input px-3 py-2 font-mono-tabular text-sm text-sb-primary"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-sb pt-4">
          <label className="flex items-center gap-2.5 text-xs text-sb-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={draft.notificationsEnabled}
              onChange={(e) => handleNotificationToggle(e.target.checked)}
              className="rounded border-sb bg-sb-input text-cyan-500"
            />
            <Bell className="h-3.5 w-3.5 text-cyan-500 dark:text-cyan-400" />
            <span>Enable Desktop Browser Notifications for CRITICAL &amp; WARNING faults</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => clearHistory(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sb bg-sb-surface-alt px-3 py-1.5 text-xs font-medium text-sb-secondary hover:border-cyan-500/50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Purge Simulated Data
            </button>
            <button
              type="button"
              onClick={() => clearHistory(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-200 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All History
            </button>
          </div>
        </div>
      </Panel>

      {/* Sticky Save Footer */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-sb bg-sb-surface px-5 py-3.5">
        <div className="text-xs text-sb-muted">
          {saveStatus ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              {saveStatus}
            </span>
          ) : (
            <span>Unsaved changes apply only after saving.</span>
          )}
        </div>
        <button
          type="submit"
          className="rounded-lg bg-cyan-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap shrink-0"
        >
          Save Settings
        </button>
      </div>
    </form>
  );
};

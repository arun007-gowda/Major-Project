import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Battery,
  Bell,
  FlaskConical,
  LayoutDashboard,
  LineChart,
  Menu,
  RefreshCw,
  Settings,
  Smartphone,
  Snowflake,
  Thermometer,
  X,
} from 'lucide-react';
import { BackgroundThemePicker } from './components/BackgroundThemePicker';
import { SaveBoxLogo } from './components/SaveBoxLogo';
import { ConnectionIndicator, ModeIndicator } from './components/UiPrimitives';
import { useSaveBoxTelemetry } from './hooks/useSaveBoxTelemetry';
import type { BackgroundThemeId } from './shared/telemetry';
import { applyThemeToDocument } from './theme/themes';
import { AlertsAndTestView } from './views/AlertsAndTestView';
import { BatteryView } from './views/BatteryView';
import { ChartsView } from './views/ChartsView';
import { CoolingView } from './views/CoolingView';
import { HealthView } from './views/HealthView';
import { MobileAndDocsView } from './views/MobileAndDocsView';
import { OverviewView } from './views/OverviewView';
import { SettingsView } from './views/SettingsView';
import { TemperatureView } from './views/TemperatureView';

type NavTab =
  | 'overview'
  | 'temperature'
  | 'battery'
  | 'cooling'
  | 'health'
  | 'charts'
  | 'alerts'
  | 'settings'
  | 'mobile';

export default function App() {
  const telemetry = useSaveBoxTelemetry();
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    applyThemeToDocument(
      telemetry.config.backgroundTheme,
      telemetry.config.customBackgroundColor
    );
  }, [telemetry.config.backgroundTheme, telemetry.config.customBackgroundColor]);

  const handleThemeChange = (backgroundTheme: BackgroundThemeId, customBackgroundColor: string) => {
    telemetry.updateConfig({
      ...telemetry.config,
      backgroundTheme,
      customBackgroundColor,
    });
  };

  const unackCount = telemetry.alerts.filter((a) => !a.acknowledged).length;

  const navItems: Array<{
    id: NavTab;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
    { id: 'temperature', label: 'Temperature', Icon: Thermometer },
    { id: 'battery', label: 'Battery Backup', Icon: Battery },
    { id: 'cooling', label: 'Peltier & Fan', Icon: Snowflake },
    { id: 'health', label: 'System Health', Icon: Activity },
    { id: 'charts', label: 'Live Charts', Icon: LineChart },
    { id: 'alerts', label: 'Alerts & Tests', Icon: Bell, badge: unackCount > 0 ? unackCount : undefined },
    { id: 'settings', label: 'Settings', Icon: Settings },
    { id: 'mobile', label: 'Android & Docs', Icon: Smartphone },
  ];

  const activeTitle = navItems.find((i) => i.id === activeTab)?.label ?? 'Overview';

  const handleNavClick = (tab: string) => {
    setActiveTab(tab as NavTab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-sb-canvas text-sb-primary">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-sb bg-sb-surface-alt lg:flex">
        <div className="flex items-center gap-3 border-b border-sb px-5 py-4">
          <SaveBoxLogo className="h-9 w-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-sb-primary">SAVE BOX</div>
            <div className="text-[11px] leading-snug text-sb-muted">
              Smart Automated Vaccination Enclosure
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary navigation">
          {navItems.map(({ id, label, Icon, badge }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavClick(id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                    : 'text-sb-muted hover:bg-cyan-500/5 hover:text-sb-primary'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-cyan-500 dark:text-cyan-400' : 'text-sb-muted'
                    }`}
                  />
                  <span>{label}</span>
                </span>
                {badge !== undefined && (
                  <span className="font-mono-tabular text-[11px] font-semibold text-rose-500 dark:text-rose-400">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-4 border-t border-sb p-4 text-xs">
          <div>
            <div className="mb-2 text-[11px] text-sb-muted">Background Color</div>
            <BackgroundThemePicker
              compact
              themeId={telemetry.config.backgroundTheme}
              customColor={telemetry.config.customBackgroundColor}
              onChange={handleThemeChange}
            />
          </div>

          <div className="border-t border-sb pt-3">
            <div className="text-[11px] text-sb-muted">Target Hardware</div>
            <div className="mt-1 truncate font-mono-tabular text-sb-secondary">
              {telemetry.config.esp32Ip}:{telemetry.config.wsPort}
            </div>
            <div className="mt-2">
              <ConnectionIndicator
                state={telemetry.connectionState}
                isSimulated={telemetry.simulationActive}
              />
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Over Navigation */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-sb bg-sb-surface">
            <div className="flex items-center justify-between border-b border-sb px-4 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <SaveBoxLogo className="h-8 w-8 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold leading-tight text-sb-primary">SAVE BOX</div>
                  <div className="truncate text-[10px] text-sb-muted">
                    Smart Automated Vaccination Enclosure
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-sb-muted hover:text-sb-primary"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {navItems.map(({ id, label, Icon, badge }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleNavClick(id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                      active
                        ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                        : 'text-sb-secondary hover:bg-cyan-500/5'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      <span>{label}</span>
                    </span>
                    {badge !== undefined && (
                      <span className="font-mono-tabular text-xs font-semibold text-rose-500 dark:text-rose-400">
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-sb p-4">
              <div className="mb-2 text-xs text-sb-muted">Background Color</div>
              <BackgroundThemePicker
                compact
                themeId={telemetry.config.backgroundTheme}
                customColor={telemetry.config.customBackgroundColor}
                onChange={handleThemeChange}
              />
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-sb bg-sb-canvas/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-sb text-sb-secondary lg:hidden shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <SaveBoxLogo className="h-8 w-8 shrink-0 lg:hidden" />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-sb-primary">{activeTitle}</div>
              <div className="flex items-center gap-2 text-[11px] text-sb-muted">
                <span className="hidden sm:inline truncate">{telemetry.config.deviceName}</span>
                <span className="hidden sm:inline" aria-hidden="true">·</span>
                <ConnectionIndicator
                  state={telemetry.connectionState}
                  isSimulated={telemetry.simulationActive}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden md:block">
              <ModeIndicator mode={telemetry.operatingMode} />
            </div>
            <button
              type="button"
              onClick={() => handleNavClick('alerts')}
              aria-label="Open alerts and tests"
              className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-sb bg-sb-surface text-sb-secondary transition-colors hover:border-cyan-500/50 shrink-0"
            >
              <Bell className="h-4 w-4" />
              {unackCount > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500" />
              )}
            </button>
            <button
              type="button"
              onClick={telemetry.manualReconnect}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-sb bg-sb-surface px-3 text-xs font-medium text-sb-primary transition-colors hover:border-cyan-500/50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5 text-cyan-500 dark:text-cyan-400" />
              <span className="hidden sm:inline">
                {telemetry.simulationActive ? 'Exit Sim & Connect' : 'Reconnect'}
              </span>
            </button>
          </div>
        </header>

        {/* Explicit Simulation Mode Warning Banner */}
        {telemetry.simulationActive && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs text-amber-800 dark:text-amber-200 sm:px-6">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>SIMULATION TEST MODE ACTIVE</strong> — Displaying synthetic test packets (
                {telemetry.simulationScenario}), not real ESP32 hardware telemetry.
              </span>
            </div>
            <button
              type="button"
              onClick={() => telemetry.toggleSimulation(false)}
              className="font-semibold underline whitespace-nowrap"
            >
              Switch Back to Live ESP32
            </button>
          </div>
        )}

        {/* Unacknowledged Critical Alert Strip */}
        {unackCount > 0 && activeTab !== 'alerts' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-700 dark:text-rose-200 sm:px-6">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500 dark:text-rose-400" />
              <span>
                {unackCount} unacknowledged system {unackCount === 1 ? 'alert' : 'alerts'} active.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('alerts')}
              className="font-medium underline whitespace-nowrap"
            >
              Review Alerts
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 pb-20 sm:p-6 lg:pb-6">
          {activeTab === 'overview' && (
            <OverviewView telemetry={telemetry} onNavigate={handleNavClick} />
          )}
          {activeTab === 'temperature' && <TemperatureView telemetry={telemetry} />}
          {activeTab === 'battery' && (
            <BatteryView telemetry={telemetry} onNavigate={handleNavClick} />
          )}
          {activeTab === 'cooling' && <CoolingView telemetry={telemetry} />}
          {activeTab === 'health' && <HealthView telemetry={telemetry} />}
          {activeTab === 'charts' && <ChartsView telemetry={telemetry} />}
          {activeTab === 'alerts' && <AlertsAndTestView telemetry={telemetry} />}
          {activeTab === 'settings' && <SettingsView telemetry={telemetry} />}
          {activeTab === 'mobile' && <MobileAndDocsView />}
        </main>

        {/* Mobile Bottom Thumb Bar (matching Android 5-tab navigation) */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed bottom-0 left-0 right-0 z-40 grid h-14 grid-cols-5 border-t border-sb bg-sb-surface/95 backdrop-blur-md lg:hidden"
        >
          {[
            { id: 'overview', label: 'Home', Icon: LayoutDashboard },
            { id: 'temperature', label: 'Temp', Icon: Thermometer },
            { id: 'battery', label: 'Battery', Icon: Battery },
            { id: 'cooling', label: 'Cooling', Icon: Snowflake },
            { id: 'settings', label: 'Settings', Icon: Settings },
          ].map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavClick(id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  active ? 'text-cyan-500 dark:text-cyan-400' : 'text-sb-muted'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

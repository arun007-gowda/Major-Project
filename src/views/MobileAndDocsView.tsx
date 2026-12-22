import React, { useState } from 'react';
import { Check, CheckSquare, Copy, Database, Download, Lock, Smartphone, Wifi } from 'lucide-react';
import { Panel, PanelHeader } from '../components/UiPrimitives';

export const MobileAndDocsView: React.FC = () => {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedDownloadUrl, setCopiedDownloadUrl] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadMessage, setDownloadMessage] = useState<string | null>(null);
  const serverOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const zipDownloadUrl = serverOrigin ? `${serverOrigin}/api/android/export.zip` : '/api/android/export.zip';

  const copyServerUrl = async () => {
    if (!serverOrigin) return;
    try {
      await navigator.clipboard.writeText(serverOrigin);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const copyZipUrl = async () => {
    try {
      await navigator.clipboard.writeText(zipDownloadUrl);
      setCopiedDownloadUrl(true);
      window.setTimeout(() => setCopiedDownloadUrl(false), 1800);
    } catch {
      setDownloadMessage(`Copy this URL into a new browser tab: ${zipDownloadUrl}`);
    }
  };

  const handleDownloadAndroidZip = async () => {
    setDownloadingZip(true);
    setDownloadMessage(null);
    try {
      const res = await fetch('/api/android/export.zip', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`Download failed (HTTP ${res.status}).`);
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = 'savebox-smart-automated-vaccination-enclosure-android.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
      setDownloadMessage(
        'ZIP download started. If a wizard opens on Windows, click Extract All to unzip the folder before opening android/ in Android Studio.'
      );
    } catch (err) {
      setDownloadMessage(
        err instanceof Error
          ? `${err.message} Try clicking Copy Link and opening it in a new browser tab.`
          : 'Could not start download inside the preview. Click Copy Link and open it in a new browser tab.'
      );
    } finally {
      setDownloadingZip(false);
    }
  };
  const androidScreens = [
    'Splash Screen',
    'Device Connection (IP / Port 81)',
    'Main Dashboard',
    'Temperature Monitoring',
    'Battery Backup Analysis',
    'Peltier Cooling Monitoring',
    'Cooling Fan Monitoring',
    'Historical Charts (Room DB)',
    'Alerts & Notification Channels',
    'System Health Matrix',
    'Administrator Settings',
    'About SAVE BOX',
  ];

  const testCases = [
    '1. ESP32 Online — verify live JSON parsing & gauge updates',
    '2. ESP32 Offline — verify DEVICE OFFLINE alert & auto-reconnect backoff',
    '3. Incorrect IP — verify connection timeout error handling',
    '4. WebSocket Disconnection — verify automatic recovery',
    '5. Wi-Fi Reconnection — verify resume & uptime reset detection',
    '6. Temperature Sensor Error — verify SENSOR ERROR banner & critical alert',
    '7. Low Battery Warning — verify cutoff risk & alert deduplication',
    '8. Peltier Activation — verify thermal plate animation & cycle logging',
    '9. Peltier Deactivation — verify cycle closure & response time calculation',
    '10. Fan Cooldown — verify 60s countdown & rotating impeller graphic',
    '11. Stale Telemetry — verify watchdog triggers STALE after timeout',
    '12. Android Notification — verify NotificationChannel alerts & Android 13+ permission',
    '13. Application Restart — verify persisted IP, thresholds & history reload',
    '14. Web Dashboard Refresh — verify server/localStorage persistence',
    '15. Historical Data Persistence — verify range queries & CSV export',
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Android Mobile Application (Kotlin & Jetpack Compose)"
            subtitle="SAVE BOX Smart Automated Vaccination Enclosure — native Android app"
            right={
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={downloadingZip}
                  onClick={() => {
                    void handleDownloadAndroidZip();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloadingZip ? 'Preparing ZIP...' : 'Export Android Project (.zip)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void copyZipUrl();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sb bg-sb-surface-alt px-3 py-1.5 text-xs font-medium text-sb-primary hover:border-cyan-500/50 whitespace-nowrap shrink-0"
                >
                  {copiedDownloadUrl ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedDownloadUrl ? 'Link Copied' : 'Copy Link'}
                </button>
              </div>
            }
          />
          {downloadMessage && (
            <div className="mb-3 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-sb-primary">
              {downloadMessage}
            </div>
          )}
          <p className="text-xs leading-relaxed text-sb-secondary">
            The native Android companion application connects directly to the ESP32 over local Wi-Fi
            WebSocket (<code>ws://ESP32-IP:81/</code>) with Room local history, DataStore
            preferences, dynamic background color themes, OkHttp exponential backoff, and Android
            Notification Channels for High Temperature, Low Battery, Sensor Failure, Device
            Disconnection, and Critical Faults.
          </p>

          <div className="mt-4">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-sb-primary">
              <Smartphone className="h-3.5 w-3.5 text-cyan-500 dark:text-cyan-400" />
              <span>Implemented Mobile Screens (12)</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs text-sb-muted">
              {androidScreens.map((screen) => (
                <div key={screen} className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-500 shrink-0" />
                  <span>{screen}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-2.5 rounded-lg border border-sb bg-sb-surface-alt p-3.5 text-xs text-sb-secondary">
            <div className="font-semibold text-sb-primary">
              Export &amp; Build Installable Mobile APK
            </div>
            <p className="text-sb-muted leading-relaxed">
              This web host runs Node.js without the Android SDK/JDK toolchain, so download the
              ready-to-build Android project archive above and generate the signed/debug{' '}
              <code>.apk</code> using any of these three methods:
            </p>
            <ol className="list-decimal space-y-1 pl-4 text-sb-muted leading-relaxed">
              <li>
                <strong className="text-sb-primary">Android Studio:</strong> Extract the ZIP, open{' '}
                <code>android/</code>, then select{' '}
                <strong>Build &rarr; Build Bundle(s) / APK(s) &rarr; Build APK(s)</strong> to
                produce <code>app/build/outputs/apk/debug/app-debug.apk</code>.
              </li>
              <li>
                <strong className="text-sb-primary">Command Line (JDK 17 + Android SDK 34):</strong>{' '}
                Run <code>gradle assembleDebug</code> inside <code>android/</code>, then install via{' '}
                <code>adb install -r app/build/outputs/apk/debug/app-debug.apk</code> or copy the
                APK to your phone&apos;s Downloads folder.
              </li>
              <li>
                <strong className="text-sb-primary">GitHub Actions Cloud Build:</strong> The
                exported archive includes <code>.github/workflows/build-android-apk.yml</code>;
                push to GitHub and download <code>app-debug.apk</code> directly onto your mobile
                device from the Actions workflow artifacts.
              </li>
            </ol>
          </div>
        </Panel>

        <Panel>
          <PanelHeader
            title="Wi-Fi Protocol & Network Security Architecture"
            subtitle="Local LAN telemetry transport & HTTPS/WSS deployment considerations"
            right={<Wifi className="h-4 w-4 text-cyan-500 dark:text-cyan-400" />}
          />
          <div className="space-y-3 text-xs text-sb-secondary">
            <div>
              <div className="font-semibold text-sb-primary">Telemetry Endpoints</div>
              <p className="mt-0.5 text-sb-muted">
                HTTP probe at <code>http://ESP32-IP/</code> and WebSocket stream at{' '}
                <code>ws://ESP32-IP:81/</code>. Telemetry frames are validated against expected JSON
                types before updating UI or persistent history.
              </p>
            </div>

            <div className="border-t border-sb pt-3">
              <div className="flex items-center gap-1.5 font-semibold text-sb-primary">
                <Lock className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                <span>Local Network Security &amp; Mixed Content</span>
              </div>
              <p className="mt-1 text-sb-muted leading-relaxed">
                The ESP32 firmware serves unencrypted <code>ws://</code> on port 81 without
                built-in TLS or token authentication. Never port-forward port 81 directly to the
                public internet. Deploy SAVE BOX Smart Automated Vaccination Enclosure inside an
                isolated local Wi-Fi VLAN, or place a TLS-terminating reverse proxy (Caddy/Nginx)
                or the Local Server Relay in front of the hardware for authenticated{' '}
                <code>wss://</code> access.
              </p>
            </div>

            <div className="border-t border-sb pt-3">
              <div className="font-semibold text-sb-primary">Mobile APK Permissions &amp; Cleartext LAN</div>
              <p className="mt-1 text-sb-muted leading-relaxed">
                The Android app includes <code>network_security_config.xml</code> permitting
                local-network <code>ws://</code> WebSocket connections to the ESP32,{' '}
                <code>POST_NOTIFICATIONS</code> runtime consent for Android 13+, and an explicit
                user-controlled foreground service notification.
              </p>
            </div>
          </div>
        </Panel>
      </div>

      <Panel>
        <PanelHeader
          title="Shared Supabase Alert Sync (Webpage + Android APK)"
          subtitle="Both clients sync through this server so database keys never leave the backend"
          right={<Database className="h-4 w-4 text-cyan-500 dark:text-cyan-400" />}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sb bg-sb-input px-4 py-3 text-xs">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-sb-muted">
              Backend Server URL (paste into Android App &rarr; Settings)
            </div>
            <div className="mt-0.5 truncate font-mono-tabular font-semibold text-sb-primary">
              {serverOrigin || 'http://YOUR-SERVER-IP:3000'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void copyServerUrl();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sb bg-sb-surface-alt px-3 py-1.5 text-xs font-medium text-sb-primary hover:border-cyan-500/50 whitespace-nowrap shrink-0"
          >
            {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedUrl ? 'Copied' : 'Copy URL'}
          </button>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-sb-secondary">
          Any risk or alert detected on either the webpage or the Android APK is posted to{' '}
          <code>/api/alerts/events</code>, stored in your Supabase <code>savebox_alerts</code> table,
          synced back to both screens every 15 seconds, and automatically cleared when stored records
          reach <strong>100</strong>. When running locally on Wi-Fi, use your PC&apos;s LAN URL (for
          example <code>http://192.168.1.10:3000</code>).
        </p>
      </Panel>

      <Panel>
        <PanelHeader
          title="15-Point Integration & Reliability Verification Matrix"
          subtitle="Execute against live ESP32 hardware or the isolated Simulation Test Harness"
          right={<CheckSquare className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />}
        />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs text-sb-secondary">
          {testCases.map((tc) => (
            <div
              key={tc}
              className="rounded-lg border border-sb bg-sb-surface-alt px-3 py-2"
            >
              {tc}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
};

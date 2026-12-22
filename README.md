# SAVE BOX Smart Automated Vaccination Enclosure

SAVE BOX Smart Automated Vaccination Enclosure is a full-stack industrial IoT monitoring ecosystem for an ESP32-based portable thermoelectric cooling enclosure with configurable battery backup analysis, real-time Wi-Fi WebSocket telemetry, historical data persistence, and a native Android Jetpack Compose companion app.

## Project Structure

- `/` — Responsive React + TypeScript + Tailwind CSS + Recharts Web Dashboard & Node.js/Express backend (`server.ts`, `server/storage.ts`, `server/zipExport.ts`, `src/`).
- `/android` — Complete native Android application in Kotlin + Jetpack Compose + Room + OkHttp WebSocket + NotificationChannels.
- `/.github/workflows/build-android-apk.yml` — Automated GitHub Actions workflow that builds installable debug/release APKs.
- `/docs/ESP32_INTEGRATION.md` — ESP32 Wi-Fi WebSocket protocol specification, mixed-content / HTTPS-WSS deployment guide, and local-network security notes.
- `/docs/TESTING.md` — 15-point integration, fault-handling, and persistence testing procedure.

## Features

1. **Real-Time ESP32 Wi-Fi WebSocket Client** (`ws://<ESP32-IP>:81/`):
   - Supports configurable ESP32 IP, WebSocket port, connection timeout, stale telemetry detection, malformed JSON handling, ESP32 restart (uptime reset) detection, and exponential backoff auto-reconnect.
   - Supports both **Direct Browser WebSocket** and **Local Server Relay** (`/ws/esp32-relay`) to handle browser HTTPS Mixed Content restrictions cleanly on a local gateway.
2. **Battery Backup Analysis**:
   - Explicitly separates individual cell aggregate (`8 × 2000mAh = 16000mAh`) from series/parallel pack energy (`Wh`).
   - Configurable series/parallel topology, chemistry, nominal/full/cutoff voltages, ADC calibration factor, and battery health (`SOH %`).
   - Gates voltage-based SoC estimation behind administrator chemistry/wiring validation and clearly marks runtime predictions as estimates.
3. **Temperature, Peltier & Fan Monitoring**:
   - Circular SVG temperature gauge with configurable `12°C–15°C` target band, statistical drift & stability (`σ`), and prominent DS18B20 sensor fault alerts.
   - Animated Peltier thermoelectric plate and rotating cooling fan SVG indicators with 60s firmware cooldown countdown and cycle logs.
4. **Customizable Background Color Themes**:
   - Web dashboard and Android app support curated dark/light industrial presets plus a custom hex background color picker in Settings.
5. **Historical Data & Alerts**:
   - Local persistent NDJSON/JSON storage in `./data/` (no cloud dependency) with `1h`, `6h`, `24h`, `7d`, and custom date range queries plus CSV export.
   - Deduplicated alert engine (`CRITICAL`, `WARNING`, `INFO`) and isolated Development/Testing Simulator mode.
6. **Android Mobile App (`/android`) & Export**:
   - All 12 mobile screens, 5-tab bottom navigation, Room DB local history, DataStore settings, Android 13+ notification permission handling, NotificationChannels, and an honest foreground monitoring service.
   - Exportable directly as a ZIP archive from `/api/android/export.zip` or via the **Android & Docs** tab in the dashboard.

## Running the Web Dashboard

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. For production:

```bash
npm run build
npm start
```

## Building & Exporting the Android APK to Mobile

Prerequisites: **JDK 17**, **Gradle 8.7** (or Android Studio), and **Android SDK (API 34)**.

```bash
cd android
gradle assembleDebug
```

The installable APK is generated at:
`android/app/build/outputs/apk/debug/app-debug.apk`

For an unsigned/signed release APK, configure signing in `android/app/build.gradle.kts` and run:

```bash
gradle assembleRelease
```

Install onto a connected mobile device via ADB or copy `app-debug.apk` to your phone:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```


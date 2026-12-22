# SAVE BOX Smart Automated Vaccination Enclosure — Verification & Testing Guide

Run all 15 test cases using either live ESP32 hardware on your Wi-Fi network or the isolated **Development & Protocol Verification Simulator** under **Alerts & Tests**.

> Note: Simulation packets are strictly flagged (`isSimulated: true`) and never mixed into real hardware telemetry exports by default.

## Test Matrix

1. **ESP32 Online**
   - Connect ESP32 to Wi-Fi, enter its IP in **Settings** (`ws://<ip>:81/`), click **Reconnect**.
   - Verify header displays `Live WebSocket`, circular gauge updates, and packets increment.
2. **ESP32 Offline**
   - Power off the ESP32.
   - Verify operating mode transitions to `DEVICE OFFLINE`, a single deduplicated `CRITICAL` alert is logged, and exponential backoff reconnect begins.
3. **Incorrect IP Address**
   - Enter an unreachable IP (e.g. `192.168.99.250`) and save.
   - Verify connection times out cleanly after `connectionTimeoutMs` without crashing the UI.
4. **WebSocket Disconnection**
   - Click **Disconnect** or interrupt the Wi-Fi link; verify clean socket closure and status update.
5. **Wi-Fi Reconnection**
   - Restore ESP32 power/Wi-Fi; verify automatic recovery and `INFO: ESP32 Reconnected` event.
6. **Temperature Sensor Error**
   - Disconnect DS18B20 or trigger `SENSOR_ERROR` in simulator.
   - Verify `SENSOR ERROR` mode, prominent fault banner on Overview/Temperature, and `CRITICAL` alert.
7. **Low Battery Warning**
   - Lower voltage below `lowVoltageThreshold` or trigger `LOW_BATTERY_FAULT` in simulator.
   - Verify `LOW BATTERY` risk turns `HIGH` and single deduplicated `CRITICAL` alert fires.
8. **Peltier Activation**
   - Confirm `peltier: true` activates cyan Peltier visual plate and opens a new cooling cycle row.
9. **Peltier Deactivation**
   - Confirm `peltier: false` returns plate to standby and closes the active cycle with duration and before/after temperatures.
10. **Fan Cooldown**
    - Trigger `FAN_COOLDOWN`; verify rotating fan graphic switches to amber cooldown speed and displays `cooldown_seconds` progress bar (`60s` reference).
11. **Stale Telemetry**
    - Trigger `STALE_FREEZE` in simulator (or pause ESP32 transmission); verify status transitions to `STALE` after `staleThresholdMs`.
12. **Android Notification**
    - Grant `POST_NOTIFICATIONS` on Android 13+; trigger high temperature, low battery, or sensor error and verify system tray notifications arrive on their dedicated channels.
13. **Application Restart**
    - Force-close and reopen the Android app; verify ESP32 IP, thresholds, and Room historical points persist.
14. **Web Dashboard Refresh**
    - Refresh browser (`F5`); verify config, alerts, and recorded history reload from `/api/config`, `/api/alerts`, and `/api/telemetry`.
15. **Historical Data Persistence**
    - Switch ranges (`1h`, `6h`, `24h`, `7d`, `custom`) on **Live Charts** and click **Export CSV** to verify valid CSV output.

# SAVE BOX Smart Automated Vaccination Enclosure — ESP32 Integration & Deployment Architecture

## 1. Communication Protocol

- **HTTP Probe Endpoint**: `http://<ESP32-IP>/`
- **WebSocket Telemetry Stream**: `ws://<ESP32-IP>:81/`

Expected JSON telemetry payload per frame:

```json
{
  "device_id": "BOX-VACCINATION-01",
  "temperature_c": 13.5,
  "temperature_valid": true,
  "battery_voltage": 7.8,
  "low_battery": false,
  "sensor_error": false,
  "peltier": true,
  "fan": true,
  "cooldown": false,
  "cooldown_seconds": 0,
  "mode": "COOLING",
  "wifi_rssi": -55,
  "uptime_ms": 123456
}
```

### Telemetry Field Semantics
- `temperature_valid` & `sensor_error`: Must both be checked before trusting `temperature_c`.
- `battery_voltage`: ADC voltage divider reading only; the ESP32 does not measure pack current (`A`) or wattage (`W`).
- `peltier` / `fan`: Reflect controller GPIO output state, not independent current/tachometer verification.
- `uptime_ms`: Monotonic millisecond counter; a decrease relative to the previous frame indicates an ESP32 reboot.

## 2. Browser Mixed-Content & Hosting Considerations

Modern browsers enforce Mixed Content rules:
- If the web dashboard is served over **HTTPS** (e.g., cloud hosting), the browser will block direct `ws://192.168.x.x:81/` connections to a local LAN IP.
- **Recommended Deployment Modes**:
  1. **LAN Local Host (Direct or Relay)**: Run the SAVE BOX Node.js server (`npm start`) on a Raspberry Pi, mini-PC, or workstation on the same Wi-Fi network as the ESP32. Access via `http://<lan-host>:3000` (Direct WS) or enable **Local Server Relay** in Settings (`/ws/esp32-relay`).
  2. **TLS / WSS Reverse Proxy**: Place Caddy or Nginx in front of the LAN host with internal TLS and proxy `/ws/esp32-relay` over `wss://`.

## 3. Local-Network Security Limitations

The existing ESP32 firmware serves unencrypted `ws://` on port `81` without built-in authentication tokens or TLS:
- **Never** expose ESP32 port `81` or port `80` directly to the public internet via router port forwarding.
- Restrict SAVE BOX hardware to a dedicated WPA2/WPA3 Wi-Fi SSID or isolated IoT VLAN.
- If remote access outside the LAN is required, terminate authentication and TLS on a secure VPN (WireGuard/Tailscale) or authenticated reverse-proxy gateway in front of the SAVE BOX Node server.

package com.savebox.monitor.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.savebox.monitor.model.AlertSeverity
import com.savebox.monitor.model.OperatingMode
import com.savebox.monitor.ui.navigation.Routes
import com.savebox.monitor.ui.theme.SaveBoxColors
import com.savebox.monitor.ui.viewmodel.SaveBoxViewModel

@Composable
fun AlertsScreen(viewModel: SaveBoxViewModel) {
    val alerts by viewModel.alerts.collectAsState()
    val storage by viewModel.alertStorage.collectAsState()
    val cfg by viewModel.config.collectAsState()

    val storagePct = (storage.count.toFloat() / storage.threshold.coerceAtLeast(1).toFloat()).coerceIn(0f, 1f)
    val barColor = when {
        storagePct >= 0.9f -> SaveBoxColors.Red
        storagePct >= 0.75f -> SaveBoxColors.Orange
        else -> SaveBoxColors.Cyan
    }
    val providerLabel = when {
        cfg.serverUrl.isBlank() -> "On-Device Only (set Server URL in Settings)"
        storage.storageProvider == "supabase" -> "Cloud: Supabase"
        storage.syncConnected -> "Server Local Backup"
        else -> "Offline (retrying sync)"
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text("Alerts & Notifications", color = SaveBoxColors.TextPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        SaveBoxCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "Stored Alerts: ${storage.count} / ${storage.threshold}",
                    color = SaveBoxColors.TextPrimary,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 13.sp
                )
                OutlinedButton(onClick = { viewModel.syncAlertsNow() }) {
                    Text("Sync", fontSize = 11.sp)
                }
            }
            Spacer(modifier = Modifier.height(6.dp))
            LinearProgressIndicator(
                progress = { storagePct },
                color = barColor,
                trackColor = SaveBoxColors.Border,
                modifier = Modifier.fillMaxWidth().height(6.dp)
            )
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                "$providerLabel · Auto-deletes all at ${storage.threshold} entries",
                color = SaveBoxColors.TextSecondary,
                fontSize = 11.sp
            )
            if (storage.syncWarning != null) {
                Spacer(modifier = Modifier.height(4.dp))
                Text(storage.syncWarning!!, color = SaveBoxColors.Orange, fontSize = 11.sp)
            }
            Spacer(modifier = Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(onClick = { viewModel.acknowledgeAllAlerts() }, modifier = Modifier.weight(1f)) {
                    Text("Ack All", fontSize = 11.sp)
                }
                OutlinedButton(onClick = { viewModel.clearAcknowledgedAlerts() }, modifier = Modifier.weight(1f)) {
                    Text("Clear Ack", fontSize = 11.sp)
                }
                OutlinedButton(onClick = { viewModel.clearAllAlerts() }, modifier = Modifier.weight(1f)) {
                    Text("Clear All", fontSize = 11.sp, color = SaveBoxColors.Red)
                }
            }
        }
        if (alerts.isEmpty()) {
            SaveBoxCard {
                Text("No active or historical alerts.", color = SaveBoxColors.TextSecondary, fontSize = 13.sp)
            }
        } else {
            alerts.forEach { alert ->
                val tone = when (alert.severity) {
                    AlertSeverity.CRITICAL -> SaveBoxColors.Red
                    AlertSeverity.WARNING -> SaveBoxColors.Orange
                    AlertSeverity.INFO -> SaveBoxColors.Cyan
                }
                SaveBoxCard {
                    Text("${alert.severity} · ${alert.title}", color = tone, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(alert.message, color = SaveBoxColors.TextPrimary, fontSize = 12.sp)
                    if (!alert.acknowledged) {
                        Spacer(modifier = Modifier.height(8.dp))
                        OutlinedButton(onClick = { viewModel.acknowledgeAlert(alert.id) }) {
                            Text("Acknowledge", fontSize = 11.sp)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun SystemHealthScreen(viewModel: SaveBoxViewModel) {
    val latest by viewModel.latest.collectAsState()
    val conn by viewModel.connectionState.collectAsState()
    val mode by viewModel.operatingMode.collectAsState()
    val malformed by viewModel.malformedCount.collectAsState()
    val packetsRx by viewModel.packetsReceived.collectAsState()
    val rawFrame by viewModel.lastRawFrame.collectAsState()
    val lastErr by viewModel.lastError.collectAsState()
    val serviceRunning by viewModel.serviceRunning.collectAsState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text("System Health", color = SaveBoxColors.TextPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        SaveBoxCard {
            Text("Overall Mode: ${mode.displayLabel()}", color = SaveBoxColors.Cyan, fontWeight = FontWeight.Bold)
            Text("WebSocket State: $conn · Valid Packets: $packetsRx", color = SaveBoxColors.TextPrimary, fontSize = 13.sp)
            Text("Malformed Frames Rejected: $malformed", color = SaveBoxColors.TextSecondary, fontFamily = FontFamily.Monospace, fontSize = 12.sp)
            if (lastErr != null) {
                Text("Protocol Note: $lastErr", color = SaveBoxColors.Red, fontSize = 12.sp)
            }
            if (rawFrame != null) {
                Text("Last Frame: $rawFrame", color = SaveBoxColors.TextSecondary, fontFamily = FontFamily.Monospace, fontSize = 11.sp)
            }
            Text(
                text = if (serviceRunning) "Background Service: Active (Android Foreground Service)" else "Background Service: Inactive or stopped by Android OS",
                color = SaveBoxColors.TextSecondary,
                fontSize = 12.sp
            )
        }
        SaveBoxCard {
            Text("Component Verification", color = SaveBoxColors.TextPrimary, fontWeight = FontWeight.SemiBold)
            Spacer(modifier = Modifier.height(6.dp))
            Text("• DS18B20 Sensor: ${if (latest?.temperatureValid == true && latest?.sensorError == false) "Verified Valid" else "Fault / Offline"}", color = SaveBoxColors.TextPrimary, fontSize = 12.sp)
            Text("• Battery Voltage Divider: ${latest?.batteryVoltage?.let { "%.2fV (no current sensor)".format(it) } ?: "Unavailable"}", color = SaveBoxColors.TextPrimary, fontSize = 12.sp)
            Text("• Peltier Output Flag: ${if (mode == OperatingMode.DEVICE_OFFLINE) "Offline" else if (latest?.peltier == true) "Commanded ON (no current sensor)" else "OFF"}", color = SaveBoxColors.TextPrimary, fontSize = 12.sp)
            Text("• Fan Output Flag: ${if (mode == OperatingMode.DEVICE_OFFLINE) "Offline" else if (latest?.fan == true) "Commanded ON (no tach feedback)" else "OFF"}", color = SaveBoxColors.TextPrimary, fontSize = 12.sp)
        }
    }
}

@Composable
fun SettingsScreen(viewModel: SaveBoxViewModel, onNavigate: (String) -> Unit) {
    val cfg by viewModel.config.collectAsState()
    var deviceName by remember(cfg.deviceName) { mutableStateOf(cfg.deviceName) }
    var ip by remember(cfg.esp32Ip) { mutableStateOf(cfg.esp32Ip) }
    var serverUrl by remember(cfg.serverUrl) { mutableStateOf(cfg.serverUrl) }
    var tempMax by remember(cfg.tempMaxC) { mutableStateOf(cfg.tempMaxC.toString()) }
    var tempMin by remember(cfg.tempMinC) { mutableStateOf(cfg.tempMinC.toString()) }
    var lowVolt by remember(cfg.battery.lowVoltageThreshold) { mutableStateOf(cfg.battery.lowVoltageThreshold.toString()) }
    var socValidated by remember(cfg.battery.socProfileValidated) { mutableStateOf(cfg.battery.socProfileValidated) }
    var bgMonitor by remember(cfg.backgroundMonitorEnabled) { mutableStateOf(cfg.backgroundMonitorEnabled) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Settings", color = SaveBoxColors.TextPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        SaveBoxCard {
            Text("Background Color Theme", color = SaveBoxColors.TextPrimary, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            Spacer(modifier = Modifier.height(8.dp))
            com.savebox.monitor.model.BackgroundTheme.entries.chunked(2).forEach { pair ->
                Row(
                    modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    pair.forEach { themeOption ->
                        val selected = cfg.backgroundTheme == themeOption
                        if (selected) {
                            Button(
                                onClick = { viewModel.updateConfig(cfg.copy(backgroundTheme = themeOption)) },
                                colors = ButtonDefaults.buttonColors(containerColor = SaveBoxColors.Cyan),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(themeOption.label, color = SaveBoxColors.Background, fontSize = 12.sp)
                            }
                        } else {
                            OutlinedButton(
                                onClick = { viewModel.updateConfig(cfg.copy(backgroundTheme = themeOption)) },
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(themeOption.label, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }
        SaveBoxCard {
            val tfColors = OutlinedTextFieldDefaults.colors(
                focusedTextColor = SaveBoxColors.TextPrimary,
                unfocusedTextColor = SaveBoxColors.TextPrimary,
                focusedBorderColor = SaveBoxColors.Cyan,
                unfocusedBorderColor = SaveBoxColors.Border,
                focusedLabelColor = SaveBoxColors.Cyan,
                unfocusedLabelColor = SaveBoxColors.TextSecondary
            )
            OutlinedTextField(value = deviceName, onValueChange = { deviceName = it }, label = { Text("Device Name") }, singleLine = true, colors = tfColors, modifier = Modifier.fillMaxWidth())
            Spacer(modifier = Modifier.height(8.dp))
            OutlinedTextField(
                value = ip,
                onValueChange = { input ->
                    ip = input.trim()
                        .replace(Regex("^(wss?|https?)://", RegexOption.IGNORE_CASE), "")
                        .replace(Regex(":\\d{1,5}(/.*)?$"), "")
                        .replace(Regex("/.*$"), "")
                },
                label = { Text("ESP32 IP Address") },
                singleLine = true,
                colors = tfColors,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.height(8.dp))
            OutlinedTextField(
                value = serverUrl,
                onValueChange = { serverUrl = it.trim() },
                label = { Text("Backend Server URL (Shared Supabase Alert Sync)") },
                placeholder = { Text("https://your-app-url or http://192.168.1.10:3000", fontSize = 11.sp) },
                singleLine = true,
                colors = tfColors,
                modifier = Modifier.fillMaxWidth()
            )
            Text(
                "Syncs alerts with the webpage & Supabase via your backend (auto-clears at 100 entries). No DB keys are stored in the APK.",
                color = SaveBoxColors.TextSecondary,
                fontSize = 11.sp
            )
            Spacer(modifier = Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = tempMin, onValueChange = { tempMin = it }, label = { Text("Min °C") }, singleLine = true, colors = tfColors, modifier = Modifier.weight(1f))
                OutlinedTextField(value = tempMax, onValueChange = { tempMax = it }, label = { Text("Max °C") }, singleLine = true, colors = tfColors, modifier = Modifier.weight(1f))
            }
            Spacer(modifier = Modifier.height(8.dp))
            OutlinedTextField(value = lowVolt, onValueChange = { lowVolt = it }, label = { Text("Low Battery Threshold (V)") }, singleLine = true, colors = tfColors, modifier = Modifier.fillMaxWidth())
            Spacer(modifier = Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text("Validate S/P Battery SoC Curve", color = SaveBoxColors.TextPrimary, fontSize = 13.sp)
                Switch(checked = socValidated, onCheckedChange = { socValidated = it })
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text("Foreground Background Monitoring", color = SaveBoxColors.TextPrimary, fontSize = 13.sp)
                Switch(checked = bgMonitor, onCheckedChange = { bgMonitor = it })
            }
            Spacer(modifier = Modifier.height(10.dp))
            Button(
                onClick = {
                    viewModel.updateConfig(
                        cfg.copy(
                            deviceName = deviceName,
                            esp32Ip = ip.trim(),
                            serverUrl = serverUrl.trim().trimEnd('/'),
                            tempMinC = tempMin.toDoubleOrNull() ?: 12.0,
                            tempMaxC = tempMax.toDoubleOrNull() ?: 15.0,
                            backgroundMonitorEnabled = bgMonitor,
                            battery = cfg.battery.copy(
                                lowVoltageThreshold = lowVolt.toDoubleOrNull() ?: 6.4,
                                socProfileValidated = socValidated
                            )
                        )
                    )
                },
                colors = ButtonDefaults.buttonColors(containerColor = SaveBoxColors.Cyan),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Save Settings", color = SaveBoxColors.Background)
            }
        }
        OutlinedButton(onClick = { onNavigate(Routes.ABOUT) }, modifier = Modifier.fillMaxWidth()) {
            Text("About SAVE BOX")
        }
    }
}

@Composable
fun AboutScreen(onBack: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("About SAVE BOX", color = SaveBoxColors.TextPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        SaveBoxCard {
            Text("SAVE BOX Smart Automated Vaccination Enclosure", color = SaveBoxColors.Cyan, fontWeight = FontWeight.Bold)
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                "Real-time ESP32 Wi-Fi WebSocket telemetry companion for Peltier thermoelectric cooling, cooling fan cooldown tracking, DS18B20 temperature monitoring, and configurable battery backup energy estimation.",
                color = SaveBoxColors.TextSecondary,
                fontSize = 13.sp
            )
        }
        OutlinedButton(onClick = onBack, modifier = Modifier.fillMaxWidth()) {
            Text("Back")
        }
    }
}

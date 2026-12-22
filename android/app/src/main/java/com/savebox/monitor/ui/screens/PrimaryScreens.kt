package com.savebox.monitor.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AcUnit
import androidx.compose.material.icons.filled.BatteryChargingFull
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material.icons.filled.Wifi
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.savebox.monitor.model.ConnectionState
import com.savebox.monitor.model.OperatingMode
import com.savebox.monitor.ui.navigation.Routes
import com.savebox.monitor.ui.theme.SaveBoxColors
import com.savebox.monitor.ui.viewmodel.SaveBoxViewModel
import kotlinx.coroutines.delay
import kotlin.math.max

@Composable
fun SaveBoxCard(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(SaveBoxColors.Surface, RoundedCornerShape(14.dp))
            .border(1.dp, SaveBoxColors.Border, RoundedCornerShape(14.dp))
            .padding(16.dp)
    ) {
        content()
    }
}

data class PieSlice(
    val label: String,
    val value: Double,
    val color: androidx.compose.ui.graphics.Color,
    val valueText: String
)

@Composable
fun TelemetryPieChart(
    title: String,
    slices: List<PieSlice>,
    centerValue: String? = null,
    centerLabel: String? = null,
    emptyMessage: String = "Waiting for telemetry data."
) {
    val positive = slices.filter { it.value > 0.0 }
    val total = positive.sumOf { it.value }
    val trackColor = SaveBoxColors.Border

    SaveBoxCard {
        Text(title, color = SaveBoxColors.TextPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        Spacer(modifier = Modifier.height(10.dp))
        if (total <= 0.0) {
            Text(emptyMessage, color = SaveBoxColors.TextSecondary, fontSize = 12.sp)
        } else {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(contentAlignment = Alignment.Center, modifier = Modifier.size(120.dp)) {
                    Canvas(modifier = Modifier.size(112.dp)) {
                        val stroke = 22.dp.toPx()
                        drawArc(
                            color = trackColor,
                            startAngle = 0f,
                            sweepAngle = 360f,
                            useCenter = false,
                            topLeft = Offset(stroke / 2f, stroke / 2f),
                            size = Size(size.width - stroke, size.height - stroke),
                            style = Stroke(width = stroke)
                        )
                        var startAngle = -90f
                        positive.forEach { slice ->
                            val sweep = ((slice.value / total) * 360.0).toFloat()
                            drawArc(
                                color = slice.color,
                                startAngle = startAngle,
                                sweepAngle = if (positive.size > 1 && sweep > 2f) sweep - 1.5f else sweep,
                                useCenter = false,
                                topLeft = Offset(stroke / 2f, stroke / 2f),
                                size = Size(size.width - stroke, size.height - stroke),
                                style = Stroke(width = stroke)
                            )
                            startAngle += sweep
                        }
                    }
                    if (centerValue != null || centerLabel != null) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            if (centerValue != null) {
                                Text(
                                    text = centerValue,
                                    color = SaveBoxColors.TextPrimary,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = FontFamily.Monospace
                                )
                            }
                            if (centerLabel != null) {
                                Text(centerLabel, color = SaveBoxColors.TextSecondary, fontSize = 10.sp)
                            }
                        }
                    }
                }
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    slices.forEach { slice ->
                        val pct = if (total > 0.0 && slice.value > 0.0) (slice.value / total) * 100.0 else 0.0
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                Box(
                                    modifier = Modifier
                                        .size(9.dp)
                                        .background(slice.color, RoundedCornerShape(2.dp))
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = slice.label,
                                    color = SaveBoxColors.TextSecondary,
                                    fontSize = 11.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Text(
                                text = "${slice.valueText} (${"%.0f".format(pct)}%)",
                                color = SaveBoxColors.TextPrimary,
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SubMetricTile(
    label: String,
    value: String,
    valueColor: androidx.compose.ui.graphics.Color = SaveBoxColors.TextPrimary,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .background(SaveBoxColors.SurfaceAlt, RoundedCornerShape(10.dp))
            .border(1.dp, SaveBoxColors.Border, RoundedCornerShape(10.dp))
            .padding(10.dp)
    ) {
        Text(label, color = SaveBoxColors.TextSecondary, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Spacer(modifier = Modifier.height(3.dp))
        Text(
            text = value,
            color = valueColor,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = FontFamily.Monospace,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

private fun formatUptimeShort(ms: Long): String {
    if (ms <= 0L) return "--"
    val totalSec = ms / 1000L
    val h = totalSec / 3600L
    val m = (totalSec % 3600L) / 60L
    val s = totalSec % 60L
    return "${h}h ${m}m ${s}s"
}

@Composable
fun SplashScreen(onFinished: () -> Unit) {
    LaunchedEffect(Unit) {
        delay(900)
        onFinished()
    }
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(SaveBoxColors.Background),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.padding(horizontal = 24.dp)
        ) {
            Text(
                text = "SAVE BOX",
                color = SaveBoxColors.Cyan,
                fontSize = 32.sp,
                fontWeight = FontWeight.Bold
            )
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = "Smart Automated Vaccination Enclosure",
                color = SaveBoxColors.TextSecondary,
                fontSize = 14.sp,
                textAlign = TextAlign.Center
            )
        }
    }
}

@Composable
fun DeviceConnectionScreen(viewModel: SaveBoxViewModel, onBack: () -> Unit) {
    val cfg by viewModel.config.collectAsState()
    val conn by viewModel.connectionState.collectAsState()
    val lastErr by viewModel.lastError.collectAsState()
    val packetsRx by viewModel.packetsReceived.collectAsState()
    val malformed by viewModel.malformedCount.collectAsState()
    val rawFrame by viewModel.lastRawFrame.collectAsState()
    var ip by remember(cfg.esp32Ip) { mutableStateOf(cfg.esp32Ip) }
    var port by remember(cfg.wsPort) { mutableStateOf(cfg.wsPort.toString()) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("ESP32 Wi-Fi Connection", color = SaveBoxColors.TextPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        SaveBoxCard {
            Text("Status: $conn · Valid Packets: $packetsRx${if (malformed > 0) " · Rejected: $malformed" else ""}", color = SaveBoxColors.Cyan, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
            if (lastErr != null) {
                Spacer(modifier = Modifier.height(4.dp))
                Text(lastErr!!, color = SaveBoxColors.Red, fontSize = 12.sp)
            }
            if (rawFrame != null) {
                Spacer(modifier = Modifier.height(4.dp))
                Text("Last frame: $rawFrame", color = SaveBoxColors.TextSecondary, fontSize = 11.sp, fontFamily = FontFamily.Monospace, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            Spacer(modifier = Modifier.height(12.dp))
            val tfColors = OutlinedTextFieldDefaults.colors(
                focusedTextColor = SaveBoxColors.TextPrimary,
                unfocusedTextColor = SaveBoxColors.TextPrimary,
                focusedBorderColor = SaveBoxColors.Cyan,
                unfocusedBorderColor = SaveBoxColors.Border,
                focusedLabelColor = SaveBoxColors.Cyan,
                unfocusedLabelColor = SaveBoxColors.TextSecondary
            )
            OutlinedTextField(
                value = ip,
                onValueChange = { input ->
                    val cleaned = input.trim()
                        .replace(Regex("^(wss?|https?)://", RegexOption.IGNORE_CASE), "")
                        .replace(Regex("/.*$"), "")
                    val match = Regex("^([^:]+):(\\d{1,5})$").find(cleaned)
                    if (match != null) {
                        ip = match.groupValues[1]
                        val p = match.groupValues[2].toIntOrNull()
                        if (p != null && p in 1..65535) port = p.toString()
                    } else {
                        ip = cleaned
                    }
                },
                label = { Text("ESP32 IP Address") },
                singleLine = true,
                colors = tfColors,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.height(10.dp))
            OutlinedTextField(
                value = port,
                onValueChange = { port = it },
                label = { Text("WebSocket Port (default 81)") },
                singleLine = true,
                colors = tfColors,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.height(14.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(
                    onClick = {
                        val nextIp = ip.trim()
                        val nextPort = port.toIntOrNull() ?: 81
                        val endpointChanged = nextIp != cfg.esp32Ip || nextPort != cfg.wsPort
                        viewModel.updateConfig(cfg.copy(esp32Ip = nextIp, wsPort = nextPort))
                        if (!endpointChanged) {
                            viewModel.reconnectNow()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = SaveBoxColors.Cyan)
                ) {
                    Text("Save & Connect", color = SaveBoxColors.Background)
                }
                OutlinedButton(onClick = { viewModel.disconnect() }) {
                    Text("Disconnect")
                }
            }
        }
        OutlinedButton(onClick = onBack, modifier = Modifier.fillMaxWidth()) {
            Text("Back")
        }
    }
}

@Composable
fun CircularTempGauge(tempC: Double?, valid: Boolean, minC: Double, maxC: Double, offline: Boolean) {
    val arcColor = when {
        offline -> SaveBoxColors.TextSecondary
        !valid || tempC == null -> SaveBoxColors.Red
        tempC > maxC -> SaveBoxColors.Red
        tempC < minC -> SaveBoxColors.Orange
        else -> SaveBoxColors.Cyan
    }
    val statusLabel = when {
        offline -> "Device Offline"
        !valid || tempC == null -> "Sensor Error"
        tempC > maxC -> "Above Target"
        tempC < minC -> "Below Target"
        else -> "Within Target"
    }
    val borderColor = SaveBoxColors.Border
    Box(contentAlignment = Alignment.Center, modifier = Modifier.size(210.dp)) {
        Canvas(modifier = Modifier.size(196.dp)) {
            val stroke = 15.dp.toPx()
            drawArc(
                color = borderColor,
                startAngle = 135f,
                sweepAngle = 270f,
                useCenter = false,
                topLeft = Offset(stroke / 2, stroke / 2),
                size = Size(size.width - stroke, size.height - stroke),
                style = Stroke(width = stroke, cap = StrokeCap.Round)
            )
            if (!offline && valid && tempC != null) {
                val ratio = ((tempC - 0.0) / 35.0).coerceIn(0.0, 1.0).toFloat()
                drawArc(
                    color = arcColor,
                    startAngle = 135f,
                    sweepAngle = 270f * ratio,
                    useCenter = false,
                    topLeft = Offset(stroke / 2, stroke / 2),
                    size = Size(size.width - stroke, size.height - stroke),
                    style = Stroke(width = stroke, cap = StrokeCap.Round)
                )
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Row(verticalAlignment = Alignment.Bottom) {
                Text(
                    text = if (!offline && valid && tempC != null) "${"%.1f".format(tempC)}" else "--.-",
                    color = SaveBoxColors.TextPrimary,
                    fontSize = 36.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace
                )
                Spacer(modifier = Modifier.width(2.dp))
                Text(
                    text = "°C",
                    color = SaveBoxColors.Cyan,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.SemiBold,
                    fontFamily = FontFamily.Monospace,
                    modifier = Modifier.padding(bottom = 5.dp)
                )
            }
            Text(
                text = statusLabel,
                color = arcColor,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold
            )
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = "Safe: ${"%.1f".format(minC)}°C – ${"%.1f".format(maxC)}°C",
                color = SaveBoxColors.TextSecondary,
                fontSize = 11.sp,
                fontFamily = FontFamily.Monospace
            )
        }
    }
}

@Composable
fun DashboardScreen(viewModel: SaveBoxViewModel, onNavigate: (String) -> Unit) {
    val cfg by viewModel.config.collectAsState()
    val latest by viewModel.latest.collectAsState()
    val conn by viewModel.connectionState.collectAsState()
    val mode by viewModel.operatingMode.collectAsState()
    val bat by viewModel.batteryAnalysis.collectAsState()
    val tempStats by viewModel.temperatureAnalysis.collectAsState()
    val alerts by viewModel.alerts.collectAsState()
    val lastPacketAt by viewModel.lastPacketAt.collectAsState()

    var nowMs by remember { mutableStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(1000L)
            nowMs = System.currentTimeMillis()
        }
    }

    val isOffline = mode == OperatingMode.DEVICE_OFFLINE
    val unackCount = alerts.count { !it.acknowledged }
    val peltierActive = latest?.peltier == true && !isOffline
    val fanOn = latest?.fan == true && !isOffline
    val cooldownActive = latest?.cooldown == true && !isOffline
    val isLinkActive = conn == ConnectionState.CONNECTED || conn == ConnectionState.CONNECTING || conn == ConnectionState.STALE

    val packetAgeSec = lastPacketAt?.let { max(0L, (nowMs - it) / 1000L) }
    val perCellV = bat.calibratedVoltage?.let { it / max(1, cfg.battery.seriesCount) }
    val socFloat = ((bat.estimatedSocPct ?: 0.0) / 100.0).coerceIn(0.0, 1.0).toFloat()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Top Header Bar
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "SAVE BOX",
                    color = SaveBoxColors.TextPrimary,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = "Smart Automated Vaccination Enclosure · $conn",
                    color = SaveBoxColors.TextSecondary,
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            IconButton(onClick = { onNavigate(Routes.ALERTS) }) {
                Icon(
                    imageVector = Icons.Default.Notifications,
                    contentDescription = "Alerts",
                    tint = if (unackCount > 0) SaveBoxColors.Red else SaveBoxColors.TextSecondary
                )
            }
            IconButton(onClick = { onNavigate(Routes.CONNECTION) }) {
                Icon(
                    imageVector = Icons.Default.Settings,
                    contentDescription = "IP Connection",
                    tint = SaveBoxColors.Cyan
                )
            }
        }

        // Device Identity & 2x2 Link Telemetry Grid Card
        SaveBoxCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = latest?.deviceId ?: cfg.deviceId,
                    color = SaveBoxColors.TextPrimary,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace,
                    modifier = Modifier.weight(1f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                    text = mode.displayLabel(),
                    color = if (isOffline) SaveBoxColors.TextSecondary else SaveBoxColors.Cyan,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace
                )
            }
            Spacer(modifier = Modifier.height(10.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SubMetricTile(
                    label = "Link RSSI",
                    value = if (!isOffline && latest?.wifiRssi != null) "${latest!!.wifiRssi} dBm" else "-- dBm",
                    modifier = Modifier.weight(1f)
                )
                SubMetricTile(
                    label = "Packet Age",
                    value = packetAgeSec?.let { "${it}s ago" } ?: "None",
                    valueColor = SaveBoxColors.Cyan,
                    modifier = Modifier.weight(1f)
                )
            }
            Spacer(modifier = Modifier.height(8.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SubMetricTile(
                    label = "System Uptime",
                    value = if (!isOffline && latest != null) formatUptimeShort(latest!!.uptimeMs) else "--",
                    modifier = Modifier.weight(1f)
                )
                SubMetricTile(
                    label = "Protocol",
                    value = "ESP32 WS :${cfg.wsPort}",
                    valueColor = SaveBoxColors.Green,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        // Core Chamber Temperature Gauge Card
        SaveBoxCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.AcUnit, contentDescription = null, tint = SaveBoxColors.Cyan, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Core Chamber Temp", color = SaveBoxColors.TextSecondary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
                Text(
                    text = tempStats.rangeLabel,
                    color = SaveBoxColors.Cyan,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium
                )
            }
            Spacer(modifier = Modifier.height(8.dp))
            Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                CircularTempGauge(
                    tempC = latest?.temperatureC,
                    valid = latest?.temperatureValid == true && latest?.sensorError == false,
                    minC = cfg.tempMinC,
                    maxC = cfg.tempMaxC,
                    offline = isOffline
                )
            }
            Spacer(modifier = Modifier.height(10.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SubMetricTile(
                    label = "Min",
                    value = tempStats.minC?.let { "${"%.1f".format(it)}°C" } ?: "--",
                    modifier = Modifier.weight(1f)
                )
                SubMetricTile(
                    label = "Avg",
                    value = tempStats.avgC?.let { "${"%.1f".format(it)}°C" } ?: "--",
                    valueColor = SaveBoxColors.Cyan,
                    modifier = Modifier.weight(1f)
                )
                SubMetricTile(
                    label = "Max",
                    value = tempStats.maxC?.let { "${"%.1f".format(it)}°C" } ?: "--",
                    valueColor = SaveBoxColors.Cyan,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        // Actuator Status Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Actuator Status", color = SaveBoxColors.TextPrimary, fontSize = 15.sp, fontWeight = FontWeight.Bold)
            Text("Thermal Subsystem", color = SaveBoxColors.TextSecondary, fontSize = 12.sp)
        }

        // Peltier Array Card
        SaveBoxCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Bolt, contentDescription = null, tint = SaveBoxColors.Cyan, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Column {
                        Text("Peltier Array", color = SaveBoxColors.TextPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                        Text("TEC Thermoelectric Module", color = SaveBoxColors.TextSecondary, fontSize = 11.sp)
                    }
                }
                Text(
                    text = if (isOffline) "OFFLINE" else if (peltierActive) "COOLING" else "STANDBY",
                    color = if (peltierActive) SaveBoxColors.Cyan else SaveBoxColors.TextSecondary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace
                )
            }
            Spacer(modifier = Modifier.height(10.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SubMetricTile(
                    label = "SSR Output",
                    value = if (isOffline) "OFFLINE" else if (peltierActive) "ACTIVE ON" else "OFF",
                    modifier = Modifier.weight(1f)
                )
                SubMetricTile(
                    label = "Control",
                    value = "ESP32 Auto",
                    valueColor = SaveBoxColors.Cyan,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        // Cooling Fan Card
        SaveBoxCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.AcUnit, contentDescription = null, tint = if (cooldownActive) SaveBoxColors.Orange else SaveBoxColors.Cyan, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Column {
                        Text("Cooling Fan", color = SaveBoxColors.TextPrimary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                        Text("Enclosure Exhaust Blower", color = SaveBoxColors.TextSecondary, fontSize = 11.sp)
                    }
                }
                Text(
                    text = when {
                        isOffline -> "OFFLINE"
                        cooldownActive -> "COOLDOWN"
                        fanOn -> "RUNNING"
                        else -> "STOPPED"
                    },
                    color = when {
                        cooldownActive -> SaveBoxColors.Orange
                        fanOn -> SaveBoxColors.Green
                        else -> SaveBoxColors.TextSecondary
                    },
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace
                )
            }
            Spacer(modifier = Modifier.height(10.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SubMetricTile(
                    label = "Fan State",
                    value = if (isOffline) "OFFLINE" else if (fanOn) "RUNNING" else "OFF",
                    modifier = Modifier.weight(1f)
                )
                SubMetricTile(
                    label = "Cooldown Buffer",
                    value = if (cooldownActive) "${latest?.cooldownSeconds ?: 0}s" else "${cfg.firmwareCooldownSeconds}s ref",
                    valueColor = if (cooldownActive) SaveBoxColors.Orange else SaveBoxColors.Cyan,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        // Internal Energy Cell Card
        SaveBoxCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Default.BatteryChargingFull, contentDescription = null, tint = SaveBoxColors.Green, modifier = Modifier.size(20.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Column {
                        Text("Internal Energy Cell", color = SaveBoxColors.TextPrimary, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                        Text("${cfg.battery.seriesCount}S${cfg.battery.parallelCount}P · ${cfg.battery.cellCount} × ${cfg.battery.cellCapacityMah}mAh", color = SaveBoxColors.TextSecondary, fontSize = 11.sp)
                    }
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        text = if (!isOffline && bat.estimatedSocPct != null) "${"%.0f".format(bat.estimatedSocPct)}%" else "--%",
                        color = SaveBoxColors.Green,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace
                    )
                    Text(
                        text = if (bat.estimatedSocPct != null) "Est. SoC" else "Uncalibrated",
                        color = SaveBoxColors.TextSecondary,
                        fontSize = 11.sp
                    )
                }
            }
            Spacer(modifier = Modifier.height(10.dp))
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
                    .clip(RoundedCornerShape(4.dp))
                    .background(SaveBoxColors.Background)
                    .border(1.dp, SaveBoxColors.Border, RoundedCornerShape(4.dp))
            ) {
                if (!isOffline && socFloat > 0f) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(socFloat.coerceAtLeast(0.04f))
                            .fillMaxHeight()
                            .background(Brush.horizontalGradient(listOf(SaveBoxColors.Green, SaveBoxColors.Cyan)))
                    )
                }
            }
            Spacer(modifier = Modifier.height(10.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SubMetricTile(
                    label = "Pack Terminal",
                    value = if (!isOffline && bat.calibratedVoltage != null) {
                        "${"%.2f".format(bat.calibratedVoltage)}V (${"%.2f".format(perCellV ?: 0.0)}V/c)"
                    } else "--.-- V",
                    modifier = Modifier.weight(1f)
                )
                SubMetricTile(
                    label = "Usable Energy",
                    value = bat.remainingEnergyWh?.let { "${"%.1f".format(it)} Wh" }
                        ?: "${"%.1f".format(bat.healthAdjustedEnergyWh)} Wh nom",
                    valueColor = SaveBoxColors.Cyan,
                    modifier = Modifier.weight(1f)
                )
            }
            Spacer(modifier = Modifier.height(8.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(SaveBoxColors.SurfaceAlt, RoundedCornerShape(10.dp))
                    .border(1.dp, SaveBoxColors.Border, RoundedCornerShape(10.dp))
                    .padding(10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("Remaining Cold Hold", color = SaveBoxColors.TextSecondary, fontSize = 11.sp)
                    Text(
                        text = if (!isOffline && bat.estimatedRuntimeHours != null) {
                            "~${"%.1f".format(bat.estimatedRuntimeHours)} Hours Est."
                        } else if (isOffline) "Device Offline" else "Validation Req.",
                        color = SaveBoxColors.TextPrimary,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace
                    )
                }
                Text(
                    text = "@ ${"%.1f".format(bat.activeLoadW)}W Load",
                    color = SaveBoxColors.Cyan,
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace
                )
            }
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = bat.socNote,
                color = SaveBoxColors.TextSecondary,
                fontSize = 11.sp,
                fontStyle = FontStyle.Italic,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth()
            )
        }

        // Thermostat Profile Strip
        SaveBoxCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Default.Tune, contentDescription = null, tint = SaveBoxColors.Cyan, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Column {
                        Text("Thermostat Profile", color = SaveBoxColors.TextSecondary, fontSize = 11.sp)
                        Text(
                            text = "Auto (${"%.1f".format(cfg.tempMinC)}–${"%.1f".format(cfg.tempMaxC)}°C)",
                            color = SaveBoxColors.Cyan,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
                Button(
                    onClick = { onNavigate(Routes.SETTINGS) },
                    colors = ButtonDefaults.buttonColors(containerColor = SaveBoxColors.Cyan)
                ) {
                    Text("Config", color = SaveBoxColors.Background, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }

        // Diagnostics Strip
        SaveBoxCard(
            modifier = Modifier.clickable { onNavigate(if (unackCount > 0) Routes.ALERTS else Routes.HEALTH) }
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                    Icon(
                        imageVector = if (unackCount == 0) Icons.Default.VerifiedUser else Icons.Default.Warning,
                        contentDescription = null,
                        tint = if (unackCount == 0) SaveBoxColors.Green else SaveBoxColors.Red,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = if (unackCount == 0) "Zero critical faults detected" else "$unackCount unacknowledged alerts",
                        color = SaveBoxColors.TextPrimary,
                        fontSize = 12.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Text(
                    text = if (unackCount == 0) "STATUS: OK" else "REVIEW >",
                    color = if (unackCount == 0) SaveBoxColors.Green else SaveBoxColors.Red,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace
                )
            }
        }

        // Direct ESP32 Link Strip
        SaveBoxCard {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Default.Wifi, contentDescription = null, tint = SaveBoxColors.Cyan, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Column {
                        Text("Direct ESP32 Link", color = SaveBoxColors.TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                        Text("ws://${cfg.esp32Ip}:${cfg.wsPort}/ · $conn", color = SaveBoxColors.TextSecondary, fontSize = 11.sp, fontFamily = FontFamily.Monospace, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                if (isLinkActive) {
                    OutlinedButton(onClick = { viewModel.disconnect() }) {
                        Text("Pause", fontSize = 12.sp)
                    }
                } else {
                    Button(
                        onClick = { viewModel.reconnectNow() },
                        colors = ButtonDefaults.buttonColors(containerColor = SaveBoxColors.Cyan)
                    ) {
                        Text("Connect", color = SaveBoxColors.Background, fontSize = 12.sp)
                    }
                }
            }
        }

        // Quick Sub-navigation Row for Charts & Health
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedButton(onClick = { onNavigate(Routes.CHARTS) }, modifier = Modifier.weight(1f)) {
                Text("Charts", fontSize = 12.sp)
            }
            OutlinedButton(onClick = { onNavigate(Routes.HEALTH) }, modifier = Modifier.weight(1f)) {
                Text("System Health", fontSize = 12.sp)
            }
        }
    }
}

@Composable
fun TemperatureScreen(viewModel: SaveBoxViewModel) {
    val cfg by viewModel.config.collectAsState()
    val latest by viewModel.latest.collectAsState()
    val history by viewModel.history24h.collectAsState()
    val analysis by viewModel.temperatureAnalysis.collectAsState()
    val mode by viewModel.operatingMode.collectAsState()

    var within = 0
    var above = 0
    var below = 0
    var fault = 0
    history.forEach { r ->
        when {
            r.sensorError || !r.temperatureValid || r.temperatureC == null -> fault++
            r.temperatureC > cfg.tempMaxC -> above++
            r.temperatureC < cfg.tempMinC -> below++
            else -> within++
        }
    }
    val compliancePct = if (history.isNotEmpty()) (within * 100) / history.size else 0

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Temperature Monitoring", color = SaveBoxColors.TextPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        SaveBoxCard {
            Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                CircularTempGauge(
                    tempC = latest?.temperatureC,
                    valid = latest?.temperatureValid == true && latest?.sensorError == false,
                    minC = cfg.tempMinC,
                    maxC = cfg.tempMaxC,
                    offline = mode == OperatingMode.DEVICE_OFFLINE
                )
            }
            Spacer(modifier = Modifier.height(8.dp))
            Text(analysis.rangeLabel, color = SaveBoxColors.Cyan, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            Text(analysis.summary, color = SaveBoxColors.TextSecondary, fontSize = 12.sp)
        }
        TelemetryPieChart(
            title = "Temperature Distribution Analysis",
            slices = listOf(
                PieSlice("Within Target", within.toDouble(), SaveBoxColors.Green, "$within"),
                PieSlice("Above Max", above.toDouble(), SaveBoxColors.Red, "$above"),
                PieSlice("Below Min", below.toDouble(), SaveBoxColors.Cyan, "$below"),
                PieSlice("Sensor Fault", fault.toDouble(), SaveBoxColors.Orange, "$fault")
            ),
            centerValue = if (history.isNotEmpty()) "$compliancePct%" else "--%",
            centerLabel = "In Target",
            emptyMessage = "Waiting for temperature telemetry packets to chart distribution."
        )
        SaveBoxCard {
            Text("Session Statistics", color = SaveBoxColors.TextPrimary, fontWeight = FontWeight.SemiBold)
            Spacer(modifier = Modifier.height(8.dp))
            Text("Min: ${analysis.minC?.let { "%.1f°C".format(it) } ?: "--"}   Max: ${analysis.maxC?.let { "%.1f°C".format(it) } ?: "--"}", color = SaveBoxColors.TextPrimary, fontFamily = FontFamily.Monospace)
            Text("Avg: ${analysis.avgC?.let { "%.2f°C".format(it) } ?: "--"}   Stability σ: ${analysis.stdDevC?.let { "±%.2f°".format(it) } ?: "--"}", color = SaveBoxColors.TextSecondary, fontFamily = FontFamily.Monospace)
        }
    }
}

@Composable
fun BatteryScreen(viewModel: SaveBoxViewModel, onNavigate: (String) -> Unit) {
    val cfg by viewModel.config.collectAsState()
    val latest by viewModel.latest.collectAsState()
    val mode by viewModel.operatingMode.collectAsState()
    val bat by viewModel.batteryAnalysis.collectAsState()
    val offline = mode == OperatingMode.DEVICE_OFFLINE

    val peltierW = if (!offline && latest?.peltier == true) cfg.battery.estimatedPeltierLoadW else 0.0
    val fanW = if (!offline && latest?.fan == true) cfg.battery.estimatedFanLoadW else 0.0
    val baseW = cfg.battery.estimatedBaseLoadW

    val energySlices = if (!offline && bat.remainingEnergyWh != null) {
        val rem = bat.remainingEnergyWh!!.coerceAtLeast(0.0)
        val used = (bat.healthAdjustedEnergyWh - rem).coerceAtLeast(0.0)
        listOf(
            PieSlice("Remaining Energy", rem, SaveBoxColors.Green, "${"%.1f".format(rem)} Wh"),
            PieSlice("Discharged", used, SaveBoxColors.Border, "${"%.1f".format(used)} Wh")
        )
    } else emptyList()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Battery Backup Analysis", color = SaveBoxColors.TextPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        SaveBoxCard {
            Text("Pack Voltage: ${bat.calibratedVoltage?.let { "%.2f V".format(it) } ?: "--.-- V"}", color = SaveBoxColors.TextPrimary, fontSize = 22.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
            Text("Arrangement: ${cfg.battery.seriesCount}S × ${cfg.battery.parallelCount}P (${cfg.battery.cellCount} × ${cfg.battery.cellCapacityMah}mAh)", color = SaveBoxColors.TextSecondary, fontSize = 12.sp)
            Text("Aggregate Cell Capacity: ${bat.aggregateCellCapacityMah} mAh (before S/P wiring)", color = SaveBoxColors.TextSecondary, fontSize = 12.sp)
            Text("Usable Pack Energy: ${"%.1f".format(bat.healthAdjustedEnergyWh)} Wh", color = SaveBoxColors.Cyan, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
        }
        TelemetryPieChart(
            title = "Pack Energy Reserve Split",
            slices = energySlices,
            centerValue = if (!offline && bat.estimatedSocPct != null) "${"%.0f".format(bat.estimatedSocPct)}%" else "--%",
            centerLabel = "Est. SoC",
            emptyMessage = "Connect ESP32 & validate battery profile in Settings to chart energy reserve."
        )
        TelemetryPieChart(
            title = "Active Power Draw Share",
            slices = listOf(
                PieSlice("Peltier TEC", peltierW, SaveBoxColors.Cyan, "${"%.1f".format(peltierW)}W"),
                PieSlice("Cooling Fan", fanW, SaveBoxColors.Orange, "${"%.1f".format(fanW)}W"),
                PieSlice("Controller Base", baseW, SaveBoxColors.Green, "${"%.1f".format(baseW)}W")
            ),
            centerValue = "${"%.1f".format(bat.activeLoadW)}W",
            centerLabel = "Total"
        )
        SaveBoxCard {
            Text("Backup Time Prediction", color = SaveBoxColors.TextPrimary, fontWeight = FontWeight.SemiBold)
            Spacer(modifier = Modifier.height(6.dp))
            Text("Estimated Runtime: ${bat.estimatedRuntimeHours?.let { "%.2f hours".format(it) } ?: "Insufficient data"}", color = SaveBoxColors.Green, fontSize = 18.sp, fontFamily = FontFamily.Monospace)
            Text("Active Load: ${"%.1f".format(bat.activeLoadW)} W (${bat.loadConfidence.label})", color = SaveBoxColors.TextSecondary, fontSize = 12.sp)
            Spacer(modifier = Modifier.height(6.dp))
            Text(bat.socNote, color = SaveBoxColors.TextSecondary, fontSize = 12.sp)
            Spacer(modifier = Modifier.height(6.dp))
            Text(bat.chargingStatusText, color = SaveBoxColors.Orange, fontSize = 12.sp)
        }
        OutlinedButton(onClick = { onNavigate(Routes.SETTINGS) }, modifier = Modifier.fillMaxWidth()) {
            Text("Configure Battery Chemistry & Wiring")
        }
    }
}

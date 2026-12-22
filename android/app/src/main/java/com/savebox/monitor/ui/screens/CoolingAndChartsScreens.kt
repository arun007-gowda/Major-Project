package com.savebox.monitor.ui.screens

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.savebox.monitor.model.OperatingMode
import com.savebox.monitor.ui.theme.SaveBoxColors
import com.savebox.monitor.ui.viewmodel.SaveBoxViewModel

@Composable
fun PeltierScreen(viewModel: SaveBoxViewModel, onOpenFan: () -> Unit) {
    val latest by viewModel.latest.collectAsState()
    val mode by viewModel.operatingMode.collectAsState()
    val offline = mode == OperatingMode.DEVICE_OFFLINE
    val active = latest?.peltier == true && !offline

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Peltier Cooling Monitor", color = SaveBoxColors.TextPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        SaveBoxCard {
            Text(
                text = if (offline) "DEVICE OFFLINE" else if (active) "PELTIER ACTIVE COOLING" else "PELTIER STANDBY",
                color = if (active) SaveBoxColors.Cyan else SaveBoxColors.TextSecondary,
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold
            )
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = "Telemetry is read-only from ESP32 firmware. No manual override is sent without firmware acknowledgment.",
                color = SaveBoxColors.TextSecondary,
                fontSize = 12.sp
            )
        }
        OutlinedButton(onClick = onOpenFan, modifier = Modifier.fillMaxWidth()) {
            Text("Open Cooling Fan Monitor")
        }
    }
}

@Composable
fun FanScreen(viewModel: SaveBoxViewModel, onBack: () -> Unit) {
    val latest by viewModel.latest.collectAsState()
    val mode by viewModel.operatingMode.collectAsState()
    val cfg by viewModel.config.collectAsState()
    val offline = mode == OperatingMode.DEVICE_OFFLINE
    val fanOn = latest?.fan == true && !offline
    val cooldown = latest?.cooldown == true && !offline

    val infiniteTransition = rememberInfiniteTransition(label = "fanSpin")
    val angle by infiniteTransition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = if (cooldown) 1600 else 800, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "fanAngle"
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Cooling Fan Monitor", color = SaveBoxColors.TextPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        SaveBoxCard {
            Column(modifier = Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                val mutedBladeColor = SaveBoxColors.TextSecondary
                Canvas(modifier = Modifier.size(130.dp)) {
                    val bladeColor = when {
                        offline -> mutedBladeColor
                        cooldown -> SaveBoxColors.Orange
                        fanOn -> SaveBoxColors.Cyan
                        else -> mutedBladeColor
                    }
                    rotate(degrees = if (fanOn || cooldown) angle else 0f) {
                        for (i in 0 until 6) {
                            rotate(degrees = i * 60f) {
                                drawLine(
                                    color = bladeColor,
                                    start = center,
                                    end = Offset(center.x, 16f),
                                    strokeWidth = 14f
                                )
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))
                Text(
                    text = when {
                        offline -> "OFFLINE"
                        cooldown -> "COOLDOWN: ${latest?.cooldownSeconds ?: 0}s remaining"
                        fanOn -> "FAN RUNNING"
                        else -> "FAN STOPPED"
                    },
                    color = SaveBoxColors.TextPrimary,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace
                )
                Text(
                    text = "Firmware cooldown parameter reference: ${cfg.firmwareCooldownSeconds}s",
                    color = SaveBoxColors.TextSecondary,
                    fontSize = 12.sp
                )
            }
        }
        OutlinedButton(onClick = onBack, modifier = Modifier.fillMaxWidth()) {
            Text("Back to Cooling")
        }
    }
}

@Composable
fun ChartsScreen(viewModel: SaveBoxViewModel) {
    val history by viewModel.history24h.collectAsState()

    var mNormal = 0
    var mCool = 0
    var mCooldown = 0
    var mLowBat = 0
    var mErr = 0
    var dCool = 0
    var dFan = 0
    var dIdle = 0

    history.forEach { r ->
        when {
            r.sensorError || !r.temperatureValid -> mErr++
            r.lowBattery -> mLowBat++
            r.cooldown -> mCooldown++
            r.peltier -> mCool++
            else -> mNormal++
        }
        when {
            r.peltier -> dCool++
            r.cooldown || r.fan -> dFan++
            else -> dIdle++
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Telemetry Analytics (Room DB)", color = SaveBoxColors.TextPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        TelemetryPieChart(
            title = "Operating Mode Distribution",
            slices = listOf(
                PieSlice("NORMAL", mNormal.toDouble(), SaveBoxColors.Green, "$mNormal"),
                PieSlice("COOLING", mCool.toDouble(), SaveBoxColors.Cyan, "$mCool"),
                PieSlice("FAN COOLDOWN", mCooldown.toDouble(), SaveBoxColors.Orange, "$mCooldown"),
                PieSlice("LOW BATTERY", mLowBat.toDouble(), SaveBoxColors.Orange, "$mLowBat"),
                PieSlice("SENSOR ERROR", mErr.toDouble(), SaveBoxColors.Red, "$mErr")
            ),
            centerValue = "${history.size}",
            centerLabel = "Frames",
            emptyMessage = "Waiting for ESP32 telemetry packets to chart operating mode breakdown."
        )
        TelemetryPieChart(
            title = "Actuator Duty Cycle Share",
            slices = listOf(
                PieSlice("Peltier Cooling", dCool.toDouble(), SaveBoxColors.Cyan, "$dCool"),
                PieSlice("Fan / Cooldown", dFan.toDouble(), SaveBoxColors.Orange, "$dFan"),
                PieSlice("Standby", dIdle.toDouble(), SaveBoxColors.Green, "$dIdle")
            ),
            centerValue = "${history.size}",
            centerLabel = "Samples",
            emptyMessage = "Waiting for ESP32 telemetry packets to chart actuator duty share."
        )
        SaveBoxCard {
            Text("Temperature Trend (${history.size} points)", color = SaveBoxColors.TextSecondary, fontSize = 12.sp)
            Spacer(modifier = Modifier.height(12.dp))
            if (history.size < 2) {
                Text("Waiting for at least 2 real telemetry packets to plot chart.", color = SaveBoxColors.TextSecondary, fontSize = 12.sp)
            } else {
                val chartStrokeColor = SaveBoxColors.Cyan
                Canvas(modifier = Modifier.fillMaxWidth().height(170.dp)) {
                    val temps = history.takeLast(100).mapNotNull { if (it.temperatureValid) it.temperatureC else null }
                    if (temps.size >= 2) {
                        val minT = temps.min()
                        val maxT = (temps.max() - minT).let { if (it < 0.5) minT + 1.0 else temps.max() }
                        val path = Path()
                        temps.forEachIndexed { idx, v ->
                            val x = (idx.toFloat() / (temps.size - 1)) * size.width
                            val y = size.height - (((v - minT) / (maxT - minT)).toFloat() * size.height)
                            if (idx == 0) path.moveTo(x, y) else path.lineTo(x, y)
                        }
                        drawPath(
                            path = path,
                            color = chartStrokeColor,
                            style = androidx.compose.ui.graphics.drawscope.Stroke(width = 4f)
                        )
                    }
                }
            }
        }
        SaveBoxCard {
            Text("Voltage Samples (${history.size})", color = SaveBoxColors.TextSecondary, fontSize = 12.sp)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                val latestV = history.lastOrNull()?.batteryVoltage
                Text("Latest Raw Voltage: ${latestV?.let { "%.2f V".format(it) } ?: "--"}", color = SaveBoxColors.Green, fontFamily = FontFamily.Monospace)
            }
        }
    }
}

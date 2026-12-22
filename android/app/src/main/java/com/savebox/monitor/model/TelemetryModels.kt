package com.savebox.monitor.model

import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

enum class OperatingMode {
    NORMAL,
    COOLING,
    FAN_COOLDOWN,
    LOW_BATTERY,
    SENSOR_ERROR,
    DEVICE_OFFLINE;

    fun displayLabel(): String = when (this) {
        NORMAL -> "NORMAL"
        COOLING -> "COOLING"
        FAN_COOLDOWN -> "FAN COOLDOWN"
        LOW_BATTERY -> "LOW BATTERY"
        SENSOR_ERROR -> "SENSOR ERROR"
        DEVICE_OFFLINE -> "DEVICE OFFLINE"
    }
}

enum class ConnectionState {
    DISCONNECTED,
    CONNECTING,
    CONNECTED,
    STALE,
    ERROR
}

enum class ConfidenceLevel(val label: String) {
    CONFIRMED("Confirmed telemetry"),
    ESTIMATE("Calculated estimate"),
    INSUFFICIENT("Insufficient data")
}

enum class BatteryChemistry(val label: String) {
    LI_ION("Li-ion"),
    LIFEPO4("LiFePO4"),
    NIMH("NiMH"),
    LEAD_ACID("Lead-Acid"),
    CUSTOM("Custom")
}

enum class AlertSeverity {
    CRITICAL,
    WARNING,
    INFO
}

enum class BackgroundTheme(val label: String) {
    OBSIDIAN_NAVY("Obsidian Navy"),
    DEEP_CHARCOAL("Deep Charcoal"),
    MIDNIGHT_BLUE("Midnight Blue"),
    CLINICAL_LIGHT("Clinical Light")
}

data class Esp32TelemetryPacket(
    val deviceId: String,
    val temperatureC: Double?,
    val temperatureValid: Boolean,
    val batteryVoltage: Double?,
    val lowBattery: Boolean,
    val sensorError: Boolean,
    val peltier: Boolean,
    val fan: Boolean,
    val cooldown: Boolean,
    val cooldownSeconds: Int,
    val mode: String,
    val wifiRssi: Int?,
    val uptimeMs: Long,
    val receivedAt: Long = System.currentTimeMillis()
)

data class BatteryConfig(
    val cellCount: Int = 8,
    val cellCapacityMah: Int = 2000,
    val seriesCount: Int = 2,
    val parallelCount: Int = 4,
    val chemistry: BatteryChemistry = BatteryChemistry.LI_ION,
    val nominalCellVoltage: Double = 3.7,
    val fullChargeCellVoltage: Double = 4.2,
    val dischargeCutoffCellVoltage: Double = 3.0,
    val voltageCalibrationFactor: Double = 1.0,
    val batteryHealthPct: Int = 100,
    val socProfileValidated: Boolean = false,
    val lowVoltageThreshold: Double = 6.4,
    val measuredAvgLoadW: Double? = null,
    val estimatedPeltierLoadW: Double = 36.0,
    val estimatedFanLoadW: Double = 2.4,
    val estimatedBaseLoadW: Double = 1.2
)

data class SaveBoxConfig(
    val deviceName: String = "SAVE BOX Smart Automated Vaccination Enclosure",
    val deviceId: String = "BOX-VACCINATION-01",
    val esp32Ip: String = "192.168.4.1",
    val wsPort: Int = 81,
    val serverUrl: String = "",
    val connectionTimeoutMs: Long = 5000L,
    val reconnectIntervalMs: Long = 3000L,
    val staleThresholdMs: Long = 10000L,
    val tempMinC: Double = 12.0,
    val tempMaxC: Double = 15.0,
    val tempApproachMarginC: Double = 0.8,
    val firmwareCooldownSeconds: Int = 60,
    val retentionDays: Int = 14,
    val backgroundMonitorEnabled: Boolean = false,
    val backgroundTheme: BackgroundTheme = BackgroundTheme.OBSIDIAN_NAVY,
    val battery: BatteryConfig = BatteryConfig()
)

data class BatteryAnalysis(
    val wiringValid: Boolean,
    val aggregateCellCapacityMah: Int,
    val packNominalVoltage: Double,
    val packEffectiveAh: Double,
    val healthAdjustedEnergyWh: Double,
    val calibratedVoltage: Double?,
    val estimatedSocPct: Double?,
    val socConfidence: ConfidenceLevel,
    val socNote: String,
    val remainingEnergyWh: Double?,
    val activeLoadW: Double,
    val loadConfidence: ConfidenceLevel,
    val estimatedRuntimeHours: Double?,
    val runtimeConfidence: ConfidenceLevel,
    val chargingStatusText: String
)

data class TemperatureAnalysis(
    val currentC: Double?,
    val minC: Double?,
    val maxC: Double?,
    val avgC: Double?,
    val stdDevC: Double?,
    val rangeLabel: String,
    val summary: String,
    val confidence: ConfidenceLevel
)

data class SaveBoxAlert(
    val id: String,
    val faultKey: String,
    val severity: AlertSeverity,
    val title: String,
    val message: String,
    val timestamp: Long,
    val acknowledged: Boolean = false,
    val resolved: Boolean = false
)

data class AlertStorageInfo(
    val count: Int = 0,
    val threshold: Int = DEFAULT_WIPE_THRESHOLD,
    val storageProvider: String = "device",
    val supabaseConfigured: Boolean = false,
    val wipeCount: Int = 0,
    val lastWipedAt: Long? = null,
    val syncWarning: String? = null,
    val syncConnected: Boolean = false
) {
    companion object {
        const val DEFAULT_WIPE_THRESHOLD = 100
    }
}

object TelemetryParser {
    private fun optFirstKey(json: JSONObject, vararg keys: String): Any? {
        for (key in keys) {
            if (json.has(key) && !json.isNull(key)) {
                return json.get(key)
            }
        }
        return null
    }

    private fun optDoubleAlias(json: JSONObject, vararg keys: String): Double? {
        val raw = optFirstKey(json, *keys) ?: return null
        val v = when (raw) {
            is Number -> raw.toDouble()
            is String -> raw.trim().toDoubleOrNull() ?: return Double.NaN
            else -> return Double.NaN
        }
        return v
    }

    private fun optBoolAlias(json: JSONObject, vararg keys: String): Boolean? {
        val raw = optFirstKey(json, *keys) ?: return null
        return when (raw) {
            is Boolean -> raw
            is Number -> raw.toDouble() != 0.0
            is String -> when (raw.trim().lowercase()) {
                "true", "1", "on", "yes" -> true
                "false", "0", "off", "no" -> false
                else -> null
            }
            else -> null
        }
    }

    fun parse(raw: String, fallbackDeviceId: String = "ESP32-SAVEBOX"): Result<Esp32TelemetryPacket> {
        return try {
            val cleaned = raw.replace("\u0000", "").trim()
            if (cleaned.isEmpty()) {
                return Result.failure(IllegalArgumentException("Empty WebSocket frame"))
            }
            val json = JSONObject(cleaned)
            val rawId = optFirstKey(json, "device_id", "deviceId", "id")?.toString()?.trim().orEmpty()
            val deviceId = if (rawId.isNotEmpty()) rawId else fallbackDeviceId.ifBlank { "ESP32-SAVEBOX" }

            val rawTemp = optDoubleAlias(json, "temperature_c", "temperature", "temp_c", "temp")
            if (rawTemp != null && rawTemp.isNaN()) {
                return Result.failure(IllegalArgumentException("Invalid temperature_c numeric value"))
            }

            var tempC: Double? = rawTemp
            var ds18b20Disconnected = false
            if (tempC != null) {
                if (tempC <= -126.0) {
                    tempC = null
                    ds18b20Disconnected = true
                } else if (tempC.isInfinite() || tempC < -55.0 || tempC > 125.0) {
                    return Result.failure(IllegalArgumentException("Out-of-range temperature_c: $tempC"))
                }
            }

            val sensorError = (optBoolAlias(json, "sensor_error", "sensorError", "probe_error") ?: false) || ds18b20Disconnected
            val explicitTempValid = optBoolAlias(json, "temperature_valid", "temperatureValid", "temp_valid")
            val temperatureValid = if (explicitTempValid != null) {
                explicitTempValid && !sensorError && tempC != null
            } else {
                !sensorError && tempC != null
            }

            val rawVoltage = optDoubleAlias(json, "battery_voltage", "batteryVoltage", "voltage", "vbat", "battery_v", "batt_v")
            if (rawVoltage != null && (rawVoltage.isNaN() || rawVoltage.isInfinite() || rawVoltage < 0.0 || rawVoltage > 100.0)) {
                return Result.failure(IllegalArgumentException("Implausible battery_voltage"))
            }

            val rssi = optDoubleAlias(json, "wifi_rssi", "rssi", "wifiRssi")
                ?.takeIf { !it.isNaN() && !it.isInfinite() }
                ?.toInt()

            val cooldownSec = optDoubleAlias(json, "cooldown_seconds", "cooldownSeconds", "cooldown_sec", "cooldown_remaining")
                ?.takeIf { !it.isNaN() && !it.isInfinite() && it >= 0.0 }
                ?.toInt() ?: 0

            val uptimeMsVal = optDoubleAlias(json, "uptime_ms", "uptimeMs")
                ?.takeIf { !it.isNaN() && !it.isInfinite() && it >= 0.0 }
                ?.toLong()
                ?: optDoubleAlias(json, "uptime_s", "uptime_sec")
                    ?.takeIf { !it.isNaN() && !it.isInfinite() && it >= 0.0 }
                    ?.let { (it * 1000.0).toLong() }
                ?: optDoubleAlias(json, "uptime")
                    ?.takeIf { !it.isNaN() && !it.isInfinite() && it >= 0.0 }
                    ?.toLong()
                ?: 0L

            val mode = optFirstKey(json, "mode", "state", "status")?.toString()?.trim()?.takeIf { it.isNotEmpty() } ?: "UNKNOWN"

            Result.success(
                Esp32TelemetryPacket(
                    deviceId = deviceId,
                    temperatureC = tempC,
                    temperatureValid = temperatureValid,
                    batteryVoltage = rawVoltage,
                    lowBattery = optBoolAlias(json, "low_battery", "lowBattery") ?: false,
                    sensorError = sensorError,
                    peltier = optBoolAlias(json, "peltier", "peltier_on", "cooling", "peltierState") ?: false,
                    fan = optBoolAlias(json, "fan", "fan_on", "fanState") ?: false,
                    cooldown = optBoolAlias(json, "cooldown", "fan_cooldown", "cooldown_active") ?: false,
                    cooldownSeconds = cooldownSec,
                    mode = mode,
                    wifiRssi = rssi,
                    uptimeMs = max(0L, uptimeMsVal)
                )
            )
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}

object TelemetryAnalyzer {
    private val liIonCurve = listOf(
        3.0 to 0.0, 3.3 to 5.0, 3.5 to 12.0, 3.65 to 25.0, 3.75 to 45.0,
        3.85 to 65.0, 3.98 to 82.0, 4.1 to 94.0, 4.2 to 100.0
    )
    private val liFePo4Curve = listOf(
        2.5 to 0.0, 3.0 to 10.0, 3.2 to 20.0, 3.26 to 40.0, 3.3 to 65.0,
        3.33 to 85.0, 3.4 to 95.0, 3.65 to 100.0
    )
    private val nimhCurve = listOf(
        1.0 to 0.0, 1.12 to 10.0, 1.18 to 25.0, 1.22 to 50.0, 1.26 to 75.0,
        1.32 to 90.0, 1.42 to 100.0
    )
    private val leadAcidCurve = listOf(
        1.75 to 0.0, 1.92 to 20.0, 1.98 to 40.0, 2.02 to 60.0, 2.07 to 80.0, 2.12 to 100.0
    )

    private fun interpolate(cellV: Double, curve: List<Pair<Double, Double>>): Double {
        if (cellV <= curve.first().first) return curve.first().second
        if (cellV >= curve.last().first) return curve.last().second
        for (i in 0 until curve.size - 1) {
            val (v0, s0) = curve[i]
            val (v1, s1) = curve[i + 1]
            if (cellV in v0..v1) {
                return s0 + ((cellV - v0) / (v1 - v0)) * (s1 - s0)
            }
        }
        return 0.0
    }

    fun analyzeBattery(latest: Esp32TelemetryPacket?, cfg: BatteryConfig): BatteryAnalysis {
        val aggregateMah = cfg.cellCount * cfg.cellCapacityMah
        val wiringValid = cfg.seriesCount * cfg.parallelCount == cfg.cellCount
        val packNomV = cfg.seriesCount * cfg.nominalCellVoltage
        val packAh = (cfg.parallelCount * cfg.cellCapacityMah) / 1000.0
        val healthFactor = min(1.0, max(0.1, cfg.batteryHealthPct / 100.0))
        val energyWh = packNomV * packAh * healthFactor
        val calibratedV = latest?.batteryVoltage?.let { it * cfg.voltageCalibrationFactor }

        var soc: Double? = null
        var socConf = ConfidenceLevel.INSUFFICIENT
        var socNote = "Validate S/P wiring & chemistry OCV profile in Settings to enable SoC estimation."

        if (calibratedV != null && cfg.socProfileValidated && cfg.chemistry != BatteryChemistry.CUSTOM) {
            val cellV = calibratedV / max(1, cfg.seriesCount)
            val curve = when (cfg.chemistry) {
                BatteryChemistry.LI_ION -> liIonCurve
                BatteryChemistry.LIFEPO4 -> liFePo4Curve
                BatteryChemistry.NIMH -> nimhCurve
                BatteryChemistry.LEAD_ACID -> leadAcidCurve
                BatteryChemistry.CUSTOM -> liIonCurve
            }
            soc = min(100.0, max(0.0, interpolate(cellV, curve)))
            socConf = ConfidenceLevel.ESTIMATE
            socNote = "Calculated from ${cfg.seriesCount}S ${cfg.chemistry.label} voltage curve (load sag may lower apparent SoC)."
        }

        val remainingWh = soc?.let { energyWh * (it / 100.0) }
        val hasMeasured = cfg.measuredAvgLoadW != null && cfg.measuredAvgLoadW > 0.0
        val activeLoadW = if (hasMeasured) {
            cfg.measuredAvgLoadW!!
        } else {
            (if (latest?.peltier == true) cfg.estimatedPeltierLoadW else 0.0) +
                (if (latest?.fan == true) cfg.estimatedFanLoadW else 0.0) +
                cfg.estimatedBaseLoadW
        }

        val runtimeH = if (remainingWh != null && activeLoadW > 0.0) remainingWh / activeLoadW else null

        return BatteryAnalysis(
            wiringValid = wiringValid,
            aggregateCellCapacityMah = aggregateMah,
            packNominalVoltage = packNomV,
            packEffectiveAh = packAh,
            healthAdjustedEnergyWh = energyWh,
            calibratedVoltage = calibratedV,
            estimatedSocPct = soc,
            socConfidence = socConf,
            socNote = socNote,
            remainingEnergyWh = remainingWh,
            activeLoadW = activeLoadW,
            loadConfidence = if (hasMeasured) ConfidenceLevel.CONFIRMED else ConfidenceLevel.ESTIMATE,
            estimatedRuntimeHours = runtimeH,
            runtimeConfidence = if (runtimeH != null) ConfidenceLevel.ESTIMATE else ConfidenceLevel.INSUFFICIENT,
            chargingStatusText = "Unavailable — ESP32 telemetry provides voltage only (no current sensor)."
        )
    }

    fun analyzeTemperature(
        history: List<Esp32TelemetryPacket>,
        latest: Esp32TelemetryPacket?,
        cfg: SaveBoxConfig
    ): TemperatureAnalysis {
        if (latest == null) {
            return TemperatureAnalysis(
                currentC = null, minC = null, maxC = null, avgC = null, stdDevC = null,
                rangeLabel = "Awaiting data",
                summary = "Waiting for ESP32 temperature telemetry.",
                confidence = ConfidenceLevel.INSUFFICIENT
            )
        }
        if (latest.sensorError || !latest.temperatureValid || latest.temperatureC == null) {
            return TemperatureAnalysis(
                currentC = latest.temperatureC, minC = null, maxC = null, avgC = null, stdDevC = null,
                rangeLabel = "Sensor error",
                summary = "DS18B20 sensor error reported by ESP32.",
                confidence = ConfidenceLevel.CONFIRMED
            )
        }
        val validTemps = history.mapNotNull {
            if (it.temperatureValid && !it.sensorError) it.temperatureC else null
        }
        val minT = validTemps.minOrNull() ?: latest.temperatureC
        val maxT = validTemps.maxOrNull() ?: latest.temperatureC
        val avgT = if (validTemps.isNotEmpty()) validTemps.average() else latest.temperatureC
        val stdDev = if (validTemps.size >= 2) {
            sqrt(validTemps.sumOf { (it - avgT) * (it - avgT) } / validTemps.size)
        } else null

        val (rangeLabel, summary) = when {
            latest.temperatureC > cfg.tempMaxC ->
                "Above target range" to "Temperature exceeds ${cfg.tempMaxC}°C limit."
            latest.temperatureC < cfg.tempMinC ->
                "Below target range" to "Temperature is below ${cfg.tempMinC}°C minimum."
            else ->
                "Within configured range" to "Temperature is stable within the configured range."
        }

        return TemperatureAnalysis(
            currentC = latest.temperatureC,
            minC = minT,
            maxC = maxT,
            avgC = avgT,
            stdDevC = stdDev,
            rangeLabel = rangeLabel,
            summary = summary,
            confidence = ConfidenceLevel.CONFIRMED
        )
    }

    fun deriveMode(latest: Esp32TelemetryPacket?, conn: ConnectionState): OperatingMode {
        if (latest == null || conn == ConnectionState.DISCONNECTED || conn == ConnectionState.ERROR || conn == ConnectionState.STALE) {
            return OperatingMode.DEVICE_OFFLINE
        }
        if (latest.sensorError || !latest.temperatureValid) return OperatingMode.SENSOR_ERROR
        if (latest.lowBattery) return OperatingMode.LOW_BATTERY
        if (latest.cooldown) return OperatingMode.FAN_COOLDOWN
        if (latest.peltier) return OperatingMode.COOLING
        return OperatingMode.NORMAL
    }
}

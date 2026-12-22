package com.savebox.monitor.ui.viewmodel

import android.app.Application
import android.content.Intent
import androidx.core.content.ContextCompat
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.savebox.monitor.SaveBoxApplication
import com.savebox.monitor.data.local.ConfigRepository
import com.savebox.monitor.data.local.SaveBoxDatabase
import com.savebox.monitor.data.local.TelemetryEntity
import com.savebox.monitor.data.network.AlertSyncClient
import com.savebox.monitor.data.network.Esp32WebSocketClient
import com.savebox.monitor.model.AlertSeverity
import com.savebox.monitor.model.AlertStorageInfo
import com.savebox.monitor.model.BatteryAnalysis
import com.savebox.monitor.model.ConnectionState
import com.savebox.monitor.model.Esp32TelemetryPacket
import com.savebox.monitor.model.OperatingMode
import com.savebox.monitor.model.SaveBoxAlert
import com.savebox.monitor.model.SaveBoxConfig
import com.savebox.monitor.model.TelemetryAnalyzer
import com.savebox.monitor.model.TemperatureAnalysis
import com.savebox.monitor.service.AlertNotifier
import com.savebox.monitor.service.SaveBoxMonitorService
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.UUID

class SaveBoxViewModel(application: Application) : AndroidViewModel(application) {
    private val configRepo = ConfigRepository(application)
    private val db = SaveBoxDatabase.getInstance(application)
    private val dao = db.telemetryDao()
    private val wsClient = Esp32WebSocketClient(viewModelScope)
    private val alertSyncClient = AlertSyncClient()

    private val _config = MutableStateFlow(SaveBoxConfig())
    val config: StateFlow<SaveBoxConfig> = _config

    private val _latest = MutableStateFlow<Esp32TelemetryPacket?>(null)
    val latest: StateFlow<Esp32TelemetryPacket?> = _latest

    private val _alerts = MutableStateFlow<List<SaveBoxAlert>>(emptyList())
    val alerts: StateFlow<List<SaveBoxAlert>> = _alerts

    private val _alertStorage = MutableStateFlow(AlertStorageInfo())
    val alertStorage: StateFlow<AlertStorageInfo> = _alertStorage

    private val activeFaultKeys = mutableSetOf<String>()
    private var prevPacket: Esp32TelemetryPacket? = null

    val connectionState: StateFlow<ConnectionState> = wsClient.connectionState
    val lastError: StateFlow<String?> = wsClient.lastError
    val malformedCount: StateFlow<Int> = wsClient.malformedCount
    val packetsReceived: StateFlow<Int> = wsClient.packetsReceived
    val lastRawFrame: StateFlow<String?> = wsClient.lastRawFrame
    val lastPacketAt: StateFlow<Long?> = wsClient.lastPacketAt
    val serviceRunning: StateFlow<Boolean> = SaveBoxMonitorService.isRunning

    val history24h: StateFlow<List<Esp32TelemetryPacket>> =
        dao.observeSince(System.currentTimeMillis() - 86_400_000L)
            .map { list -> list.map { it.toPacket() } }
            .stateIn(viewModelScope, SharingStarted.Lazily, emptyList())

    val operatingMode: StateFlow<OperatingMode> =
        combine(_latest, connectionState) { pkt, conn ->
            TelemetryAnalyzer.deriveMode(pkt, conn)
        }.stateIn(viewModelScope, SharingStarted.Eagerly, OperatingMode.DEVICE_OFFLINE)

    val batteryAnalysis: StateFlow<BatteryAnalysis> =
        combine(_latest, _config) { pkt, cfg ->
            TelemetryAnalyzer.analyzeBattery(pkt, cfg.battery)
        }.stateIn(
            viewModelScope,
            SharingStarted.Eagerly,
            TelemetryAnalyzer.analyzeBattery(null, SaveBoxConfig().battery)
        )

    val temperatureAnalysis: StateFlow<TemperatureAnalysis> =
        combine(history24h, _latest, _config) { hist, pkt, cfg ->
            TelemetryAnalyzer.analyzeTemperature(hist, pkt, cfg)
        }.stateIn(
            viewModelScope,
            SharingStarted.Eagerly,
            TelemetryAnalyzer.analyzeTemperature(emptyList(), null, SaveBoxConfig())
        )

    init {
        viewModelScope.launch {
            val saved = configRepo.configFlow.first()
            _config.value = saved
            dao.pruneOlderThan(System.currentTimeMillis() - saved.retentionDays * 86_400_000L)
            wsClient.connect(
                ip = saved.esp32Ip,
                port = saved.wsPort,
                reconnectIntervalMs = saved.reconnectIntervalMs,
                staleMs = saved.staleThresholdMs
            )
            if (saved.serverUrl.isNotBlank()) {
                syncAlertsNow(saved.serverUrl)
            }
            if (saved.backgroundMonitorEnabled) {
                startBackgroundService()
            }
        }

        // Periodic background sync so web & Android share the same Supabase-backed alerts
        viewModelScope.launch {
            while (isActive) {
                delay(15_000L)
                val url = _config.value.serverUrl
                if (url.isNotBlank()) {
                    syncAlertsNow(url)
                }
            }
        }

        viewModelScope.launch {
            wsClient.packets.collect { packet ->
                handlePacket(packet)
            }
        }

        viewModelScope.launch {
            connectionState.collect { state ->
                if (state == ConnectionState.DISCONNECTED || state == ConnectionState.ERROR || state == ConnectionState.STALE) {
                    emitAlert(
                        faultKey = "DEVICE_OFFLINE",
                        severity = AlertSeverity.CRITICAL,
                        title = "ESP32 Offline / Stale",
                        message = "Connection state: $state (${_config.value.esp32Ip}:${_config.value.wsPort}).",
                        channelId = SaveBoxApplication.CHANNEL_DISCONNECTED,
                        notificationId = 2004
                    )
                }
            }
        }
    }

    private suspend fun handlePacket(packet: Esp32TelemetryPacket) {
        val cfg = _config.value
        _latest.value = packet

        dao.insert(
            TelemetryEntity(
                deviceId = packet.deviceId,
                temperatureC = packet.temperatureC,
                temperatureValid = packet.temperatureValid,
                batteryVoltage = packet.batteryVoltage,
                lowBattery = packet.lowBattery,
                sensorError = packet.sensorError,
                peltier = packet.peltier,
                fan = packet.fan,
                cooldown = packet.cooldown,
                cooldownSeconds = packet.cooldownSeconds,
                mode = packet.mode,
                wifiRssi = packet.wifiRssi,
                uptimeMs = packet.uptimeMs,
                receivedAt = packet.receivedAt
            )
        )

        resolveFault("DEVICE_OFFLINE")

        val prev = prevPacket
        prevPacket = packet

        if (prev != null && packet.uptimeMs < prev.uptimeMs) {
            emitAlert(
                faultKey = "ESP32_RESTARTED",
                severity = AlertSeverity.INFO,
                title = "ESP32 Restarted",
                message = "Device uptime reset detected.",
                channelId = SaveBoxApplication.CHANNEL_CRITICAL_FAULT,
                notificationId = 2010,
                oneShot = true
            )
        }

        if (packet.lowBattery || (packet.batteryVoltage != null && packet.batteryVoltage * cfg.battery.voltageCalibrationFactor <= cfg.battery.lowVoltageThreshold)) {
            emitAlert(
                faultKey = "LOW_BATTERY",
                severity = AlertSeverity.CRITICAL,
                title = "Low Battery Warning",
                message = "Battery voltage ${packet.batteryVoltage ?: "--"}V reached low threshold.",
                channelId = SaveBoxApplication.CHANNEL_LOW_BATTERY,
                notificationId = 2002
            )
        } else {
            resolveFault("LOW_BATTERY")
        }

        if (packet.sensorError || !packet.temperatureValid || packet.temperatureC == null) {
            emitAlert(
                faultKey = "SENSOR_ERROR",
                severity = AlertSeverity.CRITICAL,
                title = "Temperature Sensor Failure",
                message = "ESP32 reported DS18B20 sensor error.",
                channelId = SaveBoxApplication.CHANNEL_SENSOR_FAILURE,
                notificationId = 2003
            )
            resolveFault("HIGH_TEMP")
        } else {
            resolveFault("SENSOR_ERROR")
            if (packet.temperatureC > cfg.tempMaxC) {
                emitAlert(
                    faultKey = "HIGH_TEMP",
                    severity = AlertSeverity.CRITICAL,
                    title = "High Temperature Alert",
                    message = "Chamber temperature ${"%.1f".format(packet.temperatureC)}°C exceeds ${cfg.tempMaxC}°C.",
                    channelId = SaveBoxApplication.CHANNEL_HIGH_TEMP,
                    notificationId = 2001
                )
            } else {
                resolveFault("HIGH_TEMP")
            }
        }
    }

    private fun emitAlert(
        faultKey: String,
        severity: AlertSeverity,
        title: String,
        message: String,
        channelId: String,
        notificationId: Int,
        oneShot: Boolean = false
    ) {
        if (!oneShot && activeFaultKeys.contains(faultKey)) return
        if (!oneShot) activeFaultKeys.add(faultKey)

        val alert = SaveBoxAlert(
            id = UUID.randomUUID().toString(),
            faultKey = faultKey,
            severity = severity,
            title = title,
            message = message,
            timestamp = System.currentTimeMillis()
        )
        val next = listOf(alert) + _alerts.value
        if (next.size >= AlertStorageInfo.DEFAULT_WIPE_THRESHOLD) {
            _alerts.value = emptyList()
            _alertStorage.value = _alertStorage.value.copy(
                count = 0,
                wipeCount = _alertStorage.value.wipeCount + 1,
                lastWipedAt = System.currentTimeMillis()
            )
        } else {
            _alerts.value = next
            _alertStorage.value = _alertStorage.value.copy(count = next.size)
        }

        val serverUrl = _config.value.serverUrl
        if (serverUrl.isNotBlank()) {
            viewModelScope.launch {
                alertSyncClient.pushAlert(serverUrl, alert, _config.value.deviceId)
                    .onSuccess { res ->
                        _alertStorage.value = res.storage
                        if (res.wiped) {
                            _alerts.value = emptyList()
                        }
                    }
                    .onFailure { err ->
                        _alertStorage.value = _alertStorage.value.copy(
                            syncConnected = false,
                            syncWarning = err.message ?: "Could not reach backend server."
                        )
                    }
            }
        }

        if (severity == AlertSeverity.CRITICAL) {
            AlertNotifier.postAlertNotification(
                getApplication(),
                channelId,
                notificationId,
                title,
                message
            )
        }
    }

    private fun resolveFault(faultKey: String) {
        if (activeFaultKeys.remove(faultKey)) {
            _alerts.value = _alerts.value.map {
                if (it.faultKey == faultKey && !it.resolved) it.copy(resolved = true) else it
            }
            val serverUrl = _config.value.serverUrl
            if (serverUrl.isNotBlank()) {
                viewModelScope.launch { alertSyncClient.resolveFault(serverUrl, faultKey) }
            }
        }
    }

    fun syncAlertsNow(urlOverride: String? = null) {
        val targetUrl = (urlOverride ?: _config.value.serverUrl).trim()
        if (targetUrl.isEmpty()) {
            _alertStorage.value = _alertStorage.value.copy(
                storageProvider = "device",
                supabaseConfigured = false,
                syncConnected = false,
                syncWarning = null,
                count = _alerts.value.size
            )
            return
        }
        viewModelScope.launch {
            alertSyncClient.fetchAlerts(targetUrl)
                .onSuccess { snapshot ->
                    _alerts.value = if (snapshot.wiped) emptyList() else snapshot.alerts
                    _alertStorage.value = snapshot.storage
                }
                .onFailure { err ->
                    _alertStorage.value = _alertStorage.value.copy(
                        syncConnected = false,
                        syncWarning = err.message ?: "Unable to sync alerts with server."
                    )
                }
        }
    }

    fun acknowledgeAlert(id: String) {
        _alerts.value = _alerts.value.map {
            if (it.id == id) it.copy(acknowledged = true) else it
        }
        val serverUrl = _config.value.serverUrl
        if (serverUrl.isNotBlank()) {
            viewModelScope.launch { alertSyncClient.acknowledgeAlert(serverUrl, id) }
        }
    }

    fun acknowledgeAllAlerts() {
        _alerts.value = _alerts.value.map { it.copy(acknowledged = true) }
        val serverUrl = _config.value.serverUrl
        if (serverUrl.isNotBlank()) {
            viewModelScope.launch { alertSyncClient.acknowledgeAll(serverUrl) }
        }
    }

    fun clearAcknowledgedAlerts() {
        val remaining = _alerts.value.filter { !it.acknowledged }
        _alerts.value = remaining
        _alertStorage.value = _alertStorage.value.copy(count = remaining.size)
        val serverUrl = _config.value.serverUrl
        if (serverUrl.isNotBlank()) {
            viewModelScope.launch {
                alertSyncClient.clearAcknowledged(serverUrl).onSuccess { info ->
                    if (info != null) _alertStorage.value = info
                }
            }
        }
    }

    fun clearAllAlerts() {
        _alerts.value = emptyList()
        _alertStorage.value = _alertStorage.value.copy(
            count = 0,
            wipeCount = _alertStorage.value.wipeCount + 1,
            lastWipedAt = System.currentTimeMillis()
        )
        val serverUrl = _config.value.serverUrl
        if (serverUrl.isNotBlank()) {
            viewModelScope.launch {
                alertSyncClient.clearAll(serverUrl).onSuccess { info ->
                    if (info != null) _alertStorage.value = info
                }
            }
        }
    }

    fun updateConfig(next: SaveBoxConfig) {
        val ipChanged = next.esp32Ip != _config.value.esp32Ip || next.wsPort != _config.value.wsPort
        val serverChanged = next.serverUrl.trim() != _config.value.serverUrl.trim()
        val normalized = next.copy(serverUrl = next.serverUrl.trim().trimEnd('/'))
        _config.value = normalized
        viewModelScope.launch { configRepo.save(normalized) }
        if (ipChanged) {
            wsClient.connect(normalized.esp32Ip, normalized.wsPort, normalized.reconnectIntervalMs, normalized.staleThresholdMs)
        }
        if (serverChanged) {
            syncAlertsNow(normalized.serverUrl)
        }
        if (normalized.backgroundMonitorEnabled) {
            startBackgroundService()
        } else {
            stopBackgroundService()
        }
    }

    fun reconnectNow() = wsClient.reconnectNow()
    fun disconnect() = wsClient.disconnect()

    fun clearHistory() {
        viewModelScope.launch { dao.clearAll() }
    }

    fun startBackgroundService() {
        val ctx = getApplication<Application>()
        val intent = Intent(ctx, SaveBoxMonitorService::class.java)
        ContextCompat.startForegroundService(ctx, intent)
    }

    fun stopBackgroundService() {
        val ctx = getApplication<Application>()
        ctx.stopService(Intent(ctx, SaveBoxMonitorService::class.java))
    }

    override fun onCleared() {
        wsClient.disconnect()
        super.onCleared()
    }
}

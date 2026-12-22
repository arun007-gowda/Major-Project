package com.savebox.monitor

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build

class SaveBoxApplication : Application() {

    companion object {
        const val CHANNEL_HIGH_TEMP = "savebox_high_temp"
        const val CHANNEL_LOW_BATTERY = "savebox_low_battery"
        const val CHANNEL_SENSOR_FAILURE = "savebox_sensor_failure"
        const val CHANNEL_DISCONNECTED = "savebox_disconnected"
        const val CHANNEL_CRITICAL_FAULT = "savebox_critical_fault"
        const val CHANNEL_MONITOR_SERVICE = "savebox_monitor_service"
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(NotificationManager::class.java) ?: return

        val channels = listOf(
            NotificationChannel(
                CHANNEL_HIGH_TEMP,
                "High Temperature Alerts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Alerts when enclosure temperature exceeds configured limits."
            },
            NotificationChannel(
                CHANNEL_LOW_BATTERY,
                "Low Battery Warnings",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Alerts when battery voltage reaches low-voltage threshold."
            },
            NotificationChannel(
                CHANNEL_SENSOR_FAILURE,
                "Sensor Failure",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Alerts when DS18B20 temperature sensor telemetry fails."
            },
            NotificationChannel(
                CHANNEL_DISCONNECTED,
                "Device Disconnection",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Alerts when ESP32 Wi-Fi WebSocket connection drops or goes stale."
            },
            NotificationChannel(
                CHANNEL_CRITICAL_FAULT,
                "Critical System Faults",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "General critical hardware and cooling faults."
            },
            NotificationChannel(
                CHANNEL_MONITOR_SERVICE,
                "Background Telemetry Monitor",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Foreground notification while SAVE BOX actively monitors ESP32."
            }
        )
        manager.createNotificationChannels(channels)
    }
}

package com.savebox.monitor.ui.navigation

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AcUnit
import androidx.compose.material.icons.filled.BatteryChargingFull
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Thermostat
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.sp
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.savebox.monitor.ui.screens.AboutScreen
import com.savebox.monitor.ui.screens.AlertsScreen
import com.savebox.monitor.ui.screens.BatteryScreen
import com.savebox.monitor.ui.screens.ChartsScreen
import com.savebox.monitor.ui.screens.DashboardScreen
import com.savebox.monitor.ui.screens.DeviceConnectionScreen
import com.savebox.monitor.ui.screens.FanScreen
import com.savebox.monitor.ui.screens.PeltierScreen
import com.savebox.monitor.ui.screens.SettingsScreen
import com.savebox.monitor.ui.screens.SplashScreen
import com.savebox.monitor.ui.screens.SystemHealthScreen
import com.savebox.monitor.ui.screens.TemperatureScreen
import com.savebox.monitor.ui.theme.SaveBoxColors
import com.savebox.monitor.ui.viewmodel.SaveBoxViewModel

object Routes {
    const val SPLASH = "splash"
    const val CONNECTION = "connection"
    const val HOME = "home"
    const val TEMPERATURE = "temperature"
    const val BATTERY = "battery"
    const val COOLING = "cooling"
    const val FAN = "fan"
    const val CHARTS = "charts"
    const val ALERTS = "alerts"
    const val HEALTH = "health"
    const val SETTINGS = "settings"
    const val ABOUT = "about"
}

@Composable
fun SaveBoxNavHost(viewModel: SaveBoxViewModel) {
    val navController = rememberNavController()
    val backStack by navController.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route

    val showBottomBar = currentRoute != Routes.SPLASH

    val bottomItems = listOf(
        Triple(Routes.HOME, "Home", Icons.Default.Home),
        Triple(Routes.TEMPERATURE, "Temp", Icons.Default.Thermostat),
        Triple(Routes.BATTERY, "Battery", Icons.Default.BatteryChargingFull),
        Triple(Routes.COOLING, "Cooling", Icons.Default.AcUnit),
        Triple(Routes.SETTINGS, "Settings", Icons.Default.Settings)
    )

    Scaffold(
        containerColor = SaveBoxColors.Background,
        bottomBar = {
            if (showBottomBar) {
                NavigationBar(containerColor = SaveBoxColors.Surface) {
                    bottomItems.forEach { (route, label, icon) ->
                        NavigationBarItem(
                            selected = currentRoute == route,
                            onClick = {
                                navController.navigate(route) {
                                    popUpTo(Routes.HOME) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = { Icon(icon, contentDescription = label) },
                            label = { Text(label, fontSize = 11.sp) }
                        )
                    }
                }
            }
        }
    ) { padding ->
        NavHost(
            navController = navController,
            startDestination = Routes.SPLASH,
            modifier = Modifier.padding(padding)
        ) {
            composable(Routes.SPLASH) {
                SplashScreen(
                    onFinished = {
                        navController.navigate(Routes.HOME) {
                            popUpTo(Routes.SPLASH) { inclusive = true }
                        }
                    }
                )
            }
            composable(Routes.CONNECTION) {
                DeviceConnectionScreen(viewModel = viewModel, onBack = { navController.popBackStack() })
            }
            composable(Routes.HOME) {
                DashboardScreen(viewModel = viewModel, onNavigate = { navController.navigate(it) })
            }
            composable(Routes.TEMPERATURE) {
                TemperatureScreen(viewModel = viewModel)
            }
            composable(Routes.BATTERY) {
                BatteryScreen(viewModel = viewModel, onNavigate = { navController.navigate(it) })
            }
            composable(Routes.COOLING) {
                PeltierScreen(viewModel = viewModel, onOpenFan = { navController.navigate(Routes.FAN) })
            }
            composable(Routes.FAN) {
                FanScreen(viewModel = viewModel, onBack = { navController.popBackStack() })
            }
            composable(Routes.CHARTS) {
                ChartsScreen(viewModel = viewModel)
            }
            composable(Routes.ALERTS) {
                AlertsScreen(viewModel = viewModel)
            }
            composable(Routes.HEALTH) {
                SystemHealthScreen(viewModel = viewModel)
            }
            composable(Routes.SETTINGS) {
                SettingsScreen(viewModel = viewModel, onNavigate = { navController.navigate(it) })
            }
            composable(Routes.ABOUT) {
                AboutScreen(onBack = { navController.popBackStack() })
            }
        }
    }
}

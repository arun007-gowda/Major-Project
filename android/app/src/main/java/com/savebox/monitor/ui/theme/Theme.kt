package com.savebox.monitor.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import com.savebox.monitor.model.BackgroundTheme

data class SaveBoxPalette(
    val background: Color,
    val surface: Color,
    val surfaceAlt: Color,
    val border: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val isDark: Boolean
)

val LocalSaveBoxPalette = staticCompositionLocalOf {
    SaveBoxPalette(
        background = Color(0xFF070B14),
        surface = Color(0xFF0D1424),
        surfaceAlt = Color(0xFF131C31),
        border = Color(0xFF1E293B),
        textPrimary = Color(0xFFF1F5F9),
        textSecondary = Color(0xFF94A3B8),
        isDark = true
    )
}

object SaveBoxColors {
    val Cyan = Color(0xFF06B6D4)
    val Turquoise = Color(0xFF14B8A6)
    val Green = Color(0xFF10B981)
    val Orange = Color(0xFFF59E0B)
    val Red = Color(0xFFEF4444)

    val Background: Color @Composable get() = LocalSaveBoxPalette.current.background
    val Surface: Color @Composable get() = LocalSaveBoxPalette.current.surface
    val SurfaceAlt: Color @Composable get() = LocalSaveBoxPalette.current.surfaceAlt
    val Border: Color @Composable get() = LocalSaveBoxPalette.current.border
    val TextPrimary: Color @Composable get() = LocalSaveBoxPalette.current.textPrimary
    val TextSecondary: Color @Composable get() = LocalSaveBoxPalette.current.textSecondary
}

fun paletteForTheme(theme: BackgroundTheme): SaveBoxPalette = when (theme) {
    BackgroundTheme.OBSIDIAN_NAVY -> SaveBoxPalette(
        background = Color(0xFF070B14),
        surface = Color(0xFF0D1424),
        surfaceAlt = Color(0xFF131C31),
        border = Color(0xFF1E293B),
        textPrimary = Color(0xFFF1F5F9),
        textSecondary = Color(0xFF94A3B8),
        isDark = true
    )
    BackgroundTheme.DEEP_CHARCOAL -> SaveBoxPalette(
        background = Color(0xFF0A0C10),
        surface = Color(0xFF12151C),
        surfaceAlt = Color(0xFF1A1E28),
        border = Color(0xFF262B36),
        textPrimary = Color(0xFFF3F4F6),
        textSecondary = Color(0xFF9CA3AF),
        isDark = true
    )
    BackgroundTheme.MIDNIGHT_BLUE -> SaveBoxPalette(
        background = Color(0xFF091526),
        surface = Color(0xFF0F2038),
        surfaceAlt = Color(0xFF162C4B),
        border = Color(0xFF1F3656),
        textPrimary = Color(0xFFF1F5F9),
        textSecondary = Color(0xFF94A3B8),
        isDark = true
    )
    BackgroundTheme.CLINICAL_LIGHT -> SaveBoxPalette(
        background = Color(0xFFF1F5F9),
        surface = Color(0xFFFFFFFF),
        surfaceAlt = Color(0xFFF8FAFC),
        border = Color(0xFFCBD5E1),
        textPrimary = Color(0xFF0F172A),
        textSecondary = Color(0xFF475569),
        isDark = false
    )
}

@Composable
fun SaveBoxTheme(
    backgroundTheme: BackgroundTheme = BackgroundTheme.OBSIDIAN_NAVY,
    content: @Composable () -> Unit
) {
    val palette = paletteForTheme(backgroundTheme)
    val scheme = if (palette.isDark) {
        darkColorScheme(
            primary = SaveBoxColors.Cyan,
            onPrimary = palette.background,
            secondary = SaveBoxColors.Turquoise,
            background = palette.background,
            surface = palette.surface,
            surfaceVariant = palette.surfaceAlt,
            onBackground = palette.textPrimary,
            onSurface = palette.textPrimary,
            error = SaveBoxColors.Red
        )
    } else {
        lightColorScheme(
            primary = SaveBoxColors.Cyan,
            onPrimary = Color.White,
            secondary = SaveBoxColors.Turquoise,
            background = palette.background,
            surface = palette.surface,
            surfaceVariant = palette.surfaceAlt,
            onBackground = palette.textPrimary,
            onSurface = palette.textPrimary,
            error = SaveBoxColors.Red
        )
    }

    CompositionLocalProvider(LocalSaveBoxPalette provides palette) {
        MaterialTheme(
            colorScheme = scheme,
            content = content
        )
    }
}

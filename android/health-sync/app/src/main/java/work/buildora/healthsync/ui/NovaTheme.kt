package work.buildora.healthsync.ui

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/**
 * NOVA design tokens — mirrors the web workspace palette (ui-system.css):
 * deep teal-green shell, glowing teal primary, slate text ramp.
 */
object NovaColors {
    val Shell = Color(0xFF0B1215)
    val ShellElevated = Color(0xFF0E181D)
    val Card = Color(0xFF132026)
    val CardActive = Color(0xFF162A32)
    val Border = Color(0xFF1D3038)
    val Teal = Color(0xFF14B8A6)
    val TealSoft = Color(0x2614B8A6)
    val Emerald = Color(0xFF10B981)
    val EmeraldSoft = Color(0x2610B981)
    val Amber = Color(0xFFF59E0B)
    val AmberSoft = Color(0x2BF59E0B)
    val Red = Color(0xFFEF4444)
    val RedSoft = Color(0x26EF4444)
    val Violet = Color(0xFFA78BFA)
    val VioletSoft = Color(0x26A78BFA)
    val Blue = Color(0xFF38BDF8)
    val BlueSoft = Color(0x2038BDF8)
    val TextPrimary = Color(0xFFF1F5F9)
    val TextSecondary = Color(0xFF94A3B8)
    val TextMuted = Color(0xFF64748B)
    val OnTeal = Color(0xFF042F2E)
}

private val NovaColorScheme = darkColorScheme(
    primary = NovaColors.Teal,
    onPrimary = NovaColors.OnTeal,
    secondary = NovaColors.Violet,
    onSecondary = Color(0xFF291B4D),
    tertiary = NovaColors.Emerald,
    onTertiary = Color(0xFF04221A),
    error = NovaColors.Red,
    background = NovaColors.Shell,
    onBackground = NovaColors.TextPrimary,
    surface = NovaColors.Card,
    onSurface = NovaColors.TextPrimary,
    surfaceVariant = NovaColors.CardActive,
    onSurfaceVariant = NovaColors.TextSecondary,
    outline = NovaColors.Border,
    outlineVariant = NovaColors.Border,
)

private val NovaTypography = Typography(
    headlineMedium = TextStyle(
        fontWeight = FontWeight.Bold,
        fontSize = 24.sp,
        lineHeight = 30.sp,
    ),
    headlineSmall = TextStyle(
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
    ),
    titleLarge = TextStyle(
        fontWeight = FontWeight.Bold,
        fontSize = 17.sp,
        lineHeight = 23.sp,
    ),
    titleMedium = TextStyle(
        fontWeight = FontWeight.Bold,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    bodyLarge = TextStyle(
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    bodyMedium = TextStyle(
        fontSize = 12.5.sp,
        lineHeight = 18.sp,
    ),
    bodySmall = TextStyle(
        fontSize = 11.sp,
        lineHeight = 16.sp,
    ),
    labelLarge = TextStyle(
        fontWeight = FontWeight.Bold,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
    labelMedium = TextStyle(
        fontWeight = FontWeight.Bold,
        fontSize = 11.sp,
        lineHeight = 14.sp,
        letterSpacing = 0.6.sp,
    ),
    labelSmall = TextStyle(
        fontWeight = FontWeight.Bold,
        fontSize = 10.sp,
        lineHeight = 13.sp,
        letterSpacing = 0.8.sp,
    ),
)

/**
 * NOVA theme. On Android 12+ (S), Material You dynamic color drives the
 * system widgets (nav indicator, switches, dialogs) so the app feels native
 * to the device; custom NOVA surfaces keep the brand teal-on-dark palette.
 * Older devices always use the dark-first NOVA scheme.
 */
@Composable
fun NovaTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val scheme =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val context = LocalContext.current
            if (dark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        } else {
            NovaColorScheme
        }
    MaterialTheme(
        colorScheme = if (dark) scheme else NovaColorScheme,
        typography = NovaTypography,
        content = content,
    )
}

package work.buildora.healthsync.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import work.buildora.healthsync.ui.NovaColors

/** Root card of the NOVA app — glowing teal border when [active]. */
@Composable
fun NovaCard(
    title: String? = null,
    titleColor: Color = NovaColors.Teal,
    active: Boolean = false,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    val borderColor by animateColorAsState(
        targetValue = if (active) NovaColors.Teal.copy(alpha = 0.55f) else NovaColors.Border,
        animationSpec = tween(300),
        label = "novaCardBorder",
    )
    val container = if (active) NovaColors.CardActive else NovaColors.Card
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(
                Brush.verticalGradient(
                    listOf(
                        if (active) NovaColors.CardActive else NovaColors.Card,
                        if (active) NovaColors.Card else NovaColors.ShellElevated,
                    ),
                ),
            )
            .border(1.dp, borderColor, RoundedCornerShape(20.dp))
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
        content = content,
    )
}

/**
 * Animated progress ring — the NOVA signature stat. Sweep-gradient arc with
 * rounded caps that springs to [value]/[target], with the count ticking up
 * in the center.
 */
@Composable
fun RingStat(
    label: String,
    value: Int,
    target: Int,
    color: Color,
    modifier: Modifier = Modifier,
    sublabel: String? = null,
) {
    val fraction = if (target > 0) (value.toFloat() / target).coerceIn(0f, 1f) else 0f
    val progress by animateFloatAsState(
        targetValue = fraction,
        animationSpec = tween(900, easing = FastOutSlowInEasing),
        label = "ringProgress",
    )
    val animatedValue by animateIntAsState(
        targetValue = value,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioLowBouncy,
            stiffness = 380f,
        ),
        label = "ringValue",
    )
    Box(contentAlignment = Alignment.Center, modifier = modifier.size(116.dp)) {
        Canvas(Modifier.fillMaxSize()) {
            val stroke = Stroke(width = 9.dp.toPx(), cap = StrokeCap.Round)
            val inset = 7.dp.toPx()
            val arcSize = Size(size.width - inset * 2, size.height - inset * 2)
            drawArc(
                color = color.copy(alpha = 0.13f),
                startAngle = -90f,
                sweepAngle = 360f,
                useCenter = false,
                topLeft = Offset(inset, inset),
                size = arcSize,
                style = stroke,
            )
            drawArc(
                brush = Brush.sweepGradient(
                    listOf(color.copy(alpha = 0.45f), color, color),
                ),
                startAngle = -90f,
                sweepAngle = 360f * progress,
                useCenter = false,
                topLeft = Offset(inset, inset),
                size = arcSize,
                style = stroke,
            )
        }
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Text(
                text = "$animatedValue",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Black,
                color = NovaColors.TextPrimary,
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = NovaColors.TextSecondary,
            )
            if (sublabel != null) {
                Text(
                    text = sublabel,
                    style = MaterialTheme.typography.labelSmall,
                    color = color,
                )
            }
        }
    }
}

/** Small uppercase section label (e.g. "HEALTH & CALORIE BUDGET"). */
@Composable
fun SectionLabel(text: String, color: Color = NovaColors.Teal, modifier: Modifier = Modifier) {
    Text(
        text = text,
        style = MaterialTheme.typography.labelMedium,
        color = color,
        modifier = modifier.padding(top = 4.dp),
    )
}

/**
 * Springy pill button — press-scale + ripple + haptic, tinted per action.
 * `strong` renders the brand-filled variant (primary CTA).
 */
@Composable
fun PillButton(
    label: String,
    color: Color = NovaColors.Teal,
    strong: Boolean = false,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    leadingIcon: ImageVector? = null,
    onClick: () -> Unit,
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.92f else 1f,
        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = 900f),
        label = "pillPress",
    )
    val haptics = LocalHapticFeedback.current
    val alpha = if (enabled) 1f else 0.45f
    Box(
        modifier = modifier
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
                this.alpha = alpha
            }
            .clip(RoundedCornerShape(999.dp))
            .background(if (strong) color else color.copy(alpha = 0.16f))
            .clickable(
                interactionSource = interaction,
                indication = null,
                enabled = enabled,
            ) {
                haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onClick()
            }
            .padding(horizontal = 12.dp, vertical = 7.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (leadingIcon != null) {
                Icon(
                    imageVector = leadingIcon,
                    contentDescription = null,
                    tint = if (strong) NovaColors.OnTeal else color,
                    modifier = Modifier
                        .padding(end = 6.dp)
                        .size(15.dp),
                )
            }
            Text(
                text = label,
                style = MaterialTheme.typography.labelLarge,
                color = if (strong) NovaColors.OnTeal else color,
            )
        }
    }
}

/** Horizontal progress that springs to its target percent. */
@Composable
fun AnimatedProgressBar(
    percent: Float,
    color: Color = NovaColors.Teal,
    height: Dp = 7.dp,
    modifier: Modifier = Modifier,
) {
    val animated by animateFloatAsState(
        targetValue = percent.coerceIn(0f, 100f),
        animationSpec = tween(650, easing = FastOutSlowInEasing),
        label = "novaProgress",
    )
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(height)
            .clip(RoundedCornerShape(999.dp))
            .background(NovaColors.ShellElevated),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth(animated / 100f)
                .height(height)
                .clip(RoundedCornerShape(999.dp))
                .background(
                    Brush.horizontalGradient(listOf(color.copy(alpha = 0.75f), color)),
                ),
        )
    }
}

/** Shimmer placeholder used while data loads / syncs. */
@Composable
fun ShimmerBox(modifier: Modifier = Modifier, cornerRadius: Int = 12) {
    val transition = rememberInfiniteTransition(label = "novaShimmer")
    val progress by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(1100, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "novaShimmerProgress",
    )
    val shimmerColor = NovaColors.TextSecondary.copy(alpha = 0.10f)
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(cornerRadius.dp))
            .background(NovaColors.ShellElevated)
            .then(
                Modifier.background(
                    Brush.linearGradient(
                        colors = listOf(Color.Transparent, shimmerColor, Color.Transparent),
                        start = Offset(x = 400f * (progress * 2f - 0.5f), y = 0f),
                        end = Offset(x = 400f * (progress * 2f + 0.5f), y = 40f),
                    ),
                ),
            ),
    )
}

/** Colored status dot for checklists and meal states. */
@Composable
fun StatusDot(color: Color, modifier: Modifier = Modifier) {
    val pulse by rememberInfiniteTransition(label = "dotPulse").animateFloat(
        initialValue = 0.6f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(900, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "dotPulseAlpha",
    )
    Box(
        modifier = modifier
            .size(8.dp)
            .graphicsLayer { alpha = pulse }
            .clip(CircleShape)
            .background(color),
    )
}

/** Label + value row used in checklists and vitals. */
@Composable
fun KeyValueRow(
    key: String,
    value: String,
    valueColor: Color = NovaColors.TextPrimary,
    modifier: Modifier = Modifier,
    trailing: (@Composable () -> Unit)? = null,
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = key,
            style = MaterialTheme.typography.bodyMedium,
            color = NovaColors.TextSecondary,
            modifier = Modifier.weight(1f),
        )
        if (trailing != null) {
            trailing()
            Spacer(Modifier.width(8.dp))
        }
        Text(
            text = value,
            style = MaterialTheme.typography.bodyMedium,
            color = valueColor,
            fontWeight = androidx.compose.ui.text.font.FontWeight.SemiBold,
        )
    }
}

/** Tinted rounded chip (meal pills, macro chips,Granted/Needed badges). */
@Composable
fun StatChip(
    label: String,
    color: Color = NovaColors.Teal,
    modifier: Modifier = Modifier,
    filled: Boolean = false,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(999.dp),
        color = if (filled) color else color.copy(alpha = 0.14f),
        contentColor = if (filled) NovaColors.OnTeal else color,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
        )
    }
}

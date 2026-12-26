package com.campusos.mobile

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import kotlinx.coroutines.delay

private val mascotLilac = Color(0xFFBDB7FF)
private val mascotInk = Color(0xFFF2F3FF)
private val mascotMuted = Color(0xFFB0BAD4)

@Composable
private fun WavingCharacter() {
    val context = LocalContext.current
    val lifecycle = (context as? androidx.activity.ComponentActivity)?.lifecycle
    var active by remember { mutableStateOf(true) }
    DisposableEffect(lifecycle) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) active = true
            if (event == Lifecycle.Event.ON_PAUSE) active = false
        }
        lifecycle?.addObserver(observer)
        onDispose { lifecycle?.removeObserver(observer) }
    }
    var tap by remember { mutableIntStateOf(0) }
    val wave = remember { Animatable(0f) }
    LaunchedEffect(active, tap) {
        if (!active) { wave.snapTo(0f); return@LaunchedEffect }
        while (true) {
            repeat(3) {
                wave.animateTo(1f, tween(220, easing = FastOutSlowInEasing))
                wave.animateTo(-.45f, tween(220, easing = FastOutSlowInEasing))
            }
            wave.animateTo(0f, spring(dampingRatio = .65f))
            delay(5000)
        }
    }
    Box(Modifier.fillMaxWidth().height(205.dp).clip(RoundedCornerShape(28.dp))
        .background(Brush.radialGradient(listOf(Color(0xFF474376), Color(0xFF252D4A), Color(0xFF171E34))))
        .border(1.dp, Color(0xFF555A80), RoundedCornerShape(28.dp))
        .semantics { contentDescription = "Orbit the waving Campus OS character. Tap to wave." }
        .clickable(role = Role.Button) { tap++ }, contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(245.dp, 185.dp)) {
            scale(size.width / 245f, size.height / 185f, pivot = Offset.Zero) {
                val glow = Brush.radialGradient(listOf(mascotLilac.copy(alpha = .25f), Color.Transparent),
                    Offset(122f, 91f), 91f)
                drawCircle(glow, 91f, Offset(122f, 91f))
                drawOval(Color(0x550B1020), Offset(67f, 161f), Size(114f, 13f))
                val limb = Color(0xFF8E87E6)
                drawLine(limb, Offset(102f, 139f), Offset(98f, 160f), 8f, StrokeCap.Round)
                drawLine(limb, Offset(140f, 139f), Offset(145f, 160f), 8f, StrokeCap.Round)
                drawRoundRect(mascotLilac, Offset(86f, 155f), Size(20f, 9f), CornerRadius(5f))
                drawRoundRect(mascotLilac, Offset(139f, 155f), Size(20f, 9f), CornerRadius(5f))
                drawLine(limb, Offset(151f, 105f), Offset(169f, 125f), 8f, StrokeCap.Round)
                drawCircle(mascotLilac, 7f, Offset(170f, 126f))
                rotate(wave.value * 25f, pivot = Offset(91f, 99f)) {
                    drawLine(limb, Offset(91f, 99f), Offset(69f, 80f), 8f, StrokeCap.Round)
                    drawLine(limb, Offset(69f, 80f), Offset(62f, 62f), 8f, StrokeCap.Round)
                    drawCircle(mascotLilac, 9f, Offset(60f, 59f))
                    drawLine(mascotLilac, Offset(54f, 55f), Offset(50f, 48f), 4f, StrokeCap.Round)
                    drawLine(mascotLilac, Offset(59f, 51f), Offset(57f, 43f), 4f, StrokeCap.Round)
                    drawLine(mascotLilac, Offset(65f, 52f), Offset(65f, 45f), 4f, StrokeCap.Round)
                }
                drawRoundRect(Brush.verticalGradient(listOf(Color(0xFFD3CBFF), Color(0xFF8A7EE3)), 48f, 145f),
                    Offset(84f, 48f), Size(75f, 96f), CornerRadius(19f))
                drawRoundRect(Color(0xFF7267C5), Offset(87f, 56f), Size(6f, 78f), CornerRadius(3f))
                drawRoundRect(Color(0xFF302D58), Offset(96f, 66f), Size(55f, 49f), CornerRadius(14f))
                drawOval(Color(0xFFECE9FF), Offset(105f, 78f), Size(7f, 12f))
                drawOval(Color(0xFFECE9FF), Offset(133f, 78f), Size(7f, 12f))
                val smile = Path().apply { moveTo(116f, 96f); quadraticTo(123f, 104f, 131f, 96f) }
                drawPath(smile, Color(0xFFDED8FF), style = androidx.compose.ui.graphics.drawscope.Stroke(2.5f, cap = StrokeCap.Round))
                drawRoundRect(Color(0xFFEEE9FF), Offset(108f, 124f), Size(31f, 4f), CornerRadius(2f))
                drawCircle(Color(0xFF83DCEB), 3f, Offset(151f, 126f))
            }
        }
    }
}

@Composable
internal fun WelcomeExperience(initialMode: Int, onContinue: () -> Unit) {
    var mode by remember(initialMode) { mutableIntStateOf(initialMode) }
    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xFF151A32), Color(0xFF0B1020))))
        .safeDrawingPadding(), contentAlignment = Alignment.Center) {
        Column(Modifier.widthIn(max = 520.dp).fillMaxWidth().verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)) {
            WavingCharacter()
            Text("CAMPUS OS", color = mascotLilac, fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.6.sp)
            Text(when (mode) { 1 -> "Sign in"; 2 -> "Create account"; else -> "Welcome to Campus OS" },
                color = mascotInk, fontSize = 32.sp, lineHeight = 38.sp, fontWeight = FontWeight.Bold)
            Text(when (mode) {
                1, 2 -> "Account access preview. Online accounts are not connected in this build."
                else -> "Your classes, plans and student tools in one space. Tap Orbit to wave back."
            }, color = mascotMuted, fontSize = 16.sp, lineHeight = 23.sp)
            if (mode == 0) {
                Button(onClick = { mode = 2 }, modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp)) { Text("Create account") }
                OutlinedButton(onClick = { mode = 1 }, modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp)) { Text("Sign in") }
            } else {
                OutlinedTextField(value = "", onValueChange = {}, enabled = false, modifier = Modifier.fillMaxWidth(),
                    label = { Text("Email address") })
                OutlinedTextField(value = "", onValueChange = {}, enabled = false, modifier = Modifier.fillMaxWidth(),
                    label = { Text("Password") })
                TextButton(onClick = { mode = if (mode == 1) 2 else 1 }) {
                    Text(if (mode == 1) "Create an account instead" else "Already have an account? Sign in")
                }
                TextButton(onClick = { mode = 0 }) { Text("Back to welcome") }
            }
            TextButton(onClick = onContinue, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Continue to local workspace") }
        }
    }
}

package com.campusos.mobile

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val glass = Color(0xFF222943)
private val line = Color(0xFF404966)
private val lilac = Color(0xFFBDB7FF)
private val ice = Color(0xFF82D9E9)
private val ink = Color(0xFFF2F3FF)
private val quiet = Color(0xFFB0BAD4)
private val navLabels = listOf("Home", "Planner", "Tools", "Profile")
private val navIcons = listOf(Icons.Default.Home, Icons.Default.DateRange, Icons.Default.List, Icons.Default.Person)

@Composable
internal fun CampusNavigation(selected: Int, wide: Boolean, onSelect: (Int) -> Unit) {
    if (wide) {
        Column(
            Modifier.width(100.dp).fillMaxHeight().padding(horizontal = 8.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            BrandMark(42.dp)
            Spacer(Modifier.height(8.dp))
            navLabels.forEachIndexed { index, label ->
                Column(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp))
                        .background(if (selected == index) glass else Color.Transparent)
                        .semantics { this.selected = selected == index }
                        .clickable(role = Role.Tab) { onSelect(index) }.padding(vertical = 12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    CampusGlyph(index, if (selected == index) lilac else quiet, 24)
                    Text(label, color = if (selected == index) lilac else quiet, fontSize = 12.sp)
                }
            }
        }
        return
    }
    Box(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 8.dp)
        .clip(RoundedCornerShape(32.dp))
        .background(Brush.verticalGradient(listOf(Color(0xF52A3150), Color(0xF51A2038))))
        .border(1.dp, Brush.verticalGradient(listOf(Color(0xFF62688C), line)), RoundedCornerShape(32.dp))
        .padding(5.dp)) {
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            val slot = maxWidth / navLabels.size
            val offset by animateDpAsState(slot * selected, spring(dampingRatio = .8f, stiffness = 430f), label = "nav indicator")
            Box(Modifier.offset(x = offset).width(slot).height(58.dp).padding(2.dp)
                .clip(RoundedCornerShape(25.dp))
                .background(Brush.verticalGradient(listOf(Color(0xFF494578), Color(0xFF34375E))))
                .border(1.dp, Color(0xFF7770AE), RoundedCornerShape(25.dp)))
            Row(Modifier.fillMaxWidth()) {
                navLabels.forEachIndexed { index, label ->
                    val active = selected == index
                    val scale by animateFloatAsState(if (active) 1.08f else 1f, spring(dampingRatio = .65f), label = "nav icon")
                    val tint by androidx.compose.animation.animateColorAsState(if (active) lilac else quiet, label = "nav tint")
                    Column(
                        Modifier.weight(1f).height(58.dp).clip(RoundedCornerShape(25.dp))
                            .semantics { this.selected = active }.clickable(role = Role.Tab) { onSelect(index) },
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        Box(Modifier.scale(scale)) { CampusGlyph(index, tint, 23) }
                        Text(label, color = tint, fontSize = 12.sp, fontWeight = if (active) FontWeight.Bold else FontWeight.Medium)
                    }
                }
            }
        }
    }
}

@Composable
private fun CampusGlyph(index: Int, tint: Color, dpSize: Int) {
    Canvas(Modifier.size(dpSize.dp)) {
        val s = size.minDimension / 24f
        fun point(x: Float, y: Float) = Offset(x * s, y * s)
        val stroke = Stroke(1.8f * s, cap = StrokeCap.Round, join = StrokeJoin.Round)
        fun outline(vararg points: Pair<Float, Float>) {
            val p = Path().apply {
                moveTo(points[0].first * s, points[0].second * s)
                points.drop(1).forEach { lineTo(it.first * s, it.second * s) }
            }
            drawPath(p, tint, style = stroke)
        }
        when (index) {
            0 -> {
                outline(3f to 11f, 12f to 3.5f, 21f to 11f)
                outline(5.5f to 10f, 5.5f to 20f, 10f to 20f, 10f to 15f, 14f to 15f, 14f to 20f, 18.5f to 20f, 18.5f to 10f)
            }
            1 -> {
                drawRoundRect(tint, point(3.5f, 5.5f), Size(17f * s, 15f * s), androidx.compose.ui.geometry.CornerRadius(3f * s), style = stroke)
                outline(7.5f to 3f, 7.5f to 8f)
                outline(16.5f to 3f, 16.5f to 8f)
                outline(4f to 10f, 20f to 10f)
                drawCircle(tint, 1.2f * s, point(9f, 15f))
                drawCircle(tint, 1.2f * s, point(15f, 15f))
            }
            2 -> {
                for (x in listOf(4f, 13f)) for (y in listOf(4f, 13f)) {
                    drawRoundRect(tint, point(x, y), Size(7f * s, 7f * s),
                        androidx.compose.ui.geometry.CornerRadius(2f * s), style = stroke)
                }
            }
            else -> {
                drawCircle(tint, 4.1f * s, point(12f, 8f), style = stroke)
                val p = Path().apply {
                    moveTo(4f * s, 20f * s)
                    cubicTo(4f * s, 12f * s, 20f * s, 12f * s, 20f * s, 20f * s)
                }
                drawPath(p, tint, style = stroke)
            }
        }
    }
}

@Composable
private fun BrandMark(size: androidx.compose.ui.unit.Dp) {
    Box(Modifier.size(size).clip(RoundedCornerShape(15.dp))
        .background(Brush.linearGradient(listOf(Color(0xFF665DA7), Color(0xFF313C69)))),
        contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(size * .58f)) {
            val w = this.size.width
            val h = this.size.height
            val cap = Path().apply {
                moveTo(0f, h * .35f); lineTo(w * .5f, h * .10f)
                lineTo(w, h * .35f); lineTo(w * .5f, h * .60f); close()
                moveTo(w * .20f, h * .50f); lineTo(w * .5f, h * .66f)
                lineTo(w * .80f, h * .50f); lineTo(w * .80f, h * .73f)
                quadraticTo(w * .5f, h * .96f, w * .20f, h * .73f); close()
            }
            drawPath(cap, ink)
        }
    }
}

@Composable
private fun OrbitArt() {
    // One small animated illustration, with no full-screen blur or per-frame layout.
    var entered by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { entered = true }
    val angle by animateFloatAsState(if (entered) 35f else 0f, tween(900, easing = FastOutSlowInEasing), label = "orbit angle")
    Canvas(Modifier.size(90.dp)) {
        val c = center
        val r = size.minDimension * .36f
        drawCircle(brush = Brush.radialGradient(listOf(lilac.copy(alpha = .36f), Color.Transparent), c, r * 1.4f), radius = r * 1.4f)
        for (i in 0..2) {
            val w = r * (1.2f + i * .35f)
            val h = r * (1.2f + i * .35f)
            drawArc(lilac.copy(alpha = .26f - i * .045f), angle + i * 95, 245f, false,
                Offset(c.x - w / 2, c.y - h / 2), Size(w, h), style = Stroke(1.4.dp.toPx(), cap = StrokeCap.Round))
        }
        drawCircle(brush = Brush.radialGradient(listOf(Color.White, lilac, Color(0xFF7869D0)), c, r * .39f), radius = r * .39f)
    }
}

@Composable
internal fun CampusHome(
    name: String, photoVersion: Int, exams: List<Exam>, planner: PlannerData, workspace: WorkspaceData,
    onPlanner: (Int) -> Unit, onTools: () -> Unit, onProfile: () -> Unit
) {
    val now by produceState(Instant.now()) {
        while (true) { value = Instant.now(); delay(30_000) }
    }
    val local = now.atZone(ZoneId.systemDefault())
    val greeting = when (local.hour) { in 0..11 -> "Good morning"; in 12..17 -> "Good afternoon"; else -> "Good evening" }
    val first = name.trim().substringBefore(" ")
    val nextClass = planner.classes.map { it to nextClassStart(it, now.toEpochMilli(), -1) }
        .filter { it.second > 0 }.minByOrNull { it.second }
    val exam = exams.filter { !it.date.isBefore(local.toLocalDate()) }.minByOrNull { it.date }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        BrandMark(38.dp)
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text("CAMPUS OS", color = lilac, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp)
            Text(local.format(DateTimeFormatter.ofPattern("EEEE, MMM d")), color = quiet, fontSize = 13.sp)
        }
        Box(Modifier.clip(CircleShape).clickable(role = Role.Button, onClick = onProfile).padding(2.dp)) {
            StudentAvatar(photoVersion, 46.dp)
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(if (first.isBlank()) greeting else "$greeting, $first", color = ink, fontSize = 32.sp,
            lineHeight = 38.sp, fontWeight = FontWeight.Bold)
        Text("Your daily student briefing", color = quiet, fontSize = 16.sp)
    }
    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(30.dp))
        .background(Brush.linearGradient(listOf(Color(0xFF37345E), Color(0xFF253654), Color(0xFF1C2943))))
        .border(1.dp, Color(0xFF575781), RoundedCornerShape(30.dp)).padding(20.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(if (nextClass != null) "UP NEXT" else "EXAM COUNTDOWN", color = lilac,
                        fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp)
                }
                OrbitArt()
            }
            if (nextClass != null) {
                val start = Instant.ofEpochMilli(nextClass.second).atZone(ZoneId.systemDefault())
                Text(nextClass.first.title, color = ink, fontSize = 25.sp, lineHeight = 30.sp, fontWeight = FontWeight.Bold)
                Text(start.format(DateTimeFormatter.ofPattern("EEE · h:mm a")) +
                    if (nextClass.first.room.isBlank()) "" else " · " + nextClass.first.room, color = quiet, fontSize = 15.sp)
            } else if (exam != null) {
                Text(exam.title, color = ink, fontSize = 25.sp, fontWeight = FontWeight.Bold)
                Text(exam.date.format(DateTimeFormatter.ofPattern("EEE, MMM d")), color = quiet, fontSize = 15.sp)
            } else {
                Text("Your week starts here", color = ink, fontSize = 25.sp, fontWeight = FontWeight.Bold)
                Text("Add a class or exam to see your next event.", color = quiet, fontSize = 15.sp)
            }
            CampusPill(if (nextClass != null) "Open timetable" else "Open planner") { onPlanner(if (nextClass != null) 1 else 0) }
        }
    }
    if (nextClass != null && exam != null) {
        val remaining = java.time.temporal.ChronoUnit.DAYS.between(local.toLocalDate(), exam.date)
        FeatureTile("Next exam · " + exam.title,
            if (remaining == 0L) "Exam today" else "$remaining days left",
            Icons.Default.DateRange, lilac, { onPlanner(0) })
    }
    val nextTask = workspace.entries.filter { it.kind == "task" && !it.done }.minByOrNull { it.date }
    if (nextTask != null) FeatureTile("Assignment · " + nextTask.title, "Due " + nextTask.date,
        Icons.Default.DateRange, ice, { onPlanner(3) })
    Text("Quick access", color = ink, fontSize = 22.sp, fontWeight = FontWeight.Bold)
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val compact = maxWidth < 300.dp
        if (compact) Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            FeatureTile("Timetable", "Weekly classes", Icons.Default.DateRange, ice, { onPlanner(1) })
            FeatureTile("Study plan", "Revision sessions", Icons.Default.Star, lilac, { onPlanner(2) })
            FeatureTile("CGPA", "Grade calculator", Icons.Default.List, ice, onTools)
        } else Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                FeatureTile("Timetable", "Weekly classes", Icons.Default.DateRange, ice, { onPlanner(1) }, Modifier.weight(1f))
                FeatureTile("Study plan", "Revision sessions", Icons.Default.Star, lilac, { onPlanner(2) }, Modifier.weight(1f))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                FeatureTile("CGPA", "Grade calculator", Icons.Default.List, ice, onTools, Modifier.weight(1f))
                FeatureTile("Assignments", "Track deadlines", Icons.Default.DateRange, lilac, { onPlanner(3) }, Modifier.weight(1f))
            }
        }
    }
}

@Composable
internal fun ProfileHeader(name: String, photoVersion: Int) {
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp))
        .background(Brush.linearGradient(listOf(Color(0xFF39345D), Color(0xFF222C48))))
        .border(1.dp, line, RoundedCornerShape(26.dp)).padding(20.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        StudentAvatar(photoVersion, 68.dp)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(name.ifBlank { "Your profile" }, color = ink, fontSize = 23.sp, fontWeight = FontWeight.Bold)
            Text("Student workspace", color = quiet, fontSize = 14.sp)
        }
    }
}

@Composable
internal fun PageHero(kicker: String, title: String, detail: String, icon: ImageVector) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(kicker.uppercase(), color = lilac, fontSize = 11.sp,
                    letterSpacing = 1.3.sp, fontWeight = FontWeight.Bold)
                Text(title, color = ink, fontSize = 32.sp, lineHeight = 38.sp, fontWeight = FontWeight.Bold)
            }
            Box(Modifier.size(52.dp).clip(RoundedCornerShape(18.dp))
                .background(Brush.linearGradient(listOf(Color(0xFF41436C), Color(0xFF262F4E))))
                .border(1.dp, line, RoundedCornerShape(18.dp)), contentAlignment = Alignment.Center) {
                Icon(icon, null, tint = lilac, modifier = Modifier.size(25.dp))
            }
        }
        Text(detail, color = quiet, fontSize = 16.sp, lineHeight = 23.sp)
    }
}

@Composable
internal fun EmptyState(title: String, detail: String, icon: ImageVector, action: String? = null, onAction: () -> Unit = {}) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp))
        .background(Brush.verticalGradient(listOf(Color(0xFF202840), Color(0xFF171E33))))
        .border(1.dp, line, RoundedCornerShape(24.dp)).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Box(Modifier.size(42.dp).clip(RoundedCornerShape(15.dp)).background(lilac.copy(alpha = .14f)),
            contentAlignment = Alignment.Center) {
            Icon(icon, null, tint = lilac, modifier = Modifier.size(22.dp))
        }
        Text(title, color = ink, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        Text(detail, color = quiet, fontSize = 15.sp, lineHeight = 22.sp)
        if (action != null) CampusPill(action, onAction)
    }
}

@Composable
private fun CampusPill(label: String, onClick: () -> Unit) {
    Box(Modifier.clip(CircleShape).background(lilac).clickable(role = Role.Button, onClick = onClick)
        .heightIn(min = 44.dp).padding(horizontal = 18.dp), contentAlignment = Alignment.Center) {
        Text(label, color = Color(0xFF22213F), fontWeight = FontWeight.Bold, fontSize = 14.sp)
    }
}

@Composable
internal fun FeatureTile(
    title: String, detail: String, icon: ImageVector, tint: Color, onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(if (pressed) .97f else 1f, spring(dampingRatio = .72f, stiffness = 500f), label = "tile press")
    Column(modifier.fillMaxWidth().scale(scale).clip(RoundedCornerShape(22.dp))
        .background(Brush.verticalGradient(listOf(Color(0xFF202840), Color(0xFF171E33))))
        .border(1.dp, line, RoundedCornerShape(22.dp))
        .clickable(interactionSource = interaction, indication = null, role = Role.Button, onClick = onClick)
        .padding(16.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Box(Modifier.size(38.dp).clip(RoundedCornerShape(13.dp)).background(tint.copy(alpha = .14f)),
            contentAlignment = Alignment.Center) {
            Icon(icon, null, tint = tint, modifier = Modifier.size(21.dp))
        }
        Spacer(Modifier.height(3.dp))
        Text(title, color = ink, fontSize = 17.sp, fontWeight = FontWeight.Bold)
        Text(detail, color = quiet, fontSize = 13.sp, lineHeight = 18.sp)
    }
}

@Composable
internal fun CampusSegments(labels: List<String>, selected: Int, onSelect: (Int) -> Unit) {
    BoxWithConstraints(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp))
        .background(Color(0xFF151B30)).border(1.dp, line, RoundedCornerShape(20.dp)).padding(4.dp)) {
        val slot = maxWidth / labels.size
        val x by animateDpAsState(slot * selected, spring(dampingRatio = .85f, stiffness = 450f), label = "segment")
        Box(Modifier.offset(x = x).width(slot).height(44.dp).clip(RoundedCornerShape(16.dp)).background(glass))
        Row {
            labels.forEachIndexed { index, label ->
                Box(Modifier.weight(1f).height(44.dp).clip(RoundedCornerShape(16.dp))
                    .semantics { this.selected = selected == index }
                    .clickable(role = Role.Tab) { onSelect(index) }, contentAlignment = Alignment.Center) {
                    Text(label, color = if (selected == index) lilac else quiet, fontSize = 14.sp,
                        fontWeight = if (selected == index) FontWeight.Bold else FontWeight.Medium)
                }
            }
        }
    }
}

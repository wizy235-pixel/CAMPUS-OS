package com.campusos.mobile

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val lavender = Color(0xFFBDB7FF)
private val secondaryText = Color(0xFFB0BAD4)

@Composable
internal fun ReminderCard(title: String, detail: String, icon: ImageVector, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().background(
        Brush.verticalGradient(listOf(Color(0xFF232B47), Color(0xFF192138))), RoundedCornerShape(22.dp)
    ).border(1.dp, Color(0xFF414B6B), RoundedCornerShape(22.dp)).padding(16.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(44.dp).background(lavender.copy(alpha = .15f), RoundedCornerShape(15.dp)),
            contentAlignment = Alignment.Center) {
            Icon(icon, null, tint = lavender, modifier = Modifier.size(23.dp))
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(title, color = Color(0xFFF2F3FF), fontSize = 18.sp, fontWeight = FontWeight.Bold)
            Text(detail, color = secondaryText, fontSize = 14.sp, lineHeight = 19.sp)
        }
        Switch(checked = checked, onCheckedChange = onChange)
    }
}

@Composable
internal fun ReminderTiming(lead: Int, precise: Boolean, onLead: (Int) -> Unit, onPrecise: () -> Unit) {
    Panel {
        Text("When to remind you", color = Color(0xFFF2F3FF), fontWeight = FontWeight.Bold, fontSize = 19.sp)
        CampusSegments(listOf("5 min", "10 min", "15 min", "30 min"),
            listOf(5, 10, 15, 30).indexOf(lead).coerceAtLeast(0)) { onLead(listOf(5, 10, 15, 30)[it]) }
        Copy(if (precise) "Precise timing is available on this device." else "Android may deliver reminders a little later.")
        if (!precise && android.os.Build.VERSION.SDK_INT >= 31)
            TextButton(onClick = onPrecise) { Text("Enable precise timing") }
    }
}

@Composable
internal fun ReminderExtras(onTest: () -> Unit, onImmediateTest: () -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    TextButton(onClick = { expanded = !expanded }) { Text(if (expanded) "Hide test options" else "Test reminders") }
    AnimatedVisibility(expanded) {
        Panel {
            Copy("Check that alerts appear when you leave Campus OS.")
            OutlinedButton(onClick = onTest) { Text("Test in one minute") }
            TextButton(onClick = onImmediateTest) { Text("Send a test now") }
        }
    }
}

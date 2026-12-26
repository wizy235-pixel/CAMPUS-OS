package com.campusos.mobile

import android.app.DatePickerDialog
import android.content.Context
import android.os.Bundle
import android.content.Intent
import androidx.compose.animation.Crossfade
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.BackHandler
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.List
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

private val Night = Color(0xFF0B1020)
private val SurfaceNight = Color(0xFF151C32)
private val Accent = Color(0xFFB3AEFF)
private val Muted = Color(0xFFADB7D2)
private val Ink = Color(0xFFF2F3FF)
private val Shape = RoundedCornerShape(24.dp)

class MainActivity : ComponentActivity() {
    private var openNotifications by mutableStateOf(false)
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        openNotifications = intent.getBooleanExtra("open_notifications", false)
    }
    override fun onResume() {
        super.onResume()
        val p = getSharedPreferences("campus_local", Context.MODE_PRIVATE)
        scheduleClassReminders(this, PlannerData(p).classes)
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        openNotifications = intent.getBooleanExtra("open_notifications", false)
        createChannel(this)
        setContent { CampusApp(openNotifications) { openNotifications = false } }
    }
}

internal data class Exam(val title: String, val date: LocalDate)
private data class Tab(val label: String, val icon: ImageVector)
private val tabs = listOf(
    Tab("Home", Icons.Default.Home), Tab("Planner", Icons.Default.DateRange),
    Tab("Tools", Icons.Default.List), Tab("Profile", Icons.Default.Person)
)

@Composable
private fun CampusApp(openNotifications: Boolean, onNotificationsOpened: () -> Unit) {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("campus_local", Context.MODE_PRIVATE) }
    var name by remember { mutableStateOf(prefs.getString("name", "") ?: "") }
    val exams = remember {
        mutableStateListOf<Exam>().apply {
            runCatching {
                val array = JSONArray(prefs.getString("exams", "[]"))
                for (i in 0 until array.length()) {
                    val item = array.getJSONObject(i)
                    add(Exam(item.getString("title"), LocalDate.parse(item.getString("date"))))
                }
            }
        }
    }
    fun persistExams() {
        val array = JSONArray()
        exams.forEach { array.put(JSONObject().put("title", it.title).put("date", it.date.toString())) }
        prefs.edit().putString("exams", array.toString()).apply()
    }
    val planner = remember { PlannerData(prefs) }
    var tab by rememberSaveableTab()
    var plannerSection by rememberSaveableTab()
    var notificationPage by remember { mutableStateOf(false) }
    var photoVersion by remember { mutableIntStateOf(0) }
    LaunchedEffect(openNotifications) {
        if (openNotifications) {
            tab = 3
            notificationPage = true
            onNotificationsOpened()
        }
    }
    LaunchedEffect(planner.classes.toList()) {
        scheduleClassReminders(context, planner.classes.toList())
    }
    LaunchedEffect(planner.sessions.toList()) {
        scheduleStudyReminders(context, planner.sessions.toList())
    }
    BackHandler(enabled = tab != 0) {
        if (tab == 3 && notificationPage) notificationPage = false else if (tab == 1 && plannerSection != 0) plannerSection = 0 else tab = 0
    }
    var showExam by remember { mutableStateOf(false) }
    var showName by remember { mutableStateOf(false) }
    MaterialTheme(colorScheme = darkColorScheme(
        primary = Accent, onPrimary = Night, background = Night, onBackground = Ink,
        surface = SurfaceNight, onSurface = Ink, secondary = Muted
    )) {
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Night, Color(0xFF11162B), Night))).safeDrawingPadding()) {
            Column(Modifier.fillMaxSize()) {
                Column(
                    Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState())
                        .padding(horizontal = 20.dp, vertical = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(18.dp)
                ) {
                    Crossfade(targetState = tab, label = "screen") { currentTab ->
                    Column(verticalArrangement = Arrangement.spacedBy(18.dp)) {
                    when (currentTab) {
                        0 -> {
                            val hour = java.time.LocalTime.now().hour
                            val greeting = if (hour < 12) "Good morning" else if (hour < 18) "Good afternoon" else "Good evening"
                            val firstName = name.trim().substringBefore(" ")
                            Eyebrow(LocalDate.now().format(DateTimeFormatter.ofPattern("EEEE, MMMM d")))
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) { Title(if (firstName.isBlank()) greeting else "$greeting, $firstName") }
                                StudentAvatar(photoVersion, 48.dp)
                            }
                            Copy("Your daily student briefing")
                            val next = exams.filter { !it.date.isBefore(LocalDate.now()) }.minByOrNull { it.date }
                            Box(Modifier.fillMaxWidth().clip(Shape).background(
                                Brush.linearGradient(listOf(Color(0xFF343363), Color(0xFF1B2647), SurfaceNight))
                            ).padding(22.dp)) {
                                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                    Eyebrow("NEXT EXAM")
                                    Text(next?.title ?: "Plan your next exam", color = Ink, fontSize = 24.sp, fontWeight = FontWeight.Bold)
                                    val days = next?.let { ChronoUnit.DAYS.between(LocalDate.now(), it.date) }
                                    Copy(if (next == null) "Add an exam to start your countdown." else
                                        (if (days == 0L) "Exam today" else "$days days left") + " · " + format(next.date))
                                    Button(onClick = { tab = 1 }) { Text("Open planner") }
                                }
                            }
                            TodayClasses(planner) { plannerSection = 1; tab = 1 }
                            Heading("Quick access")
                            ActionCard("Study planner", "Plan revision sessions before exams", "Open") { plannerSection = 2; tab = 1 }
                            ActionCard("CGPA calculator", "Calculate a credit-weighted average", "Open") { tab = 2 }
                        }
                        1 -> {
                            Eyebrow("STUDENT WORKSPACE")
                            Title("Planner")
                            Copy("Your upcoming exams and revision dates.")
                            PlannerFeatures(planner, exams, plannerSection) { plannerSection = it }
                            if (plannerSection == 0) {
                            Button(onClick = { showExam = true }) {
                                Icon(Icons.Default.Add, contentDescription = null)
                                Spacer(Modifier.width(6.dp))
                                Text("Add exam")
                            }
                            Heading("Exam calendar")
                            val upcoming = exams.filter { !it.date.isBefore(LocalDate.now()) }.sortedBy { it.date }
                            if (upcoming.isEmpty()) Copy("No upcoming exams yet.")
                            upcoming.forEach { exam ->
                                Panel {
                                    Text(exam.title, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                                    Copy(format(exam.date))
                                    TextButton(onClick = { exams.remove(exam); persistExams() }) { Text("Remove exam") }
                                }
                            }
                            }
                        }
                        2 -> {
                            Eyebrow("STUDENT TOOLS")
                            Title("CGPA calculator")
                            Calculator()
                        }
                        3 -> {
                            Eyebrow("STUDENT SPACE")
                            Title("Profile")
                            if (notificationPage) NotificationSettings(planner) else Panel {
                                StudentAvatar(photoVersion, 72.dp)
                                Heading(name.ifBlank { "Your profile" })
                                Copy("Your name is stored on this device.")
                                OutlinedButton(onClick = { showName = true }) { Text("Edit name") }
                                PhotoControls { photoVersion++ }
                                OutlinedButton(onClick = { notificationPage = true }) { Text("Notifications") }
                            }
                        }
                    }
                    }
                    }
                }
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)
                        .clip(RoundedCornerShape(28.dp)).background(Color(0xFF202743))
                        .padding(6.dp),
                    horizontalArrangement = Arrangement.SpaceEvenly
                ) {
                    tabs.forEachIndexed { index, item ->
                        val selected = tab == index
                        val color by animateColorAsState(if (selected) Color(0xFF373B67) else Color.Transparent, label = "tab")
                        Column(
                            Modifier.weight(1f).clip(RoundedCornerShape(22.dp)).background(color)
                                .clickable { tab = index; if (index == 1) plannerSection = 0; if (index == 3) notificationPage = false }.heightIn(min = 56.dp).padding(vertical = 6.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.Center
                        ) {
                            Icon(item.icon, contentDescription = null, tint = if (selected) Accent else Muted, modifier = Modifier.size(22.dp))
                            Text(item.label, fontSize = 12.sp, color = if (selected) Accent else Muted)
                        }
                    }
                }
            }
        }
        if (showExam) ExamDialog(onDismiss = { showExam = false }) { title, date ->
            exams.add(Exam(title, date)); persistExams(); showExam = false
        }
        if (showName) {
            var draft by remember { mutableStateOf(name) }
            AlertDialog(onDismissRequest = { showName = false }, title = { Text("Edit name") },
                text = { OutlinedTextField(value = draft, onValueChange = { draft = it.take(80) }, label = { Text("Student name") }, singleLine = true) },
                confirmButton = { TextButton(onClick = {
                    name = draft.trim(); prefs.edit().putString("name", name).apply(); showName = false
                }) { Text("Save") } },
                dismissButton = { TextButton(onClick = { showName = false }) { Text("Cancel") } })
        }
    }
}

@Composable
private fun rememberSaveableTab() = androidx.compose.runtime.saveable.rememberSaveable { mutableIntStateOf(0) }

private fun format(date: LocalDate): String = date.format(DateTimeFormatter.ofPattern("EEE, MMM d, yyyy", Locale.getDefault()))
@Composable internal fun Eyebrow(text: String) { Text(text.uppercase(), color = Accent, fontWeight = FontWeight.Bold, fontSize = 12.sp, letterSpacing = 1.sp) }
@Composable internal fun Title(text: String) { Text(text, color = Ink, fontSize = 32.sp, lineHeight = 38.sp, fontWeight = FontWeight.Bold) }
@Composable internal fun Heading(text: String) { Text(text, color = Ink, fontSize = 21.sp, fontWeight = FontWeight.Bold) }
@Composable internal fun Copy(text: String) { Text(text, color = Muted, fontSize = 16.sp, lineHeight = 23.sp) }
@Composable internal fun Panel(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().clip(Shape).background(SurfaceNight).animateContentSize().padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp), content = content)
}
@Composable private fun ActionCard(title: String, detail: String, action: String, click: () -> Unit) {
    Panel {
        Heading(title)
        Copy(detail)
        TextButton(onClick = click) { Text(action) }
    }
}

@Composable
private fun ExamDialog(onDismiss: () -> Unit, onSave: (String, LocalDate) -> Unit) {
    val context = LocalContext.current
    var title by remember { mutableStateOf("") }
    var date by remember { mutableStateOf(LocalDate.now().plusDays(7)) }
    AlertDialog(onDismissRequest = onDismiss, title = { Text("Add exam") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(value = title, onValueChange = { title = it.take(100) }, label = { Text("Exam name") }, singleLine = true)
                OutlinedButton(onClick = {
                    DatePickerDialog(context, { _, y, m, d -> date = LocalDate.of(y, m + 1, d) },
                        date.year, date.monthValue - 1, date.dayOfMonth).show()
                }) { Text(format(date)) }
            }
        },
        confirmButton = { TextButton(enabled = title.isNotBlank() && !date.isBefore(LocalDate.now()), onClick = { onSave(title.trim(), date) }) { Text("Save") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } })
}

private data class GradeRow(val id: Int, val credit: String = "", val point: String = "")
@Composable
private fun Calculator() {
    var scale by remember { mutableIntStateOf(5) }
    val rows = remember { mutableStateListOf(GradeRow(0)) }
    var nextId by remember { mutableIntStateOf(1) }
    Copy("Enter each course’s credit units and grade point.")
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf(4, 5).forEach { n ->
            FilterChip(selected = scale == n, onClick = { scale = n }, label = { Text("$n-point scale") })
        }
    }
    rows.forEachIndexed { index, row ->
        key(row.id) {
            Panel {
                Heading("Course ${index + 1}")
                OutlinedTextField(value = row.credit, onValueChange = { value ->
                    rows[index] = row.copy(credit = value.filter { it.isDigit() || it == '.' }.take(5))
                }, label = { Text("Credit units") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = row.point, onValueChange = { value ->
                    rows[index] = row.copy(point = value.filter { it.isDigit() || it == '.' }.take(5))
                }, label = { Text("Grade point") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                if (rows.size > 1) TextButton(onClick = { rows.removeAt(index) }) { Text("Remove") }
            }
        }
    }
    OutlinedButton(onClick = { rows.add(GradeRow(nextId++)) }) { Text("Add course") }
    val valid = rows.all { (it.credit.toDoubleOrNull() ?: 0.0) > 0 && it.point.toDoubleOrNull()?.let { p -> p in 0.0..scale.toDouble() } == true }
    Panel {
        Eyebrow("WEIGHTED AVERAGE")
        if (valid) {
            val result = rows.sumOf { it.credit.toDouble() * it.point.toDouble() } / rows.sumOf { it.credit.toDouble() }
            Title(String.format(Locale.getDefault(), "%.2f / %d", result, scale))
        } else Copy("Enter valid credits and points from 0 to $scale for every course.")
    }
}

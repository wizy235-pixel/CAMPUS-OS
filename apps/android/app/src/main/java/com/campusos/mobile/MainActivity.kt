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
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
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
    private var openTarget by mutableIntStateOf(-1)
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        openTarget = intent.getIntExtra("open_planner", -1)
    }
    override fun onResume() {
        super.onResume()
        val p = getSharedPreferences("campus_local", Context.MODE_PRIVATE)
        scheduleClassReminders(this, PlannerData(p).classes)
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        openTarget = intent.getIntExtra("open_planner", -1)
        createChannel(this)
        setContent { CampusApp(openTarget) { openTarget = -1 } }
    }
}

internal data class Exam(val title: String, val date: LocalDate)
@Composable
private fun CampusApp(openTarget: Int, onTargetOpened: () -> Unit) {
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
    val workspace = remember { WorkspaceData(prefs) }
    var welcomeMode by androidx.compose.runtime.saveable.rememberSaveable {
        mutableStateOf<Int?>(if (prefs.getBoolean("welcome_seen", false)) null else 0)
    }
    var toolPage by androidx.compose.runtime.saveable.rememberSaveable { mutableIntStateOf(-1) }
    fun closeWelcome() {
        prefs.edit().putBoolean("welcome_seen", true).apply()
        welcomeMode = null
    }
    var tab by rememberSaveableTab()
    var plannerSection by rememberSaveableTab()
    var notificationPage by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(false) }
    var photoVersion by remember { mutableIntStateOf(0) }
    var history by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(arrayListOf<String>()) }
    fun route() = "$tab:$plannerSection:$toolPage:$notificationPage"
    fun navigate(destination: Int, section: Int = 0, tool: Int = -1, notifications: Boolean = false) {
        val target = "$destination:$section:$tool:$notifications"
        if (route() == target) return
        history = ArrayList(history).apply { add(route()); if (size > 40) removeAt(0) }
        tab = destination; plannerSection = section; toolPage = tool; notificationPage = notifications
    }
    fun goBack() {
        if (welcomeMode != null) { closeWelcome(); return }
        if (history.isEmpty()) return
        val parts = history.last().split(":")
        history = ArrayList(history).apply { removeAt(lastIndex) }
        tab = parts[0].toInt(); plannerSection = parts[1].toInt()
        toolPage = parts[2].toInt(); notificationPage = parts[3].toBoolean()
    }
    LaunchedEffect(openTarget) {
        if (openTarget >= 0) {
            welcomeMode = null
            navigate(1, section = openTarget.coerceIn(0, 3))
            onTargetOpened()
        }
    }
    LaunchedEffect(planner.classes.toList()) { scheduleClassReminders(context, planner.classes.toList()) }
    LaunchedEffect(planner.sessions.toList()) { scheduleStudyReminders(context, planner.sessions.toList()) }
    BackHandler(enabled = welcomeMode != null || history.isNotEmpty()) { goBack() }
    var showExam by remember { mutableStateOf(false) }
    var editingExam by remember { mutableStateOf<Exam?>(null) }
    fun openExam(exam: Exam? = null) { editingExam = exam; showExam = true }
    var showName by remember { mutableStateOf(false) }
    MaterialTheme(colorScheme = darkColorScheme(
        primary = Accent, onPrimary = Night, background = Night, onBackground = Ink,
        surface = SurfaceNight, onSurface = Ink, secondary = Muted
    )) {
        if (welcomeMode != null) {
            WelcomeExperience(welcomeMode ?: 0) { closeWelcome() }
            return@MaterialTheme
        }
        BoxWithConstraints(Modifier.fillMaxSize().background(
            Brush.verticalGradient(listOf(Color(0xFF10152A), Night, Color(0xFF101527)))
        ).safeDrawingPadding()) {
            val wide = maxWidth >= 840.dp
            val selectTab: (Int) -> Unit = { navigate(it) }
            Row(Modifier.fillMaxSize()) {
                if (wide) CampusNavigation(tab, true, selectTab)
                Column(Modifier.weight(1f).fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally) {
                    val scroll = rememberScrollState()
                    LaunchedEffect(tab, plannerSection, toolPage, notificationPage) { scroll.scrollTo(0) }
                    Column(
                        Modifier.weight(1f).widthIn(max = 880.dp).fillMaxWidth().verticalScroll(scroll)
                            .padding(horizontal = if (wide) 32.dp else 20.dp, vertical = 18.dp),
                        verticalArrangement = Arrangement.spacedBy(18.dp)
                    ) {
                    if (history.isNotEmpty()) CampusBackButton { goBack() }
                    Crossfade(targetState = tab, animationSpec = androidx.compose.animation.core.tween(180), label = "screen") { currentTab ->
                    Column(verticalArrangement = Arrangement.spacedBy(18.dp)) {
                    when (currentTab) {
                        0 -> {
                            CampusHome(name, photoVersion, exams, planner, workspace,
                                onPlanner = { navigate(1, section = it) },
                                onTools = { navigate(2, tool = 0) },
                                onProfile = { navigate(3) })
                        }
                        1 -> {
                            PageHero("Student workspace", "Planner", "Your classes, exams and revision dates.", Icons.Default.DateRange)
                            PlannerFeatures(planner, exams, plannerSection) { navigate(1, section = it) }
                            if (plannerSection == 3) WorkspaceList("task", workspace)
                            if (plannerSection == 0) {
                            val upcoming = exams.filter { !it.date.isBefore(LocalDate.now()) }.sortedBy { it.date }
                            if (upcoming.isEmpty()) {
                                EmptyState("No upcoming exams", "Add an exam date to start your countdown and revision plan.",
                                    Icons.Default.DateRange, "Add exam") { openExam() }
                            } else {
                                Heading("Exam calendar")
                                Button(onClick = { openExam() }) {
                                    Icon(Icons.Default.Add, contentDescription = null)
                                    Spacer(Modifier.width(6.dp))
                                    Text("Add exam")
                                }
                            }
                            upcoming.forEach { exam ->
                                Panel {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Column(Modifier.weight(1f)) {
                                            Text(exam.title, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                                            Copy(format(exam.date))
                                        }
                                        CampusEditButton("Edit exam") { openExam(exam) }
                                    }
                                }
                            }
                            Heading("Calendar events")
                            WorkspaceList("event", workspace)
                            }
                        }
                        2 -> {
                            if (toolPage < 0) {
                                PageHero("Student tools", "Tools", "Your academic workspace and study resources.", Icons.Default.List)
                                CampusMenuRow("CGPA calculator", Icons.Default.List) { navigate(2, tool = 0) }
                                CampusMenuRow("Courses", Icons.Default.DateRange) { navigate(2, tool = 1) }
                                CampusMenuRow("Study notes", Icons.Default.Star) { navigate(2, tool = 2) }
                                CampusMenuRow("Academic records", Icons.Default.Person) { navigate(2, tool = 3) }
                            } else {
                                
                                when (toolPage) {
                                    0 -> { PageHero("Student tools", "CGPA calculator", "Calculate your credit-weighted average.", Icons.Default.List); Calculator() }
                                    1 -> { PageHero("Student tools", "Courses", "Keep your course details together.", Icons.Default.DateRange); WorkspaceList("course", workspace) }
                                    2 -> { PageHero("Student tools", "Study notes", "Keep revision notes close by.", Icons.Default.Star); WorkspaceList("note", workspace) }
                                    3 -> { PageHero("Student tools", "Academic records", "Track credits and grade points across semesters.", Icons.Default.Person); WorkspaceList("record", workspace) }
                                }
                            }
                        }
                        3 -> {
                            if (notificationPage) PageHero("Student space", "Notifications", "Choose the reminders that fit your day.", Icons.Default.DateRange)
                            else PageHero("Student space", "Profile", "Your personal Campus OS settings.", Icons.Default.Person)
                            if (notificationPage) NotificationSettings(planner) else {
                                ProfileHeader(name, photoVersion)
                                Panel {
                                    Heading("Profile details")
                                    Copy("Your profile is saved on this device.")
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text("Student name", Modifier.weight(1f))
                                        CampusEditButton("Edit name") { showName = true }
                                    }
                                    PhotoControls { photoVersion++ }
                                    StudentDetails(prefs)
                                }
                                CampusMenuRow("Account access", Icons.Default.Person) { welcomeMode = 0 }
                                CampusMenuRow("Notifications", Icons.Default.DateRange) { navigate(3, notifications = true) }
                            }
                        }
                    }
                    }
                    }
                }
                    if (!wide) CampusNavigation(tab, false, selectTab)
                }
            }
        }
        if (showExam) ExamDialog(editingExam, onDismiss = { showExam = false },
            onDelete = { exams.remove(it); persistExams(); showExam = false }) { title, date ->
            val index = editingExam?.let { exams.indexOf(it) } ?: -1
            if (index >= 0) exams[index] = Exam(title, date) else exams.add(Exam(title, date))
            persistExams(); showExam = false
        }
        if (showName) {
            var draft by remember { mutableStateOf(name) }
            CampusSheet("Edit name", onDismiss = { showName = false }, canSave = draft.isNotBlank(), onSave = {
                name = draft.trim(); prefs.edit().putString("name", name).apply(); showName = false
            }) {
                OutlinedTextField(draft, { draft = it.take(80) }, modifier = Modifier.fillMaxWidth(),
                    label = { Text("Student name") }, singleLine = true)
            }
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
    Column(Modifier.fillMaxWidth().clip(Shape)
        .background(Brush.verticalGradient(listOf(Color(0xFF202840), SurfaceNight)))
        .border(1.dp, Color(0xFF38415E), Shape).animateContentSize().padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp), content = content)
}
@Composable private fun ActionCard(title: String, detail: String, action: String, click: () -> Unit) {
    Panel {
        Heading(title)
        Copy(detail)
        TextButton(onClick = click) { Text(action) }
    }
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

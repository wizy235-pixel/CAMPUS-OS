package com.campusos.mobile

import android.app.TimePickerDialog
import android.content.Context
import android.content.SharedPreferences
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale
import java.util.UUID

internal data class ClassBlock(val id: String, val title: String, val day: Int, val start: Int, val end: Int, val room: String)
internal data class StudyBlock(val id: String, val title: String, val date: LocalDate, val minutes: Int, val done: Boolean = false)

internal class PlannerData(private val prefs: SharedPreferences) {
    val classes = mutableStateListOf<ClassBlock>()
    val sessions = mutableStateListOf<StudyBlock>()
    init {
        runCatching {
            val a = JSONArray(prefs.getString("classes", "[]"))
            for (i in 0 until a.length()) {
                val o = a.getJSONObject(i)
                classes.add(ClassBlock(o.getString("id"), o.getString("title"), o.getInt("day"), o.getInt("start"), o.getInt("end"), o.optString("room")))
            }
        }
        runCatching {
            val a = JSONArray(prefs.getString("sessions", "[]"))
            for (i in 0 until a.length()) {
                val o = a.getJSONObject(i)
                sessions.add(StudyBlock(o.getString("id"), o.getString("title"), LocalDate.parse(o.getString("date")), o.getInt("minutes"), o.optBoolean("done")))
            }
        }
    }
    fun save() {
        val c = JSONArray()
        classes.forEach { c.put(JSONObject().put("id", it.id).put("title", it.title).put("day", it.day)
            .put("start", it.start).put("end", it.end).put("room", it.room)) }
        val s = JSONArray()
        sessions.forEach { s.put(JSONObject().put("id", it.id).put("title", it.title).put("date", it.date.toString())
            .put("minutes", it.minutes).put("done", it.done)) }
        prefs.edit().putString("classes", c.toString()).putString("sessions", s.toString()).apply()
    }
}

private val days = listOf("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
private fun timeText(minutes: Int): String = LocalTime.of(minutes / 60, minutes % 60)
    .format(DateTimeFormatter.ofPattern("h:mm a", Locale.getDefault()))
private fun dateText(date: LocalDate): String = date.format(DateTimeFormatter.ofPattern("EEE, MMM d", Locale.getDefault()))
private fun newId() = UUID.randomUUID().toString()

@Composable
internal fun PlannerFeatures(data: PlannerData, exams: List<Exam>, section: Int, onSection: (Int) -> Unit) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf("Exams", "Timetable", "Study").forEachIndexed { index, label ->
            FilterChip(selected = section == index, onClick = { onSection(index) }, label = { Text(label) })
        }
    }
    when (section) {
        1 -> Timetable(data)
        2 -> StudySchedule(data, exams)
    }
}

@Composable
private fun Timetable(data: PlannerData) {
    var day by remember { mutableIntStateOf(LocalDate.now().dayOfWeek.value) }
    var editing by remember { mutableStateOf<ClassBlock?>(null) }
    var dialog by remember { mutableStateOf(false) }
    Heading("Weekly timetable")
    Copy("Choose a day to view your recurring classes.")
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        days.forEachIndexed { index, label ->
            Box(Modifier.weight(1f).height(44.dp).padding(2.dp).clip(RoundedCornerShape(12.dp))
                .background(if (day == index + 1) MaterialTheme.colorScheme.primaryContainer else Color.Transparent)
                .semantics { contentDescription = label; selected = day == index + 1 }
                .clickable { day = index + 1 }, contentAlignment = Alignment.Center) {
                Text(label.take(2), color = MaterialTheme.colorScheme.onSurface, fontSize = 13.sp)
            }
        }
    }
    Heading(days[day - 1])
    val blocks = data.classes.filter { it.day == day }.sortedBy { it.start }
    if (blocks.isEmpty()) Copy("No classes for this day.")
    blocks.forEach { block ->
        Panel {
            Text(block.title, fontSize = 20.sp, fontWeight = FontWeight.Bold)
            Copy(timeText(block.start) + " – " + timeText(block.end))
            if (block.room.isNotBlank()) Copy(block.room)
            TextButton(onClick = { editing = block; dialog = true }) { Text("Edit class") }
        }
    }
    Button(onClick = { editing = null; dialog = true }) { Text("Add class") }
    if (dialog) ClassDialog(day, editing, onDismiss = { dialog = false }, onSave = { block ->
        val index = data.classes.indexOfFirst { it.id == block.id }
        if (index < 0) data.classes.add(block) else data.classes[index] = block
        day = block.day
        data.save()
        dialog = false
    }, onDelete = { block -> data.classes.remove(block); data.save(); dialog = false })
}

@Composable
private fun ClassDialog(day: Int, existing: ClassBlock?, onDismiss: () -> Unit, onSave: (ClassBlock) -> Unit, onDelete: (ClassBlock) -> Unit) {
    val context = LocalContext.current
    var title by remember { mutableStateOf(existing?.title ?: "") }
    var room by remember { mutableStateOf(existing?.room ?: "") }
    var weekday by remember { mutableIntStateOf(existing?.day ?: day) }
    var start by remember { mutableIntStateOf(existing?.start ?: 540) }
    var end by remember { mutableIntStateOf(existing?.end ?: 600) }
    var expanded by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    AlertDialog(onDismissRequest = onDismiss, title = { Text(if (existing == null) "Add class" else "Edit class") },
        text = {
            Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(title, { title = it.take(100) }, label = { Text("Class name") }, singleLine = true)
                OutlinedTextField(room, { room = it.take(80) }, label = { Text("Room or location") }, singleLine = true)
                Box {
                    OutlinedButton(onClick = { expanded = true }) { Text(days[weekday - 1]) }
                    DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                        days.forEachIndexed { i, label -> DropdownMenuItem(text = { Text(label) }, onClick = { weekday = i + 1; expanded = false }) }
                    }
                }
                OutlinedButton(onClick = { pickTime(context, start) { start = it } }) { Text("Start · " + timeText(start)) }
                OutlinedButton(onClick = { pickTime(context, end) { end = it } }) { Text("End · " + timeText(end)) }
                if (end <= start) Text("End must be after start.", color = MaterialTheme.colorScheme.error)
                if (existing != null) TextButton(onClick = { confirmDelete = true }) { Text("Delete class") }
            }
        },
        confirmButton = { TextButton(enabled = title.isNotBlank() && end > start, onClick = {
            onSave(ClassBlock(existing?.id ?: newId(), title.trim(), weekday, start, end, room.trim()))
        }) { Text("Save") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } })
    if (confirmDelete && existing != null) {
        AlertDialog(onDismissRequest = { confirmDelete = false }, title = { Text("Delete this class?") },
            confirmButton = { TextButton(onClick = { onDelete(existing); confirmDelete = false }) { Text("Delete") } },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Cancel") } })
    }
}

private fun pickTime(context: Context, current: Int, onPick: (Int) -> Unit) {
    TimePickerDialog(context, { _, h, m -> onPick(h * 60 + m) }, current / 60, current % 60, false).show()
}

@Composable
private fun StudySchedule(data: PlannerData, exams: List<Exam>) {
    val upcoming = exams.filter { !it.date.isBefore(LocalDate.now()) }.sortedBy { it.date }
    var chosen by remember { mutableStateOf<Exam?>(null) }
    var minutes by remember { mutableIntStateOf(45) }
    var preview by remember { mutableStateOf(emptyList<StudyBlock>()) }
    var notice by remember { mutableStateOf("") }
    Heading("Smart study planner")
    Copy("Create a daily revision plan for an upcoming exam.")
    if (upcoming.isEmpty()) Copy("Add an exam in the Exams tab first.")
    upcoming.forEach { exam ->
        FilterChip(selected = (chosen ?: upcoming.firstOrNull()) == exam, onClick = {
            chosen = exam; preview = emptyList(); notice = ""
        }, label = { Text(exam.title + " · " + dateText(exam.date)) })
    }
    if (upcoming.isNotEmpty()) {
        Copy("Daily study time")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(25, 45, 60).forEach { n ->
                FilterChip(selected = minutes == n, onClick = { minutes = n; preview = emptyList() }, label = { Text("$n min") })
            }
        }
        Button(onClick = {
            val exam = chosen?.takeIf { it in upcoming } ?: upcoming.first()
            val today = LocalDate.now()
            val count = ChronoUnit.DAYS.between(today, exam.date).coerceIn(0, 7).toInt()
            preview = (0 until count).map { i ->
                val date = exam.date.minusDays((count - i).toLong())
                StudyBlock(newId(), exam.title, date, minutes)
            }
            notice = if (count == 0) "The exam is today. No days remain before it." else ""
        }) { Text("Generate 7-day plan") }
    }
    if (preview.isNotEmpty()) {
        Panel {
            Heading("Plan preview")
            preview.forEach { Copy(dateText(it.date) + " · " + it.minutes + " min") }
            Button(onClick = {
                var added = 0
                preview.forEach { p ->
                    if (data.sessions.none { it.title == p.title && it.date == p.date }) {
                        data.sessions.add(p); added++
                    }
                }
                data.save()
                preview = emptyList()
                notice = if (added == 0) "These sessions already exist." else "Study sessions saved."
            }) { Text("Save plan") }
        }
    }
    if (notice.isNotBlank()) Copy(notice)
    Heading("Saved sessions")
    if (data.sessions.isEmpty()) Copy("Your saved study sessions will appear here.")
    data.sessions.sortedBy { it.date }.forEach { session ->
        Panel {
            Text(session.title, fontSize = 20.sp, fontWeight = FontWeight.Bold)
            Copy(dateText(session.date) + " · " + session.minutes + " min")
            Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                Checkbox(checked = session.done, onCheckedChange = {
                    val index = data.sessions.indexOfFirst { s -> s.id == session.id }
                    if (index >= 0) { data.sessions[index] = session.copy(done = it); data.save() }
                })
                Text(if (session.done) "Completed" else "Mark complete")
            }
            var deleting by remember(session.id) { mutableStateOf(false) }
            TextButton(onClick = { deleting = true }) { Text("Remove session") }
            if (deleting) AlertDialog(onDismissRequest = { deleting = false }, title = { Text("Remove session?") },
                confirmButton = { TextButton(onClick = { data.sessions.remove(session); data.save(); deleting = false }) { Text("Remove") } },
                dismissButton = { TextButton(onClick = { deleting = false }) { Text("Cancel") } })
        }
    }
}

@Composable
internal fun TodayClasses(data: PlannerData, open: () -> Unit) {
    val today = LocalDate.now().dayOfWeek.value
    val items = data.classes.filter { it.day == today }.sortedBy { it.start }
    Panel {
        Heading("Today's classes")
        if (items.isEmpty()) Copy("No classes added for today.")
        items.forEach { Copy(it.title + " · " + timeText(it.start)) }
        TextButton(onClick = open) { Text("Open timetable") }
    }
}

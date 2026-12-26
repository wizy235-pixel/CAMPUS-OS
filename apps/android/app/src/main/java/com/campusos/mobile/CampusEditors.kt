package com.campusos.mobile

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import java.time.LocalDate
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.util.UUID

private fun id() = UUID.randomUUID().toString()
private fun displayTime(n: Int) = LocalTime.of(n / 60, n % 60).format(DateTimeFormatter.ofPattern("h:mm a"))
private val weekdays = listOf("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
private val labels = mapOf("course" to "course", "task" to "assignment", "note" to "note",
    "event" to "calendar event", "record" to "academic record")

@Composable
internal fun WorkspaceEditor(kind: String, existing: WorkspaceEntry?, onDismiss: () -> Unit,
    onSave: (WorkspaceEntry) -> Unit, onDelete: (WorkspaceEntry) -> Unit) {
    val context = LocalContext.current
    var title by remember { mutableStateOf(existing?.title ?: "") }
    var detail by remember { mutableStateOf(existing?.detail ?: "") }
    var course by remember { mutableStateOf(existing?.course ?: "") }
    var date by remember { mutableStateOf(existing?.date?.takeIf { it.isNotBlank() } ?: LocalDate.now().toString()) }
    var credits by remember { mutableStateOf(existing?.credits?.takeIf { it > 0 }?.toString() ?: "") }
    var points by remember { mutableStateOf(existing?.points?.toString() ?: "") }
    val valid = title.isNotBlank() && (kind != "record" ||
        (credits.toDoubleOrNull()?.let { it.isFinite() && it > 0 && it <= 1000 } == true &&
            points.toDoubleOrNull()?.let { it in 0.0..5.0 } == true))
    CampusSheet((if (existing == null) "Add " else "Edit ") + (labels[kind] ?: "item"),
        onDismiss = onDismiss, canSave = valid,
        onDelete = if (existing == null) null else { { onDelete(existing) } },
        onSave = {
            onSave(WorkspaceEntry(existing?.id ?: id(), kind, title.trim(), detail.trim(), course.trim(),
                if (kind == "task" || kind == "event") date else "", credits.toDoubleOrNull() ?: 0.0,
                points.toDoubleOrNull() ?: 0.0, existing?.done ?: false))
        }) {
        OutlinedTextField(title, { title = it.take(100) }, modifier = Modifier.fillMaxWidth(),
            label = { Text(if (kind == "course") "Course code or name" else "Title") }, singleLine = true)
        if (kind in listOf("task", "note", "record", "course"))
            OutlinedTextField(course, { course = it.take(80) }, modifier = Modifier.fillMaxWidth(), label = {
                Text(if (kind == "course") "Course title" else if (kind == "record") "Semester" else "Course (optional)")
            }, singleLine = true)
        if (kind == "note" || kind == "course" || kind == "event")
            OutlinedTextField(detail, { detail = it.take(12000) }, modifier = Modifier.fillMaxWidth(), label = {
                Text(if (kind == "note") "Note" else if (kind == "course") "Lecturer or details" else "Details")
            }, minLines = if (kind == "note") 3 else 1)
        if (kind == "task" || kind == "event") OutlinedButton(onClick = {
            val d = runCatching { LocalDate.parse(date) }.getOrDefault(LocalDate.now())
            DatePickerDialog(context, { _, y, m, day -> date = LocalDate.of(y, m + 1, day).toString() },
                d.year, d.monthValue - 1, d.dayOfMonth).show()
        }) { Text("Date · $date") }
        if (kind == "record") {
            OutlinedTextField(credits, { credits = it.take(6) }, modifier = Modifier.fillMaxWidth(), label = { Text("Credit units") }, singleLine = true)
            OutlinedTextField(points, { points = it.take(6) }, modifier = Modifier.fillMaxWidth(), label = { Text("Grade points (0–5)") }, singleLine = true)
        }
    }
}

@Composable
internal fun ClassDialog(day: Int, existing: ClassBlock?, onDismiss: () -> Unit,
    onSave: (ClassBlock) -> Unit, onDelete: (ClassBlock) -> Unit) {
    val context = LocalContext.current
    var title by remember { mutableStateOf(existing?.title ?: "") }
    var room by remember { mutableStateOf(existing?.room ?: "") }
    var weekday by remember { mutableIntStateOf(existing?.day ?: day) }
    var start by remember { mutableIntStateOf(existing?.start ?: 540) }
    var end by remember { mutableIntStateOf(existing?.end ?: 600) }
    var expanded by remember { mutableStateOf(false) }
    CampusSheet(if (existing == null) "Add class" else "Edit class", onDismiss,
        onSave = { onSave(ClassBlock(existing?.id ?: id(), title.trim(), weekday, start, end, room.trim())) },
        canSave = title.isNotBlank() && end > start, onDelete = if (existing == null) null else { { onDelete(existing) } }) {
        OutlinedTextField(title, { title = it.take(100) }, modifier = Modifier.fillMaxWidth(), label = { Text("Class name") }, singleLine = true)
        OutlinedTextField(room, { room = it.take(80) }, modifier = Modifier.fillMaxWidth(), label = { Text("Room or location") }, singleLine = true)
        Box {
            OutlinedButton(onClick = { expanded = true }) { Text(weekdays[weekday - 1]) }
            DropdownMenu(expanded, { expanded = false }) {
                weekdays.forEachIndexed { i, label -> DropdownMenuItem(text = { Text(label) }, onClick = { weekday = i + 1; expanded = false }) }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = {
                TimePickerDialog(context, { _, h, m -> start = h * 60 + m }, start / 60, start % 60, false).show()
            }, modifier = Modifier.weight(1f)) { Text("Start\n" + displayTime(start)) }
            OutlinedButton(onClick = {
                TimePickerDialog(context, { _, h, m -> end = h * 60 + m }, end / 60, end % 60, false).show()
            }, modifier = Modifier.weight(1f)) { Text("End\n" + displayTime(end)) }
        }
        if (end <= start) Text("End must be after start.", color = MaterialTheme.colorScheme.error)
    }
}

@Composable
internal fun ExamDialog(existing: Exam?, onDismiss: () -> Unit, onDelete: (Exam) -> Unit, onSave: (String, LocalDate) -> Unit) {
    val context = LocalContext.current
    var title by remember { mutableStateOf(existing?.title ?: "") }
    var date by remember { mutableStateOf(existing?.date ?: LocalDate.now().plusDays(7)) }
    CampusSheet(if (existing == null) "Add exam" else "Edit exam", onDismiss,
        onSave = { onSave(title.trim(), date) }, canSave = title.isNotBlank() && !date.isBefore(LocalDate.now()),
        onDelete = if (existing == null) null else { { onDelete(existing) } }) {
        OutlinedTextField(title, { title = it.take(100) }, modifier = Modifier.fillMaxWidth(), label = { Text("Exam name") }, singleLine = true)
        OutlinedButton(onClick = {
            DatePickerDialog(context, { _, y, m, d -> date = LocalDate.of(y, m + 1, d) },
                date.year, date.monthValue - 1, date.dayOfMonth).show()
        }) { Text("Date · $date") }
    }
}

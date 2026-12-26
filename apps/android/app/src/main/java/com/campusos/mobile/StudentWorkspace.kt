package com.campusos.mobile

import android.app.DatePickerDialog
import android.content.SharedPreferences
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.List
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.util.UUID

internal data class WorkspaceEntry(
    val id: String, val kind: String, val title: String, val detail: String = "",
    val course: String = "", val date: String = "", val credits: Double = 0.0,
    val points: Double = 0.0, val done: Boolean = false
)

internal class WorkspaceData(private val prefs: SharedPreferences) {
    val entries = mutableStateListOf<WorkspaceEntry>()
    init {
        runCatching {
            val a = JSONArray(prefs.getString("workspace_entries", "[]"))
            for (i in 0 until a.length()) {
                val o = a.getJSONObject(i)
                entries.add(WorkspaceEntry(o.getString("id"), o.getString("kind"), o.getString("title"),
                    o.optString("detail"), o.optString("course"), o.optString("date"),
                    o.optDouble("credits", 0.0), o.optDouble("points", 0.0), o.optBoolean("done")))
            }
        }
    }
    fun save() {
        val a = JSONArray()
        entries.forEach { e -> a.put(JSONObject().put("id", e.id).put("kind", e.kind).put("title", e.title)
            .put("detail", e.detail).put("course", e.course).put("date", e.date)
            .put("credits", e.credits).put("points", e.points).put("done", e.done)) }
        prefs.edit().putString("workspace_entries", a.toString()).apply()
    }
    fun put(entry: WorkspaceEntry) {
        val i = entries.indexOfFirst { it.id == entry.id }
        if (i < 0) entries.add(entry) else entries[i] = entry
        save()
    }
}

private fun readableDate(value: String): String = runCatching { LocalDate.parse(value).toString() }.getOrDefault(value)
private val kindTitle = mapOf("course" to "Course", "task" to "Assignment", "note" to "Note",
    "event" to "Calendar event", "record" to "Academic record")

@Composable
internal fun WorkspaceList(kind: String, data: WorkspaceData) {
    var editing by remember(kind) { mutableStateOf<WorkspaceEntry?>(null) }
    var showEditor by remember(kind) { mutableStateOf(false) }
    val title = kindTitle[kind] ?: "Item"
    val items = data.entries.filter { it.kind == kind }.let {
        if (kind == "task" || kind == "event") it.sortedBy { item -> item.date } else it
    }
    if (kind == "record" && items.isNotEmpty()) {
        val credits = items.sumOf { it.credits }
        val average = if (credits > 0) items.sumOf { it.credits * it.points } / credits else 0.0
        Panel {
            Eyebrow("CUMULATIVE AVERAGE")
            Title(String.format(java.util.Locale.getDefault(), "%.2f", average))
            Copy("$credits total credit units")
        }
    }
    if (items.isEmpty()) {
        EmptyState("No " + title.lowercase() + "s yet", "Add your first " + title.lowercase() + " to this device.",
            if (kind == "event" || kind == "task") Icons.Default.DateRange else Icons.Default.Star,
            "Add " + title.lowercase()) { editing = null; showEditor = true }
    } else {
        Button(onClick = { editing = null; showEditor = true }) { Icon(Icons.Default.Add, null); Text("Add " + title.lowercase()) }
        items.forEach { item ->
            Panel {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (kind == "task") Checkbox(item.done, { data.put(item.copy(done = it)) })
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(item.title, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                        val subtitle = listOf(item.course, if (item.date.isNotBlank()) readableDate(item.date) else "")
                            .filter { it.isNotBlank() }.joinToString(" · ")
                        if (subtitle.isNotBlank()) Copy(subtitle)
                    }
                    CampusEditButton("Edit " + title.lowercase()) { editing = item; showEditor = true }
                }
                if (kind == "record") Copy("${item.credits} credits · ${item.points} points")
                if (item.detail.isNotBlank()) Copy(item.detail.take(300))
            }
        }
    }
    if (showEditor) WorkspaceEditor(kind, editing, onDismiss = { showEditor = false }, onSave = {
        data.put(it); showEditor = false
    }, onDelete = { data.entries.remove(it); data.save(); showEditor = false })
}


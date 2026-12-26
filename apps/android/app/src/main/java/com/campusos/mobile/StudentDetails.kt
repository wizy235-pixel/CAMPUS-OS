package com.campusos.mobile

import android.content.SharedPreferences
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@Composable
internal fun StudentDetails(prefs: SharedPreferences) {
    var university by remember { mutableStateOf(prefs.getString("university", "") ?: "") }
    var program by remember { mutableStateOf(prefs.getString("program", "") ?: "") }
    var year by remember { mutableStateOf(prefs.getString("year", "") ?: "") }
    var studentId by remember { mutableStateOf(prefs.getString("student_id", "") ?: "") }
    var editing by remember { mutableStateOf(false) }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text("Student details", Modifier.weight(1f))
        CampusEditButton("Edit student details") { editing = true }
    }
    if (university.isNotBlank()) Copy(university)
    if (program.isNotBlank() || year.isNotBlank()) Copy(listOf(program, year).filter { it.isNotBlank() }.joinToString(" · "))
    if (studentId.isNotBlank()) Copy("Student ID · $studentId")
    if (editing) {
        var u by remember { mutableStateOf(university) }
        var p by remember { mutableStateOf(program) }
        var y by remember { mutableStateOf(year) }
        var id by remember { mutableStateOf(studentId) }
        CampusSheet("Student details", onDismiss = { editing = false }, onSave = {
            university = u.trim(); program = p.trim(); year = y.trim(); studentId = id.trim()
            prefs.edit().putString("university", university).putString("program", program)
                .putString("year", year).putString("student_id", studentId).apply()
            editing = false
        }) {
            OutlinedTextField(u, { u = it.take(100) }, modifier = Modifier.fillMaxWidth(), label = { Text("University") }, singleLine = true)
            OutlinedTextField(p, { p = it.take(100) }, modifier = Modifier.fillMaxWidth(), label = { Text("Program") }, singleLine = true)
            OutlinedTextField(y, { y = it.take(40) }, modifier = Modifier.fillMaxWidth(), label = { Text("Year or level") }, singleLine = true)
            OutlinedTextField(id, { id = it.take(60) }, modifier = Modifier.fillMaxWidth(), label = { Text("Student ID") }, singleLine = true)
        }
    }
}

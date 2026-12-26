package com.campusos.mobile

import androidx.compose.foundation.border
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.KeyboardArrowRight
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
internal fun CampusEditButton(description: String, onClick: () -> Unit) {
    IconButton(onClick = onClick, modifier = Modifier.size(44.dp).background(Color(0xFF303956), CircleShape)) {
        Icon(Icons.Default.Edit, description, tint = Color(0xFFBDB7FF), modifier = Modifier.size(19.dp))
    }
}

@Composable
internal fun CampusBackButton(onClick: () -> Unit) {
    IconButton(onClick = onClick, modifier = Modifier.size(44.dp).background(Color(0xFF252E49), CircleShape)) {
        Icon(Icons.Default.ArrowBack, "Back", tint = Color(0xFFD3CEFF), modifier = Modifier.size(22.dp))
    }
}

@Composable
internal fun CampusMenuRow(title: String, icon: ImageVector, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().background(Color(0xFF202840), RoundedCornerShape(18.dp))
        .clickable(onClick = onClick).padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(38.dp).background(Color(0xFF353959), RoundedCornerShape(13.dp)), contentAlignment = Alignment.Center) {
            Icon(icon, null, tint = Color(0xFFBDB7FF), modifier = Modifier.size(21.dp))
        }
        Text(title, Modifier.weight(1f), color = Color(0xFFF2F3FF), fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
        Icon(Icons.Default.KeyboardArrowRight, null, tint = Color(0xFFB0BAD4))
    }
}

@Composable
internal fun CampusSheet(
    title: String, onDismiss: () -> Unit, onSave: () -> Unit, canSave: Boolean = true,
    onDelete: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit
) {
    var confirmDelete by remember { mutableStateOf(false) }
    var visible by remember { mutableStateOf(false) }
    val progress by androidx.compose.animation.core.animateFloatAsState(
        if (visible) 1f else 0f, androidx.compose.animation.core.spring(dampingRatio = .82f, stiffness = 480f),
        label = "dialog entrance"
    )
    LaunchedEffect(Unit) { visible = true }
    androidx.compose.ui.window.Dialog(onDismissRequest = onDismiss,
        properties = androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth = false)) {
        Column(
            Modifier.padding(horizontal = 22.dp, vertical = 20.dp).widthIn(max = 420.dp).fillMaxWidth()
                .graphicsLayer { alpha = progress; scaleX = .94f + .06f * progress; scaleY = .94f + .06f * progress }
                .background(Color(0xFF1B2239), RoundedCornerShape(26.dp))
                .border(1.dp, Color(0xFF4D5677), RoundedCornerShape(26.dp))
                .imePadding().padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(title, Modifier.weight(1f), color = Color(0xFFF2F3FF), fontSize = 22.sp, fontWeight = FontWeight.Bold)
                if (onDelete != null) IconButton(onClick = { confirmDelete = true }) {
                    Icon(Icons.Default.Delete, "Delete", tint = Color(0xFFFFB4AB))
                }
                IconButton(onClick = onDismiss) { Icon(Icons.Default.Close, "Close", tint = Color(0xFFB0BAD4)) }
            }
            Column(Modifier.fillMaxWidth().heightIn(max = 420.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp), content = content)
            Button(onClick = onSave, enabled = canSave, modifier = Modifier.fillMaxWidth().heightIn(min = 46.dp)) {
                Icon(Icons.Default.Check, null, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(8.dp))
                Text("Save")
            }
        }
    }
    if (confirmDelete && onDelete != null) AlertDialog(onDismissRequest = { confirmDelete = false },
        title = { Text("Delete this item?") }, text = { Text("This cannot be undone.") },
        confirmButton = { TextButton(onClick = { confirmDelete = false; onDelete() }) { Text("Delete") } },
        dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Cancel") } })
}

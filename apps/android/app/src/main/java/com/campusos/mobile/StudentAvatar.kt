package com.campusos.mobile

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import java.io.File

private fun photoFile(context: Context) = File(context.filesDir, "student-avatar.jpg")
private fun savePhoto(context: Context, uri: Uri): Boolean = runCatching {
    val resolver = context.contentResolver
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
    require(bounds.outWidth > 0 && bounds.outHeight > 0)
    var sample = 1
    while (bounds.outWidth / sample > 1024 || bounds.outHeight / sample > 1024) sample *= 2
    val options = BitmapFactory.Options().apply { inSampleSize = sample }
    val image = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) } ?: return false
    val temp = File(context.filesDir, "avatar-temp.jpg")
    temp.outputStream().use { image.compress(Bitmap.CompressFormat.JPEG, 88, it) }
    image.recycle()
    temp.copyTo(photoFile(context), overwrite = true)
    temp.delete()
    true
}.getOrDefault(false)

@Composable
internal fun StudentAvatar(version: Int, size: Dp) {
    val context = LocalContext.current
    val bitmap = remember(version) {
        if (photoFile(context).exists()) BitmapFactory.decodeFile(photoFile(context).absolutePath) else null
    }
    Box(Modifier.size(size).clip(CircleShape).background(Color(0xFF34365E)), contentAlignment = Alignment.Center) {
        if (bitmap != null) Image(bitmap.asImageBitmap(), "Student profile photo", Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        else Icon(Icons.Default.Person, "Student profile", tint = Color(0xFFB3AEFF), modifier = Modifier.size(size * .52f))
    }
}

@Composable
internal fun PhotoControls(onChanged: () -> Unit) {
    val context = LocalContext.current
    var message by remember { mutableStateOf("") }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            if (savePhoto(context, uri)) { onChanged(); message = "Profile photo updated." }
            else message = "Could not open that photo. Try another image."
        }
    }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text("Profile photo", Modifier.weight(1f))
        CampusEditButton("Change profile photo") { picker.launch("image/*") }
    }
    if (photoFile(context).exists()) TextButton(onClick = {
        photoFile(context).delete(); onChanged(); message = "Profile photo removed."
    }) { Text("Remove photo") }
    if (message.isNotBlank()) Copy(message)
}

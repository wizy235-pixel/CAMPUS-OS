package com.campusos.mobile

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

private const val CHANNEL = "campus_updates"
private const val TOPIC = "campus-announcements"
private fun prefs(context: Context) = context.getSharedPreferences("campus_local", Context.MODE_PRIVATE)
internal fun canNotify(context: Context): Boolean {
    val manager = context.getSystemService(NotificationManager::class.java)
    return manager.areNotificationsEnabled() && (Build.VERSION.SDK_INT < 33 ||
        context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
}
internal fun createChannel(context: Context) {
    val manager = context.getSystemService(NotificationManager::class.java)
    manager.createNotificationChannel(NotificationChannel(CHANNEL, "Campus updates", NotificationManager.IMPORTANCE_DEFAULT)
        .apply { description = "Study reminders and Campus OS announcements" })
}
private val inboxLock = Any()
internal fun postCampusNotification(context: Context, title: String, body: String) {
    synchronized(inboxLock) {
        val p = prefs(context)
        val old = runCatching { JSONArray(p.getString("inbox", "[]")) }.getOrElse { JSONArray() }
        val next = JSONArray().put(JSONObject().put("title", title).put("body", body).put("time", System.currentTimeMillis()))
        for (i in 0 until minOf(old.length(), 49)) next.put(old.getJSONObject(i))
        p.edit().putString("inbox", next.toString()).apply()
    }
    if (!canNotify(context)) return
    createChannel(context)
    val intent = Intent(context, MainActivity::class.java).putExtra("open_notifications", true)
        .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    val id = (System.currentTimeMillis() % Int.MAX_VALUE).toInt()
    val tap = PendingIntent.getActivity(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val notification = android.app.Notification.Builder(context, CHANNEL)
        .setSmallIcon(android.R.drawable.ic_dialog_info)
        .setContentTitle(title).setContentText(body)
        .setStyle(android.app.Notification.BigTextStyle().bigText(body))
        .setContentIntent(tap).setAutoCancel(true).build()
    context.getSystemService(NotificationManager::class.java).notify(id, notification)
}

internal fun scheduleStudyReminders(context: Context, sessions: List<StudyBlock>) {
    val p = prefs(context)
    val alarms = context.getSystemService(AlarmManager::class.java)
    val previous = p.getStringSet("alarm_ids", emptySet()).orEmpty().toSet()
    fun operation(id: String, title: String = ""): PendingIntent {
        val intent = Intent(context, StudyReminderReceiver::class.java).setAction("campus.study.$id")
            .putExtra("title", title)
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
    previous.forEach { alarms.cancel(operation(it)) }
    val ids = mutableSetOf<String>()
    if (p.getBoolean("reminders", false) && canNotify(context)) {
        val now = System.currentTimeMillis()
        sessions.filter { !it.done }.forEach { session ->
            val at = session.date.atTime(LocalTime.of(9, 0)).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
            if (at > now) {
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, operation(session.id, session.title))
                ids.add(session.id)
            }
        }
    }
    p.edit().putStringSet("alarm_ids", ids).apply()
}
class StudyReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (prefs(context).getBoolean("reminders", false) && canNotify(context)) {
            postCampusNotification(context, "Study reminder", "Time to review " + (intent.getStringExtra("title") ?: "your exam"))
        }
    }
}
class ReminderRestoreReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        scheduleStudyReminders(context, PlannerData(prefs(context)).sessions)
    }
}
class CampusMessagingService : FirebaseMessagingService() {
    override fun onMessageReceived(message: RemoteMessage) {
        val title = message.notification?.title ?: message.data["title"] ?: "Campus OS"
        val body = message.notification?.body ?: message.data["body"] ?: "You have a new update."
        postCampusNotification(this, title, body)
    }
}

@Composable
internal fun NotificationSettings(planner: PlannerData) {
    val context = LocalContext.current
    val p = remember { prefs(context) }
    var reminders by remember { mutableStateOf(p.getBoolean("reminders", false)) }
    var announcements by remember { mutableStateOf(p.getBoolean("announcements", false)) }
    var pending by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf("") }
    var revision by remember { mutableIntStateOf(0) }
    val configured = remember { FirebaseApp.getApps(context).isNotEmpty() }
    fun enable(action: String) {
        when (action) {
            "reminders" -> {
                reminders = true
                p.edit().putBoolean("reminders", true).apply()
                scheduleStudyReminders(context, planner.sessions)
                notice = "Study reminders enabled for future sessions at around 9 AM."
            }
            "announcements" -> {
                if (!configured) { notice = "Firebase setup is needed for remote announcements."; return }
                FirebaseMessaging.getInstance().isAutoInitEnabled = true
                FirebaseMessaging.getInstance().subscribeToTopic(TOPIC).addOnCompleteListener { task ->
                    if (task.isSuccessful) {
                        announcements = true
                        p.edit().putBoolean("announcements", true).apply()
                        notice = "Campus announcements enabled."
                    } else notice = "Could not enable announcements. Please try again."
                }
            }
            "test" -> { postCampusNotification(context, "Campus OS", "Your test notification is ready."); revision++ }
        }
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted && canNotify(context)) enable(pending) else notice = "Notifications are disabled in Android settings."
        pending = ""
    }
    fun request(action: String) {
        if (canNotify(context)) enable(action)
        else if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            pending = action
            permission.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else notice = "Enable Campus OS notifications in Android settings."
    }
    Heading("Notifications")
    Copy("Choose which updates you want to receive.")
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) { Heading("Study reminders"); Copy("Around 9 AM on saved study dates.") }
            Switch(checked = reminders, onCheckedChange = {
                if (it) request("reminders") else {
                    reminders = false; p.edit().putBoolean("reminders", false).apply()
                    scheduleStudyReminders(context, planner.sessions)
                }
            })
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) { Heading("Campus announcements"); Copy("Updates sent to the Android app.") }
            Switch(checked = announcements, onCheckedChange = {
                if (it) request("announcements") else if (configured) {
                    FirebaseMessaging.getInstance().unsubscribeFromTopic(TOPIC).addOnCompleteListener { task ->
                        if (task.isSuccessful) {
                            announcements = false; p.edit().putBoolean("announcements", false).apply()
                            FirebaseMessaging.getInstance().isAutoInitEnabled = false
                            notice = "Campus announcements disabled."
                        } else notice = "Could not disable announcements. Please try again."
                    }
                }
            }, enabled = configured)
        }
        if (!configured) Copy("Remote announcements need Firebase configuration.")
        OutlinedButton(onClick = { request("test") }) { Text("Send test notification") }
    }
    if (notice.isNotBlank()) Copy(notice)
    Heading("Notification inbox")
    val inbox = remember(revision, notice) { runCatching { JSONArray(p.getString("inbox", "[]")) }.getOrElse { JSONArray() } }
    if (inbox.length() == 0) Copy("No saved notifications yet.")
    for (i in 0 until inbox.length()) {
        val item = inbox.getJSONObject(i)
        Panel { Heading(item.optString("title")); Copy(item.optString("body")) }
    }
}

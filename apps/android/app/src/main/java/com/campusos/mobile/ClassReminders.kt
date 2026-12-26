package com.campusos.mobile

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

private fun reminderPrefs(context: Context) = context.getSharedPreferences("campus_local", Context.MODE_PRIVATE)
internal fun exactTimingAvailable(context: Context): Boolean =
    Build.VERSION.SDK_INT < 31 || context.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

private fun classOperation(context: Context, id: String): PendingIntent {
    val intent = Intent(context, ClassReminderReceiver::class.java)
        .setAction("campus.class.$id").putExtra("class_id", id)
    return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
}
private fun scheduleAt(context: Context, time: Long, operation: PendingIntent) {
    val alarms = context.getSystemService(AlarmManager::class.java)
    if (exactTimingAvailable(context)) {
        try {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, time, operation)
            return
        } catch (_: SecurityException) { /* Permission can change between checks. */ }
    }
    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, time, operation)
}

internal fun nextClassStart(block: ClassBlock, now: Long, delivered: Long): Long {
    val zone = ZoneId.systemDefault()
    val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
    for (offset in 0..7) {
        val date: LocalDate = today.plusDays(offset.toLong())
        if (date.dayOfWeek.value != block.day) continue
        val start = date.atTime(LocalTime.of(block.start / 60, block.start % 60)).atZone(zone).toInstant().toEpochMilli()
        if (start > now && start != delivered) return start
    }
    return -1
}
private fun scheduleClass(context: Context, block: ClassBlock) {
    val p = reminderPrefs(context)
    val lead = p.getInt("class_lead", 15)
    val now = System.currentTimeMillis()
    val start = nextClassStart(block, now, p.getLong("delivered_" + block.id, -1))
    if (start > 0) scheduleAt(context, maxOf(now + 1000, start - lead * 60_000L), classOperation(context, block.id))
}
internal fun scheduleClassReminders(context: Context, classes: List<ClassBlock>) {
    val p = reminderPrefs(context)
    val alarms = context.getSystemService(AlarmManager::class.java)
    val previous = p.getStringSet("class_alarm_ids", emptySet()).orEmpty().toSet()
    previous.forEach { alarms.cancel(classOperation(context, it)) }
    val ids = mutableSetOf<String>()
    if (p.getBoolean("class_reminders", false) && canNotify(context)) {
        classes.forEach { block -> scheduleClass(context, block); ids.add(block.id) }
    }
    p.edit().putStringSet("class_alarm_ids", ids).apply()
}
internal fun scheduleReminderTest(context: Context) {
    scheduleAt(context, System.currentTimeMillis() + 60_000L, classOperation(context, "test"))
}
class ClassReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra("class_id") ?: return
        if (id == "test") {
            if (canNotify(context)) postCampusNotification(context, "Campus OS test", "Your background reminder arrived.")
            return
        }
        val p = reminderPrefs(context)
        if (!p.getBoolean("class_reminders", false) || !canNotify(context)) return
        val block = PlannerData(p).classes.find { it.id == id } ?: return
        val now = System.currentTimeMillis()
        val lead = p.getInt("class_lead", 15)
        // Avoid stale alerts if Android delivers an alarm long after the class started.
        val zone = ZoneId.systemDefault()
        val current = Instant.ofEpochMilli(now).atZone(zone)
        val startToday = current.toLocalDate().atTime(LocalTime.of(block.start / 60, block.start % 60))
            .atZone(zone).toInstant().toEpochMilli()
        if (current.dayOfWeek.value == block.day && now <= startToday + 60_000L &&
            now >= startToday - (lead + 2) * 60_000L && p.getLong("delivered_" + id, -1) != startToday) {
            p.edit().putLong("delivered_" + id, startToday).apply()
            val room = if (block.room.isBlank()) "" else " · " + block.room
            postCampusNotification(context, "Class reminder", block.title + room + " · " +
                java.time.format.DateTimeFormatter.ofPattern("h:mm a").format(LocalTime.of(block.start / 60, block.start % 60)))
        }
        scheduleClass(context, block)
    }
}

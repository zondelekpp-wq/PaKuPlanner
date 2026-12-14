package com.paku.planner.alarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import java.util.Calendar

/** Adres aplikacji PWA, którą budzik otwiera rano. */
const val APP_URL = "https://zondelekpp-wq.github.io/PaKuPlanner/"

object AlarmStore {
    private const val PREFS = "pakuplanner_alarm"
    const val EVERY_DAY = 0x7F

    data class Config(val enabled: Boolean, val hour: Int, val minute: Int, val days: Int, val sound: Boolean)

    private fun p(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun load(ctx: Context): Config {
        val s = p(ctx)
        return Config(
            enabled = s.getBoolean("enabled", false),
            hour = s.getInt("hour", 7),
            minute = s.getInt("minute", 0),
            days = s.getInt("days", 0x1F),
            sound = s.getBoolean("sound", true),
        )
    }

    fun save(ctx: Context, c: Config) {
        p(ctx).edit()
            .putBoolean("enabled", c.enabled)
            .putInt("hour", c.hour.coerceIn(0, 23))
            .putInt("minute", c.minute.coerceIn(0, 59))
            .putInt("days", c.days and EVERY_DAY)
            .putBoolean("sound", c.sound)
            .apply()
    }

    fun isRinging(ctx: Context) = p(ctx).getBoolean("ringing", false)
    fun setRinging(ctx: Context, v: Boolean) = p(ctx).edit().putBoolean("ringing", v).apply()
    fun isTest(ctx: Context) = p(ctx).getBoolean("test", false)
    fun setTest(ctx: Context, v: Boolean) = p(ctx).edit().putBoolean("test", v).apply()
}

/** setAlarmClock jest jednorazowy – po każdym dzwonieniu i restarcie planujemy następny. */
object AlarmScheduler {
    const val ACTION_FIRE = "com.paku.planner.alarm.FIRE"
    private const val REQ_ALARM = 1001
    private const val REQ_SHOW = 1002
    private const val REQ_TEST = 1003
    private const val REQ_SNOOZE = 1004

    fun nextTrigger(c: AlarmStore.Config, now: Calendar = Calendar.getInstance()): Long? {
        if (!c.enabled || c.days == 0) return null
        for (offset in 0..7) {
            val cal = now.clone() as Calendar
            cal.add(Calendar.DAY_OF_YEAR, offset)
            cal.set(Calendar.HOUR_OF_DAY, c.hour)
            cal.set(Calendar.MINUTE, c.minute)
            cal.set(Calendar.SECOND, 0)
            cal.set(Calendar.MILLISECOND, 0)
            if (cal.timeInMillis <= now.timeInMillis) continue
            val idx = (cal.get(Calendar.DAY_OF_WEEK) + 5) % 7 // pon=0 … nd=6
            if ((c.days and (1 shl idx)) != 0) return cal.timeInMillis
        }
        return null
    }

    const val EXTRA_TEST = "test"

    private fun fire(ctx: Context, req: Int): PendingIntent = PendingIntent.getBroadcast(
        ctx, req, Intent(ctx, AlarmReceiver::class.java).setAction(ACTION_FIRE).putExtra(EXTRA_TEST, req == REQ_TEST || req == REQ_SNOOZE),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    private fun show(ctx: Context): PendingIntent = PendingIntent.getActivity(
        ctx, REQ_SHOW, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    fun canScheduleExact(ctx: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
        return (ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms()
    }

    fun scheduleNext(ctx: Context): Long? {
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val pi = fire(ctx, REQ_ALARM)
        am.cancel(pi)
        val at = nextTrigger(AlarmStore.load(ctx)) ?: return null
        if (!canScheduleExact(ctx)) return null
        am.setAlarmClock(AlarmManager.AlarmClockInfo(at, show(ctx)), pi)
        return at
    }

    /** „Za 10 minut”: jednorazowe ponowne wywołanie. */
    fun scheduleSnooze(ctx: Context, minutes: Int): Boolean {
        if (!canScheduleExact(ctx)) return false
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val at = System.currentTimeMillis() + minutes * 60_000L
        am.setAlarmClock(AlarmManager.AlarmClockInfo(at, show(ctx)), fire(ctx, REQ_SNOOZE))
        return true
    }

    fun scheduleTest(ctx: Context, seconds: Int): Boolean {
        if (!canScheduleExact(ctx)) return false
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val at = System.currentTimeMillis() + seconds * 1000L
        am.setAlarmClock(AlarmManager.AlarmClockInfo(at, show(ctx)), fire(ctx, REQ_TEST))
        return true
    }
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != AlarmScheduler.ACTION_FIRE) return
        val test = intent.getBooleanExtra(AlarmScheduler.EXTRA_TEST, false)
        AlarmService.send(context, AlarmService.ACTION_START, test = test)
        if (!test) AlarmScheduler.scheduleNext(context)
    }
}

/** Restart telefonu, zmiana czasu, aktualizacja: system kasuje alarmy – planujemy od nowa. */
class RescheduleReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            AlarmStore.setRinging(context, false)
            AlarmStore.setTest(context, false)
        }
        AlarmScheduler.scheduleNext(context)
    }
}

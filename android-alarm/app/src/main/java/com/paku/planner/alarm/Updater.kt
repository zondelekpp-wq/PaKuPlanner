package com.paku.planner.alarm

import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Samodzielna aktualizacja dodatku z GitHub Releases (tag alarm-v<numer budowy> = versionCode).
 * Pobiera APK prosto do instalatora systemu – bez linków i bez szukania pliku.
 * Nic nie wysyłamy: tylko pytamy GitHuba o numer najnowszej wersji.
 */
object Updater {
    private const val API = "https://api.github.com/repos/zondelekpp-wq/PaKuPlanner/releases/latest"
    private const val APK = "https://github.com/zondelekpp-wq/PaKuPlanner/releases/latest/download/PaKuPlanner-Alarm.apk"
    private const val PREFS = "pakuplanner_update"
    private const val CHECK_EVERY_MS = 6L * 60 * 60 * 1000
    private const val CHANNEL_ID = "pbv_update"
    private const val NOTIF_ID = 3001
    const val EXTRA_AUTO = "auto_update"
    const val ACTION_STATUS = "com.paku.planner.alarm.UPDATE_STATUS"

    @Volatile var busy = false
        private set

    private val main = Handler(Looper.getMainLooper())
    private fun p(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    @Suppress("DEPRECATION")
    fun installedCode(ctx: Context): Long {
        val info = ctx.packageManager.getPackageInfo(ctx.packageName, 0)
        return if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()
    }

    /** Najnowsza znana wersja (z pamięci), jeśli jest nowsza od zainstalowanej. */
    fun available(ctx: Context): Long? {
        val latest = p(ctx).getLong("latest", 0L)
        return if (latest > installedCode(ctx)) latest else null
    }

    fun canInstall(ctx: Context): Boolean =
        Build.VERSION.SDK_INT < 26 || ctx.packageManager.canRequestPackageInstalls()

    private fun fetchLatest(): Long? {
        val c = URL(API).openConnection() as HttpURLConnection
        return try {
            c.connectTimeout = 10_000
            c.readTimeout = 10_000
            c.setRequestProperty("Accept", "application/vnd.github+json")
            if (c.responseCode != 200) return null
            val tag = JSONObject(c.inputStream.bufferedReader().use { it.readText() }).optString("tag_name")
            tag.removePrefix("alarm-v").toLongOrNull()
        } catch (e: Exception) {
            null
        } finally {
            c.disconnect()
        }
    }

    /** Sprawdza w tle (najwyżej co 6 godzin, chyba że force). onResult na głównym wątku. */
    fun check(ctx: Context, force: Boolean = false, onResult: (Long?) -> Unit = {}) {
        val app = ctx.applicationContext
        val now = System.currentTimeMillis()
        if (!force && now - p(app).getLong("checked", 0L) < CHECK_EVERY_MS) {
            onResult(available(app)); return
        }
        Thread {
            val latest = fetchLatest()
            if (latest != null) p(app).edit().putLong("latest", latest).putLong("checked", now).apply()
            main.post { onResult(available(app)) }
        }.start()
    }

    /** Po porannym budziku: jeśli jest nowa wersja, ciche powiadomienie „dotknij, żeby zaktualizować”. */
    fun checkAndNotify(ctx: Context) {
        val app = ctx.applicationContext
        check(app) { v ->
            if (v == null || p(app).getLong("notified", 0L) == v) return@check
            p(app).edit().putLong("notified", v).apply()
            val nm = app.getSystemService(NotificationManager::class.java) ?: return@check
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL_ID) == null) {
                nm.createNotificationChannel(
                    NotificationChannel(CHANNEL_ID, Texts.get("updateChannel"), NotificationManager.IMPORTANCE_DEFAULT)
                )
            }
            val open = Intent(app, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra(EXTRA_AUTO, true)
            val pi = PendingIntent.getActivity(app, 3002, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            try {
                nm.notify(
                    NOTIF_ID,
                    NotificationCompat.Builder(app, CHANNEL_ID)
                        .setSmallIcon(R.drawable.ic_stat_alarm)
                        .setContentTitle(Texts.get("updateNotif"))
                        .setContentText(Texts.get("updateNotifText"))
                        .setAutoCancel(true)
                        .setContentIntent(pi)
                        .build()
                )
            } catch (_: SecurityException) {}
        }
    }

    /** Pobiera APK do sesji instalatora i prosi system o instalację. */
    fun install(activity: Activity, onDone: () -> Unit) {
        if (busy) return
        busy = true
        val app = activity.applicationContext
        Thread {
            var ok = false
            try {
                val pi = app.packageManager.packageInstaller
                val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
                params.setAppPackageName(app.packageName)
                if (Build.VERSION.SDK_INT >= 31) {
                    // Gdy ta aplikacja sama się zainstalowała, Android może zaktualizować ją bez pytania.
                    params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                }
                val id = pi.createSession(params)
                pi.openSession(id).use { session ->
                    var url = URL(APK)
                    var c: HttpURLConnection
                    var hops = 0
                    while (true) {
                        c = url.openConnection() as HttpURLConnection
                        c.connectTimeout = 15_000
                        c.readTimeout = 30_000
                        c.instanceFollowRedirects = false
                        val code = c.responseCode
                        if (code in 300..399 && hops < 5) {
                            url = URL(url, c.getHeaderField("Location")); c.disconnect(); hops++; continue
                        }
                        if (code != 200) throw IllegalStateException("HTTP $code")
                        break
                    }
                    c.inputStream.use { input ->
                        session.openWrite("PaKuPlanner-Alarm.apk", 0, -1).use { out ->
                            input.copyTo(out)
                            session.fsync(out)
                        }
                    }
                    c.disconnect()
                    val status = Intent(app, UpdateReceiver::class.java).setAction(ACTION_STATUS)
                    val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                        (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
                    session.commit(PendingIntent.getBroadcast(app, 3003, status, flags).intentSender)
                }
                ok = true
            } catch (e: Exception) {
                ok = false
            }
            main.post {
                busy = false
                if (!ok) Toast.makeText(app, Texts.get("updateFailed"), Toast.LENGTH_LONG).show()
                onDone()
            }
        }.start()
    }
}

/** Wynik instalacji: system może poprosić o jedno potwierdzenie „Zaktualizuj”. */
class UpdateReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Updater.ACTION_STATUS) return
        when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                try { context.startActivity(confirm) } catch (_: Exception) {}
            }
            PackageInstaller.STATUS_SUCCESS -> {}
            else -> Toast.makeText(context, Texts.get("updateFailed"), Toast.LENGTH_LONG).show()
        }
    }
}

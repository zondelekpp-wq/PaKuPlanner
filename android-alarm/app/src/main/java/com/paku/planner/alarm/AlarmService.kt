package com.paku.planner.alarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/** Delikatne dzwonienie (albo same wibracje) i ekran, który otwiera planer. Najwyżej 5 minut. */
class AlarmService : Service() {

    companion object {
        const val ACTION_START = "com.paku.planner.alarm.START"
        const val ACTION_MUTE = "com.paku.planner.alarm.MUTE"
        const val ACTION_STOP = "com.paku.planner.alarm.STOP"
        const val EXTRA_MUTE_MS = "mute_ms"
        const val EXTRA_TEST = "test"

        private const val CHANNEL_ID = "pbv_ringing"
        private const val NOTIF_ID = 2001
        private const val MAX_RING_MS = 5L * 60 * 1000
        private const val TEST_RING_MS = 2L * 60 * 1000
        private const val RAMP_MS = 30_000L

        @Volatile
        var isRinging = false
            private set

        fun send(ctx: Context, action: String, muteMs: Long = 0L, test: Boolean = false) {
            val i = Intent(ctx, AlarmService::class.java).setAction(action)
                .putExtra(EXTRA_MUTE_MS, muteMs).putExtra(EXTRA_TEST, test)
            if (action == ACTION_START) ContextCompat.startForegroundService(ctx, i)
            else if (isRinging || AlarmStore.isRinging(ctx)) ctx.startService(i)
            else if (action == ACTION_STOP) stopVibration(ctx) // na wszelki wypadek
        }

        /** Wibracje kasujemy zawsze świeżym Vibratorem – działa też po odtworzeniu usługi. */
        @Suppress("DEPRECATION")
        fun stopVibration(ctx: Context) {
            try { (ctx.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator)?.cancel() } catch (_: Exception) {}
        }
    }

    private val handler = Handler(Looper.getMainLooper())
    private var player: MediaPlayer? = null
    private var vibrator: Vibrator? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var muted = false
    private var rampStart = 0L

    private val unmuteRunnable = Runnable { unmute() }
    private val giveUpRunnable = Runnable { stopAll() }
    private val rampRunnable = object : Runnable {
        override fun run() {
            val p = player ?: return
            val f = ((System.currentTimeMillis() - rampStart).toFloat() / RAMP_MS).coerceIn(0f, 1f)
            val v = 0.15f + 0.85f * f
            try { p.setVolume(v, v) } catch (_: IllegalStateException) {}
            if (f < 1f) handler.postDelayed(this, 1000)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                AlarmStore.setTest(this, intent.getBooleanExtra(EXTRA_TEST, false))
                start()
            }
            ACTION_MUTE -> mute(intent.getLongExtra(EXTRA_MUTE_MS, 120_000L))
            ACTION_STOP -> stopAll()
            null -> if (AlarmStore.isRinging(this)) start() else { stopVibration(this); stopSelf() }
        }
        return START_STICKY
    }

    private fun start() {
        ServiceCompat.startForeground(
            this, NOTIF_ID, notification(),
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else 0
        )
        if (isRinging && player != null) return
        isRinging = true
        AlarmStore.setRinging(this, true)
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PaKuPlanner:ring").apply {
            setReferenceCounted(false)
            acquire(MAX_RING_MS + 60_000L)
        }
        if (AlarmStore.load(this).sound) tone()
        vibrate()
        handler.removeCallbacks(giveUpRunnable)
        handler.postDelayed(giveUpRunnable, if (AlarmStore.isTest(this)) TEST_RING_MS else MAX_RING_MS)
        showRingScreen()
    }

    /**
     * Ekran budzika od razu. Pełnoekranowe powiadomienie nie zawsze go pokazuje
     * (odblokowany telefon, Android 14+), więc gdy wolno nam wyświetlać nad innymi
     * aplikacjami, otwieramy go sami.
     */
    private fun showRingScreen() {
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || Settings.canDrawOverlays(this)) {
                startActivity(
                    Intent(this, RingActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                )
            }
        } catch (_: Exception) {}
    }

    private fun notification(): Notification {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java)
            if (nm.getNotificationChannel(CHANNEL_ID) == null) {
                val ch = NotificationChannel(CHANNEL_ID, Texts.get("app"), NotificationManager.IMPORTANCE_HIGH)
                ch.setSound(null, null)
                ch.enableVibration(false)
                ch.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                nm.createNotificationChannel(ch)
            }
        }
        val open = Intent(this, RingActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val pi = PendingIntent.getActivity(this, 2002, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val b = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_alarm)
            .setContentTitle(Texts.get("notifTitle"))
            .setContentText(Texts.get("notifText"))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setContentIntent(pi)
            .setFullScreenIntent(pi, true)
            .addAction(0, Texts.get("open"), pi)
        if (AlarmStore.isTest(this)) {
            val stop = PendingIntent.getService(
                this, 2003, Intent(this, AlarmService::class.java).setAction(ACTION_STOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            b.addAction(0, Texts.get("stopTest"), stop)
        }
        return b.build()
    }

    private fun tone() {
        releasePlayer()
        val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
        try {
            player = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                )
                setDataSource(applicationContext, uri)
                isLooping = true
                prepare()
                setVolume(0.15f, 0.15f)
                start()
            }
            rampStart = System.currentTimeMillis()
            handler.post(rampRunnable)
        } catch (e: Exception) {
            releasePlayer() // bez dźwięku zostają wibracje i powiadomienie
        }
    }

    @Suppress("DEPRECATION")
    private fun vibrate() {
        val v = getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator ?: return
        if (!v.hasVibrator()) return
        vibrator = v
        v.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 700, 900), 0))
    }

    private fun mute(ms: Long) {
        if (!isRinging) return
        muted = true
        try { player?.pause() } catch (_: IllegalStateException) {}
        stopVibration(this)
        handler.removeCallbacks(unmuteRunnable)
        handler.postDelayed(unmuteRunnable, ms.coerceIn(10_000L, 300_000L))
    }

    private fun unmute() {
        if (!isRinging || !muted) return
        muted = false
        try { player?.start() } catch (_: IllegalStateException) { if (AlarmStore.load(this).sound) tone() }
        vibrate()
        showRingScreen()
    }

    private fun releasePlayer() {
        handler.removeCallbacks(rampRunnable)
        try { player?.stop() } catch (_: IllegalStateException) {}
        player?.release()
        player = null
    }

    private fun stopAll() {
        isRinging = false
        muted = false
        AlarmStore.setRinging(this, false)
        handler.removeCallbacksAndMessages(null)
        releasePlayer()
        stopVibration(this)
        vibrator = null
        AlarmStore.setTest(this, false)
        if (wakeLock?.isHeld == true) wakeLock?.release()
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        Updater.checkAndNotify(this) // po budziku, w spokoju: czy jest nowsza wersja dodatku
        stopSelf()
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        releasePlayer()
        stopVibration(this)
        if (wakeLock?.isHeld == true) wakeLock?.release()
        super.onDestroy()
    }
}

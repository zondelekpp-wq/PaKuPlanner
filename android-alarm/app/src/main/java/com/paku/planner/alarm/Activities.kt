package com.paku.planner.alarm

import android.Manifest
import android.app.Activity
import android.app.KeyguardManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private const val INK = 0xFF2A1F3D.toInt()
private const val MUTED = 0xFF5E5470.toInt()
private const val ACCENT = 0xFF7A5CA8.toInt()
private const val BG = 0xFFF4F0FB.toInt()

private fun Context.dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

private fun Context.text(s: String, size: Float, color: Int = INK, bold: Boolean = false) = TextView(this).apply {
    text = s
    textSize = size
    setTextColor(color)
    if (bold) setTypeface(typeface, Typeface.BOLD)
    setPadding(0, dp(6), 0, dp(6))
}

private fun Context.button(s: String, primary: Boolean, onClick: () -> Unit) = Button(this).apply {
    text = s
    isAllCaps = false
    textSize = 17f
    setTextColor(if (primary) Color.WHITE else INK)
    background = GradientDrawable().apply {
        cornerRadius = dp(18).toFloat()
        setColor(if (primary) ACCENT else Color.WHITE)
    }
    minHeight = dp(56)
    setOnClickListener { onClick() }
    layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        .apply { topMargin = dp(12) }
}

private fun formatNext(at: Long): String =
    SimpleDateFormat("EEE HH:mm", Locale.getDefault()).format(Date(at))

/** „Nie dziś”: jedno dotknięcie wyłącza (to planer, nie egzamin). */
private fun Context.stopButton(onStop: () -> Unit): Button = button(Texts.get("skip"), false) { onStop() }

private fun Context.stopRinging() {
    AlarmService.send(this, AlarmService.ACTION_STOP)
    AlarmService.stopVibration(this)
    Toast.makeText(this, Texts.get("off"), Toast.LENGTH_SHORT).show()
}

/** Ekran nad blokadą: „Czas na planer” – otwiera planer sam po chwili. */
class RingActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(BG)
            setPadding(dp(28), dp(40), dp(28), dp(40))
        }
        root.addView(text(Texts.get("title"), 32f, bold = true).apply { gravity = Gravity.CENTER })
        root.addView(text(Texts.get("body"), 18f, MUTED).apply { gravity = Gravity.CENTER })
        root.addView(button(Texts.get("open"), true) { unlockThenOpen() })
        root.addView(button(Texts.get("snooze"), false) {
            AlarmService.send(this, AlarmService.ACTION_STOP)
            AlarmService.stopVibration(this)
            AlarmScheduler.scheduleSnooze(this, 10)
            Toast.makeText(this, Texts.get("snoozed"), Toast.LENGTH_SHORT).show()
            finish()
        })
        root.addView(View(this).apply { minimumHeight = dp(24) })
        root.addView(stopButton { stopRinging(); finish() })
        setContentView(root)
        // Wymuszone otwarcie: po chwili sam prowadzi do planera.
        if (savedInstanceState == null) handlerAuto.postDelayed({ if (!isFinishing) unlockThenOpen() }, 2500)
    }

    private val handlerAuto = Handler(Looper.getMainLooper())

    override fun onDestroy() {
        handlerAuto.removeCallbacksAndMessages(null)
        super.onDestroy()
    }

    override fun onResume() {
        super.onResume()
        if (!AlarmService.isRinging && !AlarmStore.isRinging(this)) finish()
    }

    private fun unlockThenOpen() {
        handlerAuto.removeCallbacksAndMessages(null)
        val km = getSystemService(KeyguardManager::class.java)
        if (km != null && km.isKeyguardLocked) {
            km.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
                override fun onDismissSucceeded() { openApp() }
            })
        } else {
            openApp()
        }
    }

    private fun openApp() {
        AlarmService.send(this, AlarmService.ACTION_STOP)
        AlarmService.stopVibration(this)
        val view = Intent(Intent.ACTION_VIEW, Uri.parse(APP_URL + "?from=alarm"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            startActivity(view)
        } catch (e: Exception) {
            Toast.makeText(this, APP_URL, Toast.LENGTH_LONG).show()
        }
        finish()
    }
}

/**
 * Odbiera linki z PWA:
 *   pakuplanner://set?on=1&h=7&m=30&d=127&s=1   – ustaw wywołanie planera (s = dźwięk)
 *   pakuplanner://set?on=0                      – wyłącz
 *   pakuplanner://dismiss                       – planer otwarty, wycisz
 */
class LinkActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val uri = intent?.data
        when (uri?.host) {
            "set" -> {
                val old = AlarmStore.load(this)
                val on = uri.getQueryParameter("on") == "1"
                val cfg = AlarmStore.Config(
                    enabled = on,
                    hour = uri.getQueryParameter("h")?.toIntOrNull() ?: old.hour,
                    minute = uri.getQueryParameter("m")?.toIntOrNull() ?: old.minute,
                    days = uri.getQueryParameter("d")?.toIntOrNull() ?: old.days,
                    sound = uri.getQueryParameter("s")?.let { it == "1" } ?: old.sound,
                )
                AlarmStore.save(this, cfg)
                val at = AlarmScheduler.scheduleNext(this)
                val msg = if (on && at != null) String.format(Texts.get("saved"), formatNext(at)) else Texts.get("off")
                Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
                // Pokaż ekran z uprawnieniami, jeśli czegoś brakuje.
                startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            "dismiss" -> {
                AlarmService.send(this, AlarmService.ACTION_STOP)
                Toast.makeText(this, Texts.get("dismissed"), Toast.LENGTH_LONG).show()
            }
        }
        finish()
    }
}

/** Ekran dodatku: najbliższy budzik, test i brakujące uprawnienia. */
class MainActivity : Activity() {
    private lateinit var box: LinearLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(32), dp(24), dp(32))
        }
        setContentView(ScrollView(this).apply {
            setBackgroundColor(BG)
            addView(box)
        })
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        build()
        val auto = intent?.getBooleanExtra(Updater.EXTRA_AUTO, false) == true
        Updater.check(this, force = auto) { v ->
            if (isFinishing) return@check
            build()
            // Nowa wersja: pobieramy sama, raz na wersję (albo zawsze po dotknięciu powiadomienia).
            val prefs = getSharedPreferences("pakuplanner_update", MODE_PRIVATE)
            if (v != null && Updater.canInstall(this) && (auto || prefs.getLong("autoStarted", 0L) != v)) {
                prefs.edit().putLong("autoStarted", v).apply()
                intent?.removeExtra(Updater.EXTRA_AUTO)
                startUpdate()
            }
        }
    }

    private fun startUpdate() {
        Updater.install(this) { if (!isFinishing) build() }
        build()
    }

    private fun build() {
        box.removeAllViews()
        box.addView(text(Texts.get("app"), 26f, bold = true))
        val newer = Updater.available(this)
        if (newer != null) {
            box.addView(text(Texts.get("updateAvailable"), 17f, ACCENT, bold = true))
            when {
                Updater.busy -> box.addView(text(Texts.get("updating"), 15f, MUTED))
                !Updater.canInstall(this) -> {
                    box.addView(text(Texts.get("allowInstallInfo"), 14f, MUTED))
                    box.addView(button(Texts.get("allowInstall"), true) {
                        openSettings(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES)
                    })
                }
                else -> box.addView(button(Texts.get("updateNow"), true) { startUpdate() })
            }
        }
        if (AlarmService.isRinging || AlarmStore.isRinging(this)) {
            box.addView(text(Texts.get("ringingNow"), 18f, ACCENT, bold = true))
            box.addView(button(Texts.get("open"), true) {
                startActivity(Intent(this, RingActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            })
            box.addView(stopButton { stopRinging(); build() })
        }
        val at = AlarmScheduler.nextTrigger(AlarmStore.load(this))
        box.addView(text(if (at != null) String.format(Texts.get("next"), formatNext(at)) else Texts.get("none"), 18f, ACCENT, bold = true))
        box.addView(text(Texts.get("info"), 15f, MUTED))

        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            box.addView(button(Texts.get("allowNotif"), true) {
                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
            })
        }
        if (!AlarmScheduler.canScheduleExact(this) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            box.addView(button(Texts.get("allowExact"), true) {
                openSettings(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM)
            })
        }
        if (Build.VERSION.SDK_INT >= 34 && !getSystemService(NotificationManager::class.java).canUseFullScreenIntent()) {
            box.addView(button(Texts.get("allowFull"), true) {
                openSettings(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT)
            })
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && !Settings.canDrawOverlays(this)) {
            box.addView(text(Texts.get("overlayInfo"), 14f, MUTED))
            box.addView(button(Texts.get("allowOverlay"), true) {
                openSettings(Settings.ACTION_MANAGE_OVERLAY_PERMISSION)
            })
        }
        box.addView(button(Texts.get("open"), false) {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(APP_URL)))
        })
        box.addView(button(Texts.get("test"), false) {
            if (AlarmScheduler.scheduleTest(this, 30)) {
                Toast.makeText(this, Texts.get("testSet"), Toast.LENGTH_LONG).show()
            }
        })
        box.addView(View(this).apply { minimumHeight = dp(24) })
    }

    private fun openSettings(action: String) {
        try {
            startActivity(Intent(action, Uri.parse("package:$packageName")))
        } catch (e: Exception) {
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        build()
    }
}

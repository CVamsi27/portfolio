package work.buildora.healthsync

import android.app.Activity
import android.os.Bundle
import android.widget.ScrollView
import android.widget.TextView

class PrivacyActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val body =
            TextView(this).apply {
                setPadding(36, 48, 36, 36)
                textSize = 16f
                text =
                    "NOVA reads your Google Health Connect data (weight, steps, sleep stages, exercise sessions, active calories burned, hydration, resting heart rate, and nutrition/food calories consumed) strictly read-only. " +
                        "When you grant the optional background read permission, NOVA periodically refreshes your Android home-screen widgets and checks whether 2:00 PM Lunch, 6:00 PM Snacks, or 9:00 PM Dinner have already been logged in Health Connect before sending local meal-logging reminders.\n\n" +
                        "No write, location, or website password permissions are requested. Synced records are uploaded over HTTPS exclusively to your paired NOVA account (`personal.buildora.work`). " +
                        "Your device credential is encrypted with Android Keystore AES-GCM, excluded from Android backup, and never exported. Disconnect in NOVA Health → Connections on the web to revoke uploads immediately, or revoke permissions in Android Health Connect settings at any time."
            }
        setContentView(ScrollView(this).apply { addView(body) })
    }
}

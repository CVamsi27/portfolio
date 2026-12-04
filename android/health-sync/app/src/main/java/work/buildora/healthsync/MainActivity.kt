package work.buildora.healthsync

import android.Manifest
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.health.connect.client.PermissionController
import work.buildora.healthsync.reminders.NotificationHelper
import work.buildora.healthsync.reminders.ReminderScheduler
import work.buildora.healthsync.ui.NovaApp
import work.buildora.healthsync.ui.NovaAppState
import work.buildora.healthsync.ui.NovaTheme

/**
 * Thin Compose host. All behavior lives in [NovaAppState] and the preserved
 * engine/store classes; this activity only owns permission contracts, the
 * bootstrap sequence, and intent-driven tab routing.
 */
class MainActivity : ComponentActivity() {
    companion object {
        const val EXTRA_TAB = "nova_tab"
        // Referenced by widget providers, notification taps, and FoodAppRouter.
        const val TAB_TODAY = 0
        const val TAB_SCHEDULE = 1
        const val TAB_HEALTH = 2
        const val TAB_GOALS = 3
        const val TAB_SETUP = 4
    }

    private lateinit var secrets: DeviceSecrets
    private lateinit var store: WidgetStateStore
    private lateinit var state: NovaAppState

    private val healthPermissionRequest =
        registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { granted ->
            state.onHealthPermissionsResult(granted)
        }

    private val notificationPermissionRequest =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
            state.onNotificationPermissionResult(ok)
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Draw the shell under the system bars (modern immersive look) and
        // let Compose insets keep content clear of the camera cutout.
        enableEdgeToEdge()
        secrets = DeviceSecrets(this)
        store = WidgetStateStore(this)

        NotificationHelper.ensureChannels(this)
        NovaRefreshWorker.schedulePeriodic(this)
        ReminderScheduler.scheduleAll(this)

        state = NovaAppState(
            activity = this,
            secrets = secrets,
            store = store,
            launchHealthPermissions = { healthPermissionRequest.launch(it) },
            launchNotificationPermission = {
                notificationPermissionRequest.launch(Manifest.permission.POST_NOTIFICATIONS)
            },
        )
        state.setTab(intent.getIntExtra(EXTRA_TAB, 0))
        setContent {
            NovaTheme {
                NovaApp(state)
            }
        }
        state.bootstrap()
        state.autoCheckForUpdate()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        state.setTab(intent.getIntExtra(EXTRA_TAB, state.activeTab))
    }

    override fun onResume() {
        super.onResume()
        state.bootstrap()
    }
}

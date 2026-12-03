# Keep NOVA Health Sync workers, Health Connect classes, receivers, and AppWidgets intact under R8
-keep class work.buildora.healthsync.** { *; }
-keepclassmembers class work.buildora.healthsync.** { *; }
-keep class * extends androidx.work.CoroutineWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
-keep class * extends android.content.BroadcastReceiver { *; }
-keep class * extends android.appwidget.AppWidgetProvider { *; }
-keep class * extends android.widget.RemoteViewsService { *; }
-keep class androidx.health.connect.client.** { *; }
-dontwarn androidx.health.connect.client.**

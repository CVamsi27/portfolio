package work.buildora.healthsync.widget

import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import java.time.ZoneId
import work.buildora.healthsync.R
import work.buildora.healthsync.WidgetStateStore

data class WidgetListRow(
    val badge: String,
    val title: String,
    val subtitle: String,
    val url: String,
    val badgeColor: Int,
)

class NovaWidgetListService : RemoteViewsService() {
    companion object {
        const val EXTRA_MODE = "list_mode"
        const val MODE_COMMAND = "command"
        const val MODE_TIMETABLE = "timetable"
    }

    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory {
        val mode = intent.getStringExtra(EXTRA_MODE) ?: MODE_COMMAND
        return NovaWidgetListFactory(applicationContext, mode)
    }
}

private class NovaWidgetListFactory(
    private val context: Context,
    private val mode: String,
) : RemoteViewsService.RemoteViewsFactory {

    private var rows: List<WidgetListRow> = emptyList()

    override fun onCreate() = reload()

    override fun onDataSetChanged() = reload()

    override fun onDestroy() {
        rows = emptyList()
    }

    private fun reload() {
        val model =
            WidgetStateStore(context)
                .loadResolvedModel(System.currentTimeMillis(), ZoneId.systemDefault())
        val list = mutableListOf<WidgetListRow>()
        val blockLimit = if (mode == NovaWidgetListService.MODE_TIMETABLE) 10 else 5

        model.timetableState.upcomingBlocks.take(blockLimit).forEach { block ->
            val color =
                when (block.kind) {
                    "meal" -> 0xFFF59E0B.toInt()
                    "exercise" -> 0xFF10B981.toInt()
                    "task" -> 0xFFA78BFA.toInt()
                    else -> 0xFF14B8A6.toInt()
                }
            list +=
                WidgetListRow(
                    badge = block.startLocal,
                    title = block.title,
                    subtitle =
                        if (block.links.isNotEmpty())
                            "${block.endLocal} · ${block.links.first().label}"
                        else "${block.startLocal}–${block.endLocal}",
                    url = block.url,
                    badgeColor = color,
                )
        }

        // Add open tasks
        model.todos.take(4).forEach { todo ->
            list +=
                WidgetListRow(
                    badge = todo.priority,
                    title = todo.text,
                    subtitle = "${todo.tag} · Focus task",
                    url = todo.url,
                    badgeColor = 0xFFA78BFA.toInt(),
                )
        }

        // Add quick links (especially on Command Center or Timetable)
        val linkLimit = if (mode == NovaWidgetListService.MODE_TIMETABLE) 5 else 6
        model.quickLinks.take(linkLimit).forEach { link ->
            list +=
                WidgetListRow(
                    badge = "LINK",
                    title = link.label,
                    subtitle = link.url.removePrefix("https://"),
                    url = link.url,
                    badgeColor = 0xFF38BDF8.toInt(),
                )
        }

        rows = list
    }

    override fun getCount(): Int = rows.size

    override fun getViewAt(position: Int): RemoteViews {
        val row = rows.getOrNull(position) ?: return loadingView
        val rv = RemoteViews(context.packageName, R.layout.widget_list_item)
        rv.setTextViewText(R.id.item_badge, row.badge)
        rv.setTextColor(R.id.item_badge, row.badgeColor)
        rv.setTextViewText(R.id.item_title, row.title)
        rv.setTextViewText(R.id.item_subtitle, row.subtitle)

        val fillIn =
            Intent().apply {
                putExtra(WidgetActionReceiver.EXTRA_URL, row.url)
            }
        rv.setOnClickFillInIntent(R.id.item_root, fillIn)
        return rv
    }

    override fun getLoadingView(): RemoteViews =
        RemoteViews(context.packageName, R.layout.widget_list_item).apply {
            setTextViewText(R.id.item_badge, "...")
            setTextViewText(R.id.item_title, "Loading schedule…")
            setTextViewText(R.id.item_subtitle, "NOVA")
        }

    override fun getViewTypeCount(): Int = 1

    override fun getItemId(position: Int): Long = position.toLong()

    override fun hasStableIds(): Boolean = false
}

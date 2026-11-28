package com.creampie.holdings
import android.app.Activity
import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Bundle
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
/** Widget test screen, debug builds only (src/debug). */
class WidgetLab : Activity() {
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        val host = AppWidgetHost(this, 4242); host.startListening()
        val mgr = AppWidgetManager.getInstance(this); val d = resources.displayMetrics.density
        val cls = mapOf("nw" to NwWidget::class.java, "signal" to SignalWidget::class.java, "watch" to WatchWidget::class.java, "ticker" to TickerWidget::class.java)
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(0xFF2A2F3A.toInt()); setPadding(8, 50, 8, 8) }
        for (k in (intent.getStringExtra("kinds") ?: "nw").split(",")) {
            val r = LinearLayout(this)
            for (s in (intent.getStringExtra("sizes") ?: "110x110").split(",")) { val (w, h) = s.split("x").map(String::toInt)
                val id = host.allocateAppWidgetId(); mgr.bindAppWidgetIdIfAllowed(id, ComponentName(this, cls[k]!!))
                if (k == "signal") Store.prefs(this).edit().putString("w_$id", "@GC.1,BTC-USD,.SPX,ETH-USD").commit()
                if (k == "watch") Store.prefs(this).edit().putString("w_$id", "@GC.1,BTC-USD,.SPX,EURPLN=,VUAA-GB,ETH-USD,.IXIC,PLN=").commit()
                mgr.updateAppWidgetOptions(id, Bundle().apply { putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, w); putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, h); putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, w); putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, h) })
                val v = host.createView(this, id, mgr.getAppWidgetInfo(id)); WidgetKit.render(this, mgr, id, k)
                r.addView(FrameLayout(this).apply { addView(v, FrameLayout.LayoutParams((w * d).toInt(), (h * d).toInt())); setPadding(4, 4, 4, 4) }) }
            col.addView(r)
        }
        if (intent.getBooleanExtra("work", false)) RefreshReceiver.now(this)
        setContentView(ScrollView(this).apply { addView(col) })
    }
}

package life.nuistcampus.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** 桌面小组件：显示正在上 / 下一节课摘要；数据由主界面 JS 通过 Connect.updateWidget 同步。 */
public class NextClassWidgetProvider extends AppWidgetProvider {
    static final String PREFS = "widget_prefs";

    static void push(Context c, String json) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString("payload", json == null ? "{}" : json)
            .apply();
        refresh(c);
        TodayScheduleWidgetProvider.refresh(c);
    }

    static void refresh(Context c) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(c);
        if (mgr == null) return;
        int[] ids = mgr.getAppWidgetIds(new ComponentName(c, NextClassWidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        RemoteViews v = build(c);
        for (int id : ids) mgr.updateAppWidget(id, v);
    }

    static JSONObject payload(Context c) {
        try {
            return new JSONObject(
                c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("payload", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private static RemoteViews build(Context c) {
        JSONObject o = payload(c);
        String label = o.optString("label", "");
        String title = o.optString("title", "");
        String sub = o.optString("sub", "");
        if (label.trim().isEmpty()) label = "下一节课";
        if (title.trim().isEmpty()) {
            title = "信大校园";
            sub = "打开 App 同步下一节课";
        }
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_next_class);
        v.setTextViewText(R.id.widget_label, clip(label, 8));
        v.setTextViewText(R.id.widget_title, clip(title, 24));
        v.setTextViewText(R.id.widget_sub, clip(sub, 46));
        v.setOnClickPendingIntent(
            R.id.widget_root,
            openIntent(c, 9001, "tab:schedule", "nuistcampus://widget/next"));
        return v;
    }

    static PendingIntent openIntent(Context c, int req, String route, String data) {
        Intent open = new Intent(c, MainActivity.class)
            .setAction("life.nuistcampus.app.WIDGET")
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra("route", route);
        open.setData(android.net.Uri.parse(data));
        return PendingIntent.getActivity(
            c, req, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static String clip(String s, int n) {
        if (s == null) return "";
        String t = s.trim();
        return t.length() > n ? t.substring(0, Math.max(1, n - 1)) + "…" : t;
    }

    @Override public void onUpdate(Context c, AppWidgetManager mgr, int[] ids) {
        if (mgr == null || ids == null) return;
        RemoteViews v = build(c);
        for (int id : ids) mgr.updateAppWidget(id, v);
    }

    @Override public void onEnabled(Context c) {
        refresh(c);
    }
}

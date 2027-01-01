package life.nuistcampus.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

/** 桌面小组件：显示正在上 / 下一节课摘要；由 JS 推送 7 天状态时间线，原生按时间选取并在切换点自动刷新。 */
public class NextClassWidgetProvider extends AppWidgetProvider {
    static final String PREFS = "widget_prefs";
    static final String ACTION_TICK = "life.nuistcampus.app.WIDGET_TICK";
    private static final int TICK_REQ = 9100;

    static void push(Context c, String json) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString("payload", json == null ? "{}" : json)
            .apply();
        refresh(c);
        TodayScheduleWidgetProvider.refresh(c);
        ExamWidgetProvider.refresh(c);
        WeekTimetableWidgetProvider.refresh(c);
        scheduleNext(c);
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

    /** 按当前时间从时间线中选出生效的状态；没有时间线时兼容旧的单状态 payload。 */
    static JSONObject activeState(Context c) {
        return activeState(payload(c), System.currentTimeMillis());
    }

    static JSONObject activeState(JSONObject root, long now) {
        JSONArray timeline = root.optJSONArray("timeline");
        if (timeline != null && timeline.length() > 0) {
            JSONObject pick = null;
            for (int i = 0; i < timeline.length(); i++) {
                JSONObject o = timeline.optJSONObject(i);
                if (o == null) continue;
                long from = o.optLong("from", 0);
                if (from <= now) pick = o;
                else break;
            }
            if (pick == null) pick = timeline.optJSONObject(0);
            if (pick != null) return pick;
        }
        return root;
    }

    static long nextChange(JSONObject root, long now) {
        JSONArray timeline = root.optJSONArray("timeline");
        if (timeline == null) return 0;
        for (int i = 0; i < timeline.length(); i++) {
            JSONObject o = timeline.optJSONObject(i);
            if (o != null) {
                long from = o.optLong("from", 0);
                if (from > now) return from;
            }
        }
        return 0;
    }

    /** 在下一个上课/下课/跨天切换点唤醒自己刷新两个小组件。 */
    static void scheduleNext(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        Intent tick = new Intent(c, NextClassWidgetProvider.class).setAction(ACTION_TICK);
        PendingIntent pi = PendingIntent.getBroadcast(
            c, TICK_REQ, tick, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        long next = nextChange(payload(c), System.currentTimeMillis());
        AppWidgetManager mgr = AppWidgetManager.getInstance(c);
        int[] a = mgr == null
            ? null : mgr.getAppWidgetIds(new ComponentName(c, NextClassWidgetProvider.class));
        int[] b = mgr == null
            ? null : mgr.getAppWidgetIds(new ComponentName(c, TodayScheduleWidgetProvider.class));
        int[] ex = mgr == null
            ? null : mgr.getAppWidgetIds(new ComponentName(c, ExamWidgetProvider.class));
        int[] wk = mgr == null
            ? null : mgr.getAppWidgetIds(new ComponentName(c, WeekTimetableWidgetProvider.class));
        boolean hasWidgets =
            (a != null && a.length > 0) || (b != null && b.length > 0)
                || (ex != null && ex.length > 0) || (wk != null && wk.length > 0);
        if (next <= 0 || !hasWidgets) {
            try {
                am.cancel(pi);
            } catch (Exception ignored) {}
            return;
        }
        try {
            boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
            if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
        } catch (Exception e) {
            try {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
            } catch (Exception ignored) {}
        }
    }

    private static RemoteViews build(Context c) {
        JSONObject o = activeState(c);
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
        if (mgr != null && ids != null) {
            RemoteViews v = build(c);
            for (int id : ids) mgr.updateAppWidget(id, v);
        }
        scheduleNext(c);
    }

    @Override public void onEnabled(Context c) {
        refresh(c);
        scheduleNext(c);
    }

    @Override public void onDisabled(Context c) {
        // 另一个小组件可能仍在使用同一条刷新闹钟，因此重新按现存小组件决定保留或取消。
        scheduleNext(c);
    }

    @Override public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String act = intent == null ? "" : intent.getAction();
        if (ACTION_TICK.equals(act)
            || Intent.ACTION_BOOT_COMPLETED.equals(act)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(act)) {
            refresh(c);
            TodayScheduleWidgetProvider.refresh(c);
            ExamWidgetProvider.refresh(c);
            WeekTimetableWidgetProvider.refresh(c);
            scheduleNext(c);
        }
    }
}

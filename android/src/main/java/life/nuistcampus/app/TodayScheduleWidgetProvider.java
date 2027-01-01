package life.nuistcampus.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

/** 桌面小组件「今日课表」：按时间线显示当天最多 4 节课的时间、课程与教室。 */
public class TodayScheduleWidgetProvider extends AppWidgetProvider {
    static void refresh(Context c) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(c);
        if (mgr == null) return;
        int[] ids = mgr.getAppWidgetIds(new ComponentName(c, TodayScheduleWidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        RemoteViews v = build(c);
        for (int id : ids) mgr.updateAppWidget(id, v);
    }

    private static RemoteViews build(Context c) {
        JSONObject o = NextClassWidgetProvider.activeState(c);
        boolean stale = o.optBoolean("stale", false);
        String dateLabel = o.optString("dateLabel", "");
        JSONArray today = o.optJSONArray("today");
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_today_schedule);
        v.setTextViewText(
            R.id.today_widget_date,
            stale || dateLabel.isEmpty() ? "今日课表" : dateLabel + " · 今日课表");
        int[] rows = {
            R.id.today_row_1, R.id.today_row_2, R.id.today_row_3, R.id.today_row_4
        };
        int n = today == null ? 0 : Math.min(today.length(), rows.length);
        for (int i = 0; i < rows.length; i++) {
            if (i < n) {
                JSONObject it = today.optJSONObject(i);
                String line = "";
                if (it != null) {
                    line = it.optString("t", "") + "  " + it.optString("n", "");
                    String r = it.optString("r", "");
                    if (!r.isEmpty()) line += " · " + r;
                }
                v.setTextViewText(rows[i], NextClassWidgetProvider.clip(line, 30));
                v.setViewVisibility(rows[i], View.VISIBLE);
            } else if (i == 0) {
                v.setTextViewText(rows[0], stale ? "打开 App 同步今日课表" : "今日无课");
                v.setViewVisibility(rows[0], View.VISIBLE);
            } else {
                v.setViewVisibility(rows[i], View.GONE);
            }
        }
        v.setOnClickPendingIntent(
            R.id.today_widget_root,
            NextClassWidgetProvider.openIntent(c, 9002, "tab:schedule", "nuistcampus://widget/today"));
        return v;
    }

    @Override public void onUpdate(Context c, AppWidgetManager mgr, int[] ids) {
        if (mgr != null && ids != null) {
            RemoteViews v = build(c);
            for (int id : ids) mgr.updateAppWidget(id, v);
        }
        NextClassWidgetProvider.scheduleNext(c);
    }

    @Override public void onEnabled(Context c) {
        refresh(c);
        NextClassWidgetProvider.scheduleNext(c);
    }

    @Override public void onDisabled(Context c) {
        NextClassWidgetProvider.scheduleNext(c);
    }
}

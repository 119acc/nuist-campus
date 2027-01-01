package life.nuistcampus.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 桌面小组件「本周课表」：显示 7 天课程数量概览并高亮今天，列出今日课程与下一节课。
 * 由 JS 推送整周数据，原生按设备当前日期选取当天；跨天刷新复用下一节课小组件的时钟闹钟。
 */
public class WeekTimetableWidgetProvider extends AppWidgetProvider {
    static final String PREFS = "week_widget_prefs";

    static void push(Context c, String json) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString("payload", json == null ? "{}" : json)
            .apply();
        refresh(c);
        NextClassWidgetProvider.scheduleNext(c);
    }

    static void refresh(Context c) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(c);
        if (mgr == null) return;
        int[] ids = mgr.getAppWidgetIds(new ComponentName(c, WeekTimetableWidgetProvider.class));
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

    private static JSONObject findDay(JSONArray days, String today) {
        if (days == null) return null;
        for (int i = 0; i < days.length(); i++) {
            JSONObject day = days.optJSONObject(i);
            if (day != null && today.equals(day.optString("date", ""))) return day;
        }
        return null;
    }

    private static void hide(int[] rows, RemoteViews v, int from) {
        for (int i = from; i < rows.length; i++) v.setViewVisibility(rows[i], View.GONE);
    }

    private static RemoteViews build(Context c) {
        JSONObject root = payload(c);
        JSONArray days = root.optJSONArray("days");
        String todayStr = LocalDate.now().toString();
        JSONObject today = findDay(days, todayStr);

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_week_timetable);
        int[] rows = {R.id.week_widget_row_1, R.id.week_widget_row_2};

        if (today == null) {
            // 数据尚未同步，或已跨周没有打开过 App：明确提示重新同步。
            v.setTextViewText(R.id.week_widget_title, "本周课表");
            v.setViewVisibility(R.id.week_widget_meta, View.GONE);
            v.setViewVisibility(R.id.week_widget_days, View.GONE);
            v.setViewVisibility(R.id.week_widget_today, View.GONE);
            v.setTextViewText(R.id.week_widget_row_1, "打开 App 同步本周课表");
            v.setViewVisibility(R.id.week_widget_row_1, View.VISIBLE);
            hide(rows, v, 1);
            v.setTextViewText(R.id.week_widget_next, "点按打开信大校园");
        } else {
            v.setViewVisibility(R.id.week_widget_days, View.VISIBLE);
            v.removeAllViews(R.id.week_widget_days);
            if (days != null) {
                for (int i = 0; i < days.length(); i++) {
                    JSONObject d = days.optJSONObject(i);
                    if (d == null) continue;
                    RemoteViews child = new RemoteViews(c.getPackageName(), R.layout.widget_week_day);
                    boolean isToday = todayStr.equals(d.optString("date", ""));
                    int count = d.optInt("count", 0);
                    boolean rest = d.optBoolean("rest", false);
                    child.setTextViewText(R.id.week_day_label, NextClassWidgetProvider.clip(d.optString("wd", ""), 2));
                    child.setTextViewText(
                        R.id.week_day_count,
                        rest && count == 0 ? "休" : count > 0 ? String.valueOf(count) : "·");
                    if (isToday) {
                        child.setInt(R.id.week_day_root, "setBackgroundResource", R.drawable.widget_day_today);
                        int white = Color.parseColor("#FFFFFF");
                        child.setTextColor(R.id.week_day_label, white);
                        child.setTextColor(R.id.week_day_count, white);
                    }
                    v.addView(R.id.week_widget_days, child);
                }
            }

            v.setTextViewText(R.id.week_widget_title, "本周课表");
            v.setViewVisibility(R.id.week_widget_meta, View.VISIBLE);
            String weekLabel = root.optString("weekLabel", "本周");
            int total = root.optInt("total", 0);
            v.setTextViewText(
                R.id.week_widget_meta,
                NextClassWidgetProvider.clip(weekLabel + (total > 0 ? " · 共 " + total + " 节" : " · 暂无课程"), 20));

            int count = today.optInt("count", 0);
            boolean rest = today.optBoolean("rest", false);
            v.setViewVisibility(R.id.week_widget_today, View.VISIBLE);
            if (rest) {
                String name = today.optString("restName", "");
                v.setTextViewText(
                    R.id.week_widget_today,
                    NextClassWidgetProvider.clip(name.isEmpty() ? "今天校历休课" : "今天校历休课 · " + name, 22));
            } else {
                v.setTextViewText(R.id.week_widget_today, "今天 " + count + " 节");
            }

            JSONArray items = today.optJSONArray("items");
            int shown = 0;
            if (!rest && count > 0 && items != null) {
                for (int i = 0; i < rows.length && i < items.length(); i++) {
                    JSONObject item = items.optJSONObject(i);
                    if (item == null) continue;
                    String line = item.optString("t", "") + " " + item.optString("n", "");
                    String room = item.optString("r", "");
                    if (!room.isEmpty()) line += " · " + room;
                    v.setTextViewText(rows[i], NextClassWidgetProvider.clip(line, 30));
                    v.setViewVisibility(rows[i], View.VISIBLE);
                    shown++;
                }
            }
            if (shown == 0) {
                v.setTextViewText(
                    rows[0],
                    rest ? "今日课程与提醒自动暂停"
                        : count > 0 ? "今天 " + count + " 节课 · 点按查看全部" : "今天没有课程");
                v.setViewVisibility(rows[0], View.VISIBLE);
                hide(rows, v, 1);
            } else {
                hide(rows, v, shown);
            }

            String next = root.optString("nextText", "");
            v.setTextViewText(
                R.id.week_widget_next,
                NextClassWidgetProvider.clip(next.isEmpty() ? "点按打开课表" : next, 46));
        }

        v.setOnClickPendingIntent(
            R.id.week_widget_root,
            NextClassWidgetProvider.openIntent(c, 9004, "tab:schedule", "nuistcampus://widget/week"));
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

    @Override public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String act = intent == null ? "" : intent.getAction();
        if (NextClassWidgetProvider.ACTION_TICK.equals(act)
            || Intent.ACTION_BOOT_COMPLETED.equals(act)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(act)) {
            refresh(c);
        }
    }
}

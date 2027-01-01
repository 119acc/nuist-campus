package life.nuistcampus.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/** 桌面小组件「考试倒计时」：显示最近一场未结束的考试；跨天刷新复用下一节课小组件的时钟闹钟。 */
public class ExamWidgetProvider extends AppWidgetProvider {
    static final String PREFS = "exam_widget_prefs";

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
        int[] ids = mgr.getAppWidgetIds(new ComponentName(c, ExamWidgetProvider.class));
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

    private static JSONObject nthExam(JSONObject root, long now, int index) {
        JSONArray exams = root.optJSONArray("exams");
        if (exams == null) return null;
        int count = 0;
        for (int i = 0; i < exams.length(); i++) {
            JSONObject exam = exams.optJSONObject(i);
            if (exam == null || exam.optLong("endAt", 0) <= now) continue;
            if (count == index) return exam;
            count++;
        }
        return null;
    }

    private static JSONObject nextExam(JSONObject root, long now) {
        return nthExam(root, now, 0);
    }

    private static String dayText(JSONObject exam) {
        try {
            LocalDate day = LocalDate.parse(exam.optString("date", ""));
            long diff = ChronoUnit.DAYS.between(LocalDate.now(), day);
            if (diff <= 0) return "今天";
            return diff + " 天后";
        } catch (Exception e) {
            return "";
        }
    }

    private static RemoteViews build(Context c) {
        JSONObject root = payload(c);
        boolean hasData = root.optBoolean("hasData", false);
        long now = System.currentTimeMillis();
        JSONObject exam = nextExam(root, now);
        JSONObject second = nthExam(root, now, 1);
        String label = "考试倒计时";
        String title;
        String dateLine = "";
        String sub;
        String nextLine = "";
        if (exam != null) {
            title = exam.optString("name", "考试");
            String when = dayText(exam);
            dateLine = exam.optString("dateLabel", "") + " · " + exam.optString("time", "");
            String room = exam.optString("room", "");
            String seat = exam.optString("seat", "");
            sub = when;
            if (!room.isEmpty()) sub += (sub.isEmpty() ? "" : " · ") + room;
            if (!seat.isEmpty()) sub += " · " + seat + " 座";
            if (second != null) {
                nextLine = "下一场 " + second.optString("dateLabel", "") + " "
                    + second.optString("time", "") + " · " + second.optString("name", "考试");
            }
        } else if (hasData) {
            title = "暂无已排考试";
            sub = "点按打开考试安排";
        } else {
            title = "打开 App 同步考试";
            sub = "登录教务后可查看考试倒计时";
        }
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_exam_countdown);
        v.setTextViewText(R.id.exam_widget_label, NextClassWidgetProvider.clip(label, 8));
        v.setTextViewText(R.id.exam_widget_title, NextClassWidgetProvider.clip(title, 24));
        if (dateLine.isEmpty()) {
            v.setViewVisibility(R.id.exam_widget_date, View.GONE);
        } else {
            v.setViewVisibility(R.id.exam_widget_date, View.VISIBLE);
            v.setTextViewText(R.id.exam_widget_date, NextClassWidgetProvider.clip(dateLine, 36));
        }
        v.setTextViewText(R.id.exam_widget_sub, NextClassWidgetProvider.clip(sub, 46));
        if (nextLine.isEmpty()) {
            v.setViewVisibility(R.id.exam_widget_next, View.GONE);
        } else {
            v.setViewVisibility(R.id.exam_widget_next, View.VISIBLE);
            v.setTextViewText(R.id.exam_widget_next, NextClassWidgetProvider.clip(nextLine, 48));
        }
        v.setOnClickPendingIntent(
            R.id.exam_widget_root,
            NextClassWidgetProvider.openIntent(c, 9003, "panel:exams", "nuistcampus://widget/exam"));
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

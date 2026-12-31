package life.nuistcampus.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

/** 课程/任务提醒排程：持久化到 SharedPreferences，开机或更新后可恢复。 */
final class ReminderScheduler {
    static final String PREFS = "reminder_prefs";
    static final String KEY = "alarms";
    static final int MAX = 160;

    private ReminderScheduler() {}

    static void ensureChannel(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null && nm.getNotificationChannel("campus") == null) {
            nm.createNotificationChannel(
                new NotificationChannel("campus", "校园提醒", NotificationManager.IMPORTANCE_DEFAULT));
        }
    }

    static void apply(Context c, String raw) {
        if (raw == null) raw = "[]";
        try {
            c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, raw).commit();
        } catch (Exception ignored) {}
        schedule(c, raw);
    }

    static void restore(Context c) {
        String raw = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "");
        if (!raw.isEmpty()) schedule(c, raw);
    }

    static void clear(Context c) {
        apply(c, "[]");
    }

    private static String clip(String s, int max) {
        if (s == null) return "";
        String v = s.trim();
        return v.length() > max ? v.substring(0, max) : v;
    }

    private static void schedule(Context c, String raw) {
        try {
            ensureChannel(c);
            JSONArray list = new JSONArray(raw);
            AlarmManager am = c.getSystemService(AlarmManager.class);
            long now = System.currentTimeMillis();
            // Android 12+ 用户允许精确闹钟时用 setExactAndAllowWhileIdle，提醒不再被 Doze 延迟。
            boolean exact = Build.VERSION.SDK_INT < 31;
            if (Build.VERSION.SDK_INT >= 31) {
                try {
                    exact = am != null && am.canScheduleExactAlarms();
                } catch (Exception ignored) {}
            }
            for (int i = 0; i < MAX; i++) {
                Intent intent = new Intent(c, Reminder.class).putExtra("index", i);
                JSONObject t = list.optJSONObject(i);
                long at = t == null ? 0 : t.optLong("at", 0);
                // 开机恢复/兜底排程时，过期超过 1 分钟的闹钟直接丢弃并取消，避免开机后集中补发旧通知。
                if (t != null && (at <= 0 || at < now - 60000L)) t = null;
                if (t != null) {
                    intent.putExtra("title", t.optString("label", "校园提醒"));
                    intent.putExtra("heading", clip(t.optString("title", ""), 90));
                    intent.putExtra("body", clip(t.optString("body", ""), 160));
                    intent.putExtra("route", clip(t.optString("route", ""), 260));
                }
                PendingIntent op = PendingIntent.getBroadcast(
                    c, i, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
                if (t == null) am.cancel(op);
                else if (exact) {
                    try {
                        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, op);
                    } catch (SecurityException se) {
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, op);
                    }
                } else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, op);
            }
        } catch (Exception e) {
            android.util.Log.e("Connect", "Reminder unavailable", e);
        }
    }
}

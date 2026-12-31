package life.nuistcampus.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.text.Html;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;

/** 关注词后台检查：约每 3 小时本机抓取公告栏列表，命中关键词时发本地通知（无服务器）。 */
final class NoticeWatch {
    static final String PREFS = "notice_watch";
    static final String ACTION = "life.nuistcampus.app.WATCH_CHECK";
    private static final long INTERVAL_MS = 3L * 3600_000L;
    private static final String[] SOURCES = {"jxks.htm", "dzsw.htm", "xyhd.htm", "zsjy.htm"};
    private static final int REQ = 7201;

    private NoticeWatch() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void configure(Context c, boolean enabled, String keywordsJson) {
        SharedPreferences p = prefs(c);
        JSONArray arr = new JSONArray();
        try {
            JSONArray raw = new JSONArray(keywordsJson == null ? "[]" : keywordsJson);
            for (int i = 0; i < raw.length() && arr.length() < 8; i++) {
                String w = raw.optString(i, "").trim();
                if (w.isEmpty() || w.length() > 12) continue;
                boolean dup = false;
                for (int j = 0; j < arr.length(); j++) if (w.equals(arr.optString(j))) dup = true;
                if (!dup) arr.put(w);
            }
        } catch (Exception ignored) {}
        // 没有关注词时即使开启也不排程，避免每 3 小时空转耗电。
        boolean active = enabled && arr.length() > 0;
        boolean was = p.getBoolean("enabled", false);
        SharedPreferences.Editor edit = p.edit()
            .putBoolean("enabled", active)
            .putString("keywords", arr.toString());
        // 重新开启时清空已见记录，下一次检查只建立基线，不把历史通知一次性推给用户。
        if (active && !was) edit.putString("seen", "");
        edit.apply();
        if (active) {
            if (!was) scheduleAt(c, System.currentTimeMillis() + 10 * 60_000L);
        } else {
            cancel(c);
        }
    }

    static void restore(Context c) {
        if (prefs(c).getBoolean("enabled", false))
            scheduleAt(c, System.currentTimeMillis() + 10 * 60_000L);
    }

    private static PendingIntent pending(Context c) {
        Intent i = new Intent(c, NoticeWatchReceiver.class).setAction(ACTION);
        return PendingIntent.getBroadcast(
            c, REQ, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void cancel(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am != null) am.cancel(pending(c));
    }

    static void scheduleAt(Context c, long trigger) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        try {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pending(c));
        } catch (Exception e) {
            am.set(AlarmManager.RTC_WAKEUP, trigger, pending(c));
        }
    }

    static void scheduleNext(Context c) {
        if (prefs(c).getBoolean("enabled", false))
            scheduleAt(c, System.currentTimeMillis() + INTERVAL_MS);
    }

    private static String matchAttr(String attrs, String name) {
        Matcher m = Pattern.compile("\\b" + name + "=\"([^\"]*)\"", Pattern.CASE_INSENSITIVE).matcher(attrs);
        return m.find() ? m.group(1) : null;
    }

    private static String plain(String html) {
        try {
            return Html.fromHtml(html == null ? "" : html, Html.FROM_HTML_MODE_LEGACY).toString().trim();
        } catch (Exception e) {
            return html == null ? "" : html.replaceAll("<[^>]+>", " ").trim();
        }
    }

    /** 抓取关注栏目列表：新条目的 URL 与标题；首次运行只建立已见基线。 */
    static void run(Context c) {
        SharedPreferences p = prefs(c);
        List<String> keywords = new ArrayList<>();
        try {
            JSONArray arr = new JSONArray(p.getString("keywords", "[]"));
            for (int i = 0; i < arr.length(); i++) {
                String w = arr.optString(i, "").trim().toLowerCase(Locale.ROOT);
                if (!w.isEmpty()) keywords.add(w);
            }
        } catch (Exception ignored) {}
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        try {
            JSONArray arr = new JSONArray(p.getString("seen", "[]"));
            for (int i = 0; i < arr.length(); i++) seen.add(arr.optString(i));
        } catch (Exception ignored) {}
        boolean firstRun = seen.isEmpty();
        List<String[]> fresh = new ArrayList<>();
        Pattern blockRe = Pattern.compile(
            "<span[^>]*class=\"[^\"]*\\bbtt\\b[^\"]*\"[^>]*>[\\s\\S]*?<a\\b([^>]*)>([\\s\\S]*?)</a>",
            Pattern.CASE_INSENSITIVE);
        // 4 个栏目并发抓取并设总时限，避免顺序请求在弱网时超过广播接收器时限。
        List<String> pages = new ArrayList<>();
        java.util.concurrent.ExecutorService pool =
            java.util.concurrent.Executors.newFixedThreadPool(SOURCES.length);
        try {
            List<java.util.concurrent.Future<String>> futures = new ArrayList<>();
            for (String path : SOURCES) {
                final String target = "https://bulletin.nuist.edu.cn/" + path;
                futures.add(pool.submit(() -> BulletinHttp.fetch(target)));
            }
            for (java.util.concurrent.Future<String> f : futures) {
                String html = "";
                try {
                    html = f.get(12, java.util.concurrent.TimeUnit.SECONDS);
                } catch (Exception ignored) {}
                pages.add(html == null ? "" : html);
            }
        } finally {
            pool.shutdownNow();
        }
        for (int i = 0; i < SOURCES.length; i++) {
            String path = SOURCES[i];
            String baseUrl = "https://bulletin.nuist.edu.cn/" + path;
            String html = pages.get(i);
            if (html == null || html.isEmpty()) continue;
            Matcher m = blockRe.matcher(html);
            while (m.find()) {
                String attrs = m.group(1);
                String href = matchAttr(attrs, "href");
                if (href == null || href.startsWith("javascript:")) continue;
                String title = matchAttr(attrs, "title");
                if (title == null || title.trim().isEmpty()) title = m.group(2);
                title = plain(title);
                if (title.isEmpty()) continue;
                String url;
                try {
                    url = new URL(new URL(baseUrl), href).toString();
                } catch (Exception e) {
                    continue;
                }
                if (!url.startsWith("https://bulletin.nuist.edu.cn/")) continue;
                if (!seen.add(url)) continue;
                fresh.add(new String[] {url, title});
            }
        }
        while (seen.size() > 300) {
            Iterator<String> it = seen.iterator();
            it.next();
            it.remove();
        }
        try {
            p.edit()
                .putString("seen", new JSONArray(seen).toString())
                .putLong("lastAt", System.currentTimeMillis())
                .apply();
        } catch (Exception ignored) {}
        if (firstRun || keywords.isEmpty()) return;
        for (String[] item : fresh) {
            String lower = item[1].toLowerCase(Locale.ROOT);
            boolean hit = false;
            for (String k : keywords) {
                if (lower.contains(k)) {
                    hit = true;
                    break;
                }
            }
            if (hit) notifyHit(c, item[1], item[0]);
        }
    }

    private static void notifyHit(Context c, String title, String url) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null || !nm.areNotificationsEnabled()) return;
        ReminderScheduler.ensureChannel(c);
        Intent open = new Intent(c, MainActivity.class)
            .setAction("life.nuistcampus.app.WATCH")
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        try {
            open.putExtra("route", "notice:" + URLEncoder.encode(url, "UTF-8"));
        } catch (Exception e) {
            return;
        }
        int hash = Math.abs(url.hashCode());
        open.setData(Uri.parse("nuistcampus://watch/" + hash));
        PendingIntent pi = PendingIntent.getActivity(
            c, 8000 + (hash % 1000), open,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        String body = title.length() > 90 ? title.substring(0, 90) + "…" : title;
        Notification n = new Notification.Builder(c, "campus")
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle("信大校园 · 关注通知")
            .setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setCategory(Notification.CATEGORY_RECOMMENDATION)
            .setContentIntent(pi)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .build();
        try {
            nm.notify(8100 + (hash % 500), n);
        } catch (Exception ignored) {}
    }
}

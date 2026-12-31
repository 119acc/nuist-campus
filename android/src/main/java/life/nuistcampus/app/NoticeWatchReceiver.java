package life.nuistcampus.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 关注词后台检查定时触发：后台线程抓取公告栏并安排下一次检查。 */
public class NoticeWatchReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        if (!NoticeWatch.prefs(c).getBoolean("enabled", false)) return;
        final PendingResult pending = goAsync();
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                NoticeWatch.run(app);
            } catch (Exception ignored) {
            } finally {
                NoticeWatch.scheduleNext(app);
                pending.finish();
            }
        }, "notice-watch").start();
    }
}

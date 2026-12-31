package life.nuistcampus.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 开机/应用更新后恢复上次排好的本机提醒。 */
public class ReminderBootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        String action = i == null ? "" : i.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
            || "android.intent.action.QUICKBOOT_POWERON".equals(action)) {
            final PendingResult pending = goAsync();
            final Context app = c.getApplicationContext();
            new Thread(() -> {
                try { ReminderScheduler.restore(app); }
                catch (Exception ignored) {}
                try { NoticeWatch.restore(app); }
                catch (Exception ignored) {}
                finally { pending.finish(); }
            }, "reminder-restore").start();
        }
    }
}

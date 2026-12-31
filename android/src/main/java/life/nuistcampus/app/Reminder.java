package life.nuistcampus.app;

import android.app.*;
import android.content.*;
import android.net.Uri;

/** 本地闹钟触发：展示具体提醒标题与说明，点击直达对应课表日期或详情面板。 */
public class Reminder extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        ReminderScheduler.ensureChannel(c);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null || !nm.areNotificationsEnabled()) return;

        int index = i.getIntExtra("index", 0);
        String heading = i.getStringExtra("heading");
        String label = i.getStringExtra("title");
        String body = i.getStringExtra("body");
        String route = i.getStringExtra("route");
        if (heading == null || heading.trim().isEmpty()) heading = label != null ? label : "校园提醒";
        if (body == null || body.trim().isEmpty()) body = "打开信大校园查看详情";

        Intent openApp = new Intent(c, MainActivity.class)
            .setAction("life.nuistcampus.app.REMIND")
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (route != null && !route.isEmpty()) openApp.putExtra("route", route);
        openApp.setData(Uri.parse("nuistcampus://remind/" + (route != null ? route.hashCode() : index)));
        PendingIntent click = PendingIntent.getActivity(
            c, 1000 + index, openApp, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        Notification n = new Notification.Builder(c, "campus")
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle("信大校园 · " + heading)
            .setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setCategory(Notification.CATEGORY_REMINDER)
            .setContentIntent(click)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .build();
        nm.notify(1000 + index, n);
    }
}

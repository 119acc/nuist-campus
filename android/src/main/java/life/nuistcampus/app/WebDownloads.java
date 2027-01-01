package life.nuistcampus.app;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.CookieManager;
import android.webkit.MimeTypeMap;
import android.webkit.URLUtil;
import android.webkit.WebSettings;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;

/** 校内网页附件下载：同域携带 Cookie / Referer，保存到「下载」文件夹并在通知栏提示。 */
final class WebDownloads {
    private static final ExecutorService POOL = Executors.newFixedThreadPool(2);
    private static final AtomicLong SEQ = new AtomicLong();

    private WebDownloads() {}

    static void start(
        final Activity act,
        String url,
        String contentDisposition,
        String mime,
        String preferredName,
        String referer
    ) {
        Uri u = Uri.parse(url == null ? "" : url);
        if (!WebPolicy.isSafeWebUri(u)) {
            Toast.makeText(act, "下载地址无效", Toast.LENGTH_SHORT).show();
            return;
        }
        String raw = (preferredName != null && !preferredName.trim().isEmpty())
            ? preferredName
            : URLUtil.guessFileName(url, contentDisposition, mime);
        String safe = raw.replaceAll("[\\\\/:*?\"<>|\\r\\n]", "_").replaceAll("^\\.+", "").trim();
        if (safe.isEmpty()) safe = "campus-file";
        if (safe.length() > 110) safe = safe.substring(0, 110);
        String mimeGuess = mime;
        if (mimeGuess == null || mimeGuess.isEmpty()) {
            mimeGuess = MimeTypeMap.getSingleton().getMimeTypeFromExtension(
                MimeTypeMap.getFileExtensionFromUrl(url == null ? "" : url).toLowerCase(Locale.ROOT)
            );
        }
        final String finalName = safe;
        final String finalMime =
            (mimeGuess != null && !mimeGuess.isEmpty()) ? mimeGuess : "application/octet-stream";
        String ck = null;
        try {
            ck = CookieManager.getInstance().getCookie(url);
        } catch (Exception ignored) {}
        final String cookieHdr = ck;
        final String refererUrl = referer;
        Toast.makeText(act, "开始下载「" + finalName + "」…", Toast.LENGTH_SHORT).show();
        POOL.execute(() -> {
            try {
                Uri savedUri = null;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, finalName);
                    cv.put(MediaStore.Downloads.MIME_TYPE, finalMime);
                    cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    cv.put(MediaStore.Downloads.IS_PENDING, 1);
                    savedUri = act.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (savedUri == null) throw new IOException("无法创建下载文件");
                    try {
                        writeHttpToStream(act, url, cookieHdr, refererUrl, act.getContentResolver().openOutputStream(savedUri));
                        cv.clear();
                        cv.put(MediaStore.Downloads.IS_PENDING, 0);
                        act.getContentResolver().update(savedUri, cv, null, null);
                    } catch (Exception ex) {
                        act.getContentResolver().delete(savedUri, null, null);
                        throw ex;
                    }
                } else {
                    File dir = act.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir == null) dir = act.getFilesDir();
                    File outFile = new File(dir, finalName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        writeHttpToStream(act, url, cookieHdr, refererUrl, fos);
                    }
                    try {
                        android.media.MediaScannerConnection.scanFile(
                            act, new String[]{outFile.getAbsolutePath()}, new String[]{finalMime}, null
                        );
                    } catch (Exception ignored) {}
                }
                final Uri openUri = savedUri;
                act.runOnUiThread(() -> {
                    Toast.makeText(act, "下载完成：" + finalName + "（已保存到「下载」文件夹）", Toast.LENGTH_LONG).show();
                    try {
                        NotificationManager nm = act.getSystemService(NotificationManager.class);
                        if (nm != null && nm.areNotificationsEnabled()) {
                            Intent view = new Intent(Intent.ACTION_VIEW, openUri)
                                .setDataAndType(openUri, finalMime)
                                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                            PendingIntent pi = PendingIntent.getActivity(
                                act,
                                (int) (SEQ.incrementAndGet()) + 6000,
                                view,
                                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                            );
                            Notification n = new Notification.Builder(act, "campus")
                                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                                .setContentTitle("下载完成 · 信大校园")
                                .setContentText(finalName + " · 点击查看")
                                .setAutoCancel(true)
                                .setContentIntent(pi)
                                .build();
                            nm.notify((int) (System.currentTimeMillis() % 1000000) + 20000, n);
                        }
                    } catch (Exception ignored) {}
                });
            } catch (Exception e) {
                android.util.Log.w("CampusDownload", "download failed: " + e.getMessage());
                act.runOnUiThread(() -> Toast.makeText(
                    act,
                    "下载失败（" + (e.getMessage() == null ? "网络异常" : e.getMessage()) + "），可点工具栏「浏览器」打开下载",
                    Toast.LENGTH_LONG
                ).show());
            }
        });
    }

    private static void writeHttpToStream(
        Activity act, String url, String cookie, String referer, OutputStream out
    ) throws IOException {
        if (out == null) throw new IOException("输出流不可用");
        HttpURLConnection c = null;
        try {
            String cur = url;
            String originHost = Uri.parse(url == null ? "" : url).getHost();
            String refererHost = referer == null ? null : Uri.parse(referer).getHost();
            for (int hop = 0; hop < 5; hop++) {
                URL u = new URL(cur);
                c = (HttpURLConnection) u.openConnection();
                c.setConnectTimeout(12000);
                c.setReadTimeout(30000);
                c.setInstanceFollowRedirects(false);
                c.setRequestProperty("User-Agent", WebSettings.getDefaultUserAgent(act));
                // 仅在同域请求时携带 Cookie / Referer，避免跟随跨域重定向时泄露校内会话。
                if (cookie != null && !cookie.isEmpty() && originHost != null && originHost.equalsIgnoreCase(u.getHost()))
                    c.setRequestProperty("Cookie", cookie);
                if (referer != null && referer.startsWith("http") && refererHost != null && refererHost.equalsIgnoreCase(u.getHost()))
                    c.setRequestProperty("Referer", referer);
                int code = c.getResponseCode();
                if (code >= 300 && code < 400) {
                    String loc = c.getHeaderField("Location");
                    c.disconnect();
                    c = null;
                    if (loc == null) throw new IOException("重定向地址为空");
                    cur = new URL(u, loc).toString();
                    Uri check = Uri.parse(cur);
                    if (!WebPolicy.isSafeWebUri(check)) throw new IOException("不安全的重定向地址");
                    continue;
                }
                if (code < 200 || code >= 300) throw new IOException("HTTP " + code);
                try (InputStream in = c.getInputStream()) {
                    byte[] buf = new byte[16384];
                    long total = 0;
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        total += n;
                        if (total > 50L * 1024L * 1024L) throw new IOException("文件超过 50MB 上限");
                        out.write(buf, 0, n);
                    }
                    out.flush();
                }
                return;
            }
            throw new IOException("重定向次数过多");
        } finally {
            if (c != null) c.disconnect();
        }
    }
}

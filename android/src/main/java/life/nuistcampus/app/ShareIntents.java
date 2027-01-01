package life.nuistcampus.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.widget.Toast;
import java.io.File;
import java.io.FileOutputStream;
import java.util.Locale;

/** 系统分享：文本与 Canvas 生成的 PNG（通过 ShareFileProvider 授权读取）。 */
final class ShareIntents {
    private ShareIntents() {}

    static void shareText(final Activity act, final String title, final String text) {
        if (text == null || text.trim().isEmpty() || text.length() > 4000) return;
        final String subject = (title == null || title.trim().isEmpty())
            ? "信大校园" : title.substring(0, Math.min(80, title.length()));
        act.runOnUiThread(() -> {
            try {
                Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain")
                    .putExtra(Intent.EXTRA_SUBJECT, subject)
                    .putExtra(Intent.EXTRA_TEXT, text);
                act.startActivity(Intent.createChooser(send, "分享通知"));
            } catch (Exception e) {
                Toast.makeText(act, "未找到可分享的应用", Toast.LENGTH_SHORT).show();
            }
        });
    }

    static boolean shareImage(final Activity act, final String dataUrl, final String filename, final String text) {
        if (dataUrl == null || dataUrl.length() > 9000000) return false;
        final String prefix = "data:image/png;base64,";
        if (!dataUrl.startsWith(prefix)) return false;
        try {
            byte[] png = android.util.Base64.decode(dataUrl.substring(prefix.length()), android.util.Base64.DEFAULT);
            if (png == null || png.length == 0 || png.length > 6000000) return false;
            String safe = (filename == null || filename.trim().isEmpty())
                ? "campus-share.png"
                : filename.replaceAll("[\\\\/:*?\"<>|\\r\\n]", "_");
            if (!safe.toLowerCase(Locale.ROOT).endsWith(".png")) safe = safe + ".png";
            File dir = new File(act.getCacheDir(), "share");
            if (!dir.exists() && !dir.mkdirs()) return false;
            File out = new File(dir, safe);
            try (FileOutputStream fos = new FileOutputStream(out)) {
                fos.write(png);
            }
            final Uri uri = Uri.parse("content://" + ShareFileProvider.AUTHORITY + "/" + Uri.encode(safe));
            final String shareText = (text == null || text.trim().isEmpty())
                ? "信大校园" : (text.length() > 200 ? text.substring(0, 200) : text);
            act.runOnUiThread(() -> {
                try {
                    Intent send = new Intent(Intent.ACTION_SEND).setType("image/png")
                        .putExtra(Intent.EXTRA_STREAM, uri)
                        .putExtra(Intent.EXTRA_TEXT, shareText)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    send.setClipData(ClipData.newRawUri("课表图片", uri));
                    act.startActivity(Intent.createChooser(send, "分享图片"));
                } catch (Exception e) {
                    Toast.makeText(act, "未找到可分享的应用", Toast.LENGTH_SHORT).show();
                }
            });
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}

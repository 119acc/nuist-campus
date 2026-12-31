package life.nuistcampus.app;

import android.net.Uri;
import java.util.Locale;

/** WebView 与下载共用的 URL / 域名策略。 */
final class WebPolicy {
    private WebPolicy() {}

    static boolean nuistHost(String host) {
        if (host == null) return false;
        host = host.toLowerCase(Locale.ROOT);
        return host.equals("nuist.edu.cn") || host.endsWith(".nuist.edu.cn");
    }

    static boolean isSafeWebUri(Uri u) {
        if (u == null) return false;
        String s = u.getScheme(), h = u.getHost();
        if (s == null || !(s.equalsIgnoreCase("http") || s.equalsIgnoreCase("https"))) return false;
        if (h == null || h.isEmpty() || u.getUserInfo() != null) return false;
        int p = u.getPort();
        return p == -1 || (s.equalsIgnoreCase("http") && p == 80) || (s.equalsIgnoreCase("https") && p == 443);
    }

    /** 内嵌浏览器只承载学校域名与校园邮箱 SSO 跳转域，其余外链交系统浏览器。 */
    static boolean allowedSiteHost(String host) {
        if (host == null) return false;
        host = host.toLowerCase(Locale.ROOT);
        return nuistHost(host)
            || host.equals("exmail.qq.com") || host.endsWith(".exmail.qq.com")
            || host.equals("qqmail.com") || host.endsWith(".qqmail.com");
    }

    static boolean isDownloadUrl(Uri u) {
        if (u == null || u.getPath() == null) return false;
        return u.getPath().toLowerCase(Locale.ROOT)
            .matches(".*\\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z|apk|mp4|mp3)$");
    }

    static boolean isJwxtHost(String url) {
        try {
            String h = Uri.parse(url == null ? "" : url).getHost();
            return h != null && h.equalsIgnoreCase("jwxt.nuist.edu.cn");
        } catch (Exception e) {
            return false;
        }
    }
}

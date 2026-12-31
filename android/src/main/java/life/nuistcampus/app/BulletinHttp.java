package life.nuistcampus.app;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.zip.GZIPInputStream;

/** 读取学校公告栏公开页面（仅 bulletin.nuist.edu.cn，HTTPS，不携带 Cookie）。 */
final class BulletinHttp {
    private BulletinHttp() {}

    static String fetch(String url) {
        try {
            if (url == null || url.length() > 600) return "";
            java.net.URI p = new java.net.URI(url);
            if (!"https".equalsIgnoreCase(p.getScheme()) || p.getUserInfo() != null || p.getPort() != -1
                || !"bulletin.nuist.edu.cn".equalsIgnoreCase(p.getHost())) return "";
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            try {
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(6000);
                c.setReadTimeout(9000);
                c.setRequestProperty("Accept", "text/html,application/xhtml+xml");
                c.setRequestProperty("User-Agent",
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36");
                int st = c.getResponseCode();
                if (st < 200 || st >= 300) return "";
                byte[] raw;
                try (InputStream input = c.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = input.read(buf)) > 0) {
                        if (out.size() + n > 1600000) return "";
                        out.write(buf, 0, n);
                    }
                    raw = out.toByteArray();
                }
                // 公告栏主机可能返回无 Content-Encoding 头的 gzip 内容，按魔数判断。
                if (raw.length > 2 && (raw[0] & 0xff) == 0x1f && (raw[1] & 0xff) == 0x8b) {
                    try (GZIPInputStream gz = new GZIPInputStream(new ByteArrayInputStream(raw));
                         ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = gz.read(buf)) > 0) {
                            if (out.size() + n > 1600000) return "";
                            out.write(buf, 0, n);
                        }
                        return new String(out.toByteArray(), StandardCharsets.UTF_8);
                    }
                }
                return new String(raw, StandardCharsets.UTF_8);
            } finally {
                c.disconnect();
            }
        } catch (Exception e) {
            return "";
        }
    }
}

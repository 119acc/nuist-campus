package life.nuistcampus.app;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.webkit.CookieManager;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.zip.GZIPInputStream;
import org.json.JSONObject;

/**
 * 教务成绩 / 考试安排只读查询：
 * 复用 WebView 中已登录的教务 Cookie（不保存账号密码），协议参考金智 EMAP 应用的公开接口。
 *
 * 注意：教务的会话 Cookie（如 JSESSIONID）常见 Path=/jwapp，必须传实际 /jwapp/... 请求地址
 * 给 CookieManager.getCookie，传站点根路径 "/" 会取不到这些 Cookie。
 */
final class EduQuery {
    private static final String HOST = "jwxt.nuist.edu.cn";
    private static final String BASE = "https://" + HOST;
    private static final String UA =
        "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

    private EduQuery() {}

    /** 返回原始 JSON 字符串；失败返回 {"error":"AUTH"|"NET"|"TIMEOUT"|"BAD","stage":"...","status":...}。 */
    static String fetch(Context ctx, String kind, String termCode) {
        String index;
        String query;
        String body;
        if ("scores".equals(kind)) {
            index = BASE + "/jwapp/sys/cjcx/*default/index.do?EMAP_LANG=zh";
            query = BASE + "/jwapp/sys/cjcx/modules/cjcx/xscjcx.do";
            body = "querySetting="
                + enc("[{\"name\":\"SFYX\",\"caption\":\"是否有效\",\"builder\":\"m_value_equal\",\"linkOpt\":\"AND\",\"value\":\"1\"}]")
                + "&*json=1&*order=" + enc("-XNXQDM,-KCH,-KXH") + "&pageSize=1000&pageNumber=1";
        } else if ("exams".equals(kind)) {
            String code = termCode == null ? "" : termCode.trim();
            if (!code.matches("\\d{4}-\\d{4}-[12]")) return error("BAD", "term", 0);
            index = BASE + "/jwapp/sys/studentWdksapApp/*default/index.do?EMAP_LANG=zh";
            query = BASE + "/jwapp/sys/studentWdksapApp/WdksapController/cxxsksap.do";
            String param = "{\"XNXQDM\":\"" + code + "\",\"*order\":\"-KSRQ,-KSSJMS\"}";
            body = "requestParamStr=" + enc(param);
        } else {
            return error("BAD", "kind", 0);
        }
        String cookie = collectCookies(index, query);
        if (cookie.isEmpty()) return error("AUTH", "cookie", 0);
        return request(cookie, index, query, body);
    }

    /** CookieManager 需在主线程调用；先取根路径再取实际 /jwapp 地址，后者覆盖前者，同一响应内就近路径优先。 */
    private static String collectCookies(String indexUrl, String queryUrl) {
        final String[] urls = new String[] {
            BASE + "/",
            indexUrl.replaceFirst("^https://", "http://"),
            queryUrl.replaceFirst("^https://", "http://"),
            indexUrl,
            queryUrl,
        };
        final String[] out = {""};
        Runnable task = () -> {
            Map<String, String> merged = new LinkedHashMap<>();
            try {
                CookieManager cm = CookieManager.getInstance();
                for (String u : urls) {
                    String raw = null;
                    try {
                        raw = cm.getCookie(u);
                    } catch (Exception ignored) {}
                    if (raw == null || raw.isEmpty()) continue;
                    // 同一个 Cookie 头里更具体的路径排在前，重复名称只取第一个。
                    Map<String, String> perUrl = new LinkedHashMap<>();
                    for (String part : raw.split(";")) {
                        int eq = part.indexOf('=');
                        if (eq <= 0) continue;
                        String name = part.substring(0, eq).trim();
                        String value = part.substring(eq + 1).trim();
                        if (!name.isEmpty() && !perUrl.containsKey(name)) perUrl.put(name, value);
                    }
                    merged.putAll(perUrl);
                }
            } catch (Exception ignored) {}
            out[0] = joinCookies(merged);
        };
        if (Looper.myLooper() == Looper.getMainLooper()) {
            task.run();
        } else {
            CountDownLatch latch = new CountDownLatch(1);
            new Handler(Looper.getMainLooper()).post(() -> {
                try {
                    task.run();
                } finally {
                    latch.countDown();
                }
            });
            try {
                latch.await(2, TimeUnit.SECONDS);
            } catch (InterruptedException ignored) {}
        }
        return out[0];
    }

    private static String joinCookies(Map<String, String> map) {
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, String> e : map.entrySet()) {
            if (sb.length() > 0) sb.append("; ");
            sb.append(e.getKey()).append('=').append(e.getValue());
        }
        return sb.toString();
    }

    private static void parseJar(String jar, Map<String, String> into) {
        if (jar == null || jar.isEmpty()) return;
        for (String part : jar.split(";")) {
            int eq = part.indexOf('=');
            if (eq <= 0) continue;
            String name = part.substring(0, eq).trim();
            String value = part.substring(eq + 1).trim();
            if (!name.isEmpty()) into.put(name, value);
        }
    }

    /** 把响应里的 Set-Cookie 合并进请求 Cookie（后续 POST 需要首页可能新下发的会话 Cookie）。 */
    private static String mergeSetCookies(String jar, HttpURLConnection c) {
        try {
            Map<String, String> map = new LinkedHashMap<>();
            parseJar(jar, map);
            Map<String, List<String>> headers = c.getHeaderFields();
            if (headers != null) {
                for (Map.Entry<String, List<String>> e : headers.entrySet()) {
                    String key = e.getKey();
                    if (key == null || !key.equalsIgnoreCase("Set-Cookie") || e.getValue() == null)
                        continue;
                    for (String sc : e.getValue()) {
                        if (sc == null) continue;
                        String[] parts = sc.split(";");
                        String pair = parts[0] == null ? "" : parts[0].trim();
                        int eq = pair.indexOf('=');
                        if (eq <= 0) continue;
                        String name = pair.substring(0, eq).trim();
                        String value = pair.substring(eq + 1).trim();
                        boolean expired = false;
                        for (int k = 1; k < parts.length; k++) {
                            String attr = parts[k] == null ? "" : parts[k].trim().toLowerCase(Locale.ROOT);
                            if (attr.matches("max-age\\s*=\\s*0+")) {
                                expired = true;
                                break;
                            }
                        }
                        if (expired) {
                            map.remove(name);
                            continue;
                        }
                        if (!name.isEmpty()) map.put(name, value);
                    }
                }
            }
            return joinCookies(map);
        } catch (Exception e) {
            return jar;
        }
    }

    private static String request(String cookie, String indexUrl, String queryUrl, String body) {
        String jar = cookie;
        try {
            // 先访问应用首页建立 EMAP 应用会话：跟随教务域名内的跳转，逐跳合并 Cookie。
            String current = indexUrl;
            boolean indexOk = false;
            for (int hop = 0; hop < 5; hop++) {
                HttpURLConnection idx = open(current, jar, null, "GET", null, false);
                int st;
                String location;
                try {
                    st = idx.getResponseCode();
                    jar = mergeSetCookies(jar, idx);
                    location = idx.getHeaderField("Location");
                } finally {
                    idx.disconnect();
                }
                if (st == 401 || st == 403) return error("AUTH", "index", st);
                if (st >= 300 && st < 400) {
                    if (location == null || location.isEmpty()) return error("BAD", "index_redirect", st);
                    URL next = new URL(new URL(current), location);
                    String host = next.getHost() == null ? "" : next.getHost().toLowerCase(Locale.ROOT);
                    String path = next.getPath() == null ? "" : next.getPath().toLowerCase(Locale.ROOT);
                    if (path.contains("authserver/login") || host.startsWith("authserver."))
                        return error("AUTH", "index", st);
                    if (!host.equals(HOST)
                        || !("https".equalsIgnoreCase(next.getProtocol()) || "http".equalsIgnoreCase(next.getProtocol())))
                        return error("NET", "index_redirect", st);
                    current = next.toString();
                    continue;
                }
                if (st < 200 || st >= 300) return error("NET", "index", st);
                indexOk = true;
                break;
            }
            if (!indexOk) return error("NET", "index_loop", 0);

            HttpURLConnection c = open(queryUrl, jar, indexUrl, "POST", body, true);
            try {
                int st = c.getResponseCode();
                if (st == 401 || st == 403 || (st >= 300 && st < 400)) return error("AUTH", "post", st);
                if (st < 200 || st >= 300) return error("NET", "post", st);
                String text = read(c, 3000000);
                if (text == null) return error("BAD", "post_read", st);
                String t = text.trim();
                if (!t.startsWith("{")) {
                    String lower = t.toLowerCase(Locale.ROOT);
                    boolean loginPage = lower.contains("casloginform")
                        || lower.contains("authserver/login")
                        || lower.contains("<html")
                        || lower.contains("<!doctype");
                    return error(loginPage ? "AUTH" : "BAD", "post_body", st);
                }
                JSONObject o;
                try {
                    o = new JSONObject(t);
                } catch (Exception e) {
                    return error("BAD", "post_json", st);
                }
                if (o.has("error")) return error(o.optString("error", "BAD"), "post", st);
                return t;
            } finally {
                c.disconnect();
            }
        } catch (java.net.SocketTimeoutException e) {
            return error("TIMEOUT", "net", 0);
        } catch (Exception e) {
            return error("NET", "net", 0);
        }
    }

    private static HttpURLConnection open(
        String url, String cookie, String referer, String method, String body, boolean xhr
    ) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(8000);
        c.setReadTimeout(15000);
        c.setRequestMethod(method);
        c.setRequestProperty("User-Agent", UA);
        c.setRequestProperty("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8");
        if (xhr) {
            c.setRequestProperty("Accept", "application/json, text/javascript, */*; q=0.01");
            c.setRequestProperty("X-Requested-With", "XMLHttpRequest");
            c.setRequestProperty("Origin", BASE);
        } else {
            c.setRequestProperty("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8");
        }
        if (referer != null) c.setRequestProperty("Referer", referer);
        if (cookie != null && !cookie.isEmpty()) c.setRequestProperty("Cookie", cookie);
        if (body != null) {
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8");
            c.setFixedLengthStreamingMode(bytes.length);
            try (OutputStream out = c.getOutputStream()) {
                out.write(bytes);
            }
        }
        return c;
    }

    private static String read(HttpURLConnection c, int limit) throws Exception {
        byte[] raw;
        try (InputStream input = c.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = input.read(buf)) > 0) {
                if (out.size() + n > limit) return null;
                out.write(buf, 0, n);
            }
            raw = out.toByteArray();
        }
        if (raw.length > 2 && (raw[0] & 0xff) == 0x1f && (raw[1] & 0xff) == 0x8b) {
            try (GZIPInputStream gz = new GZIPInputStream(new ByteArrayInputStream(raw));
                 ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = gz.read(buf)) > 0) {
                    if (out.size() + n > limit) return null;
                    out.write(buf, 0, n);
                }
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            }
        }
        return new String(raw, StandardCharsets.UTF_8);
    }

    private static String enc(String s) {
        try {
            return java.net.URLEncoder.encode(s, "UTF-8");
        } catch (Exception e) {
            return s;
        }
    }

    private static String error(String code, String stage, int status) {
        try {
            JSONObject o = new JSONObject();
            o.put("error", code);
            if (stage != null) o.put("stage", stage);
            if (status > 0) o.put("status", status);
            return o.toString();
        } catch (Exception e) {
            return "{\"error\":\"" + code + "\"}";
        }
    }
}

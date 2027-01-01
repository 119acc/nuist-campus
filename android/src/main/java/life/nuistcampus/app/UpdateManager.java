package life.nuistcampus.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import org.json.JSONObject;

/**
 * 应用内更新下载与安装：
 * - 只允许从本仓库 GitHub Releases 下载；
 * - 校验文件大小、SHA-256、包名、versionCode 与签名证书后才允许打开系统安装器；
 * - 不静默安装，最终由系统安装器让用户确认。
 */
final class UpdateManager {
    static final String APK_NAME = "NUIST-Campus.apk";
    private static final String ALLOWED_PREFIX =
        "https://github.com/119acc/nuist-campus/releases/download/";
    private static final long MAX_SIZE = 150L * 1024 * 1024;
    private static final Object LOCK = new Object();

    private static volatile String state = "idle";
    private static volatile int progress = 0;
    private static volatile String message = "";
    private static volatile boolean running = false;

    private UpdateManager() {}

    static File updateDir(Context c) {
        File dir = new File(c.getFilesDir(), "updates");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    static File updateFile(Context c) {
        return new File(updateDir(c), APK_NAME);
    }

    static String stateJson() {
        try {
            JSONObject o = new JSONObject();
            o.put("state", state);
            o.put("progress", progress);
            o.put("message", message);
            o.put("fileName", APK_NAME);
            return o.toString();
        } catch (Exception e) {
            return "{\"state\":\"error\",\"progress\":0,\"message\":\"状态读取失败\"}";
        }
    }

    /** 根据当前应用签名证书标识安装渠道：debug 升级包返回 "debug"，正式包返回 "release"。 */
    static String channel(Context c) {
        try {
            PackageInfo pi = c.getPackageManager().getPackageInfo(
                c.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
            if (pi.signingInfo != null) {
                Signature[] sigs = pi.signingInfo.hasMultipleSigners()
                    ? pi.signingInfo.getApkContentsSigners()
                    : pi.signingInfo.getSigningCertificateHistory();
                if (sigs != null) {
                    CertificateFactory cf = CertificateFactory.getInstance("X.509");
                    for (Signature sig : sigs) {
                        X509Certificate cert = (X509Certificate) cf.generateCertificate(
                            new ByteArrayInputStream(sig.toByteArray()));
                        String subject = cert.getSubjectDN().getName();
                        if (subject != null && subject.contains("CN=Android Debug")) return "debug";
                    }
                }
            }
        } catch (Exception ignored) {}
        return "release";
    }

    static boolean start(Activity act, String url, String fileName, String sha256, long expectedSize) {
        if (url == null || !url.startsWith(ALLOWED_PREFIX) || !url.startsWith("https://")) return false;
        if (expectedSize <= 0 || expectedSize > MAX_SIZE) return false;
        synchronized (LOCK) {
            if (running) return false;
            running = true;
            state = "downloading";
            progress = 0;
            message = "正在下载更新…";
        }
        final Context app = act.getApplicationContext();
        final String digest = sha256 == null ? "" : sha256.trim().toLowerCase(Locale.ROOT);
        new Thread(() -> download(app, url, digest, expectedSize), "update-download").start();
        return true;
    }

    private static void download(Context app, String url, String expectedSha, long expectedSize) {
        File dir = updateDir(app);
        File part = new File(dir, APK_NAME + ".part");
        File dest = updateFile(app);
        try {
            if (part.exists()) part.delete();
            if (dest.exists()) dest.delete();
            String current = url;
            for (int hop = 0; hop < 6; hop++) {
                URL u = new URL(current);
                String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
                if (!(host.equals("github.com") || host.endsWith(".githubusercontent.com"))) {
                    throw new IOException("下载地址不在允许的域名内");
                }
                HttpURLConnection c = (HttpURLConnection) u.openConnection();
                c.setConnectTimeout(15000);
                c.setReadTimeout(30000);
                c.setInstanceFollowRedirects(false);
                c.setRequestProperty("User-Agent", "nuist-campus-updater");
                c.setRequestProperty("Accept", "application/octet-stream");
                int code;
                try {
                    code = c.getResponseCode();
                    if (code >= 300 && code < 400) {
                        String loc = c.getHeaderField("Location");
                        if (loc == null || loc.isEmpty()) throw new IOException("重定向地址为空");
                        current = new URL(u, loc).toString();
                        continue;
                    }
                    if (code < 200 || code >= 300) throw new IOException("HTTP " + code);
                    long total = c.getContentLengthLong();
                    if (total > 0 && total != expectedSize) throw new IOException("安装包大小与 Release 不一致");
                    MessageDigest md = MessageDigest.getInstance("SHA-256");
                    long read = 0;
                    try (InputStream in = c.getInputStream();
                         FileOutputStream out = new FileOutputStream(part)) {
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = in.read(buf)) > 0) {
                            read += n;
                            if (read > MAX_SIZE) throw new IOException("安装包超过大小限制");
                            out.write(buf, 0, n);
                            md.update(buf, 0, n);
                            if (total > 0) progress = (int) Math.min(99, read * 100 / total);
                        }
                        out.flush();
                    }
                    if (read != expectedSize) throw new IOException("安装包大小校验失败");
                    String hex = hex(md.digest());
                    if (!expectedSha.isEmpty() && !expectedSha.equals(hex)) {
                        throw new IOException("安装包 SHA-256 校验失败");
                    }
                    if (!part.renameTo(dest)) throw new IOException("无法保存安装包");
                    String check = verifyApk(app, dest);
                    if (!"OK".equals(check)) {
                        dest.delete();
                        synchronized (LOCK) {
                            state = "error";
                            progress = 0;
                            message = checkMessage(check);
                            running = false;
                        }
                        return;
                    }
                    synchronized (LOCK) {
                        state = "ready";
                        progress = 100;
                        message = "下载完成，可安装更新";
                        running = false;
                    }
                    return;
                } finally {
                    c.disconnect();
                }
            }
            throw new IOException("重定向次数过多");
        } catch (Exception e) {
            try {
                if (part.exists()) part.delete();
            } catch (Exception ignored) {}
            synchronized (LOCK) {
                state = "error";
                progress = 0;
                message = e.getMessage() == null ? "下载失败，请稍后重试" : e.getMessage();
                running = false;
            }
        }
    }

    private static String hex(byte[] bytes) {
        StringBuilder sb = new StringBuilder();
        for (byte b : bytes) sb.append(String.format(Locale.ROOT, "%02x", b & 0xff));
        return sb.toString();
    }

    private static Set<String> signerDigests(PackageInfo info) {
        Set<String> out = new TreeSet<>();
        try {
            if (info == null) return out;
            Signature[] sigs = null;
            if (info.signingInfo != null) {
                sigs = info.signingInfo.hasMultipleSigners()
                    ? info.signingInfo.getApkContentsSigners()
                    : info.signingInfo.getSigningCertificateHistory();
            }
            // 极少数机型 getPackageArchiveInfo 只回填旧版 signatures 字段，作为兼容兜底。
            if ((sigs == null || sigs.length == 0) && info.signatures != null) {
                sigs = info.signatures;
            }
            if (sigs == null) return out;
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            for (Signature sig : sigs) out.add(hex(md.digest(sig.toByteArray())));
        } catch (Exception ignored) {}
        return out;
    }

    /** 校验安装包：包名、版本号与签名证书必须与当前应用一致且版本号更高。 */
    static String verifyApk(Context c, File apk) {
        if (apk == null || !apk.isFile()) return "NO_FILE";
        try {
            PackageManager pm = c.getPackageManager();
            PackageInfo archive = pm.getPackageArchiveInfo(
                apk.getAbsolutePath(), PackageManager.GET_SIGNING_CERTIFICATES);
            if (archive != null && archive.signingInfo == null) {
                // 部分 ROM 的 archive 解析只填充旧版 signatures 字段，补一次兼容读取。
                PackageInfo legacy = pm.getPackageArchiveInfo(
                    apk.getAbsolutePath(), PackageManager.GET_SIGNATURES);
                if (legacy != null) archive.signatures = legacy.signatures;
            }
            if (archive == null || archive.packageName == null) return "INVALID_APK";
            if (!c.getPackageName().equals(archive.packageName)) return "INVALID_APK";
            PackageInfo current = pm.getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
            if (current.signingInfo == null) {
                PackageInfo legacy = pm.getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNATURES);
                if (legacy != null) current.signatures = legacy.signatures;
            }
            if (archive.getLongVersionCode() <= current.getLongVersionCode()) return "ALREADY_LATEST";
            Set<String> a = signerDigests(archive);
            Set<String> b = signerDigests(current);
            if (a.isEmpty() || b.isEmpty() || !a.equals(b)) return "SIGNATURE_MISMATCH";
            return "OK";
        } catch (Exception e) {
            return "INVALID_APK";
        }
    }

    static String checkMessage(String code) {
        switch (code) {
            case "SIGNATURE_MISMATCH":
                return "安装包签名与当前版本不一致，请打开 GitHub Releases 手动下载对应安装包";
            case "ALREADY_LATEST":
                return "安装包版本未高于当前版本";
            case "NO_FILE":
                return "安装包不存在，请重新下载";
            default:
                return "安装包无效，请重新下载";
        }
    }

    /** 清空已下载安装包与状态，用于安装失败后重新下载（下载进行中不处理）。 */
    static void reset(Context c) {
        synchronized (LOCK) {
            if (running) return;
            state = "idle";
            progress = 0;
            message = "";
        }
        try {
            File f = updateFile(c);
            if (f.exists()) f.delete();
            File part = new File(updateDir(c), APK_NAME + ".part");
            if (part.exists()) part.delete();
        } catch (Exception ignored) {}
    }

    /** 打开系统安装器；返回 OK / NEED_PERMISSION / SIGNATURE_MISMATCH / ALREADY_LATEST / INVALID_APK / NO_FILE。 */
    static String install(Activity act) {
        File dest = updateFile(act);
        String check = verifyApk(act, dest);
        if (!"OK".equals(check)) return check;
        try {
            if (Build.VERSION.SDK_INT >= 26 && !act.getPackageManager().canRequestPackageInstalls()) {
                act.runOnUiThread(() -> {
                    try {
                        Intent s = new Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + act.getPackageName()));
                        act.startActivity(s);
                    } catch (Exception e) {
                        try {
                            act.startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS));
                        } catch (Exception ignored) {}
                    }
                });
                return "NEED_PERMISSION";
            }
            final Uri uri = Uri.parse("content://" + UpdateFileProvider.AUTHORITY + "/" + APK_NAME);
            final Intent install = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            install.setClipData(ClipData.newRawUri("安装包", uri));
            act.runOnUiThread(() -> {
                try {
                    for (String pkg : new String[]{
                        "com.android.packageinstaller", "com.google.android.packageinstaller"
                    }) {
                        try {
                            act.grantUriPermission(pkg, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        } catch (Exception ignored) {}
                    }
                    act.startActivity(install);
                } catch (Exception e) {
                    Toast.makeText(act, "无法打开系统安装器，请前往 GitHub Releases 手动下载", Toast.LENGTH_LONG).show();
                }
            });
            return "OK";
        } catch (Exception e) {
            return "INVALID_APK";
        }
    }
}

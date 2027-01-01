package life.nuistcampus.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 应用锁：使用系统生物识别 / 锁屏密码保护本地课表与成绩。
 * 只保存是否开启的偏好，不保存任何密码；冷启动或离开超过 30 秒后回到前台时验证。
 */
final class AppLock {
    private static final String PREFS = "app_lock_prefs";
    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_RELOCK_MS = "relock_ms";
    private static final String KEY_SECURE_FLAG = "secure_flag";
    private static final long DEFAULT_RELOCK_MS = 30_000L;

    private final MainActivity host;
    private View overlay;
    private TextView hintView;
    private Button resetButton;
    private CancellationSignal cancellation;
    private volatile long backgroundAt = 0;
    private final AtomicBoolean showing = new AtomicBoolean(false);
    private boolean prompting = false;
    private boolean promptedForOverlay = false;

    AppLock(MainActivity host) {
        this.host = host;
    }

    private SharedPreferences prefs() {
        return host.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    boolean enabled() {
        return prefs().getBoolean(KEY_ENABLED, false);
    }

    long relockMs() {
        long v = prefs().getLong(KEY_RELOCK_MS, DEFAULT_RELOCK_MS);
        return (v == 0L || v == 30_000L || v == 60_000L || v == 300_000L) ? v : DEFAULT_RELOCK_MS;
    }

    boolean setLockDelay(int ms) {
        if (!(ms == 0 || ms == 30000 || ms == 60000 || ms == 300000)) return false;
        prefs().edit().putLong(KEY_RELOCK_MS, (long) ms).apply();
        return true;
    }

    boolean secureFlag() {
        return prefs().getBoolean(KEY_SECURE_FLAG, false);
    }

    boolean setSecureFlag(boolean on) {
        prefs().edit().putBoolean(KEY_SECURE_FLAG, on).apply();
        host.runOnUiThread(() -> applySecureFlag(on && enabled()));
        return true;
    }

    private void applySecureFlag(boolean on) {
        try {
            if (on) {
                host.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            } else {
                host.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            }
        } catch (Exception ignored) {}
    }

    /** 是否有可用的锁屏密码 / 生物识别能力。 */
    boolean available() {
        try {
            KeyguardManager km = host.getSystemService(KeyguardManager.class);
            boolean secure = km != null && km.isDeviceSecure();
            if (!secure) return false;
            if (Build.VERSION.SDK_INT >= 29) return true;
            return host.getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT);
        } catch (Exception e) {
            return false;
        }
    }

    boolean setEnabled(boolean on) {
        if (on && !available()) return false;
        prefs().edit().putBoolean(KEY_ENABLED, on).apply();
        if (on) {
            // 刚在设置页开启时不立刻弹验证，下次启动或离开达到延迟时间后再验证。
            backgroundAt = SystemClock.elapsedRealtime();
            host.runOnUiThread(() -> applySecureFlag(secureFlag()));
        } else {
            host.runOnUiThread(() -> {
                applySecureFlag(false);
                dismiss();
            });
        }
        return true;
    }

    void onActivityStopped() {
        if (enabled()) backgroundAt = SystemClock.elapsedRealtime();
    }

    void onActivityStarted(boolean coldStart) {
        if (!enabled()) return;
        applySecureFlag(secureFlag());
        if (coldStart) {
            backgroundAt = SystemClock.elapsedRealtime();
            lockNow();
            return;
        }
        if (!showing.get() && backgroundAt > 0
            && SystemClock.elapsedRealtime() - backgroundAt > relockMs()) {
            lockNow();
        }
    }

    boolean isLocked() {
        return showing.get();
    }

    /** 首次进入前台时自动拉起一次验证；用户取消后不重复打扰，由遮罩按钮手动重试。 */
    void onActivityResumed() {
        if (showing.get() && !prompting && !promptedForOverlay) startPrompt();
    }

    /** 立即弹出锁定遮罩并验证；须在主线程调用。 */
    void lockNow() {
        if (host.container == null || showing.get()) return;
        showing.set(true);
        promptedForOverlay = false;
        buildOverlay();
        host.container.addView(overlay, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        host.container.bringChildToFront(overlay);
        if (host.web != null) host.web.setVisibility(View.INVISIBLE);
        overlay.postDelayed(this::startPrompt, 160);
    }

    private int dp(int value) {
        return Math.round(value * host.getResources().getDisplayMetrics().density);
    }

    private void buildOverlay() {
        boolean dark = host.barsDark;
        int bg = dark ? 0xff0a1424 : 0xffeef3fa;
        int ink = dark ? 0xffecf3ff : 0xff132238;
        int muted = dark ? 0xff91a6c7 : 0xff62738c;
        int accent = dark ? 0xff63adff : 0xff1464d8;
        int accentInk = dark ? 0xff081c3a : 0xffffffff;

        FrameLayout root = new FrameLayout(host);
        root.setBackgroundColor(bg);
        root.setClickable(true);
        root.setFocusable(true);

        LinearLayout col = new LinearLayout(host);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(dp(28), dp(28), dp(28), dp(28));

        ImageView icon = new ImageView(host);
        icon.setImageResource(R.mipmap.ic_launcher);
        int iconSize = dp(76);
        col.addView(icon, new LinearLayout.LayoutParams(iconSize, iconSize));

        TextView title = new TextView(host);
        title.setText("信大校园已锁定");
        title.setTextSize(20);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(ink);
        title.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        tp.topMargin = dp(16);
        col.addView(title, tp);

        hintView = new TextView(host);
        hintView.setText("验证指纹或锁屏密码后继续使用");
        hintView.setTextSize(13);
        hintView.setTextColor(muted);
        hintView.setGravity(Gravity.CENTER);
        hintView.setLineSpacing(dp(2), 1f);
        LinearLayout.LayoutParams hp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        hp.topMargin = dp(8);
        col.addView(hintView, hp);

        Button unlock = new Button(host);
        unlock.setText("验证解锁");
        unlock.setAllCaps(false);
        unlock.setTextSize(15);
        unlock.setTextColor(accentInk);
        unlock.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(accent);
        shape.setCornerRadius(dp(14));
        unlock.setBackground(shape);
        unlock.setPadding(dp(26), 0, dp(26), 0);
        unlock.setMinHeight(dp(46));
        unlock.setMinimumHeight(0);
        unlock.setMinWidth(0);
        unlock.setMinimumWidth(0);
        unlock.setOnClickListener(v -> startPrompt());
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        bp.topMargin = dp(22);
        col.addView(unlock, bp);

        // 系统锁屏/指纹被移除或调起失败时的兜底出口，避免用户被锁在应用外。
        resetButton = new Button(host);
        resetButton.setText("关闭应用锁并解锁");
        resetButton.setAllCaps(false);
        resetButton.setTextSize(13);
        resetButton.setTextColor(muted);
        resetButton.setBackgroundColor(0x00000000);
        resetButton.setVisibility(View.GONE);
        resetButton.setOnClickListener(v -> {
            prefs().edit().putBoolean(KEY_ENABLED, false).apply();
            dismiss();
        });
        LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        rp.topMargin = dp(6);
        col.addView(resetButton, rp);

        TextView note = new TextView(host);
        note.setText("取消验证不会显示内容，可随时再次点击验证");
        note.setTextSize(11);
        note.setTextColor(muted);
        note.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams np = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        np.topMargin = dp(12);
        col.addView(note, np);

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.gravity = Gravity.CENTER;
        root.addView(col, lp);
        overlay = root;
    }

    private void startPrompt() {
        if (!showing.get() || prompting) return;
        promptedForOverlay = true;
        if (!available()) {
            if (hintView != null) hintView.setText("系统未设置锁屏密码或指纹，无法验证");
            if (resetButton != null) resetButton.setVisibility(View.VISIBLE);
            return;
        }
        prompting = true;
        try {
            BiometricPrompt.Builder builder = new BiometricPrompt.Builder(host)
                .setTitle("解锁信大校园")
                .setSubtitle("验证身份后查看课表与成绩");
            if (Build.VERSION.SDK_INT >= 30) {
                builder.setAllowedAuthenticators(
                    BiometricManager.Authenticators.BIOMETRIC_WEAK
                        | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
            } else if (Build.VERSION.SDK_INT >= 29) {
                builder.setDeviceCredentialAllowed(true);
            } else {
                builder.setNegativeButton("取消", host.getMainExecutor(), (dialog, which) -> {});
            }
            BiometricPrompt prompt = builder.build();
            cancellation = new CancellationSignal();
            prompt.authenticate(cancellation, host.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    prompting = false;
                    host.runOnUiThread(AppLock.this::dismiss);
                }

                @Override public void onAuthenticationError(int errorCode, CharSequence errString) {
                    prompting = false;
                    host.runOnUiThread(() -> {
                        if (showing.get() && hintView != null) {
                            hintView.setText("验证未通过，请再次点击「验证解锁」");
                        }
                    });
                }

                @Override public void onAuthenticationFailed() {
                    // 系统验证面板会继续等待重试，这里保持遮罩不变。
                }
            });
        } catch (Exception e) {
            prompting = false;
            if (hintView != null) hintView.setText("无法调起系统验证，请稍后重试");
            if (resetButton != null) resetButton.setVisibility(View.VISIBLE);
        }
    }

    /** 验证成功或关闭应用锁后移除遮罩；须在主线程调用。 */
    private void dismiss() {
        showing.set(false);
        prompting = false;
        promptedForOverlay = false;
        if (cancellation != null) {
            try {
                cancellation.cancel();
            } catch (Exception ignored) {}
            cancellation = null;
        }
        if (overlay != null) {
            try {
                host.container.removeView(overlay);
            } catch (Exception ignored) {}
            overlay = null;
        }
        hintView = null;
        resetButton = null;
        if (host.web != null) host.web.setVisibility(View.VISIBLE);
        backgroundAt = 0;
    }
}

# 信大校园部署与重建

## 运行条件

- Web 构建：Node.js 22+。
- Android 构建：JDK 17+（推荐 21）、Android SDK Platform 36、Build Tools 36.0.0。
- 网页版校历代理（`/api/calendar`）：本机需安装 Python 3 与 Playwright（`pip install playwright && playwright install msedge` 或 `chromium`），仅本地开发/预览使用；Android 版不依赖该代理。
- 静态部署 `dist/` 时，通知公告浏览器端可能受公告站 CORS 限制，建议使用 Android 版或直接打开官网。

## 重建 Web 应用

```powershell
npm.cmd install
npm.cmd test
npm.cmd run build
node serve.mjs
```

浏览器访问 `http://127.0.0.1:18329/`。Windows 也可双击 `start.vbs`。服务只监听 `127.0.0.1`，空闲一小时后退出。

## Android

当前版本：`1.10.1`（versionCode 25），包名 `life.nuistcampus.app`，应用名「信大校园」。

### Android 15/16 系统 UI 适配

- 全面屏（edge-to-edge）：`setDecorFitsSystemWindows(false)` 并延伸到刘海/挖孔（`LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS`），由 `OnApplyWindowInsetsListener` 统一计算系统栏 + 挖孔 + 输入法内边距；分屏/折叠屏尺寸变化不重建 Activity（`configChanges` 含 `smallestScreenSize|screenLayout`）。
- 系统栏：关闭状态栏/导航栏强制对比度遮罩；Android 15+ 上 `setStatusBarColor` 失效时，系统栏区域颜色改由容器背景承担（官网覆盖页使用页面表面色）。
- 启动页：Android 12+ 主题使用自适应图标 `@mipmap/ic_launcher`，冷启动首帧的状态栏/导航栏图标明暗与主题一致。
- 返回手势：显式开启 `enableOnBackInvokedCallback`，Android 13+ 走 `OnBackInvokedCallback` 接管返回。

### Android Studio（推荐）

1. 先执行 `npm.cmd run build` 生成最新 `dist/`（Gradle 将 `dist` 直接作为 assets 打包，不需要手动复制）。
2. 用 Android Studio 打开项目根目录 `D:\AndroidProjects\nuist-campus`，等待 Gradle Sync。
3. 选择 `android` 运行配置，设备选真机或模拟器，点击 Run。
4. `release` 构建类型会在存在 `android/release.properties` 时自动读取发布证书（字段：`storeFile`、`storePassword`、`keyAlias`、`keyPassword`），否则输出未签名包。

### 命令行 Gradle

```powershell
$env:JAVA_HOME = "D:\project_need\jdk-21_windows-x64_bin\jdk-21.0.7"
$env:ANDROID_HOME = "D:\Android\Sdk"
.\gradlew.bat :android:assembleDebug
```

产物：`android/build/outputs/apk/debug/android-debug.apk`。

### 手工打包（发布用，Android 自带工具链）

```powershell
$env:JAVA_HOME = "D:\project_need\jdk-21_windows-x64_bin\jdk-21.0.7"
$env:ANDROID_HOME = "D:\Android\Sdk"
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\build-tools\36.0.0;$env:ANDROID_HOME\platform-tools;$env:Path"
powershell -NoProfile -ExecutionPolicy Bypass -File android\build.ps1
adb install -r android/NUIST-Campus.apk
```

`build.ps1` 会：

- 先执行 `npm run build` 生成最新 `dist/`（加 `-SkipWebBuild` 可跳过）；
- 用 aapt2 / javac / d8 / zipalign / apksigner 手工打包；
- 若 `android/release.properties` 与证书存在，用发布证书签出 `android/NUIST-Campus.apk`；
- 同时用本机 debug 证书签出 `android/NUIST-Campus-upgrade-debug.apk`，供旧 debug 测试包覆盖升级保留数据；
- 构建结束自动清理临时 `build-*` 目录。

脚本内 `$versionCode` / `$versionName` 必须与 `src/version.js`、`package.json`、`android/build.gradle` 保持一致（`tests/services-guide.test.js` 会校验）。

## 权限

- `INTERNET`：加载校园官网与通知公告。
- `POST_NOTIFICATIONS`：本地课程/取件/通知提醒。
- `RECEIVE_BOOT_COMPLETED`：开机后恢复本机提醒（过期超过 1 分钟的闹钟直接丢弃，不补发）与关注词后台检查。
- `SCHEDULE_EXACT_ALARM`：Android 12+ 在用户允许后使用精确闹钟，减少提醒延迟；未允许时自动回退非精确闹钟。
- 不再声明 `CAMERA`；扫码功能与相关依赖已移除。
- 桌面小组件（下一节课 / 今日课表）与长按快捷方式不需要额外权限。
- `ShareFileProvider`（`life.nuistcampus.app.share`）为只读内容提供者，仅共享 `cacheDir/share/` 下的图片，`exported="false"` 且仅通过 `grantUriPermissions` 临时授权。
- `NoticeWatchReceiver`（`exported="false"`）只接收本应用 AlarmManager 触发的关注词检查。
- 包裹通知监听服务受 `BIND_NOTIFICATION_LISTENER_SERVICE` 保护，由用户在系统设置中手动开启。

## 内嵌浏览器与外链边界

- 仅 `nuist.edu.cn` 及其子域、腾讯企业邮箱 SSO 域（`exmail.qq.com`、`qqmail.com`）在 App 内嵌 WebView 打开；其余外链交系统浏览器。
- 下载文件跟随重定向时，仅对同域请求携带 Cookie / Referer。
- 明文 HTTP 全局禁止（`base-config cleartextTrafficPermitted="false"`），仅对学校域名与腾讯企业邮箱 SSO 域放行。

## 静态部署

可以把 `dist/` 部署到独立 HTTPS 域名的根目录（确保 `.js`、`.webmanifest`、`.svg` 的 MIME 正确，`index.html` / `sw.js` 设置 no-cache）。注意网页版没有 Android 原生桥：

- 校园地图、通知原文可通过新标签打开官网；
- 通知列表拉取可能受 CORS 限制，界面会提示打开官网原文；
- 教务一键导入、桌面小组件、快捷方式仅在 Android 版可用。

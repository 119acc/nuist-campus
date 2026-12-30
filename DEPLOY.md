# 信大校园部署与重建

## 运行条件

Android 端独立运行，无需电脑、账号或服务端密钥。网页版需要 Node.js 22+ 才能使用本机校历代理；纯静态部署 `dist/` 时，通知公告浏览器端可能受公告站 CORS 限制，建议使用 Android 版或直接打开官网。

## 重建 Web 应用

```powershell
npm.cmd install
npm.cmd test
npm.cmd run build
node serve.mjs
```

浏览器访问 `http://127.0.0.1:18329/`。Windows 也可双击 `start.vbs`。服务只监听 `127.0.0.1`，空闲一小时后退出。

## Android

环境：JDK 17+（推荐 21）、Android SDK Platform 36、Build Tools 36.0.0。项目根目录已包含 Gradle Wrapper 与 `settings.gradle`、`build.gradle`、`android/build.gradle`。

### Android Studio（推荐）

1. 先执行 `npm.cmd run build` 生成最新 `dist/`（Gradle 将 `dist` 直接作为 assets 打包，不需要手动复制）。
2. 用 Android Studio 打开项目根目录 `D:\AndroidProjects\nuist-campus`，等待 Gradle Sync。
3. 选择 `android` 运行配置，设备选真机或模拟器，点击 Run。

### 命令行 Gradle

```powershell
$env:JAVA_HOME = "D:\project_need\jdk-21_windows-x64_bin\jdk-21.0.7"
$env:ANDROID_HOME = "D:\Android\Sdk"
.\gradlew.bat :android:assembleDebug
```

产物：`android/build/outputs/apk/debug/android-debug.apk`。

### 手工打包（备用）

需要 PATH 中有 `javac`、`jar`，并设置 `ANDROID_HOME`：

```powershell
$env:JAVA_HOME = "D:\project_need\jdk-21_windows-x64_bin\jdk-21.0.7"
$env:ANDROID_HOME = "D:\Android\Sdk"
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\build-tools\36.0.0;$env:ANDROID_HOME\platform-tools;$env:Path"
.\android\build.ps1
adb install -r android/NUIST-Campus.apk
```

- 包名：`life.nuistcampus.app`
- 应用名：信大校园
- 版本：`1.0.0`（versionCode 1）
- Gradle 产物：`android/build/outputs/apk/debug/android-debug.apk`；手工产物：`android/NUIST-Campus.apk`
- 当前为本地调试证书签名，正式发布需要换成独立发布证书并递增版本号。

## 权限

- `INTERNET`：加载校园官网与通知公告。
- `POST_NOTIFICATIONS`：本地课程/取件提醒。
- 不再声明 `CAMERA`；扫码功能与相关依赖已移除。
- 包裹通知监听服务受 `BIND_NOTIFICATION_LISTENER_SERVICE` 保护，由用户在系统设置中手动开启。

## 静态部署

可以把 `dist/` 部署到独立 HTTPS 域名的根目录（确保 `.js`、`.webmanifest`、`.svg` 的 MIME 正确，`index.html` / `sw.js` 设置 no-cache）。注意网页版没有 Android 原生桥：

- 校园地图、通知原文可通过新标签打开官网；
- 通知列表拉取可能受 CORS 限制，界面会提示打开官网原文；
- 教务一键导入仅在 Android 版可用。

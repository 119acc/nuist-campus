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

环境：JDK 21、Android SDK Platform 36、Build Tools 36.0.0。`JAVA_HOME`、`ANDROID_HOME` 和 PATH 需能找到 `javac`、`jar`、`adb` 及 SDK 工具。打包脚本直接调用 SDK 的编译、对齐与签名工具，不需要 Gradle。

```powershell
$env:ANDROID_HOME = "D:\Android\Sdk"
npm.cmd run android
adb install -r android/NUIST-Campus.apk
```

- 包名：`life.nuistcampus.app`
- 应用名：信大校园
- 版本：`1.0.0`（versionCode 1）
- 产物：`android/NUIST-Campus.apk`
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

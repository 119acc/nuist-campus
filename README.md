# 信大校园 · NUIST Campus

面向南京信息工程大学学生的非官方校园信息与生活工具（Android）。基于 [`ethanliaa/nuist-connect`](https://github.com/ethanliaa/nuist-connect)（MIT）另起独立重构，包名 `life.nuistcampus.app`。

**当前版本：v1.4.3（versionCode 11）**

## 下载安装

前往 [**GitHub Releases**](https://github.com/119acc/nuist-campus/releases/latest) 下载 APK：

- `NUIST-Campus.apk`：正式发布签名包。新用户直接安装，或覆盖旧版正式签名包（保留数据）。
- `NUIST-Campus-upgrade-debug.apk`：Debug 签名包。仅用于覆盖升级旧的 debug 测试包以保留数据。

> 两种签名不同，不能交叉覆盖。换签名前请先在 App 内「备份与导出」导出 JSON 备份。

## 功能简介

- **首页**：下一节 / 正在上课与下课倒计时、本周节奏、校历休课自动提示、快递取件卡与待办提醒。
- **课表**：周 / 日视图滑动切换、课程自动配色、教务系统一键导入、Excel / ICS 导入导出。
- **校园**：学校官方地图入口、官方通知聚合与重点摘要、收藏与关键词关注、校历只读查看。
- **生活服务**：官方网页服务统一在 App 内打开；学业办事指南离线文字卡与附件下载；生活 App 检测与商店直达。
- **提醒与工具**：系统上课与日程通知提醒、校园交通与校医院信息、JSON 备份恢复、深色模式。
- **校园邮箱**：内嵌统一认证登录与腾讯企业邮箱适配。

## 本地构建

```bash
npm install
npm test
npm run build
```

Android 构建（需配置本机 JDK / Android SDK）：`./gradlew :android:assembleDebug`，或在 `android` 目录运行 `build.ps1` 打正式签名包。签名密钥与 `release.properties` 不入库。

## 隐私与开源说明

- 课表、提醒与设置保存在设备本地，无自建服务器，不上传个人数据。
- App 不保存统一认证或邮箱密码，登录由学校官方页面完成。
- 本应用为非官方学生工具；学校通知、校历、地图等内容的版权归原作者所有。
- 基于 [`ethanliaa/nuist-connect`](https://github.com/ethanliaa/nuist-connect) 修改重构，遵循 [MIT License](LICENSE)。

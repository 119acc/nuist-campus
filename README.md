# 信大校园 · NUIST Campus

面向南京信息工程大学学生的非官方校园信息与生活工具（Android）。基于 [`ethanliaa/nuist-connect`](https://github.com/ethanliaa/nuist-connect)（MIT）另起独立重构，包名 `life.nuistcampus.app`。

**当前版本：v1.8.1（versionCode 21）**

## 下载安装

前往 [**GitHub Releases**](https://github.com/119acc/nuist-campus/releases/latest) 下载 APK：

- `NUIST-Campus.apk`：正式发布签名包。新用户直接安装，或覆盖旧版正式签名包（保留数据）。
- `NUIST-Campus-upgrade-debug.apk`：Debug 签名包。仅用于覆盖升级旧的 debug 测试包以保留数据。

> 两种签名不同，不能交叉覆盖。换签名前请先在 App 内「备份与导出」导出 JSON 备份。

## 功能简介

- **首页**：下一节 / 正在上课与下课倒计时（南信大 3D 气象楼昼夜双场景卡片，带毛玻璃徽标与上课进度条；全局主题升级为南信大蓝，不再使用松绿色）、本周节奏、校历休课自动提示、快递取件卡与待办提醒、考试/倒计时卡片；应用图标与启动图标采用 3D 气象楼雷达罩主题（含 Android 13+ 单色主题图标层）；支持桌面小组件（下一节课 / 今日课表）与长按快捷方式（课表 / 提醒 / 快递 / 校园）。
- **课表**：周 / 日视图滑动切换、课程自动配色、教务系统一键导入、Excel / ICS 导入导出、一键分享本周课表文字版与图片卡片、历史学期课表查看。
- **成绩与考试**：登录教务后可查询各学期成绩（加权 GPA、学分、未通过门数）与考试安排，并把考试一键加入提醒（仅 Android 原生壳）。
- **校园**：学校官方地图入口、官方通知聚合与重点摘要（覆盖教务、党政、活动、创新创业、招生就业、文件公告、会议、学术报告、科研、学院动态等栏目）、通知翻页加载更多、收藏与关键词关注（可选后台定时检查关注词并通知）、校历只读查看。
- **生活服务**：官方网页服务统一在 App 内打开（外链交系统浏览器）；学业办事指南离线文字卡与附件下载；生活 App 检测与商店直达。
- **提醒与工具**：系统上课与日程通知提醒（到期确认、精确闹钟支持、开机恢复不补发过期闹钟）、校园交通与校医院信息、JSON 备份恢复（逐条校验，坏记录自动丢弃）、深色模式与启动引导。
- **校园邮箱**：内嵌统一认证登录与腾讯企业邮箱适配。

## 本地构建

```bash
npm install
npm test
npm run build
```

Android 构建（需配置本机 JDK / Android SDK）：`./gradlew :android:assembleDebug`，或 `npm run android`（先构建网页再调用 `android/build.ps1` 打正式签名包；脚本会自动读取 `android/release.properties`）。签名密钥与 `release.properties` 不入库。

## 隐私与开源说明

- 课表、提醒与设置保存在设备本地，无自建服务器，不上传个人数据。
- App 不保存统一认证或邮箱密码，登录由学校官方页面完成。
- 本应用为非官方学生工具；学校通知、校历、地图等内容的版权归原作者所有。
- 基于 [`ethanliaa/nuist-connect`](https://github.com/ethanliaa/nuist-connect) 修改重构，遵循 [MIT License](LICENSE)。

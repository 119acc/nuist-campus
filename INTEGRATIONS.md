# 信大校园 · 数据接入与原生桥说明

本项目已移除万能扫码与相机能力，全部校园服务改为点击直达。以下是当前保留/新增的接入方式与边界。

## 1. 校园地图

- 地址：`https://map.nuist.edu.cn/`（学校官方 3D 校园 GIS）
- 地图站点设置了 `Content-Security-Policy: frame-ancestors 'self' https://www.nuist.edu.cn`，不能在第三方页面用 iframe 嵌入。
- Android 通过顶部覆盖 WebView 打开完整页面：`Connect.openSite(url, title)` → `MainActivity.openSite()`。
- 仅 `nuist.edu.cn` 及其子域、腾讯企业邮箱 SSO 域（`exmail.qq.com`、`qqmail.com`）在 App 内嵌打开（`allowedSiteHost`）；其余外链（包括应用商店下载页）交给系统浏览器 `external()`。顶部提供「返回应用」和「浏览器」按钮。
- 下载文件跟随重定向时仅对同域请求携带 Cookie / Referer，避免把校内会话泄露给第三方。
- 覆盖层 WebView 各自处理 `onRenderProcessGone`，渲染进程异常时关闭对应窗口并提示，不再让整个应用崩溃。
- 网页版退化为新标签打开官网。
- `siteWeb` 与主 WebView、教务覆盖窗相互独立；返回键优先关闭当前覆盖窗。

## 2. 官网通知公告

- 来源：`https://bulletin.nuist.edu.cn/` 信息公告栏。
- 栏目：
  - 学生关注：教学考试 `jxks.htm` + 党政事务 `dzsw.htm` + 校园活动 `xyhd.htm` + 招生就业 `zsjy.htm`
  - 全部（`index.htm`）、教学考试、党政事务、校园活动、创新创业、招生就业、文件公告（`wjgg.htm`）、会议通知（`hytz2.htm`）、学术报告（`xsbg.htm`）、科研信息（`kyxx.htm`）、学院动态（`xydt.htm`）、其他
- 读取：主 WebView 调用 `Connect.fetchTextAsync(url, token)`，原生在后台线程池请求后通过 `window.__nativeFetch(token)` 回调，再由 `fetchTextResult(token)` 取回；原生仅允许 `https://bulletin.nuist.edu.cn/`，不携带任何 Cookie，超时 6s/9s，响应上限 1.6MB。禁止在 JS 线程同步等待网络。
- 导出：`Connect.saveTextFile(name, mime, content)` 通过系统文件选择器保存 JSON 备份与 ICS 课表；主线程回调见 `MainActivity.onActivityResult`。
- 提醒：`ReminderScheduler` 持久化最近一次排程到 `reminder_prefs`，`ReminderBootReceiver` 在开机/应用更新后恢复；最多排 160 条，JS 侧对上课提醒滚动排未来 35 天。恢复/排程时丢弃并取消已过期超过 1 分钟的闹钟，避免开机集中补发旧通知。
- 排程同步：JS 侧对排程内容做指纹比较，只有提醒列表真正变化时才调用 `Connect.schedule()`；并在前台每 10 分钟 / 回到前台时检查一次滚动窗口。
- 到期确认：`data.ackAlarmsAt` 记录最近一次在提醒中心确认过期提醒的时间，首页铃铛只在出现「新到期且未查看」的提醒时抖动。
- 数据校验：备份恢复（`parseBackup`）与本机加载（`normalizeLoaded`）都会逐条 `sanitizeCourse()`，缺少周次/星期/时间或时间倒挂的坏记录直接丢弃；渲染层对 `schedule()` 加兜底；启动失败页提供「清除本地数据并重试」。
- 公告站对移动 UA 返回另一套移动版页面；原生请求使用桌面 UA 读取标准列表页，并兼容无 `Content-Encoding` 头的 gzip 响应（按 gzip 魔数判断）。
- 解析在 `src/official.js` 的 `parseBulletinList()` 中完成，结果按日期排序并把「假期 / 校历 / 教学」等标记为重要；首页「校园快讯」优先展示假期/重要通知。
- 缓存：`data.noticeCache[category]`，30 分钟内不重复请求；保存于本机加密 IndexedDB。
- 点击通知：Android 调用 `Connect.openSite()` 在 App 内打开学校官网原文；网页版新标签打开。
- 官网结构变化时解析结果为空，界面提示「未能读取官网通知」并提供重试/官网原文入口。

## 3. 校园服务直达

定义在 `src/official.js` 的 `CAMPUS_LINKS`，统一由 `ctx.openCampus()` / `ctx.openOfficial()` 处理：

| 入口 | 地址 |
| --- | --- |
| 校园地图 | `https://map.nuist.edu.cn/` |
| 教务系统 | `https://jwxt.nuist.edu.cn/` |
| 融合门户 | `https://i.nuist.edu.cn/` |
| 校历 | `https://i.nuist.edu.cn/qljfwapp/sys/lwSchoolCalendar/schoolYearCalendar.do` |
| 图书馆 | `https://lib.nuist.edu.cn/` |
| 校园邮箱 | `https://mail.nuist.edu.cn/` |
| 通知公告 | `https://bulletin.nuist.edu.cn/` |
| VPN | `https://client.vpn.nuist.edu.cn/enlink/sso/login` |
| 就业网 | `https://nuist.91job.org.cn/` |

## 4. 校园生活 App 直达

定义在 `src/adapters.js` 的 `lifeApps`，点击后通过 `Connect.launch(pkg)` 直接启动已安装 App：

- 趣智校园 `com.klcxkj.zqxy`（饮水/洗浴）
- 胖乖生活 `com.qiekj.user`（洗衣）
- 学习通 `com.chaoxing.mobile`（课堂签到）
- 7MA 出行：打开微信 `com.tencent.mm`，在微信内打开「7MA出行」小程序

仅允许包名白名单；不传递任何二维码链接或账号令牌。设备未识别到系统应用商店时，官方下载页（`sj.qq.com`）交系统浏览器打开。

## 5. 教务一键导入

沿用原项目实现，未改动接口脚本：

-  `public/adaptors/nuist.js` 为拾光课程表原版 NUIST 适配脚本（MIT）。
- 独立 `eduWeb` 覆盖窗口 + `SHIM_JS` + `NativeBridge`（`SgBridge`）与原项目一致。`SgBridge` 现在仅在教务域名（`jwxt.nuist.edu.cn`）注入，统一身份认证等页面不暴露原生桥；`runEduScript()` 也要求当前页面位于教务域名。
- 用户登录并打开课表后，手动点底部「一键导入」；失败不关窗。
- 导入面板卸载（返回或点遮罩关闭）时，JS 侧会调用 `Connect.eduClose()` 同步关闭原生教务窗口，避免教务结果回传时 `window.__onEduResult` 已注销导致结果静默丢失。
- 来源与许可：`ShiGuangSchedule/shiguang_warehouse`，`Copyright (c) 2025 星河欲转`，MIT，详见 `THIRD-PARTY-NOTICES.md`。

### 5.1 成绩与考试查询（只读）

- 原生 `EduQuery.fetch(context, kind, termCode)`：复用 WebView 已登录的 `jwxt.nuist.edu.cn` Cookie（不保存账号密码）。Cookie 必须按实际 `/jwapp/...` 请求地址和 http/https 两种地址分别读取 `CookieManager.getCookie` 再合并，因为教务会话 Cookie 常见 `Path=/jwapp`，只查站点根路径会漏掉；首页 GET 会跟随教务域名内重定向（跳到 `authserver` 判未登录）并把响应的 `Set-Cookie` 合并进后续 POST。先 GET 对应 EMAP 应用首页建立应用会话，再带 `Referer` POST 查询接口；未登录（401/403/3xx/登录 HTML）返回 `{"error":"AUTH","stage":...,"status":...}`，超时返回 `TIMEOUT`，网络/格式错误返回 `NET`/`BAD`。
  - 成绩：`POST /jwapp/sys/cjcx/modules/cjcx/xscjcx.do`，`querySetting=[{"name":"SFYX",...}]`、`*json=1`、`pageSize=1000`。
  - 考试：`POST /jwapp/sys/studentWdksapApp/WdksapController/cxxsksap.do`，`requestParamStr={"XNXQDM":"2026-2027-1","*order":"-KSRQ,-KSSJMS"}`。
- 桥接：`Connect.eduQuery(kind, termCode, token)` 异步执行，完成后回调 `window.__nativeEduQuery(token)`；JS 用 `Connect.eduQueryResult(token)` 取回结果（60 秒自动清理）。`Connect.eduLogin()`（返回 boolean）打开「教务登录」窗口（复用 `eduWeb.openEdu(true)`，完成后点「完成，返回应用」或按返回键关闭），关闭时原生 flush Cookie 并回调 `window.__eduLoginClosed(ok)`，成绩/考试面板收到后自动重试查询。
- JS 归一化在 `src/edu-data.js`（纯函数，有单测）；界面在 `src/EduPanels.jsx`（`scores` / `exams` 面板）。

## 6. 桌面小组件与快捷方式

- 桌面小组件 `NextClassWidgetProvider`（`res/layout/widget_next_class.xml`）显示「正在上课 / 下一节课」的课程、时间与地点；主界面 JS 在课表或时间变化时调用 `Connect.updateWidget(payloadJSON)`，原生写入 `widget_prefs` 并刷新所有小组件。点击小组件打开主界面并切到课表页。
- 桌面小组件 `TodayScheduleWidgetProvider`（`res/layout/widget_today_schedule.xml`）显示今日最多 4 节课（时间、课程、教室）；数据取自同一份 payload 的 `dateLabel` 与 `today` 数组，无数据时显示「今日无课」。
- payload 结构：`{label, title, sub, dateLabel, today:[{t,n,r}]}`（上限 4000 字符）。小组件支持深色模式资源（`res/layout-night/`、`res/drawable-night/`）。
- 长按图标快捷方式（`res/xml/shortcuts.xml`）：课表、提醒中心、快递取件、校园，通过 `route` extra 走 `captureRouteIntent` → `Connect.consumeRoute()` → `handleRoute()`；`Connect.updateShortcut(label, route)` 可动态更新 id 为 `next-class` 的课表快捷方式。
- 路由前缀：`tab:`（home / schedule / campus / profile）、`schedule:YYYY-MM-DD`、`panel:`（alerts / parcels）、`parcel:<id>`、`notice:<encoded url>`。

### 6.1 关注词后台检查

- JS 调用 `Connect.setWatchCheck(enabled, keywordsJson)` → `NoticeWatch.configure()`：启用时约每 3 小时（`AlarmManager.setAndAllowWhileIdle`）由 `NoticeWatchReceiver` 抓取公告栏 4 个学生关注栏目列表；首次运行只建立已见基线，命中关键词时发本地通知（点击带 `notice:<url>` 路由打开对应通知）。关闭或无网络时静默跳过；数据仅存本机 `notice_watch` SharedPreferences。

### 6.2 分享图片与精确闹钟

- `Connect.shareImage(dataUrl, filename, text)`：把 Canvas 生成的 PNG 写入 `cacheDir/share/`，通过只读 `ShareFileProvider`（authority `life.nuistcampus.app.share`）授权给系统分享面板；网页版回退为下载 PNG。
- `Connect.exactAlarmStatus()` / `Connect.requestExactAlarm()`：Android 12+ 查询/跳转「允许精确闹钟」设置；`ReminderScheduler` 在允许时使用 `setExactAndAllowWhileIdle`，否则回退 `setAndAllowWhileIdle`。
- `Connect.openNotifySettings()`：直接打开本应用的系统通知设置页。

## 8. 已移除的扫码能力

- 删除 `Scanner.jsx`、`Jump.jsx`、`handoff.js`、`tests/handoff.test.js`
- 移除 `jsqr` 依赖
- 移除 `MainActivity` 中相机权限请求、`CAMERA` 权限声明、扫码桥接 `openCampusLink`、`onPermissionRequest` 视频采集
- 移除「万能扫码」面板、扫码历史、`autoOpen` 偏好设置
- 底部导航第三项从「万能扫码」改为「校园」

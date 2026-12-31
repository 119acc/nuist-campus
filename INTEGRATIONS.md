# 信大校园 · 数据接入与原生桥说明

本项目已移除万能扫码与相机能力，全部校园服务改为点击直达。以下是当前保留/新增的接入方式与边界。

## 1. 校园地图

- 地址：`https://map.nuist.edu.cn/`（学校官方 3D 校园 GIS）
- 地图站点设置了 `Content-Security-Policy: frame-ancestors 'self' https://www.nuist.edu.cn`，不能在第三方页面用 iframe 嵌入。
- Android 通过顶部覆盖 WebView 打开完整页面：`Connect.openSite(url, title)` → `MainActivity.openSite()`。
- 仅允许 `https` + `nuist.edu.cn` 或其子域；非校内链接交给系统浏览器。顶部提供「返回应用」和「浏览器」按钮。
- 网页版退化为新标签打开官网。
- `siteWeb` 与主 WebView、教务覆盖窗相互独立；返回键优先关闭当前覆盖窗。

## 2. 官网通知公告

- 来源：`https://bulletin.nuist.edu.cn/` 信息公告栏。
- 栏目：
  - 学生关注：教学考试 `jxks.htm` + 党政事务 `dzsw.htm` + 校园活动 `xyhd.htm` + 招生就业 `zsjy.htm`
  - 全部、教学考试、党政事务、校园活动、创新创业、招生就业、其他
- 读取：主 WebView 调用 `Connect.fetchTextAsync(url, token)`，原生在后台线程池请求后通过 `window.__nativeFetch(token)` 回调，再由 `fetchTextResult(token)` 取回；原生仅允许 `https://bulletin.nuist.edu.cn/`，不携带任何 Cookie，超时 6s/9s，响应上限 1.6MB。禁止在 JS 线程同步等待网络。
- 导出：`Connect.saveTextFile(name, mime, content)` 通过系统文件选择器保存 JSON 备份与 ICS 课表；主线程回调见 `MainActivity.onActivityResult`。
- 提醒：`ReminderScheduler` 持久化最近一次排程到 `reminder_prefs`，`ReminderBootReceiver` 在开机/应用更新后恢复；最多排 160 条，JS 侧对上课提醒滚动排未来 35 天。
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

仅允许包名白名单；不传递任何二维码链接或账号令牌。

## 5. 教务一键导入

沿用原项目实现，未改动接口脚本：

-  `public/adaptors/nuist.js` 为拾光课程表原版 NUIST 适配脚本（MIT）。
- 独立 `eduWeb` 覆盖窗口 + `SHIM_JS` + `NativeBridge`（`SgBridge`）与原项目一致。
- 用户登录并打开课表后，手动点底部「一键导入」；失败不关窗。
- 来源与许可：`ShiGuangSchedule/shiguang_warehouse`，`Copyright (c) 2025 星河欲转`，MIT，详见 `THIRD-PARTY-NOTICES.md`。

## 6. 已移除的扫码能力

- 删除 `Scanner.jsx`、`Jump.jsx`、`handoff.js`、`tests/handoff.test.js`
- 移除 `jsqr` 依赖
- 移除 `MainActivity` 中相机权限请求、`CAMERA` 权限声明、扫码桥接 `openCampusLink`、`onPermissionRequest` 视频采集
- 移除「万能扫码」面板、扫码历史、`autoOpen` 偏好设置
- 底部导航第三项从「万能扫码」改为「校园」

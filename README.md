# 信大校园 · NUIST Campus

面向南京信息工程大学学生的非官方校园信息与生活工具。项目基于 [`ethanliaa/nuist-connect`](https://github.com/ethanliaa/nuist-connect)（MIT）另起的新项目，保留原项目作为参考，不改动原仓库。

**当前版本：v1.2.1（2026-12-31）**

![信大校园](docs/preview.png)

![首页卡片](docs/home-cards.png)

![校历与节假日](docs/calendar-preview.png)

![周课表网格](docs/schedule-preview.png)

![备份与导出](docs/backup-preview.png)

## 功能

- **首页**
  - 下一节课票据卡、校历解读卡片、快递取件卡片、进行中/提醒与「今天还有 N 节」
  - **校历解读（只读自动）**：启动时自动读取学校公开校历，提炼当前教学周、学期起止、距学期结束周数并显示进度；点卡片打开校历详情与两学期安排，展示节假日与寒暑假休课区间，详情页「打开官网校历」在 App 内打开学校官方校历页面
  - 校历无需手动设置：不再提供「同步南信大校历」「跟随校历」「保存教学周」与手动选择第一周等控件，全部自动读取学校官方校历；读取失败保留上次内容并自动重试
  - **校历节假日自动休课**：自动解析学校校历中的法定节假日和寒暑假休课日；首页显示「今天休课 / 下次休课」提示，日历详情列出完整休课区间；课表在休课日显示「休」标记并暂停显示当日课程；下一节课、今天还有 N 节与系统上课提醒自动跳过休课日，不修改原始课程数据
  - 首页不再重复堆放入口与校园快讯，只保留每天最需要的信息
- **课表与教务**
  - 支持在课表上**左右滑动切换周**；校历休课日在周课表日期上标「休」并显示斜纹提示，当天课程自动暂停
  - 南信大教务系统一键导入（复用拾光课程表开源 NUIST 适配脚本）
  - Excel / ICS 课表导入，导入前预览分组、自动配色并提示时间冲突
  - 7 天 × 12 节周课表网格，12 色双主题自动配色 + 手动调色
  - 整门课管理：同名课程按段分组，支持整门课改名/调色/删除与旧学期归档
  - 上课提醒与桌面端本机提醒：Android 端提醒持久化、开机/更新后自动恢复，未来 35 天滚动排程
- **校园页**
  - 以 **官方校园地图** 和 **南信大通知** 为核心特色
  - **官方校园地图**：App 内嵌打开 `map.nuist.edu.cn` 3D 校园 GIS
  - **南信大通知**：读取学校信息公告栏，按「学生关注 / 教学考试 / 党政事务 / 校园活动 / 招生就业 / 创新创业 / 其他」分类，支持搜索、标签与缓存；停留页面时每 30 分钟自动刷新过期缓存
- **我的**
  - 官方服务网格（教务系统、融合门户、校历、图书馆、校园邮箱、VPN、就业网、学校官网）
  - 校园生活 App（趣智校园、胖乖生活、学习通、7MA 出行）
  - 功能与数据：提醒中心、取件通知与查物流、备份与导出、最近访问
  - 右上角「设置」进入独立设置页：外观（跟随系统 / 浅色 / 深色）、上课提醒、系统通知权限、本地数据与隐私、数据来源与关于
- **备份与导出**
  - 导出/导入整份 JSON 本地备份（课表、快递、提醒、偏好）
  - 导出 `.ics` 课表，可导入系统日历或分享给同学
- **快递**
  - 首页快递卡片、弹层与「我的 → 待取快递」
  - 复制取件短信自动识别取件码、驿站、快递公司、单号；Android 通知监听识别取件通知（可关闭）
- **本地优先**
  - 课表、包裹、通知缓存、访问记录保存在本机加密 IndexedDB
  - 不上传账号密码、不保存教务凭据
  - 不请求相机权限；已移除万能扫码与全部相关依赖
  - 「清除全部本地数据」同时清除教务窗口登录 Cookie、取件通知监听缓存和系统提醒

## 信息架构

底部四个入口：

1. **首页** — 下一节课、校历解读卡片、快递卡片、进行中/提醒、「今天还有 N 节」
2. **课表** — 左右滑动换周的周课表网格、当天课程列表、课程详情、导入课程
3. **校园** — 官方校园地图、南信大通知流（搜索、分类、标签、缓存）
4. **我的** — 官方服务与校园生活入口、功能与数据、右上角「设置」独立设置页

> 偏好设置全部收进「我的 → 设置」；官方服务与校园生活只放在「我的」；首页不重复放工具入口与校园快讯。

整体视觉已重新设计为暖纸底色 + 松绿主色 + 陶土强调的新体系，不再沿用上游项目的页面骨架；App 图标也换成了新的原创校园图标。

## 官方数据源

| 数据 | 来源 |
| --- | --- |
| 校园地图 | <https://map.nuist.edu.cn/> |
| 信息公告栏 | <https://bulletin.nuist.edu.cn/> |
| 教务系统 | <https://jwxt.nuist.edu.cn/> |
| 融合门户 | <https://i.nuist.edu.cn/> |
| 校历 | <https://i.nuist.edu.cn/qljfwapp/sys/lwSchoolCalendar/schoolYearCalendar.do> |
| 图书馆 | <https://lib.nuist.edu.cn/> |
| 校园邮箱 | <https://mail.nuist.edu.cn/> |
| VPN | <https://client.vpn.nuist.edu.cn/enlink/sso/login> |
| 就业网 | <https://nuist.91job.org.cn/> |

更完整的调研记录、来源链接和需求分析见 [`docs/NUIST_CAMPUS_RESEARCH.md`](docs/NUIST_CAMPUS_RESEARCH.md)。

## 开发与构建

环境：Windows、Node.js 22+、JDK 21、Android SDK（Platform 36 / Build Tools 36.0.0）。

```powershell
npm.cmd install
npm.cmd test
npm.cmd run build
```

### 在 Android Studio 运行（推荐）

1. 修改前端后先执行 `npm.cmd run build`，生成最新的 `dist/`（Gradle 直接把 `dist` 打包为 APK assets）。
2. 用 Android Studio 打开项目根目录 `D:\AndroidProjects\nuist-campus`，等待 Gradle Sync 完成。
3. 运行配置选择 `android`，设备选择真机或模拟器，点击 Run 即可直接安装运行。

命令行等价的 Debug 构建：

```powershell
$env:JAVA_HOME = "D:\project_need\jdk-21_windows-x64_bin\jdk-21.0.7"
$env:ANDROID_HOME = "D:\Android\Sdk"
.\gradlew.bat :android:assembleDebug
```

产物：`android/build/outputs/apk/debug/android-debug.apk`（Gradle debug 签名）。

### 手工打包（备用）

如果不想走 Gradle，也可以直接用 SDK 工具打包（需要 PATH 中有 `javac`、`jar`，并设置好 `ANDROID_HOME`）：

```powershell
$env:JAVA_HOME = "D:\project_need\jdk-21_windows-x64_bin\jdk-21.0.7"
$env:ANDROID_HOME = "D:\Android\Sdk"
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\build-tools\36.0.0;$env:ANDROID_HOME\platform-tools;$env:Path"
.\android\build.ps1
```

产物：`android/NUIST-Campus.apk`（v1.2.1 / versionCode 4）。

- 若 `android/release.properties` 与 `android/keystore/release.jks` 存在，`build.ps1` 会自动使用正式发布密钥签名；这些文件仅保存在本机，不提交到 git，请自行备份。
- 未配置发布密钥时退回 debug 签名，只适合本机侧载测试。

## 数据与隐私说明

- 校园地图与通知原文在 App 内 WebView 打开，属于学校官方页面；通知列表由主 WebView 通过原生后台线程异步读取公开 HTML 后本地解析，不携带任何账号 Cookie。
- 通知列表使用桌面 UA 读取公告栏标准版页面，缓存 30 分钟；读取失败会保留上次缓存并提示重试。
- 教务一键导入仅在独立教务窗口内由用户登录并点击「一键导入」触发；App 不读取、不保存统一身份认证账号密码。
- 校园生活 App 启动通过包名白名单，不传递设备令牌、不自动完成支付或开锁。
- 本项目为非官方学生工具，与南京信息工程大学及其下属部门无关；学校页面与接口可能调整，以官方发布为准。

## 与上游项目的关系

- 基于 `ethanliaa/nuist-connect` v0.3.1 的 MIT 源码另建新项目，保留原仓库 `D:\AndroidProjects\nuist-connect` 作为参考。
- 保留并沿用了原项目的课表、快递、校历、教务一键导入等能力。
- 移除万能扫码、相机权限、`jsqr` 依赖与扫码历史；新增校园页、官网地图、官网通知、校园服务直达。
- 拾光课程表 NUIST 适配脚本的版权与 MIT 许可见 [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)；上游项目及第三方依赖许可见 [`LICENSE`](LICENSE)、[`THIRD-PARTY.txt`](THIRD-PARTY.txt)。

## 后续方向

- 桌面课表小组件与常驻下一节课通知（下一阶段原生开发）
- 课程作业 / DDL 备注与考试倒计时
- 空教室查询、成绩/考试、图书馆借阅、宿舍电费等需要统一身份认证数据的功能（可参考 `DuoHuo/nuist-sta-app`，但需单独评估登录与凭据安全）
- 校历节假日自动停课与调休显示
- 通知关键词订阅与后台提醒

## 更新记录

- **v1.2.1（2026-12-31）**：校历改为只读自动读取并展示详细信息，移除同步、跟随、保存教学周与手动日期设置；解析学校校历中的法定节假日与寒暑假，共提取 98 个休课日；首页新增今天/下次休课提示，校历详情新增「节假日与休课」完整区间；课表休课日标注「休」、暂停当日课程显示与添加，下一节课、今天还有 N 节及系统上课提醒自动跳过休课日。
- **v1.2.0（2026-12-31）**：按新信息架构重构页面——校园页只保留校园地图与通知；官方服务、校园生活移到「我的」；偏好设置收进独立设置页；首页移除常用工具与校园快讯，保留下一节课与快递卡片，新增自动扫描解读的校历卡片与「今天还有 N 节」；课表支持左右滑动换周。
- **v1.1.0（2026-12-31）**：修复公告读取阻塞界面导致的启动 ANR；提醒支持开机恢复与 35 天滚动排程；新增整门课分组管理、多学期归档、冲突提示、JSON 备份/恢复、ICS 导出；重做首页工具入口；正式发布签名与版本管理。

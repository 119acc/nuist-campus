# 南信大校园需求调研与信息源梳理

> 调研日期：2026-12-30。以下均为公开网页/仓库的直接观察，学校页面与接口可能变化，以官方最新发布为准。

## 一、目标与定位

把「信大校园」从原项目偏工具型的课表/快递/扫码集合，重构为**面向南京信息工程大学学生的校园入口**：

1. 首页回答「现在 / 接下来要做什么」：下一节课、校园快讯（假期/教学）、待取快递、常用直达。
2. 校园页回答「校园里有什么 / 去哪办」：官方 3D 校园地图、通知公告、官方服务、校园生活 App。
3. 保留原项目已经跑通的课表、教务一键导入、快递与提醒能力。
4. **砍掉鸡肋的万能扫码**：不再要求用户扫完再跳 App 再扫一次，所有服务改成直接点击跳转或启动官方 App。

## 二、学校官方信息源（已实测可访问）

### 1. 校园地图

- 官网地址：<https://map.nuist.edu.cn/>
- 学校 2026-09-02 公告《关于校园地图上线试运行的通知》：新版校园地图上线试运行，访问地址 `https://map.nuist.edu.cn/`，手机端入口为企业微信—校园地图。（<https://bulletin.nuist.edu.cn/info/1015/57472.htm>）
- 页面标题：南京信息工程大学校园地图 | 三维校园GIS | 虚拟校园 | 可视化校园 | 数字孪生校园。
- 页面包含校本部/金牛湖切换、校园位置搜索、标签/校车/文化/百花/实景/AED/停车/出入等图层、定位/校区/探索/实景底部入口。
- 页面响应头 `Content-Security-Policy: ... frame-ancestors 'self' https://www.nuist.edu.cn`，说明**不能直接用第三方网页 iframe 嵌入**；因此 Android 版采用 App 内覆盖 WebView 完整加载，网页版打开官网。
- 旧版介绍（网络信息中心）：校园地图服务支持设施搜索、院系部处、教学设施、实景、导航等。（<https://nic.nuist.edu.cn/2473/listm.htm>）

### 2. 信息公告栏（通知来源）

- 首页：<https://bulletin.nuist.edu.cn/>
- 栏目及列表页：
  - 全部 `index.htm`
  - 文件公告 `wjgg.htm`
  - 学术报告 `xsbg.htm`
  - 招标信息 `zbxx.htm`
  - 会议通知 `hytz2.htm`
  - 党政事务 `dzsw.htm`
  - 组织人事 `zzrs.htm`
  - 科研信息 `kyxx.htm`
  - 招生就业 `zsjy.htm`
  - 教学考试 `jxks.htm`
  - 创新创业 `cxcy.htm`
  - 学术研讨 `xsyt.htm`
  - 专题讲座 `ztjz.htm`
  - 校园活动 `xyhd.htm`
  - 学院动态 `xydt.htm`
  - 其他 `qt.htm`
- HTML 结构：桌面版为 `<ul class="news_list">` 下 `<li class="news">`，含 `wjj` 栏目、`btt` 标题链接、`news_org` 发布单位、`news_date` 日期；每页 50 条。
- 重要实测：公告站会根据 User-Agent 返回不同页面——**移动 UA 返回移动版模板（结构完全不同），桌面 UA 返回标准列表页**。因此 Android 原生读取使用桌面 UA。
- 公告站响应可能是 gzip 但响应头未带 `Content-Encoding`；Android 端按 gzip 魔数判断并解压。
- 近期内容示例（抓取于 2026-12-30）：
  - 《关于2027年寒假工作安排的通知》（2026-12-29）：寒假 2027-01-16 至 2027-02-21；学生 2 月 20-21 日报到注册，2 月 22 日上课。
  - 《关于2027年上半年部分节假日安排的通知》（2026-12-24）
  - 《关于进一步加强本学期期末考试相关工作的通知》（2026-12-21）
  - 《关于2027年上半年全国计算机等级考试报名的通知》（2026-12-21）
  - 《2026-2027学年第二学期本科教材拟选用结果公示》《学生网上评教通知》等教学通知。
- 结论：通知公告完全适合导入为原生列表 + 分类 + 关键词标签；点击原文用 App 内 WebView 打开学校官网。

### 3. 校历

- <https://i.nuist.edu.cn/qljfwapp/sys/lwSchoolCalendar/schoolYearCalendar.do>
- 公开可访问，包含 2026-2027 学年第一学期/第二学期周次、每日农历、节日和“休”标记。
- 原项目已实现 `parseCalendar` 与教学周计算，本版本继续保留。

### 4. 学生相关官方服务入口

从学校官网「学生」页（<https://www.nuist.edu.cn/js1/xs.htm>）与「公共服务」整理：

| 服务 | 地址 |
| --- | --- |
| 融合门户 | <https://i.nuist.edu.cn/> |
| 本科教务/选课 | <https://jwxt.nuist.edu.cn/> |
| 校历 | <https://i.nuist.edu.cn/qljfwapp/sys/lwSchoolCalendar/schoolYearCalendar.do> |
| 图书馆 | <https://lib.nuist.edu.cn/> |
| 个人邮箱 | <https://mail.nuist.edu.cn/> |
| VPN 远程登录 | <https://client.vpn.nuist.edu.cn/enlink/sso/login> |
| 就业创业 | <https://nuist.91job.org.cn/> |
| 校园地图 | <https://map.nuist.edu.cn/> |
| 信息公告栏 | <https://bulletin.nuist.edu.cn/> |

### 5. 校园生活信息

- 图书馆开放时间（<https://lib.nuist.edu.cn/gy/gybg/kfsj.htm>）：总服务台/多数借阅区 8:00–22:00，2–7 楼回廊 6:30–23:00，电子资源 24 小时。
- 后勤服务电话（<https://hqzgs.nuist.edu.cn/3232/list.htm>）：中苑宿舍小维修 58699798；东苑/西苑/毓园宿舍小维修 58731116；能源管理科 58731389；商贸服务中心 58695666；饮食服务中心 58731131；综合门诊部 58731235。
- 生活 App（原项目已接入）：趣智校园（饮水/洗浴）、胖乖生活（洗衣）、学习通（课堂签到）、7MA 出行（校园单车）。

## 三、GitHub 上的南信大相关项目

| 项目 | 类型 | 可借鉴点 |
| --- | --- | --- |
| [`DuoHuo/nuist-sta-app`](https://github.com/DuoHuo/nuist-sta-app)（NUIST++，Flutter，AGPL-3.0） | 非官方校园服务 App | 功能最全：实时课表、空教室、公告订阅、校园地图、宿舍电费、成绩、双创/劳动积分、图书馆借阅、阳光跑。参考其**产品范围与信息架构**，未复制代码（许可证不同，且登录/凭据安全需单独评估） |
| [`YONGZHEHAO/nuist-electricity-query`](https://github.com/YONGZHEHAO/nuist-electricity-query) | Windows 桌面电费查询 | 电费查询与低电量提醒、授权信息本地加密；Android 端接入需先解决授权与会话安全，暂不纳入第一版 |
| [`BeiyanYunyi/NUY-WiFi-Login-Flutter`](https://github.com/BeiyanYunyi/NUY-WiFi-Login-Flutter)、[`buerka/nuist-srun-openwrt`](https://github.com/buerka/nuist-srun-openwrt)、[`Megghy/NUISTConnector`](https://github.com/Megghy/NUISTConnector) | 校园网自动登录 | 后续可做「校园网状态/一键登录」；需要处理账号凭据安全 |
| [`wzy-acsuc/NUIST-Resources`](https://github.com/wzy-acsuc/NUIST-Resources) | 期末复习资料/课程设计 | 后续可做学习资源聚合或链接导航 |
| [`WentsingNee/AoLanHuPing`](https://github.com/WentsingNee/AoLanHuPing)、[`buerka/nuist-sakt-auto`](https://github.com/buerka/nuist-sakt-auto) | 奥兰评教、实验室安全学习脚本 | 说明学习事务类需求存在，但自动填分/自动挂机类脚本不适合直接并入校园工具 |
| [`ethanliaa/nuist-connect`](https://github.com/ethanliaa/nuist-connect) | 本项目上游（MIT） | 保留课表、快递、校历、教务一键导入、通知桥接基础 |

## 四、从调研到需求决策

### 第一版（已实现）

1. **信息架构重构**：底部导航从 `首页 / 课表 / 万能扫码 / 快递 / 我的` 改为 `首页 / 课表 / 校园 / 快递 / 我的`。
2. **校园页**：官方 3D 地图卡片 + 通知公告流（学生关注等 8 个栏目、搜索、缓存、假期/教学标签）+ 官方服务网格 + 生活 App 直达。
3. **首页**：保留下一节课 Hero 与快递卡片，新增「校园快讯」通知摘要；「校园直达」快捷入口；「最近访问」替代扫码记录。
4. **移除扫码**：删除扫码页面、二维码解析依赖 `jsqr`、相机权限、相关桥接和历史记录。
5. **通知能力**：原生 `Connect.fetchText` 只读公告栏公开 HTML，解析后加密缓存；点击通知在 App 内打开官网原文。
6. **身份边界**：本版不接入任何要求账号密码的教务/门户/电费接口；教务导入沿用原项目的 WebView 登录方式。

### 后续优先级（未在第一版实现）

- 校园地图：常用地点收藏、地图内搜索直达、校车/实景入口
- 通知：关键词订阅（如“放假 / 考试 / 补考 / 选课”）、本地提醒
- 教务增强：成绩、考试安排、空教室（需要可靠且合规的统一身份认证会话方案）
- 校园网：认证状态与一键登录（凭据只存系统安全存储）
- 正式发布：独立签名证书、版本递增、自动化构建与发布

## 五、来源链接汇总

- 校园地图：<https://map.nuist.edu.cn/>
- 校园地图上线通知：<https://bulletin.nuist.edu.cn/info/1015/57472.htm>
- 信息公告栏：<https://bulletin.nuist.edu.cn/>
- 校历：<https://i.nuist.edu.cn/qljfwapp/sys/lwSchoolCalendar/schoolYearCalendar.do>
- 学生页：<https://www.nuist.edu.cn/js1/xs.htm>
- 图书馆开放时间：<https://lib.nuist.edu.cn/gy/gybg/kfsj.htm>
- 后勤服务电话：<https://hqzgs.nuist.edu.cn/3232/list.htm>
- NUIST++：<https://github.com/DuoHuo/nuist-sta-app>
- 南信大 GitHub topics：<https://github.com/topics/nuist>

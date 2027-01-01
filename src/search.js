// 全局快捷搜索（纯函数，便于单测）：统一检索功能入口、课程、办事指南、常用地点与通知。
export const SEARCH_FEATURES = [
  { id: "scores", group: "功能", title: "成绩查询", sub: "教务成绩、绩点趋势、学业摘要与重修模拟", keywords: "成绩 分数 绩点 gpa 学业 摘要 重修 排名", panel: "scores" },
  { id: "exams", group: "功能", title: "考试安排", sub: "考试时间、考场、冲突提醒与导出 .ics", keywords: "考试 考场 考试周 倒计时 冲突 安排", panel: "exams" },
  { id: "empty", group: "功能", title: "空教室查询", sub: "按教学楼、日期与大节查找空闲教室", keywords: "空教室 自习 教室 空闲 教学楼", panel: "empty" },
  { id: "places", group: "功能", title: "校园常用地点", sub: "图书馆、校医院、心理中心与教学楼", keywords: "地点 地址 图书馆 校医院 心理 教学楼 地图", panel: "places" },
  { id: "guide", group: "功能", title: "学业办事指南", sub: "选课、缓考、成绩单、学生证等办事流程", keywords: "办事 指南 流程 选课 缓考 成绩单 学生证 证明 请假", panel: "guide" },
  { id: "library", group: "功能", title: "图书馆助手", sub: "开馆状态、借阅与图书馆入口", keywords: "图书馆 开馆 借书 还书 自习", panel: "library" },
  { id: "transport", group: "功能", title: "校园交通", sub: "南苑 / 金牛湖通勤与交通调整", keywords: "交通 校车 通勤 南苑 金牛湖 班车", panel: "transport" },
  { id: "health", group: "功能", title: "校医院与心理支持", sub: "门诊、就医路线、心理中心与应急电话", keywords: "医院 校医院 门诊 心理 急救 健康", panel: "health" },
  { id: "alerts", group: "功能", title: "提醒中心", sub: "上课提醒、待办、包裹与通知提醒", keywords: "提醒 待办 倒计时 闹钟 通知", panel: "alerts" },
  { id: "parcels", group: "功能", title: "快递取件", sub: "取件码、驿站地址与包裹状态", keywords: "快递 取件 包裹 驿站 取件码", panel: "parcels" },
  { id: "backup", group: "功能", title: "备份与导出", sub: "JSON / 加密备份、本地自动备份与 ICS 导出", keywords: "备份 恢复 导出 导入 加密 本地备份 ics csv", panel: "backup" },
  { id: "manage", group: "功能", title: "课程管理", sub: "管理课程分组、调课与停课记录", keywords: "课程 管理 调课 停课 删除 编辑 课表", panel: "manage" },
  { id: "termReport", group: "功能", title: "学期报告", sub: "汇总学期课表、成绩与考试，生成分享图", keywords: "学期 报告 总结 回顾 分享 图片 统计 学期报告", panel: "termReport" },
  { id: "homeLayout", group: "功能", title: "首页布局", sub: "自定义首页展示的课程、待办、快递与校历模块", keywords: "首页 布局 自定义 模块 显示 隐藏 更多", panel: "homeLayout" },
  { id: "privacyData", group: "功能", title: "隐私与数据", sub: "成绩 / 考试缓存、教务登录态与本机数据清理", keywords: "隐私 清理 缓存 退出 登录 教务 安全 本地数据 清除全部", panel: "privacyData" },
  { id: "security", group: "功能", title: "隐私与安全", sub: "应用锁、自动锁定、截屏保护与教务缓存清理", keywords: "隐私 安全 应用锁 锁屏 指纹 截屏 保护", panel: "security" },
  { id: "dataUpdate", group: "功能", title: "数据与更新", sub: "自动检查更新、下载安装更新与版本信息", keywords: "更新 版本 检查更新 自动更新 升级 新版本", panel: "dataUpdate" },
  { id: "settings", group: "功能", title: "设置", sub: "主题、课表偏好、提醒、应用锁与检查更新", keywords: "设置 主题 深色 应用锁 更新 检查更新 锁屏", panel: "settings" },
  { id: "schedule", group: "功能", title: "本周课表", sub: "打开课表查看本周与今日课程", keywords: "课表 课程表 本周 今天 下一节", tab: 1 },
  { id: "bulletin", group: "功能", title: "校园通知", sub: "学校官方通知公告与重点摘要", keywords: "通知 公告 新闻 校园 动态", tab: 2 },
  { id: "map", group: "功能", title: "校园地图", sub: "打开南信大官方校园地图", keywords: "地图 校园 导航 位置", url: "https://map.nuist.edu.cn/" },
];

const norm = (v) => String(v ?? "").trim().toLowerCase();

function hit(q, ...fields) {
  if (!q) return true;
  return fields.some((f) => norm(f).includes(q));
}

function scoreHit(q, title, ...fields) {
  const t = norm(title);
  if (t === q) return 3;
  if (t.startsWith(q)) return 2;
  if (hit(q, title, ...fields)) return 1;
  return 0;
}

function rank(list, q, titleOf) {
  if (!q) return list;
  return list
    .map((item, index) => ({ item, index, score: scoreHit(q, titleOf(item), item.sub, item.keywords, item.search) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((x) => x.item);
}

/** 统一搜索：返回按分组排列的结果列表 [{ group, items }]。空关键词返回全部快捷功能入口。 */
export function searchEverything(
  query,
  {
    courses = [],
    guides = [],
    places = [],
    notices = [],
    features = SEARCH_FEATURES,
    tasks = [],
    parcels = [],
    exams = [],
    calendar = [],
    links = [],
  } = {},
) {
  const q = norm(query);
  const groups = [];

  const featureItems = rank(
    (features || []).map((f) => ({ ...f, kind: "feature" })),
    q,
    (f) => f.title,
  ).slice(0, q ? 6 : 100);
  if (featureItems.length) groups.push({ group: "功能", items: featureItems });

  if (q) {
    const taskItems = rank(
      (tasks || [])
        .filter((t) => t && !t.done)
        .map((t) => ({
          kind: "task",
          group: "提醒",
          title: t.title || t.kind || "提醒",
          sub: [t.kind || "日程", t.repeat ? "重复提醒" : ""].filter(Boolean).join(" · "),
          search: [t.title, t.kind, t.repeat].filter(Boolean).join(" "),
          x: t,
        })),
      q,
      (t) => t.title,
    ).slice(0, 5);
    if (taskItems.length) groups.push({ group: "提醒", items: taskItems });

    const parcelItems = rank(
      (parcels || [])
        .filter((p) => p && typeof p === "object")
        .map((p) => ({
          kind: "parcel",
          group: "快递",
          title: [p.carrier || "快递", p.code || p.num || ""].filter(Boolean).join(" · "),
          sub: [p.status, p.address].filter(Boolean).join(" · "),
          search: [p.carrier, p.company, p.code, p.num, p.address, p.status]
            .filter(Boolean)
            .join(" "),
          x: p,
        })),
      q,
      (p) => p.title,
    ).slice(0, 5);
    if (parcelItems.length) groups.push({ group: "快递", items: parcelItems });

    const examItems = rank(
      (exams || [])
        .filter((e) => e && e.name)
        .map((e) => ({
          kind: "exam",
          group: "考试",
          title: e.name + " 考试",
          sub: [e.date, e.start ? e.start + "-" + (e.end || "") : "", e.room || e.building]
            .filter(Boolean)
            .join(" · "),
          search: [e.name, e.date, e.start, e.room, e.building, e.seat]
            .filter(Boolean)
            .join(" "),
        })),
      q,
      (e) => e.title,
    ).slice(0, 5);
    if (examItems.length) groups.push({ group: "考试", items: examItems });

    const calendarItems = rank(
      (calendar || []).map((c) => ({
        kind: "calendar",
        group: "校历与节点",
        title: c.title || "校历节点",
        sub: c.sub || "",
        search: [c.title, c.sub, c.keywords].filter(Boolean).join(" "),
        x: { panel: c.panel || "term" },
      })),
      q,
      (c) => c.title,
    ).slice(0, 5);
    if (calendarItems.length) groups.push({ group: "校历与节点", items: calendarItems });

    const linkItems = rank(
      (links || []).map((l) => ({
        kind: "link",
        group: "官网入口",
        title: l.label || "官网入口",
        sub: l.sub || l.url || "",
        search: [l.label, l.sub, l.id].filter(Boolean).join(" "),
        x: l,
      })),
      q,
      (l) => l.title,
    ).slice(0, 5);
    if (linkItems.length) groups.push({ group: "官网入口", items: linkItems });

    const seen = new Set();
    const courseItems = [];
    for (const c of courses || []) {
      const name = String(c?.name || "").trim();
      if (!name) continue;
      const key = String(c.term || "") + "|" + name;
      if (seen.has(key)) continue;
      seen.add(key);
      const sub = [c.teacher, c.room, c.term].filter(Boolean).join(" · ") || "课程";
      if (!hit(q, name, c.teacher, c.room, c.term)) continue;
      courseItems.push({
        kind: "course",
        group: "课程",
        title: name,
        sub,
        search: [name, c.teacher, c.room, c.term].join(" "),
        x: { name, term: String(c.term || "") },
      });
    }
    const rankedCourses = rank(courseItems, q, (c) => c.title).slice(0, 5);
    if (rankedCourses.length) groups.push({ group: "课程", items: rankedCourses });

    const guideItems = rank(
      (guides || []).map((g) => ({
        kind: "guide",
        group: "办事指南",
        title: g.title || "办事指南",
        sub: [g.section, g.desc || g.summary].filter(Boolean).join(" · ").slice(0, 80),
        search: [g.title, g.desc, g.summary, g.keywords, ...(g.steps || []), ...(g.tips || [])]
          .filter(Boolean)
          .join(" "),
        x: g.id,
      })),
      q,
      (g) => g.title,
    ).slice(0, 5);
    if (guideItems.length) groups.push({ group: "办事指南", items: guideItems });

    const placeItems = rank(
      (places || []).map((p) => ({
        kind: "place",
        group: "常用地点",
        title: p.name || "校园地点",
        sub: [p.tag, p.place].filter(Boolean).join(" · "),
        search: [p.name, p.tag, p.place, p.detail].filter(Boolean).join(" "),
      })),
      q,
      (p) => p.title,
    ).slice(0, 5);
    if (placeItems.length) groups.push({ group: "常用地点", items: placeItems });

    const seenUrls = new Set();
    const noticeItems = [];
    for (const n of notices || []) {
      const title = String(n?.title || "").trim();
      const url = String(n?.url || "");
      if (!title || !url || seenUrls.has(url)) continue;
      seenUrls.add(url);
      if (!hit(q, title, n.org, n.category, n.tag)) continue;
      noticeItems.push({
        kind: "notice",
        group: "通知",
        title,
        sub: [n.org, n.category || n.tag, n.date].filter(Boolean).join(" · "),
        search: [title, n.org, n.category, n.tag].filter(Boolean).join(" "),
        x: n,
      });
    }
    const rankedNotices = rank(noticeItems, q, (n) => n.title).slice(0, 5);
    if (rankedNotices.length) groups.push({ group: "通知", items: rankedNotices });
  }
  return groups;
}

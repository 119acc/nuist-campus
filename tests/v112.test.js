import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { buildWeekWidgetPayload } from "../src/week-widget.js";
import { searchEverything, SEARCH_FEATURES } from "../src/search.js";
import { buildAcademicSummary, gpaDeltaText } from "../src/academic-summary.js";
import { analyzeExamSchedule } from "../src/exam-insights.js";
import {
  hasBackupContent,
  shouldAutoBackup,
  pruneLocalBackups,
  sortLocalBackups,
  formatLocalBackupTime,
  LOCAL_BACKUP_LIMIT,
  AUTO_BACKUP_INTERVAL,
} from "../src/local-backup-model.js";
import { schedule, dateKey, monday, week, add } from "../src/campus.js";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

test("本周课表小组件：输出整周 7 天概览、今日课程与下一节课", () => {
  const now = new Date(2026, 11, 16, 10, 0, 0).getTime(); // 2026-12-16 周三 10:00 本地时间
  const term = "2026-09-07";
  const courses = [
    { id: "c1", name: "高等数学", term, day: 3, weeks: "1-20", start: "08:00", end: "09:40", room: "教6-101", teacher: "张老师" },
    { id: "c2", name: "大学英语", term, day: 5, weeks: "1-20", start: "10:00", end: "11:40", room: "文德楼 201" },
  ];
  const classes = schedule(courses);
  const payload = JSON.parse(
    buildWeekWidgetPayload({ courses, classes, calendar: null, term, now }),
  );
  const today = dateKey(new Date(now));
  assert.equal(payload.days.length, 7);
  assert.equal(payload.days[0].date, monday(today));
  const wed = payload.days.find((d) => d.date === today);
  assert.equal(wed.wd, "三");
  assert.equal(wed.count, 1);
  assert.equal(wed.items[0].n, "高等数学");
  assert.equal(wed.items[0].t, "08:00-09:40");
  assert.equal(payload.total, 2);
  assert.equal(payload.weekLabel, "第 " + week(today, term) + " 周");
  assert.match(payload.nextText, /下一节 12月18日 10:00 大学英语/);
});

test("本周课表小组件：当前上课、校历休课与空课表文案", () => {
  const now = new Date(2026, 11, 16, 8, 30, 0).getTime();
  const term = "2026-09-07";
  const courses = [
    { id: "c1", name: "高等数学", term, day: 3, weeks: "1-20", start: "08:00", end: "09:40", room: "教6-101" },
  ];
  const classes = schedule(courses);
  const today = dateKey(new Date(now));
  const live = JSON.parse(buildWeekWidgetPayload({ courses, classes, term, now }));
  assert.match(live.nextText, /正在上 高等数学/);
  const rest = JSON.parse(
    buildWeekWidgetPayload({ courses, classes, calendar: { rest: { [today]: "校庆" } }, term, now }),
  );
  assert.equal(rest.days.find((d) => d.date === today).rest, true);
  assert.equal(rest.days.find((d) => d.date === today).restName, "校庆");
  const empty = JSON.parse(buildWeekWidgetPayload({ courses: [], classes: [], now }));
  assert.equal(empty.total, 0);
  assert.match(empty.nextText, /还没有课表/);
});

test("全局搜索：空查询返回快捷入口，关键词可检索功能、课程、指南、地点与通知", () => {
  assert.ok(SEARCH_FEATURES.length >= 15);
  const empty = searchEverything("");
  assert.equal(empty[0].group, "功能");
  assert.equal(empty[0].items.length, SEARCH_FEATURES.length, "空搜索应展示全部快捷功能入口");
  const courses = [
    { name: "高等数学", term: "2026-2027-1", teacher: "张老师", room: "教6-101" },
    { name: "高等数学", term: "2026-2027-1", teacher: "张老师", room: "教6-102" },
    { name: "大学英语", term: "2026-2027-1", teacher: "李老师", room: "文德楼" },
  ];
  const guides = [
    { id: "g1", title: "缓考申请", section: "考试与成绩", desc: "因病不能参加考试可申请缓考", keywords: "缓考 病假" },
    { id: "g2", title: "学生证补办", section: "日常事务", desc: "遗失后到学生事务大厅办理" },
  ];
  const places = [
    { id: "library", name: "图书馆", tag: "学习 · 借阅", place: "主馆" },
    { id: "clinic", name: "校医院", tag: "就医", place: "中院" },
  ];
  const notices = [
    { title: "关于高等数学期末考试安排的通知", url: "https://bulletin.nuist.edu.cn/a", org: "教务处", date: "2026-12-01" },
    { title: "关于图书馆开放时间调整的通知", url: "https://bulletin.nuist.edu.cn/b", org: "图书馆", date: "2026-12-02" },
  ];
  const res = searchEverything("高等数学", { courses, guides, places, notices });
  const courseGroup = res.find((g) => g.group === "课程");
  assert.equal(courseGroup.items.length, 1, "同名课程应去重");
  assert.equal(courseGroup.items[0].title, "高等数学");
  const noticeGroup = res.find((g) => g.group === "通知");
  assert.ok(noticeGroup.items.some((n) => n.title.includes("高等数学")));
  const exam = searchEverything("缓考", { guides });
  assert.ok(exam.find((g) => g.group === "办事指南").items.some((g) => g.x === "g1"));
  const lib = searchEverything("图书馆", { places });
  assert.ok(lib.find((g) => g.group === "常用地点").items.some((p) => p.title === "图书馆"));
  const feat = searchEverything("成绩");
  assert.ok(feat[0].items.some((f) => f.panel === "scores"));
  assert.equal(searchEverything("完全不存在的关键词xyz", { courses, guides }).length, 0);
});

test("学期学业摘要：GPA 环比、代表课程、学分与成绩分布", () => {
  const rows = [
    { term: "2024-2025-2", name: "线性代数", score: "82", credit: "3", gradePoint: "3.3", passStatus: "是" },
    { term: "2025-2026-1", name: "高等数学", score: "95", credit: "5", gradePoint: "4.5", passStatus: "是" },
    { term: "2025-2026-1", name: "大学英语", score: "76", credit: "2", gradePoint: "2.6", passStatus: "是" },
    { term: "2025-2026-1", name: "程序设计", score: "55", credit: "2", gradePoint: "0", passStatus: "否", retake: "重修" },
  ];
  const s = buildAcademicSummary(rows);
  assert.ok(s);
  assert.equal(s.termsCount, 2);
  assert.equal(s.latestTerm.term, "2025-2026-1");
  assert.ok(s.latestTerm.gpa > 0);
  assert.ok(typeof s.delta === "number");
  assert.equal(s.best.name, "高等数学");
  assert.equal(s.worst.name, "大学英语");
  assert.equal(s.failedCount, 1);
  assert.equal(s.riskCount, 1);
  assert.equal(s.credits.failed, 2);
  assert.equal(s.credits.total, 12);
  const labels = s.distribution.map((b) => b.label);
  assert.ok(labels.includes("90+"));
  assert.ok(labels.includes("<60"));
  assert.equal(buildAcademicSummary([]), null);
  assert.equal(gpaDeltaText(0.12), "较上学期 +0.12");
  assert.equal(gpaDeltaText(-0.08), "较上学期 -0.08");
  assert.equal(gpaDeltaText(0), "与上学期持平");
  assert.equal(gpaDeltaText(null), "暂无上学期可比数据");
});

test("考试周视图：按天分组、同日多场、时间重叠与连场提醒", () => {
  const today = "2026-12-16";
  const rows = [
    { id: "e1", name: "高等数学", date: "2026-12-18", start: "09:00", end: "11:00" },
    { id: "e2", name: "大学英语", date: "2026-12-18", start: "10:30", end: "12:00" },
    { id: "e3", name: "程序设计", date: "2026-12-20", start: "14:00", end: "16:00" },
    { id: "e4", name: "线性代数", date: "2026-12-20", start: "16:20", end: "18:00" },
    { id: "e5", name: "已结束考试", date: "2026-12-10", start: "09:00", end: "11:00" },
  ];
  const plan = analyzeExamSchedule(rows, today);
  assert.equal(plan.total, 5);
  assert.equal(plan.upcomingCount, 4);
  assert.equal(plan.next.name, "高等数学");
  assert.equal(plan.multiDayCount, 2);
  assert.equal(plan.conflictCount, 2);
  const d18 = plan.groups.find((g) => g.date === "2026-12-18");
  assert.equal(d18.count, 2);
  assert.equal(d18.warnings[0].type, "overlap");
  const d20 = plan.groups.find((g) => g.date === "2026-12-20");
  assert.equal(d20.warnings[0].type, "tight");
  assert.match(d20.warnings[0].text, /仅间隔 20 分钟/);
  // 2026-12-18 所在周周一为 2026-12-14
  assert.equal(plan.examWeek.start, "2026-12-14");
  assert.equal(plan.examWeek.daysLeft, -2);
  const none = analyzeExamSchedule([], today);
  assert.equal(none.next, null);
  assert.equal(none.examWeek, null);
  assert.equal(analyzeExamSchedule(null, today).total, 0);
  // 今天已经结束的考试不再算「最近一场」，今天晚些时候的考试仍然算。
  const todayRows = [
    { id: "t1", name: "上午场", date: today, start: "09:00", end: "10:00" },
  ];
  const afterMorning = new Date(2026, 11, 16, 12, 0, 0).getTime();
  assert.equal(analyzeExamSchedule(todayRows, today, afterMorning).next, null);
  const afternoonRows = todayRows.concat([
    { id: "t2", name: "下午场", date: today, start: "14:00", end: "16:00" },
  ]);
  assert.equal(analyzeExamSchedule(afternoonRows, today, afterMorning).next.name, "下午场");
});

test("本地滚动备份规则：内容判断、每日间隔与保留最近 3 份", () => {
  assert.equal(hasBackupContent({}), false);
  assert.equal(hasBackupContent({ courses: [{ id: "1" }] }), true);
  assert.equal(hasBackupContent({ tasks: [{ id: "t" }] }), true);
  const now = 1_800_000_000_000;
  assert.equal(shouldAutoBackup(0, now), true);
  assert.equal(shouldAutoBackup(now - AUTO_BACKUP_INTERVAL - 1, now), true);
  assert.equal(shouldAutoBackup(now - 60000, now), false);
  assert.equal(shouldAutoBackup(now + 10000, now), true, "时钟回拨时允许重新备份");
  const metas = [
    { id: "a", at: 100 },
    { id: "b", at: 400 },
    { id: "c", at: 200 },
    { id: "d", at: 300 },
    { id: "bad" },
  ];
  const sorted = sortLocalBackups(metas);
  assert.deepEqual(sorted.map((m) => m.id), ["b", "d", "c", "a"]);
  const pruned = pruneLocalBackups(metas, LOCAL_BACKUP_LIMIT);
  assert.deepEqual(pruned.keep.map((m) => m.id), ["b", "d", "c"]);
  assert.deepEqual(pruned.remove.map((m) => m.id), ["a"]);
  assert.equal(formatLocalBackupTime(0).length > 0, true);
});

test("v1.12.0 源文件与原生小组件接线齐全", () => {
  for (const file of [
    "src/SearchPanel.jsx",
    "src/PrivacyPanel.jsx",
    "src/local-backups.js",
    "src/academic-summary.js",
    "src/exam-insights.js",
    "android/src/main/java/life/nuistcampus/app/WeekTimetableWidgetProvider.java",
    "android/src/main/res/layout/widget_week_timetable.xml",
    "android/src/main/res/layout-night/widget_week_timetable.xml",
    "android/src/main/res/layout/widget_week_day.xml",
    "android/src/main/res/xml/week_timetable_widget.xml",
    "tests/v112.test.js",
  ]) {
    assert.ok(existsSync(new URL(file, root)), "缺少 " + file);
  }
  const main = read("src/main.jsx");
  assert.ok(main.includes("updateWeekWidget"));
  assert.ok(main.includes("maybeAutoBackup"));
  assert.ok(main.includes('search: "全局搜索"'));
  assert.ok(main.includes('privacyData: "隐私与数据"'));
  const pages = read("src/pages.jsx");
  assert.ok(pages.includes("homeSearch"));
  assert.ok(pages.includes("隐私与数据"));
  const privacy = read("src/PrivacyPanel.jsx");
  assert.ok(privacy.includes("教务缓存与登录态"));
  const forms = read("src/forms.jsx");
  assert.ok(forms.includes("本地自动备份"));
  assert.ok(forms.includes("立即备份到本机"));
  const edu = read("src/EduPanels.jsx");
  assert.ok(edu.includes("学期学业摘要"));
  assert.ok(edu.includes("考试周视图"));
  const manifest = read("android/src/main/AndroidManifest.xml");
  assert.ok(manifest.includes("WeekTimetableWidgetProvider"));
  assert.ok(manifest.includes("week_timetable_widget"));
  const activity = read("android/src/main/java/life/nuistcampus/app/MainActivity.java");
  assert.ok(activity.includes("updateWeekWidget"));
  assert.ok(activity.includes("clearEduSession"));
  const next = read("android/src/main/java/life/nuistcampus/app/NextClassWidgetProvider.java");
  assert.ok(next.includes("WeekTimetableWidgetProvider.refresh(c)"));
  assert.ok(next.includes("WeekTimetableWidgetProvider.class"));
  const store = read("src/store.js");
  assert.ok(store.includes("sealLocal"));
  assert.ok(store.includes("openLocal"));
  assert.ok(store.includes("nuist.localBackups."), "清除全部本地数据时应一并清理本地自动备份");
});

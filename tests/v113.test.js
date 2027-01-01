import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  COURSE_LEAD_VALUES,
  courseReminderKey,
  normalizeCourseReminders,
  courseLeadFor,
  setCourseReminderValue,
  courseLeadLabel,
} from "../src/reminder-prefs.js";
import {
  MORNING_BRIEF_OPTIONS,
  normalizeMorningBrief,
  morningBriefLabel,
  buildMorningBriefs,
} from "../src/morning-brief.js";
import { reminders, overdueAlarms } from "../src/reminders.js";
import {
  buildCalendarMilestones,
  milestoneCountdownText,
} from "../src/calendar-milestones.js";
import {
  SNOOZE_OPTIONS,
  snoozeAt,
  snoozeTaskList,
  snoozeNoticeReminderList,
  snoozeParcelReminderList,
  snoozeLabel,
} from "../src/reminder-actions.js";
import { buildScheduleStats } from "../src/schedule-stats.js";
import { initial, schedule, stamp, add, diff } from "../src/campus.js";
import { normalizeLoaded } from "../src/store.js";
import { makeBackup, parseBackup } from "../src/backup.js";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

test("单门课程提醒：跟随全局、独立提前、关闭与规范化", () => {
  assert.deepEqual(COURSE_LEAD_VALUES, [-1, 5, 10, 15, 30]);
  const c = { name: "高等数学", term: "2026-2027-1" };
  const key = courseReminderKey("2026-2027-1", "高等数学");
  assert.equal(key, "2026-2027-1|高等数学");
  assert.equal(courseLeadFor({ lead: 15 }, c), 15, "未设置课程覆盖时跟随全局");
  assert.equal(courseLeadFor({ lead: 15, courseReminders: { [key]: 5 } }, c), 5);
  assert.equal(courseLeadFor({ lead: 15, courseReminders: { [key]: -1 } }, c), -1);
  assert.equal(courseLeadFor({ lead: 0, courseReminders: { [key]: 30 } }, c), 30);
  assert.equal(courseLeadFor({ lead: 0 }, c), 0);
  assert.equal(courseLeadFor(null, c), 0);

  const cleaned = normalizeCourseReminders({
    [key]: "10",
    bad: 99,
    bad2: "abc",
    off: -1,
    arr: null,
  });
  assert.deepEqual(cleaned, { [key]: 10, off: -1 });
  assert.deepEqual(normalizeCourseReminders(["x"]), {});
  assert.deepEqual(normalizeCourseReminders(null), {});

  let map = setCourseReminderValue({}, key, "15");
  assert.equal(map[key], 15);
  map = setCourseReminderValue(map, key, "-1");
  assert.equal(map[key], -1);
  map = setCourseReminderValue(map, key, "");
  assert.equal(Object.prototype.hasOwnProperty.call(map, key), false);
  assert.equal(setCourseReminderValue({}, key, "999")[key], undefined);

  assert.equal(courseLeadLabel("", 15), "跟随全局 · 提前 15 分钟");
  assert.equal(courseLeadLabel("", 0), "跟随全局 · 已关闭");
  assert.equal(courseLeadLabel("-1", 15), "本课程不提醒");
  assert.equal(courseLeadLabel("10", 15), "提前 10 分钟提醒");
});

test("单门课程提醒接入 reminders：全局关闭时独立提醒仍生效，关闭课程则不提醒", () => {
  const course = {
    id: "c1",
    name: "高等数学",
    term: "2026-09-07",
    day: 3,
    weeks: "1-20",
    start: "08:00",
    end: "09:40",
    room: "教6-101",
  };
  const classes = schedule([course]);
  assert.ok(classes.length > 10);
  const key = "2026-09-07|高等数学";
  const first = classes[0];
  const base = { tasks: [], parcels: [], noticeReminders: [], lead: 0, morningBrief: 0 };
  const custom = reminders(
    { ...base, courseReminders: { [key]: 10 } },
    classes,
    0,
  );
  const classAlarms = custom.filter((t) => t.label === "上课提醒");
  assert.equal(classAlarms.length, classes.length);
  assert.equal(classAlarms[0].at, first.at - 10 * 60000);
  assert.match(classAlarms[0].title, /上课提醒 · 高等数学/);
  assert.equal(
    reminders({ ...base, lead: 15, courseReminders: { [key]: -1 } }, classes, 0).length,
    0,
    "课程单独关闭后不再生成上课提醒",
  );
  const global = reminders({ ...base, lead: 15 }, classes, 0);
  assert.equal(global.filter((t) => t.label === "上课提醒").length, classes.length);
});

test("每日课表早报：按设定时间生成、跳过无课与校历休课日、不生成已过时刻", () => {
  assert.equal(MORNING_BRIEF_OPTIONS.length, 4);
  assert.equal(normalizeMorningBrief(450), 450);
  assert.equal(normalizeMorningBrief(999), 0);
  assert.equal(normalizeMorningBrief("420"), 420);
  assert.equal(morningBriefLabel(480), "08:00");
  assert.equal(morningBriefLabel(0), "关闭");

  const now = new Date(2026, 11, 16, 6, 0, 0).getTime(); // 2026-12-16 周三 06:00
  const courses = [
    { id: "c1", name: "高等数学", term: "2026-09-07", day: 3, weeks: "1-20", start: "08:00", end: "09:40", room: "教6-101" },
    { id: "c2", name: "大学英语", term: "2026-09-07", day: 5, weeks: "1-20", start: "10:00", end: "11:40", room: "文德楼 201" },
  ];
  const classes = schedule(courses);
  const data = {
    morningBrief: 450,
    calendar: { rest: { "2026-12-18": "校庆" } },
  };
  const briefs = buildMorningBriefs(data, classes, now, 14);
  // 12/16 周三有课；12/18 周五被校历休课跳过；其他无课日跳过；12/23 周三在 14 天内。
  assert.ok(briefs.length >= 2);
  assert.ok(briefs.every((b) => b.label === "课表早报"));
  assert.ok(briefs.every((b) => b.at > now));
  const d16 = briefs.find((b) => b.date === "2026-12-16");
  assert.ok(d16);
  assert.equal(d16.at, stamp("2026-12-16", "07:30"));
  assert.equal(d16.route, "schedule:2026-12-16");
  assert.match(d16.title, /今日课表 · 1 节/);
  assert.match(d16.body, /08:00 高等数学 · 教6-101/);
  assert.equal(briefs.find((b) => b.date === "2026-12-18"), undefined);
  assert.ok(briefs.find((b) => b.date === "2026-12-23"));
  // 到 08:00 后，今天 07:30 的早报不再生成
  const later = new Date(2026, 11, 16, 8, 0, 0).getTime();
  assert.equal(buildMorningBriefs(data, classes, later, 14).find((b) => b.date === "2026-12-16"), undefined);
  assert.equal(buildMorningBriefs({ morningBrief: 0 }, classes, now).length, 0);
});

test("课表早报接入 reminders，且不计入铃铛未确认提醒", () => {
  const now = new Date(2026, 11, 16, 6, 0, 0).getTime();
  const classes = schedule([
    { id: "c1", name: "高等数学", term: "2026-09-07", day: 3, weeks: "1-20", start: "08:00", end: "09:40", room: "教6-101" },
  ]);
  const list = reminders({ tasks: [], parcels: [], noticeReminders: [], lead: 0, morningBrief: 450 }, classes, now);
  const brief = list.filter((t) => t.label === "课表早报");
  assert.ok(brief.length >= 2);
  assert.equal(brief[0].at, stamp("2026-12-16", "07:30"));
  const overdue = overdueAlarms(
    [{ at: now - 1000, label: "课表早报" }, { at: now - 1000, label: "日程提醒" }],
    now,
  );
  assert.equal(overdue.length, 1);
  assert.equal(overdue[0].label, "日程提醒");
});

test("校历关键节点：下一个假期、本学期结束、考试周与下学期开学", () => {
  const cal = {
    terms: ["2026-09-07", "2027-03-01"],
    counts: [20, 20],
    rest: {
      "2026-10-01": "国庆节",
      "2026-10-02": "国庆节",
      "2027-01-01": "元旦",
    },
  };
  const today = "2026-12-16";
  const exams = [
    { name: "高等数学", date: "2027-01-04", start: "09:00", end: "11:00" },
    { name: "大学英语", date: "2027-01-06", start: "14:00", end: "16:00" },
  ];
  const list = buildCalendarMilestones(cal, today, exams);
  const byKind = Object.fromEntries(list.map((m) => [m.kind, m]));
  assert.ok(byKind.rest);
  assert.equal(byKind.rest.title, "元旦");
  assert.equal(byKind.rest.daysLeft, diff("2027-01-01", today));
  assert.equal(byKind.termEnd.daysLeft, diff(add("2026-09-07", 139), today));
  assert.ok(byKind.examWeek);
  assert.equal(byKind.examWeek.date, "2027-01-04");
  assert.equal(byKind.examWeek.daysLeft, diff("2027-01-04", today));
  assert.match(byKind.examWeek.sub, /最近一场 1月4日 高等数学/);
  // 按剩余天数升序
  assert.deepEqual([...list].map((m) => m.daysLeft), [...list].map((m) => m.daysLeft).sort((a, b) => a - b));
  assert.equal(milestoneCountdownText(byKind.rest), byKind.rest.daysLeft + " 天后");
  assert.equal(milestoneCountdownText(byKind.examWeek), byKind.examWeek.daysLeft + " 天后");
  // 开学前 → 下一学期开学节点（国庆假期仍在后面，按剩余天数排序）
  const before = buildCalendarMilestones(cal, "2026-08-20", []);
  const termStart = before.find((m) => m.kind === "termStart");
  assert.ok(termStart);
  assert.match(termStart.title, /秋季学期开学/);
  assert.equal(termStart.daysLeft, diff("2026-09-07", "2026-08-20"));
  assert.ok(before.find((m) => m.kind === "rest" && m.title === "国庆节"));
  // 寒假中（上学期已结束、下学期未开学）：应显示下学期开学倒计时而不是缺失
  const winter = buildCalendarMilestones(cal, "2027-02-01", []);
  assert.equal(winter.find((m) => m.kind === "termEnd"), undefined);
  const springStart = winter.find((m) => m.kind === "termStart");
  assert.ok(springStart);
  assert.match(springStart.title, /春季学期开学/);
  assert.equal(springStart.daysLeft, diff("2027-03-01", "2027-02-01"));
  // 校历缺失或异常安全返回
  assert.deepEqual(buildCalendarMilestones(null, today, []), []);
  assert.deepEqual(buildCalendarMilestones({}, today, []), []);
});

test("稍后提醒：原位改期、保留其它字段并支持 10 分钟 / 1 小时", () => {
  const now = 1_800_000_000_000;
  assert.equal(SNOOZE_OPTIONS.length, 2);
  assert.equal(snoozeAt(now, 10), now + 10 * 60000);
  assert.equal(snoozeAt(now, 60), now + 60 * 60000);
  assert.equal(snoozeLabel(60), "1 小时");
  assert.equal(snoozeLabel(10), "10 分钟");
  const tasks = [
    { id: "a", at: now - 5000, title: "交作业", done: false },
    { id: "b", at: now + 5000, title: "开会", done: false },
    { id: "c", at: now - 1, title: "已完成", done: true },
  ];
  const next = snoozeTaskList(tasks, "a", now, 10);
  assert.equal(next[0].at, now + 10 * 60000);
  assert.equal(next[0].title, "交作业");
  assert.equal(next[0].done, false);
  assert.equal(next[1].at, tasks[1].at);
  assert.equal(tasks[0].at, now - 5000, "不修改原数组对象");
  const notices = [{ id: "n1", at: now - 1, title: "通知" }, { id: "n2", at: 5 }];
  const nNext = snoozeNoticeReminderList(notices, "n1", now, 60);
  assert.equal(nNext[0].at, now + 60 * 60000);
  assert.equal(nNext[1].at, 5);
  const parcels = [{ id: 7, status: "待取件", remind: now - 1 }, { id: 8, remind: 9 }];
  const pNext = snoozeParcelReminderList(parcels, 7, now, 10);
  assert.equal(pNext[0].remind, now + 10 * 60000);
  assert.equal(pNext[0].status, "待取件");
  assert.equal(pNext[1].remind, 9);
});

test("学期课表统计：本周节数、早八、最忙日、每日分布与学期过滤", () => {
  const term = "2026-09-07";
  const classes = [
    { id: "1", on: "2026-12-14", start: "08:00", name: "高等数学", term },
    { id: "2", on: "2026-12-16", start: "09:00", name: "大学英语", term },
    { id: "3", on: "2026-12-16", start: "14:00", name: "大学英语", term },
    { id: "4", on: "2026-12-20", start: "10:00", name: "体育", term },
    { id: "5", on: "2026-12-16", start: "08:00", name: "旧学期课程", term: "2025-09-01" },
  ];
  const stats = buildScheduleStats({ classes, term, today: "2026-12-16" });
  assert.equal(stats.total, 4);
  assert.equal(stats.thisWeek, 4);
  assert.equal(stats.early, 1);
  assert.equal(stats.uniqueCourses, 3);
  assert.deepEqual(stats.counts, [1, 0, 2, 0, 0, 0, 1]);
  assert.equal(stats.busiest.label, "周三");
  assert.equal(stats.busiest.count, 2);
  const empty = buildScheduleStats({ classes: [], term, today: "2026-12-16" });
  assert.equal(empty.total, 0);
  assert.equal(empty.busiest, null);
});

test("新提醒设置进入初始值、旧数据归一化与备份恢复", () => {
  const base = initial();
  assert.equal(base.morningBrief, 0);
  assert.deepEqual(base.courseReminders, {});
  const loaded = normalizeLoaded({
    morningBrief: 450,
    courseReminders: { "2026-09-07|高等数学": "10", bad: 99, off: -1 },
  });
  assert.equal(loaded.morningBrief, 450);
  assert.deepEqual(loaded.courseReminders, { "2026-09-07|高等数学": 10, off: -1 });
  assert.equal(normalizeLoaded({ morningBrief: 123 }).morningBrief, 0);
  assert.deepEqual(normalizeLoaded({ courseReminders: "bad" }).courseReminders, {});

  const data = {
    ...base,
    morningBrief: 480,
    courseReminders: { "2026-09-07|高等数学": -1, "2026-09-07|大学英语": 15 },
  };
  const restored = parseBackup(JSON.stringify(makeBackup(data)));
  assert.equal(restored.morningBrief, 480);
  assert.deepEqual(restored.courseReminders, {
    "2026-09-07|高等数学": -1,
    "2026-09-07|大学英语": 15,
  });
  const old = JSON.parse(JSON.stringify(makeBackup(data)));
  delete old.data.morningBrief;
  delete old.data.courseReminders;
  const oldRestored = parseBackup(JSON.stringify(old));
  assert.equal(oldRestored.morningBrief, 0);
  assert.deepEqual(oldRestored.courseReminders, {});
});

test("v1.13.0 界面与源文件接线齐全", () => {
  const pages = read("src/pages.jsx");
  assert.ok(pages.includes("每日课表早报"));
  assert.ok(pages.includes("calMilestones"));
  const panels = read("src/panels.jsx");
  assert.ok(panels.includes("CourseReminderSelect"));
  assert.ok(panels.includes("本课程提醒"));
  assert.ok(panels.includes("学期课表统计"));
  const alerts = read("src/AlertsPanel.jsx");
  assert.ok(alerts.includes("alertSnoozeRow"));
  assert.ok(alerts.includes("snoozeTask"));
  assert.ok(alerts.includes("snoozeNoticeReminder"));
  assert.ok(alerts.includes("snoozeParcelReminder"));
  const main = read("src/main.jsx");
  assert.ok(main.includes("snoozeTaskList"));
  assert.ok(main.includes("snoozeParcelReminderList"));
  const css = read("src/style.css");
  for (const cls of [".calMilestones", ".courseReminderRow", ".scheduleStatsCard", ".alertSnoozeRow"]) {
    assert.ok(css.includes(cls), "缺少样式 " + cls);
  }
});

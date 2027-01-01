import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  REPEAT_OPTIONS,
  normalizeRepeat,
  repeatLabel,
  taskDueAt,
  nextOccurrence,
  advanceRecurringTask,
  expandRecurringTaskAlarms,
} from "../src/recurrence.js";
import {
  snoozeTaskList,
  snoozeAt,
} from "../src/reminder-actions.js";
import {
  normalizeExamLead,
  examLeadLabel,
  EXAM_LEAD_OPTIONS,
} from "../src/reminder-prefs.js";
import {
  buildCalendarNodeReminders,
  examLeadFor,
} from "../src/calendar-reminders.js";
import {
  normalizeHomeLayout,
  DEFAULT_HOME_LAYOUT,
  hasMoreModules,
} from "../src/home-layout.js";
import { buildTermReport, termReportTitle } from "../src/term-report.js";
import { reminders, overdueAlarms } from "../src/reminders.js";
import { initial, stamp, add, monday, dateKey } from "../src/campus.js";
import { normalizeLoaded } from "../src/store.js";
import { makeBackup, parseBackup } from "../src/backup.js";
import { SEARCH_FEATURES } from "../src/search.js";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const localTime = (y, m, d, hh = 0, mm = 0) => new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
const dateOf = (ts) => dateKey(new Date(ts));

test("重复提醒规则：每天、工作日、每周及下一次时间", () => {
  assert.deepEqual(
    REPEAT_OPTIONS.map((o) => o.value),
    ["", "daily", "workdays", "weekly"],
  );
  assert.equal(normalizeRepeat("daily"), "daily");
  assert.equal(normalizeRepeat("yearly"), "");
  assert.equal(normalizeRepeat(undefined), "");
  assert.equal(repeatLabel("daily"), "每天重复");
  assert.equal(repeatLabel("workdays"), "工作日重复");
  const fri = localTime(2027, 1, 1, 8, 0); // 周五
  assert.equal(repeatLabel("weekly", fri), "每周五重复");
  assert.equal(repeatLabel(""), "");

  const base = localTime(2027, 1, 4, 8, 0); // 周一
  assert.equal(nextOccurrence(base, "daily", base), localTime(2027, 1, 5, 8, 0));
  assert.equal(nextOccurrence(base, "weekly", base), localTime(2027, 1, 11, 8, 0));
  assert.equal(nextOccurrence(base, "workdays", base), localTime(2027, 1, 5, 8, 0));
  assert.equal(
    nextOccurrence(localTime(2027, 1, 1, 8, 0), "workdays", localTime(2027, 1, 1, 8, 0)),
    localTime(2027, 1, 4, 8, 0),
    "周五的下一个工作日是周一",
  );
  assert.equal(
    nextOccurrence(localTime(2027, 1, 2, 8, 0), "workdays", localTime(2027, 1, 2, 8, 0)),
    localTime(2027, 1, 4, 8, 0),
    "周六基准的下一个工作日仍是周一",
  );
  assert.equal(
    nextOccurrence(localTime(2027, 1, 4, 8, 0), "daily", localTime(2027, 1, 8, 9, 0)),
    localTime(2027, 1, 9, 8, 0),
    "跳过已经过去的重复周期",
  );
  assert.equal(nextOccurrence(base, "bad", base), 0);

  const task = {
    id: "t1",
    kind: "日程",
    title: "每周例会",
    repeat: "weekly",
    at: base,
  };
  assert.equal(taskDueAt(task), base);
  assert.equal(taskDueAt({ ...task, snoozeUntil: base + 600000 }), base + 600000);
  assert.equal(taskDueAt(null), 0);

  const advanced = advanceRecurringTask(
    { ...task, snoozeUntil: base + 600000 },
    localTime(2027, 1, 4, 9, 0),
  );
  assert.equal(advanced.at, localTime(2027, 1, 11, 8, 0));
  assert.equal(advanced.snoozeUntil, undefined);
  assert.equal(advanced.repeat, "weekly");

  const daily = advanceRecurringTask(
    { id: "t2", repeat: "daily", at: localTime(2027, 1, 1, 8, 0) },
    localTime(2027, 1, 3, 9, 0),
  );
  assert.equal(daily.at, localTime(2027, 1, 4, 8, 0), "完成后推进到当前时间之后的下一次");
});

test("重复提醒稍后：只顺延本次，不改变基准 at；非重复仍原位改期", () => {
  const now = localTime(2027, 1, 4, 8, 0);
  const at = snoozeAt(now, 10);
  const list = snoozeTaskList(
    [
      { id: "r", repeat: "daily", at: now, done: false },
      { id: "n", at: now, done: false },
    ],
    "r",
    now,
    10,
  );
  assert.equal(list[0].at, now, "重复任务基准时间不变");
  assert.equal(list[0].snoozeUntil, at);
  assert.equal(taskDueAt(list[0]), at);
  const list2 = snoozeTaskList(list, "n", now, 60);
  assert.equal(list2[1].at, snoozeAt(now, 60));
  assert.equal(list2[1].done, false);
});

test("重复提醒展开未来 21 天闹钟：主任务不重复、过期后补出下一次", () => {
  const now = localTime(2027, 1, 4, 9, 0);
  const base = localTime(2027, 1, 4, 10, 0);
  const tasks = [
    { id: "d", kind: "日程", title: "吃药", repeat: "daily", at: base },
    { id: "done", kind: "日程", title: "已完成", repeat: "daily", at: base, done: true },
    { id: "one", kind: "日程", title: "一次", at: base },
  ];
  const list = expandRecurringTaskAlarms(tasks, now, 21);
  const dailyAlarms = list.filter((x) => x.title === "吃药");
  assert.equal(dailyAlarms.length, 20);
  assert.equal(dailyAlarms[0].at, localTime(2027, 1, 5, 10, 0));
  assert.equal(dailyAlarms[0].id, "d@" + dailyAlarms[0].at);
  assert.equal(dailyAlarms[0].label, "日程提醒");
  assert.equal(dailyAlarms[0].route, "panel:alerts");
  assert.ok(dailyAlarms[0].body.includes("每天重复"));
  assert.equal(list.filter((x) => x.title === "已完成").length, 0);
  assert.equal(list.filter((x) => x.title === "一次").length, 0);

  const overdueNow = localTime(2027, 1, 10, 9, 0);
  const overdue = expandRecurringTaskAlarms(
    [{ id: "o", kind: "作业", title: "交作业", repeat: "daily", at: localTime(2027, 1, 1, 8, 0) }],
    overdueNow,
    5,
  );
  assert.equal(overdue[0].at, localTime(2027, 1, 11, 8, 0));

  const data = initial();
  data.tasks = [{ id: "r1", kind: "日程", title: "晨跑", repeat: "daily", at: base }];
  const all = reminders(data, [], now);
  assert.ok(all.some((x) => x.id === "r1" && x.at === base));
  assert.ok(all.some((x) => x.id.startsWith("r1@")));
});

test("首页布局：默认值、规范化、备份往返与旧数据兼容", () => {
  const def = normalizeHomeLayout(undefined);
  assert.deepEqual(def, DEFAULT_HOME_LAYOUT);
  assert.equal(def.courses, true);
  assert.equal(def.moreOpen, false);
  const partial = normalizeHomeLayout({ courses: false, week: false, moreOpen: true, bad: 1 });
  assert.equal(partial.courses, false);
  assert.equal(partial.week, false);
  assert.equal(partial.tasks, true);
  assert.equal(partial.moreOpen, true);
  assert.equal(partial.bad, undefined);
  assert.equal(hasMoreModules(partial), true);
  assert.equal(hasMoreModules({ week: false, calendar: false, countdown: false }), false);

  assert.deepEqual(initial().homeLayout, DEFAULT_HOME_LAYOUT);
  const old = normalizeLoaded({ courses: [], homeLayout: { parcels: false } });
  assert.equal(old.homeLayout.parcels, false);
  assert.equal(old.homeLayout.courses, true);
  assert.equal(old.examLead, 45);
  assert.equal(old.calendarReminders, false);

  const data = initial();
  data.homeLayout = normalizeHomeLayout({
    courses: false, tasks: false, parcels: true, week: true, calendar: false, countdown: false, moreOpen: true,
  });
  data.examLead = 60;
  data.calendarReminders = true;
  const backup = makeBackup(data, new Date(2027, 0, 1));
  const restored = parseBackup(JSON.stringify(backup));
  assert.deepEqual(restored.homeLayout, data.homeLayout);
  assert.equal(restored.examLead, 60);
  assert.equal(restored.calendarReminders, true);
  const fallback = parseBackup(
    JSON.stringify({ ...backup, data: { ...backup.data, homeLayout: "bad", examLead: 999, calendarReminders: "yes" } }),
  );
  assert.deepEqual(fallback.homeLayout, DEFAULT_HOME_LAYOUT);
  assert.equal(fallback.examLead, 45);
  assert.equal(fallback.calendarReminders, false);
});

test("学期报告：课表统计、成绩摘要与考试安排聚合", () => {
  assert.equal(termReportTitle("2026-09-07"), "2026-2027 秋季学期");
  assert.equal(termReportTitle("2027-02-22"), "2026-2027 春季学期");
  assert.equal(termReportTitle(""), "本学期");
  const term = "2026-09-07";
  const classes = [
    { id: "a", name: "高等数学", term, on: "2027-01-04", start: "08:00", end: "09:40" },
    { id: "b", name: "线性代数", term, on: "2027-01-05", start: "10:00", end: "11:40" },
    { id: "c", name: "大学英语", term, on: "2027-01-05", start: "14:00", end: "15:40" },
    { id: "old", name: "旧课", term: "2025-09-01", on: "2027-01-04", start: "08:00", end: "09:40" },
  ];
  const data = {
    eduScores: {
      rows: [
        { name: "高等数学", score: "92", credit: "4", gradePoint: "4.0", term: "2026-2027-1" },
        { name: "线性代数", score: "78", credit: "3", gradePoint: "2.7", term: "2026-2027-1" },
        { name: "大学英语", score: "58", credit: "2", gradePoint: "0", term: "2026-2027-1" },
      ],
    },
    eduExams: {
      term: "2026-2027-1",
      rows: [
        { id: "e1", name: "高等数学", date: "2027-01-12", start: "09:00", end: "11:00" },
        { id: "e2", name: "大学英语", date: "2027-01-15", start: "14:00", end: "16:00" },
      ],
    },
    tasks: [{ id: "t", done: true }, { id: "t2", done: false }],
  };
  const report = buildTermReport({
    data,
    term,
    classes,
    today: "2027-01-04",
    now: stamp("2027-01-04", "09:00"),
  });
  assert.equal(report.termName, "2026-2027 秋季学期");
  assert.equal(report.stats.total, 3);
  assert.equal(report.stats.thisWeek, 3);
  assert.equal(report.stats.uniqueCourses, 3);
  assert.equal(report.stats.early, 1);
  assert.equal(report.stats.busiest.label, "周二");
  assert.equal(report.stats.busiest.count, 2);
  assert.equal(report.hasGrades, true);
  assert.equal(report.gpa, 3.443);
  assert.equal(report.credits, 9);
  assert.equal(report.courseCount, 3);
  assert.equal(report.failed, 1);
  assert.equal(report.best.name, "高等数学");
  assert.equal(report.worst.name, "线性代数");
  assert.equal(report.hasExams, true);
  assert.equal(report.examCount, 2);
  assert.equal(report.upcomingExamCount, 2);
  assert.equal(report.doneTasks, 1);

  const empty = buildTermReport({ data: {}, term: "", classes: [], today: "2027-01-04" });
  assert.equal(empty.hasGrades, false);
  assert.equal(empty.hasExams, false);
  assert.equal(empty.stats.total, 0);
});

test("考试提前量与校历节点提醒：规范化、生成规则与系统提示不入铃铛", () => {
  assert.deepEqual(EXAM_LEAD_OPTIONS, [30, 45, 60, 120]);
  assert.equal(normalizeExamLead(undefined), 45);
  assert.equal(normalizeExamLead(30), 30);
  assert.equal(normalizeExamLead(120), 120);
  assert.equal(normalizeExamLead(99), 45);
  assert.equal(examLeadLabel(60), "提前 60 分钟");
  assert.equal(examLeadFor({ examLead: 120 }), 120);

  const cal = {
    terms: ["2026-08-31", "2027-02-22"],
    counts: [20, 20],
    rest: {
      "2027-01-18": "寒假",
      "2027-01-19": "寒假",
    },
  };
  const now = stamp("2027-01-01", "09:00");
  const data = {
    calendar: cal,
    calendarReminders: true,
    eduExams: {
      rows: [{ id: "e1", name: "高等数学", date: "2027-01-12", start: "09:00", end: "11:00" }],
    },
  };
  const list = buildCalendarNodeReminders(data, now, 60);
  assert.ok(list.length >= 3);
  assert.ok(list.every((x) => x.system === true && x.label === "校历提醒" && x.route === "panel:term"));
  const rest = list.find((x) => x.id === "cal-rest-2027-01-18");
  assert.ok(rest);
  assert.equal(rest.at, stamp("2027-01-17", "20:00"));
  assert.ok(rest.title.includes("寒假"));
  assert.ok(rest.body.includes("共 2 天"));
  const termRem = list.find((x) => x.id === "cal-term-2027-02-22");
  assert.ok(termRem, "下学期开学前 3 天提醒");
  assert.equal(termRem.at, stamp("2027-02-19", "20:00"));
  const examRem = list.find((x) => x.id === "cal-exam-2027-01-11");
  assert.ok(examRem, "考试周开始前一天提醒");
  assert.equal(examRem.at, stamp("2027-01-10", "20:00"));
  assert.equal(dateOf(examRem.at), add(monday("2027-01-12"), -1));

  assert.deepEqual(buildCalendarNodeReminders({ ...data, calendarReminders: false }, now, 60), []);
  assert.deepEqual(buildCalendarNodeReminders({ ...data, calendar: null }, now, 60), []);

  const all = reminders(data, [], now);
  assert.ok(all.some((x) => x.label === "校历提醒" && x.system));
  const later = stamp("2027-01-18", "09:00");
  const overdue = overdueAlarms(reminders(data, [], now), later);
  assert.equal(overdue.some((x) => x.system || x.label === "校历提醒"), false);
});

test("v1.16.0 源文件与界面接线齐全", () => {
  const forms = read("src/forms.jsx");
  assert.ok(forms.includes("REPEAT_OPTIONS"));
  assert.ok(forms.includes("nextTask.repeat = repeat"));
  const alerts = read("src/AlertsPanel.jsx");
  assert.ok(alerts.includes("taskDueAt"));
  assert.ok(alerts.includes("完成本次"));
  assert.ok(alerts.includes("repeatLabel"));
  assert.ok(alerts.includes("整个系列"));
  const main = read("src/main.jsx");
  assert.ok(main.includes("advanceRecurringTask"));
  assert.ok(main.includes('"termReport"'));
  assert.ok(main.includes('"homeLayout"'));
  assert.ok(main.includes('homeLayout: "首页布局"'));
  assert.ok(main.includes('termReport: "学期报告"'));
  assert.ok(main.includes('"term"'));
  const remindersSrc = read("src/reminders.js");
  assert.ok(remindersSrc.includes("expandRecurringTaskAlarms"));
  assert.ok(remindersSrc.includes("buildCalendarNodeReminders"));
  assert.ok(remindersSrc.includes("!t.system"));
  const actions = read("src/reminder-actions.js");
  assert.ok(actions.includes("snoozeUntil"));

  const sub = read("src/SettingsSubPanels.jsx");
  assert.ok(sub.includes("export function HomeLayoutPanel"));
  assert.ok(sub.includes("DEFAULT_HOME_LAYOUT"));
  const panels = read("src/panels.jsx");
  assert.ok(panels.includes('case "homeLayout"'));
  assert.ok(panels.includes('case "termReport"'));
  assert.ok(panels.includes("TermReportPanel"));
  assert.ok(panels.includes('open("termReport")'));
  const pages = read("src/pages.jsx");
  for (const k of ["homeLayout", "termReport", "examLead", "calendarReminders", "EXAM_LEAD_OPTIONS"]) {
    assert.ok(pages.includes(k), "pages 缺少 " + k);
  }
  assert.ok(pages.includes("normalizeHomeLayout"));
  assert.ok(pages.includes("layout.courses"));
  assert.ok(pages.includes("layout.parcels"));
  assert.ok(pages.includes("layout.countdown"));
  assert.ok(pages.includes('open("homeLayout")'));
  assert.ok(pages.includes("考试提醒提前量"));
  assert.ok(pages.includes("校历关键节点提醒"));
  assert.ok(pages.includes("layout.tasks"));

  const edu = read("src/EduPanels.jsx");
  assert.ok(edu.includes("normalizeExamLead"));
  assert.ok(edu.includes("examLead"));
  assert.ok(edu.includes("加入提醒（提前 {examLead} 分钟）"));
  assert.equal(edu.includes("提前 45 分钟"), false, "考试提前量按钮不应写死 45 分钟");

  const share = read("src/shareCard.js");
  assert.ok(share.includes("export function buildTermReportCard"));
  assert.ok(share.includes("学期报告"));
  const panel = read("src/TermReportPanel.jsx");
  assert.ok(panel.includes("buildTermReport"));
  assert.ok(panel.includes("buildTermReportCard"));
  assert.ok(panel.includes("shareCardCanvas"));
  assert.ok(panel.includes("登录教务"));

  for (const panelId of ["homeLayout", "termReport"]) {
    assert.ok(SEARCH_FEATURES.some((f) => f.panel === panelId), "搜索缺少入口 " + panelId);
  }
  const css = read("src/style.css");
  for (const cls of [
    ".fieldHint",
    ".homeLayoutCard",
    ".termReportHero",
    ".termReportStats",
    ".termReportSection",
    ".termReportEntryBtn",
  ]) {
    assert.ok(css.includes(cls), "样式缺少 " + cls);
  }
  assert.ok(read("src/calendar-reminders.js").includes("buildCalendarNodeReminders"));
  assert.ok(read("src/home-layout.js").includes("normalizeHomeLayout"));
  assert.ok(read("src/term-report.js").includes("buildTermReport"));
});

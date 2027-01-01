import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildTermReport } from "../src/term-report.js";
import {
  pendingReminderCount,
  alarmWindowInfo,
  reminders,
} from "../src/reminders.js";
import {
  buildDiagnosticsFromAlarms,
  permissionStateFrom,
  permissionStateLabel,
} from "../src/reminder-diagnostics.js";
import {
  nextOccurrence,
  advanceRecurringTask,
  skipRecurringTask,
  expandRecurringTaskAlarms,
  normalizeRepeatUntil,
} from "../src/recurrence.js";
import {
  normalizeHomeLayout,
  moveHomeLayoutItem,
  DEFAULT_HOME_LAYOUT,
  HOME_LAYOUT_CORE,
  HOME_LAYOUT_MORE,
} from "../src/home-layout.js";
import { initial, stamp } from "../src/campus.js";
import { makeBackup, parseBackup } from "../src/backup.js";
import { searchEverything, SEARCH_FEATURES } from "../src/search.js";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const localTime = (y, m, d, hh = 0, mm = 0) => new Date(y, m - 1, d, hh, mm, 0, 0).getTime();

test("学期报告按当前学期过滤成绩与考试，并标注缓存时间", () => {
  const term = "2026-09-07"; // 2026-2027-1
  const data = {
    eduScores: {
      at: localTime(2027, 1, 2, 10, 0),
      rows: [
        { name: "高数", score: "92", credit: "4", gradePoint: "4.0", term: "2026-2027-1" },
        { name: "旧课A", score: "60", credit: "5", gradePoint: "1.0", term: "2025-2026-1" },
        { name: "旧课B", score: "55", credit: "5", gradePoint: "0", term: "2025-2026-2" },
      ],
    },
    eduExams: {
      at: localTime(2027, 1, 2, 11, 0),
      term: "2026-2027-1",
      rows: [{ id: "e1", name: "高数", date: "2027-01-12", start: "09:00", end: "11:00" }],
    },
  };
  const report = buildTermReport({
    data,
    term,
    classes: [],
    today: "2027-01-04",
    now: stamp("2027-01-04", "09:00"),
  });
  assert.equal(report.termCode, "2026-2027-1");
  assert.equal(report.hasGrades, true);
  assert.equal(report.courseCount, 1, "只统计当前学期成绩课程");
  assert.equal(report.credits, 4);
  assert.equal(report.failed, 0);
  assert.equal(report.gpa, 4);
  assert.equal(report.scoresOtherCache, false);
  assert.equal(report.scoresCachedTotal, 3);
  assert.equal(report.scoresAt, localTime(2027, 1, 2, 10, 0));
  assert.equal(report.hasExams, true);
  assert.equal(report.examCount, 1);
  assert.equal(report.examOtherCache, false);
  assert.equal(report.examCacheAt, localTime(2027, 1, 2, 11, 0));

  const mismatch = buildTermReport({
    data: {
      eduScores: { at: 123, rows: [{ name: "旧课", score: "80", credit: "2", gradePoint: "3.0", term: "2025-2026-1" }] },
      eduExams: { at: 456, term: "2025-2026-1", rows: [{ id: "x", name: "旧考试", date: "2027-01-12", start: "09:00", end: "11:00" }] },
    },
    term,
    classes: [],
    today: "2027-01-04",
    now: stamp("2027-01-04", "09:00"),
  });
  assert.equal(mismatch.hasGrades, false, "只有旧学期成绩时不冒充本学期成绩");
  assert.equal(mismatch.scoresOtherCache, true);
  assert.equal(mismatch.hasExams, false, "考试缓存属于其他学期时不混入报告");
  assert.equal(mismatch.examOtherCache, true);
  assert.equal(mismatch.examCount, 0);
});

test("待提醒计数与提醒诊断：只统计真实待办，超限可告警", () => {
  const now = localTime(2027, 1, 4, 9, 0);
  const data = {
    tasks: [
      { id: "t1", title: "交作业", at: now + 3600000 },
      { id: "t2", title: "已完成", at: now + 1000, done: true },
    ],
    noticeReminders: [{ id: "n1" }, { id: "n2" }],
    parcels: [
      { id: "p1", status: "待取件", remind: now + 3600000 },
      { id: "p2", status: "待取件", remind: now - 2 * 86400000 },
      { id: "p3", status: "已签收", remind: now + 3600000 },
    ],
  };
  assert.equal(pendingReminderCount(data, now), 4);

  const info = alarmWindowInfo(
    Array.from({ length: 170 }, (_, i) => ({
      id: "a" + i,
      at: now + (i + 1) * 60000,
      label: "日程提醒",
      title: "提醒" + i,
    })),
    now,
  );
  assert.equal(info.scheduled, 160);
  assert.equal(info.truncated, 10);
  assert.equal(info.next.title, "提醒0");
  const diag = buildDiagnosticsFromAlarms(data, reminders(data, [], now), now);
  assert.equal(diag.pending, 4);
  assert.equal(diag.tasks, 1);
  assert.equal(diag.notices, 2);
  assert.equal(diag.parcels, 1);

  assert.equal(permissionStateFrom({ Connect: { notifyEnabled: () => true } }), "granted");
  assert.equal(permissionStateFrom({ Connect: { notifyEnabled: () => false } }), "denied");
  assert.equal(permissionStateFrom({ Notification: { permission: "default" } }), "default");
  assert.equal(permissionStateFrom({ Notification: { permission: "denied" } }), "denied");
  assert.equal(permissionStateFrom(null), "unsupported");
  assert.ok(permissionStateLabel("granted").includes("已开启"));
  assert.ok(permissionStateLabel("denied").includes("不会"));
});

test("重复提醒截止日期、跳过下一次与系列结束", () => {
  const base = localTime(2027, 1, 4, 8, 0);
  const until = localTime(2027, 1, 6, 23, 59);
  assert.equal(normalizeRepeatUntil(until), until);
  assert.equal(normalizeRepeatUntil("bad"), 0);
  assert.equal(nextOccurrence(base, "daily", base, until), localTime(2027, 1, 5, 8, 0));
  assert.equal(nextOccurrence(localTime(2027, 1, 5, 8, 0), "daily", localTime(2027, 1, 5, 8, 0), until), localTime(2027, 1, 6, 8, 0));
  assert.equal(nextOccurrence(localTime(2027, 1, 6, 8, 0), "daily", localTime(2027, 1, 6, 8, 0), until), 0);

  const task = { id: "r", title: "吃药", kind: "日程", repeat: "daily", at: base, repeatUntil: until };
  const skipped = skipRecurringTask(task, base);
  assert.equal(skipped.at, localTime(2027, 1, 5, 8, 0));
  assert.equal(skipped.done, undefined);
  const ended = advanceRecurringTask(
    { ...task, at: localTime(2027, 1, 6, 8, 0) },
    localTime(2027, 1, 6, 9, 0),
  );
  assert.equal(ended.done, true, "超过截止日期后完成本次即结束系列");
  const skippedEnd = skipRecurringTask(
    { ...task, at: localTime(2027, 1, 6, 8, 0) },
    localTime(2027, 1, 6, 9, 0),
  );
  assert.equal(skippedEnd.done, true);

  const alarms = expandRecurringTaskAlarms([task], base, 10);
  assert.equal(alarms.length, 2, "只展开到截止日期内的 1/5 与 1/6");
  assert.equal(alarms[alarms.length - 1].at, localTime(2027, 1, 6, 8, 0));
});

test("首页布局：顺序规范化、移动与备份往返", () => {
  const def = normalizeHomeLayout();
  assert.deepEqual(def.order, HOME_LAYOUT_CORE);
  assert.deepEqual(def.moreOrder, HOME_LAYOUT_MORE);
  const messy = normalizeHomeLayout({
    order: ["tasks", "tasks", "bad", "courses"],
    moreOrder: ["countdown"],
  });
  assert.deepEqual(messy.order, ["tasks", "courses", "parcels"]);
  assert.deepEqual(messy.moreOrder, ["countdown", "week", "calendar"]);
  const movedCore = moveHomeLayoutItem(def, "tasks", -1);
  assert.deepEqual(movedCore.order, ["tasks", "courses", "parcels"]);
  assert.deepEqual(moveHomeLayoutItem(def, "courses", -1).order, def.order, "越界移动保持不变");
  const movedMore = moveHomeLayoutItem(def, "calendar", 1);
  assert.deepEqual(movedMore.moreOrder, ["week", "countdown", "calendar"]);
  assert.deepEqual(DEFAULT_HOME_LAYOUT.order, HOME_LAYOUT_CORE);

  const data = initial();
  data.homeLayout = normalizeHomeLayout({ ...data.homeLayout, order: ["tasks", "courses", "parcels"], moreOpen: true });
  const restored = parseBackup(JSON.stringify(makeBackup(data, new Date(2027, 0, 1))));
  assert.deepEqual(restored.homeLayout.order, ["tasks", "courses", "parcels"]);
  assert.equal(restored.homeLayout.moreOpen, true);
});

test("全局搜索覆盖提醒、快递、考试、校历与官网入口", () => {
  const tasks = [{ id: "t1", title: "晨跑打卡", kind: "日程", at: 1, repeat: "daily" }];
  const parcels = [{ id: "p1", carrier: "中通", code: "3-8-205", address: "东苑驿站", status: "待取件", num: "YT123" }];
  const exams = [{ name: "高等数学", date: "2027-01-12", start: "09:00", end: "11:00", room: "明德楼101" }];
  const calendar = [
    { id: "rest-1", title: "寒假 · 放假安排", sub: "2027-01-18 至 2027-02-20", keywords: "寒假 放假 校历" },
    { id: "mile-1", title: "考试周", sub: "1月11日 开始", keywords: "考试周 校历" },
  ];
  const links = [
    { id: "school", label: "教务系统", sub: "选课与成绩", url: "https://jwxt.nuist.edu.cn/" },
    { id: "vpn", label: "VPN", sub: "校外访问", url: "https://vpn.nuist.edu.cn/" },
  ];
  const opts = { tasks, parcels, exams, calendar, links };

  const taskHit = searchEverything("晨跑", opts);
  assert.ok(taskHit.some((g) => g.group === "提醒"));
  assert.equal(taskHit.find((g) => g.group === "提醒").items[0].kind, "task");

  const parcelHit = searchEverything("中通", opts);
  assert.ok(parcelHit.some((g) => g.group === "快递" && g.items[0].x.id === "p1"));
  assert.ok(searchEverything("YT123", opts).some((g) => g.group === "快递"));

  const examHit = searchEverything("高等数学", opts);
  assert.ok(examHit.some((g) => g.group === "考试"));
  assert.equal(examHit.find((g) => g.group === "考试").items[0].kind, "exam");

  const calHit = searchEverything("寒假", opts);
  assert.ok(calHit.some((g) => g.group === "校历与节点"));

  const linkHit = searchEverything("教务系统", opts);
  assert.ok(linkHit.some((g) => g.group === "官网入口"));

  const empty = searchEverything("", opts);
  assert.equal(empty.length, 1);
  assert.equal(empty[0].group, "功能");
  assert.equal(empty[0].items.length, SEARCH_FEATURES.length);
});

test("v1.17.0 源文件接线：隐私合并、校园入口、提醒诊断与可读性", () => {
  const pages = read("src/pages.jsx");
  assert.ok(pages.includes("pendingReminderCount(data, ctx.now)"));
  assert.ok(!pages.includes("ctx.alarms.filter((t) => t.at > ctx.now)"));
  assert.ok(pages.includes("<ReminderDiagnosticsCard ctx={ctx} />"));
  assert.ok(pages.includes("<NotificationStatusRow />"));
  assert.ok(pages.includes("profileFold"));
  assert.ok(pages.includes("自定义首页布局"));
  assert.ok(pages.includes("layout.order.indexOf"));
  assert.ok(pages.includes("layout.moreOrder.indexOf"));

  const alarms = read("src/AlertsPanel.jsx");
  assert.ok(alarms.includes("taskEdit"));
  assert.ok(alarms.includes("calendarList"));
  assert.ok(alarms.includes("CalendarDays"));
  assert.ok(alarms.includes("ReminderDiagnosticsCard"));

  const forms = read("src/forms.jsx");
  assert.ok(forms.includes("重复截止日期"));
  assert.ok(forms.includes("跳过下一次"));
  assert.ok(forms.includes("skipRecurringTask"));

  const panels = read("src/panels.jsx");
  assert.ok(panels.includes('case "taskEdit"'));
  assert.ok(panels.includes("<PrivacyHubPanel"));
  const main = read("src/main.jsx");
  assert.ok(main.includes('taskEdit: "编辑提醒"'));
  assert.ok(main.includes('privacy: "隐私与数据"'));
  const privacy = read("src/PrivacyPanel.jsx");
  assert.ok(privacy.includes("export function PrivacyHubPanel"));
  assert.ok(privacy.includes("清除全部本地数据"));

  const sub = read("src/SettingsSubPanels.jsx");
  assert.ok(sub.includes("moveHomeLayoutItem"));
  assert.ok(sub.includes("homeLayoutMoves"));
  assert.ok(sub.includes("隐私与数据"));
  assert.ok(!sub.includes('open("privacyData"'));
  const health = read("src/ReminderHealth.jsx");
  assert.ok(health.includes("NotificationStatusRow"));
  assert.ok(health.includes("ReminderDiagnosticsCard"));
  assert.ok(health.includes("160"));

  const campus = read("src/CampusPage.jsx");
  assert.ok(campus.includes("CAMPUS_SERVICES"));
  for (const id of ["empty", "places", "library", "transport", "health", "guide"]) {
    assert.ok(campus.includes('id: "' + id + '"'));
  }
  assert.ok(campus.includes("ctx.open(item.id)"));

  const search = read("src/SearchPanel.jsx");
  for (const word of ["calendarNodes", "CAMPUS_LINKS", "taskEdit", "package", "exams"]) {
    assert.ok(search.includes(word), "搜索面板缺少 " + word);
  }
  const css = read("src/style.css");
  for (const cls of [
    ".homeFlow", ".profileFold", ".campusQuickGrid", ".reminderHealthCard",
    ".homeLayoutGroupLabel", ".statusPill",
  ]) {
    assert.ok(css.includes(cls), "样式缺少 " + cls);
  }
  // 通用文字不低于 12px；仅密集课表网格保留紧凑类例外
  const tiny = [...css.matchAll(/font-size:\s*([0-9.]+)px/g)]
    .map((m) => Number(m[1]))
    .filter((n) => n < 12);
  assert.ok(tiny.length <= 8, "存在过多小于 12px 的字号：" + tiny.join(","));
  const java = read("android/src/main/java/life/nuistcampus/app/MainActivity.java");
  assert.ok(java.includes("boolean notifyEnabled()"));
});

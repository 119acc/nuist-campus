import test from "node:test";
import assert from "node:assert/strict";
import {
  planImportMerge,
  mergeCourses,
  formatWeeks,
  weeks,
  schedule,
} from "../src/campus.js";
import {
  toggleSavedNotice,
  isNoticeSaved,
  markNoticeRead,
  matchesKeywords,
  mergeNoticeLists,
  summarizeNoticeText,
  cleanKeywords,
} from "../src/notices-local.js";
import { countdownText, weekDayPills, freeWindows, weekRhythmSummary } from "../src/insights.js";
import { gridTimeProgress } from "../src/timetable.js";
import { reminders } from "../src/reminders.js";
import { makeBackup, parseBackup } from "../src/backup.js";

const base = {
  id: "c1",
  term: "2026-08-31",
  name: "电路原理",
  day: 1,
  start: "08:00",
  end: "09:40",
  weeks: "1-2",
  room: "长望楼101",
  teacher: "王老师",
  color: 4,
};

test("智能合并课表：换教室不重复建课，自动更新教室与周次，保留自定义颜色", () => {
  const incoming = [{ ...base, id: "new-id", color: 2, room: "学科楼204", weeks: "1-3" }];
  const plan = planImportMerge([base], incoming);
  assert.equal(plan.merged.length, 1);
  assert.equal(plan.added.length, 0);
  assert.equal(plan.updated.length, 1);
  assert.equal(plan.updatedCount, 1);
  assert.equal(plan.merged[0].room, "学科楼204");
  assert.equal(plan.merged[0].color, 4);
  assert.deepEqual(weeks(plan.merged[0].weeks), [1, 2, 3]);
  assert.equal(mergeCourses([base], [{ ...base, room: "别的楼" }]).length, 0);
});

test("智能合并课表：部分周次重叠合并为一段安排，不重复展开日期", () => {
  const plan = planImportMerge([base], [{ ...base, id: "inc2", weeks: "2-3" }]);
  assert.equal(plan.merged.length, 1);
  assert.equal(plan.updatedCount, 1);
  assert.deepEqual(schedule(plan.merged).map((x) => x.on), [
    "2026-08-31",
    "2026-09-07",
    "2026-09-14",
  ]);
  const same = planImportMerge([base], [base]);
  assert.equal(same.unchanged, 1);
  assert.equal(same.addedCount, 0);
});

test("周次压缩格式保持无损", () => {
  for (const list of [[1, 3, 4], [1, 3, 5, 7], [2, 4, 5], [1, 2, 3], [5], [2, 4, 6, 9, 10]]) {
    assert.deepEqual(weeks(formatWeeks(list)), [...new Set(list)].sort((a, b) => a - b));
  }
});

test("通知收藏、已读、去重与关注词匹配", () => {
  const item = { id: "u1", title: "关于选课安排的通知", url: "https://bulletin.nuist.edu.cn/info/1.htm", date: "2026-12-30", tag: "教学" };
  const saved = toggleSavedNotice([], item, 123);
  assert.equal(saved.length, 1);
  assert.ok(isNoticeSaved(saved, item));
  assert.equal(toggleSavedNotice(saved, item).length, 0);

  let read = markNoticeRead([], "u1");
  read = markNoticeRead(read, "u1");
  assert.deepEqual(read, ["u1"]);

  const keywords = cleanKeywords(["#选课", "选课", "  奖学金  "]);
  assert.deepEqual(keywords, ["选课", "奖学金"]);
  assert.ok(matchesKeywords(item, keywords));
  assert.ok(!matchesKeywords(item, ["实习"]));

  const merged = mergeNoticeLists([[item], [{ ...item, title: "重复" }], [{ ...item, id: "u2", url: "https://bulletin.nuist.edu.cn/info/2.htm", date: "2026-12-31" }]]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, "u2");
});

test("通知摘要：过滤称呼落款噪声，合并官网拆字日期中的空格", () => {
  const text = "各单位：为保证2027年寒假工作顺利开展，现将有关事项通知如下。学生下学期于 2027 年 2 月 22 日开始上课。请各单位于 1 月 1 2 日前将值班表报送到校长办公室。特此通知。上一篇 下一篇 责任编辑：张三";
  const summary = summarizeNoticeText(text);
  assert.match(summary, /2027年2月22日/);
  assert.match(summary, /1月12日/);
  assert.ok(summary.startsWith("为保证"));
  assert.doesNotMatch(summary, /上一篇|各单位：/);
  assert.ok(summary.length <= 560);
  const spaced = summarizeNoticeText("各位同学：为保证2027年寒假工作 顺利 开展，学生 寒假从1月16日（周 六 ）开始，请使用 Office 365 查阅附件安排详情。");
  assert.match(spaced, /工作顺利开展/);
  assert.match(spaced, /（周六）/);
  assert.match(spaced, /Office 365/);
});

test("周节奏、空档、倒计时与当前时间网格位置", () => {
  const classes = [
    { on: "2026-12-28", start: "08:00", end: "09:40", at: 100, until: 200, name: "A", color: 1 },
    { on: "2026-12-28", start: "13:45", end: "15:25", at: 300, until: 400, name: "B", color: 2 },
  ];
  const pills = weekDayPills("2026-12-28", classes, {}, "2026-12-28");
  assert.equal(pills.length, 7);
  assert.equal(pills[0].count, 2);
  assert.equal(pills[1].count, 0);
  assert.ok(pills[0].isToday);
  const summary = weekRhythmSummary(classes, "2026-12-28", {}, 250);
  assert.equal(summary.total, 2);
  assert.equal(summary.remaining, 1);
  assert.equal(summary.freeDays, 6);
  const gaps = freeWindows(classes);
  assert.ok(gaps.some((g) => g.text === "09:40–13:45"));
  assert.equal(countdownText(Date.now() + 95 * 60000, Date.now()), "1 小时 35 分");
  assert.equal(countdownText(100, 200), "已到时");
  assert.equal(gridTimeProgress(minutesOf("08:22")), (22 / 45) / 12);
  assert.equal(gridTimeProgress(minutesOf("07:00")), null);
  assert.equal(gridTimeProgress(minutesOf("23:00")), null);
});

function minutesOf(t) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

test("富提醒元数据包含标题、正文与直达路由；新备份字段完整恢复并过滤危险链接", () => {
  const now = Date.now();
  const data = {
    ...makeBackup({
      courses: [],
      parcels: [],
      tasks: [{ id: "t1", title: "期末复习", kind: "考试", at: now + 600000 }],
      noticeReminders: [{ id: "r1", title: "评教通知", url: "https://bulletin.nuist.edu.cn/a.htm", at: now + 1200000 }],
      savedNotices: [{ id: "u1", title: "收藏通知", url: "https://bulletin.nuist.edu.cn/s.htm" }],
      readNotices: ["u1"],
      watchKeywords: ["选课"],
      scheduleView: "day",
      lastImport: { source: "教务系统", at: now, records: 20, courses: 8, termStart: "2026-08-31", mode: "merge" },
    }).data,
    lead: 0,
  };
  const alarms = reminders(data, []);
  assert.equal(alarms.length, 2);
  assert.ok(alarms.every((a) => a.title && a.body && a.route));
  assert.ok(alarms.some((a) => a.route === "notice:https%3A%2F%2Fbulletin.nuist.edu.cn%2Fa.htm"));

  const backup = makeBackup(data);
  const restored = parseBackup(JSON.stringify(backup));
  assert.equal(restored.savedNotices.length, 1);
  assert.deepEqual(restored.watchKeywords, ["选课"]);
  assert.equal(restored.scheduleView, "day");
  assert.equal(restored.lastImport.records, 20);

  const evil = JSON.parse(JSON.stringify(backup));
  evil.data.savedNotices.push({ title: "坏链", url: "javascript:alert(1)" });
  assert.equal(parseBackup(JSON.stringify(evil)).savedNotices.length, 1);
});

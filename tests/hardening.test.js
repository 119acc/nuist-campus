import test from "node:test";
import assert from "node:assert/strict";
import {
  adjust,
  groupCourses,
  pickCourseFields,
  recurringRecords,
  sanitizeCourse,
  schedule,
  termFor,
  week,
} from "../src/campus.js";
import { parseBackup, makeBackup } from "../src/backup.js";
import { normalizeLoaded } from "../src/store.js";
import { hasDue, overdueAlarms, reminders } from "../src/reminders.js";
import { recolorCourse } from "../src/colors.js";
import { calendarStale } from "../src/api-model.js";
import { NOTICE_CATEGORIES } from "../src/official.js";

const base = {
  id: "a",
  term: "2026-08-31",
  name: "高数",
  room: "N101",
  day: 1,
  weeks: "1-2",
  start: "08:00",
  end: "09:40",
  color: 3,
};

test("删除整门课只统计常规排课，单次调课/补课记录保留", () => {
  const moved = adjust([base], { ...base, on: "2026-08-31" }, {
    date: "2026-09-01",
    start: "14:00",
    end: "15:35",
    room: "A201",
  });
  const group = groupCourses(moved)[0];
  assert.equal(group.records.length, 2);
  const recurring = recurringRecords(group.records);
  assert.equal(recurring.length, 1);
  assert.equal(recurring[0].id, base.id);
  const remaining = moved.filter((c) => !recurring.some((r) => r.id === c.id));
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].date, "2026-09-01");
});

test("课次运行时字段不会写回课程表", () => {
  const event = {
    ...base,
    on: "2026-08-31",
    at: 123,
    until: 456,
    dayNum: 1,
    pos: { start: 1, span: 2 },
    lane: 0,
    lanes: 1,
  };
  const picked = pickCourseFields(event);
  assert.deepEqual(Object.keys(picked).sort(), [
    "color",
    "day",
    "end",
    "id",
    "name",
    "room",
    "start",
    "term",
    "weeks",
  ]);
  assert.equal(picked.on, undefined);
  assert.equal(picked.pos, undefined);
});

test("课程校验：坏记录被丢弃，旧数据加载自动修复，备份恢复不再放行毒数据", () => {
  assert.equal(sanitizeCourse({ name: "缺周次", day: 1, start: "08:00", end: "09:40", term: "2026-08-31" }), null);
  assert.equal(sanitizeCourse({ ...base, start: "10:00", end: "09:00" }), null);
  assert.equal(sanitizeCourse({ ...base, day: 9 }), null);
  const cleaned = sanitizeCourse({ ...base, on: "2026-08-31", pos: { start: 1 }, id: 7 });
  assert.equal(cleaned.pos, undefined);
  assert.equal(cleaned.on, undefined);
  assert.equal(cleaned.id, "7");
  const single = sanitizeCourse({ id: "s", name: "补课", date: "2026-09-01", start: "14:00", end: "15:35", term: "2026-08-31", color: 2 });
  assert.equal(single.date, "2026-09-01");
  assert.equal(schedule([cleaned, single]).length, 3);

  const backup = JSON.parse(JSON.stringify(makeBackup({ ...makeBackup({ courses: [base] }).data })));
  backup.data.courses.push({ id: "bad", name: "坏课", day: 1, start: "08:00", end: "09:40" });
  const restored = parseBackup(JSON.stringify(backup));
  assert.equal(restored.courses.length, 1);
  assert.equal(restored.courses[0].name, "高数");

  const loaded = normalizeLoaded({
    courses: [base, { name: "坏了", weeks: "abc", day: 1, start: "08:00", end: "09:40", term: "2026-08-31" }],
    tasks: "not-array",
    parcels: [{ id: "p1" }, { nope: true }, null],
  });
  assert.equal(loaded.courses.length, 1);
  assert.deepEqual(loaded.tasks, []);
  assert.equal(loaded.parcels.length, 1);
  assert.equal(loaded.ackAlarmsAt, 0);
});

test("到期提醒确认机制：未确认时抖动，打开提醒中心后停止", () => {
  const now = 1_000_000;
  const alarms = [
    { at: now - 5000, label: "通知提醒", title: "过期通知" },
    { at: now - 4000, label: "上课提醒", title: "上课" },
    { at: now + 5000, label: "日程提醒", title: "未来" },
  ];
  assert.equal(overdueAlarms(alarms, now).length, 1);
  assert.equal(hasDue(alarms, now, 0), true);
  assert.equal(hasDue(alarms, now, now - 5000), false);
  const data = {
    tasks: [],
    noticeReminders: [{ id: "r", title: "t", url: "https://bulletin.nuist.edu.cn/a.htm", at: now - 5000 }],
    parcels: [],
    lead: 0,
  };
  assert.equal(hasDue(reminders(data, []), now, 0), true);
  assert.equal(hasDue(reminders(data, []), now, now - 1000), false);
});

test("手动调色按学期生效，不误伤旧学期同名课", () => {
  const list = [
    { id: "1", name: "编译原理", term: "2026-08-31", color: 0 },
    { id: "2", name: "编译原理", term: "2026-02-23", color: 0 },
    { id: "3", name: "软件工程", term: "2026-08-31", color: 1 },
  ];
  const out = recolorCourse(list, "编译原理", 6, "2026-08-31");
  assert.deepEqual(out.map((c) => c.color), [6, 0, 1]);
  assert.deepEqual(recolorCourse(list, "编译原理", 6).map((c) => c.color), [6, 6, 1]);
});

test("校历刷新：跨学年或超过 7 天判定过期", () => {
  const cal = {
    terms: ["2026-08-31", "2027-02-22"],
    counts: [20, 18],
    rest: { "2026-10-01": "国庆节" },
    synced: 1_000_000,
  };
  const day = 86400000;
  assert.equal(calendarStale(cal, "2026-12-31", 1_000_000 + 1 * day), false);
  assert.equal(calendarStale(cal, "2026-12-31", 1_000_000 + 8 * day), true);
  assert.equal(calendarStale({ ...cal, rest: null }, "2026-12-31", 1_000_000), true);
  // 学年结束超过 14 天且同步已超过 1 天 → 强制刷新新学年校历
  assert.equal(calendarStale(cal, "2027-07-20", 1_000_000 + 2 * day), true);
  assert.equal(calendarStale(cal, "2027-07-20", 1_000_000), false);
  assert.equal(calendarStale(null, "2026-12-31"), true);
  assert.equal(calendarStale({ terms: [], counts: [] }, "2026-12-31"), true);
});

test("兜底学期推算不再写死年份，跨学年仍可兜底", () => {
  assert.equal(week("2027-09-10", termFor("2027-09-10")), 2);
  assert.equal(week("2028-03-01", termFor("2028-03-01")), 2);
  assert.equal(termFor("2027-01-11"), "2026-08-31");
});

test("通知栏目补齐文件公告、会议通知、学术报告、科研信息与学院动态", () => {
  const ids = NOTICE_CATEGORIES.map((c) => c.id);
  for (const id of ["wjgg", "hytz2", "xsbg", "kyxx", "xydt"])
    assert.ok(ids.includes(id), `缺少栏目 ${id}`);
  const byId = Object.fromEntries(NOTICE_CATEGORIES.map((c) => [c.id, c]));
  assert.deepEqual(byId.wjgg.paths, ["wjgg.htm"]);
  assert.deepEqual(byId.xydt.paths, ["xydt.htm"]);
});

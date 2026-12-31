import test from "node:test";
import assert from "node:assert/strict";
import {
  groupCourses,
  uniqueCourseCount,
  adjust,
  schedule,
} from "../src/campus.js";
import {
  conflictPairs,
  conflictsWith,
  conflictSummary,
} from "../src/conflicts.js";
import { alarmWindow } from "../src/reminders.js";
import {
  makeBackup,
  parseBackup,
  buildIcs,
  backupSummary,
} from "../src/backup.js";

const base = {
  id: "a",
  term: "2026-08-31",
  name: "高等数学A",
  room: "长望楼N101",
  day: 1,
  weeks: "1-2",
  start: "08:00",
  end: "09:40",
  teacher: "张老师",
};
const secondSameName = { ...base, id: "b", day: 3, start: "10:10", end: "11:50" };

test("整门课分组：同名同期课程归为一门，旧学期单独归档", () => {
  const list = [
    base,
    secondSameName,
    { ...base, id: "old", term: "2026-02-23", name: "线性代数" },
  ];
  const groups = groupCourses(list);
  assert.equal(groups.length, 2);
  assert.equal(groups.find((g) => g.name === "高等数学A").records.length, 2);
  assert.equal(uniqueCourseCount(list), 2);
  const current = list.filter((c) => c.term === "2026-08-31");
  assert.equal(uniqueCourseCount(current), 1);
});

test("调课记录继承 term 与颜色，避免被当前学期筛选漏掉", () => {
  const next = adjust([{ ...base, color: 3 }], { ...base, color: 3, on: "2026-09-07" }, {
    date: "2026-09-08",
    start: "14:00",
    end: "15:35",
    room: "明德楼A201",
  });
  const moved = next[1];
  assert.equal(moved.term, base.term);
  assert.equal(moved.color, 3);
  assert.equal(schedule(next).length, 2);
});

test("冲突检测：同日期时间重叠且课程名不同才算冲突", () => {
  const one = { ...base, weeks: "1" };
  const overlap = { ...one, id: "c", name: "大学英语", day: 1, start: "09:00", end: "10:20" };
  const ok = { ...one, id: "d", name: "电路原理", day: 2, start: "08:00", end: "09:40" };
  const sameName = { ...one, id: "e", name: "高等数学A", day: 1, start: "08:30", end: "09:00" };
  const pairs = conflictPairs([one, overlap, ok, sameName]);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].on, "2026-08-31");
  assert.match(conflictSummary(pairs), /高等数学A/);
  assert.match(conflictSummary(pairs), /大学英语/);
  assert.equal(conflictsWith([one, ok], overlap).length, 1);
  assert.equal(conflictsWith([one, ok], sameName).length, 0);
  assert.equal(conflictsWith([one, ok], { ...overlap, day: 3 }).length, 0);
});

test("提醒排程：未来 35 天上限内滚动排程，自定义提醒不受 35 天限制", () => {
  const now = 1_000_000_000_000;
  const list = [
    { at: now - 10, label: "上课提醒" },
    { at: now + 10 * 86400000, label: "上课提醒" },
    { at: now + 60 * 86400000, label: "上课提醒" },
    { at: now + 90 * 86400000, label: "签到提醒" },
    { at: now + 400 * 86400000, label: "取件提醒" },
  ];
  const picked = alarmWindow(list, now);
  assert.equal(picked.length, 3);
  assert.ok(picked.some((t) => t.label === "签到提醒"));
  assert.ok(picked.some((t) => t.label === "取件提醒"));
  assert.ok(!picked.some((t) => t.at === now + 60 * 86400000));
});

test("备份导出与恢复：校验格式并汇总门数", () => {
  const snapshot = makeBackup(
    {
      courses: [base, secondSameName],
      parcels: [{ id: "p1", status: "待取件" }],
      tasks: [{ id: "t1", title: "签到" }],
      theme: "dark",
      lead: 15,
      term: "2026-08-31",
    },
    new Date("2026-12-31T09:00:00Z"),
  );
  const parsed = parseBackup(JSON.stringify(snapshot));
  assert.equal(parsed.theme, "dark");
  assert.equal(parsed.lead, 15);
  assert.equal(parsed.courses.length, 2);
  assert.deepEqual(backupSummary(parsed), {
    courses: 1,
    records: 2,
    parcels: 1,
    tasks: 1,
  });
  assert.throws(() => parseBackup("{}"), /备份文件/);
  assert.throws(() => parseBackup("not json"), /JSON/);
});

test("ICS 导出：每节课生成 VEVENT，转义特殊字符", () => {
  const ics = buildIcs(
    [{ ...base, weeks: "1", name: "高数,进阶;A", room: "长望楼\nN101" }],
    new Date("2026-12-31T09:00:00Z"),
  );
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART:20260831T080000/);
  assert.match(ics, /DTEND:20260831T094000/);
  assert.match(ics, /SUMMARY:高数\\,进阶\\;A/);
  assert.match(ics, /LOCATION:长望楼\\nN101/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 1);
  assert.throws(() => buildIcs([]), /没有可导出/);
});

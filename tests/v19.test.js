import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planTargetGpa, buildScoreCardData, shortTermLabel } from "../src/gpa-plan.js";
import { summarizeScores, isRiskScore, isFailedScore } from "../src/edu-data.js";
import {
  pickDefaultGroup,
  roomFreeAllDay,
  filterClassrooms,
  formatClassroomText,
  minutesOf,
} from "../src/classroom-model.js";
import { createClassroomCache } from "../src/classroom-cache.js";
import { buildCalendarIcs, backupFileName } from "../src/backup.js";
import {
  parseVersion,
  compareVersions,
  describeRelease,
  checkLatestRelease,
  UPDATE_PAGE,
} from "../src/update-check.js";

test("绩点规划：反推本学期所需平均绩点", () => {
  // (3.8 * 60 - 3.5 * 40) / 20 = 4.4
  const p = planTargetGpa({
    currentGpa: 3.5,
    earnedCredits: 40,
    targetGpa: 3.8,
    plannedCredits: 20,
  });
  assert.equal(p.ok, true);
  assert.equal(p.required, 4.4);
  assert.match(p.message, /4\.4/);
});

test("绩点规划：保持即可、不可能完成与非法输入", () => {
  const relaxed = planTargetGpa({
    currentGpa: 4.2,
    earnedCredits: 50,
    targetGpa: 2.0,
    plannedCredits: 10,
  });
  assert.equal(relaxed.ok, true);
  assert.equal(relaxed.required, 0);
  assert.match(relaxed.message, /保持当前成绩/);

  const impossible = planTargetGpa({
    currentGpa: 4.0,
    earnedCredits: 40,
    targetGpa: 4.9,
    plannedCredits: 5,
  });
  assert.equal(impossible.ok, false);
  assert.equal(impossible.reason, "impossible");
  assert.ok(impossible.need > 5);

  assert.equal(
    planTargetGpa({ currentGpa: null, earnedCredits: 0, targetGpa: 3.8, plannedCredits: 20 }).ok,
    false,
  );
  assert.equal(
    planTargetGpa({ currentGpa: 3.5, earnedCredits: 40, targetGpa: 5.5, plannedCredits: 20 }).ok,
    false,
  );
  assert.equal(
    planTargetGpa({ currentGpa: 3.5, earnedCredits: 40, targetGpa: 3.8, plannedCredits: 0 }).ok,
    false,
  );
  assert.equal(
    planTargetGpa({ currentGpa: 3.5, earnedCredits: 40, targetGpa: "", plannedCredits: 20 }).ok,
    false,
  );
  // 空学分（首学期）也能规划
  const first = planTargetGpa({
    currentGpa: 0,
    earnedCredits: 0,
    targetGpa: 3.6,
    plannedCredits: 25,
  });
  assert.equal(first.ok, true);
  assert.equal(first.required, 3.6);
});

test("成绩摘要数据：默认不含课程明细，开启后截断并标记挂科", () => {
  const rows = [
    { name: "高等数学", term: "2026-2027-1", score: "92", credit: "4", gradePoint: "4.2" },
    { name: "大学物理", term: "2026-2027-1", score: "48", credit: "3", gradePoint: "0" },
    { name: "程序设计", term: "2026-2027-2", score: "88", credit: "3", gradePoint: "3.8" },
  ];
  const summary = summarizeScores(rows);
  const off = buildScoreCardData(summary, rows);
  assert.equal(off.includeDetails, false);
  assert.equal(off.details.length, 0);
  assert.equal(off.gpa, summary.gpa);
  assert.equal(off.failed, 1);
  assert.equal(off.passed, 2);

  const on = buildScoreCardData(summary, rows, { includeDetails: true, maxRows: 2 });
  assert.equal(on.details.length, 2);
  assert.equal(on.truncated, true);
  assert.equal(on.details[0].term, "26秋");
  assert.equal(on.details[1].failed, true);
  assert.equal(isFailedScore(rows[1]), true);
});

test("学期简称与重点关注课程判断", () => {
  assert.equal(shortTermLabel("2026-2027-1"), "26秋");
  assert.equal(shortTermLabel("2026-2027-2"), "26春");
  assert.equal(shortTermLabel(""), "其他");
  assert.equal(isRiskScore({ score: "50", passStatus: "" }), true);
  assert.equal(isRiskScore({ score: "75", retake: "重修" }), true);
  assert.equal(isRiskScore({ score: "75", retake: "补考" }), true);
  assert.equal(isRiskScore({ score: "85", retake: "初修" }), false);
});

test("成绩汇总：gpCredits 只统计有绩点课程学分", () => {
  const summary = summarizeScores([
    { credit: "4", gradePoint: "4.0", score: "90" },
    { credit: "2", gradePoint: "", score: "通过" },
    { credit: "3", gradePoint: "3.0", score: "80" },
  ]);
  assert.equal(summary.gpCredits, 7);
  assert.equal(summary.credits, 9);
  assert.equal(summary.gpa, 3.571);
});

test("空教室默认大节：当前/下一节、全部结束后选最后一节", () => {
  const groups = [
    { start: 1, end: 2, startTime: "08:00", endTime: "09:40" },
    { start: 3, end: 4, startTime: "10:10", endTime: "11:50" },
    { start: 5, end: 6, startTime: "13:45", endTime: "15:25" },
  ];
  assert.equal(minutesOf("09:40"), 580);
  assert.equal(minutesOf("bad"), null);
  const day = "2027-01-04";
  assert.equal(pickDefaultGroup(groups, day, day, new Date(2027, 0, 4, 8, 30)), 1);
  assert.equal(pickDefaultGroup(groups, day, day, new Date(2027, 0, 4, 10, 0)), 3);
  assert.equal(pickDefaultGroup(groups, day, day, new Date(2027, 0, 4, 23, 0)), 5);
  assert.equal(pickDefaultGroup(groups, "2027-01-05", day, new Date(2027, 0, 4, 10, 0)), 1);
  assert.equal(pickDefaultGroup([], day, day), null);
});

test("空教室筛选：全天全空、楼层、隐藏办公室与排序", () => {
  const group = { start: 1, end: 2 };
  const mk = (name, occ, extra = {}) => ({
    name,
    type: "多媒体教室",
    seats: 60,
    floor: 1,
    occupancy: occ,
    ...extra,
  });
  const rooms = [
    mk("文德N101", [[["01"]], [], [[], []], []], { floor: 1 }),
    mk("文德N201", [[], [], [], []], { floor: 2 }),
    mk("文德N202", [[], [], [["04"]], []], { floor: 2, type: "自习室" }),
    mk("文德N301", [[], [], [], []], { floor: 3, type: "办公室" }),
  ];
  assert.equal(roomFreeAllDay(rooms[1]), true);
  assert.equal(roomFreeAllDay(rooms[0]), false);

  const normal = filterClassrooms(rooms, { group, regularOnly: true });
  assert.deepEqual(normal.map((x) => x.room.name), ["文德N201", "文德N202", "文德N101"]);
  assert.equal(normal[0].free, 2);
  assert.equal(normal[2].free, 1);

  const withOffice = filterClassrooms(rooms, { group, regularOnly: false });
  assert.ok(withOffice.some((x) => x.room.name === "文德N301"));

  const allDay = filterClassrooms(rooms, { group, regularOnly: true, allDay: true });
  assert.deepEqual(allDay.map((x) => x.room.name), ["文德N201"]);

  const floor2 = filterClassrooms(rooms, { group, floor: 2, regularOnly: true });
  assert.deepEqual(floor2.map((x) => x.room.name), ["文德N201", "文德N202"]);
  assert.deepEqual(filterClassrooms(rooms, {}), []);
});

test("空教室文本清单：格式与截断提示", () => {
  const text = formatClassroomText({
    buildingName: "文德楼",
    dateLabel: "1月4日 周一",
    groupLabel: "第 1-2 节 08:00-09:40",
    items: [
      { room: { name: "文德N101", type: "多媒体教室", seats: 80 } },
      { room: { name: "文德N201", type: "", seats: null } },
    ],
  });
  assert.ok(text.startsWith("信大校园 · 空教室\n文德楼 · 1月4日 周一 · 第 1-2 节 08:00-09:40"));
  assert.ok(text.includes("空闲 2 间："));
  assert.ok(text.includes("1. 文德N101（多媒体教室 · 80 座）"));
  assert.ok(text.includes("2. 文德N201\n"));
  assert.ok(text.includes("仅供自习参考"));

  const trimmed = formatClassroomText({
    buildingName: "明德楼",
    items: [{ room: { name: "A1" } }, { room: { name: "A2" } }, { room: { name: "A3" } }],
    limit: 1,
  });
  assert.ok(trimmed.includes("其余 2 间已省略"));
});

test("空教室缓存：TTL 过期与容量淘汰", () => {
  let now = 1000;
  const cache = createClassroomCache(100, () => now, 2);
  cache.set("a", { rooms: [] });
  assert.deepEqual(cache.get("a"), { rooms: [] });
  now = 1080;
  assert.ok(cache.get("a"));
  now = 1200;
  assert.equal(cache.get("a"), null);
  assert.equal(cache.size, 0);

  cache.set("a", 1);
  cache.set("b", 2);
  cache.set("c", 3);
  assert.equal(cache.size, 2);
  assert.equal(cache.get("a"), null);
  assert.equal(cache.get("b"), 2);
  cache.clear();
  assert.equal(cache.size, 0);
});

test("校历 ICS：学期节点与节假日休课区间", () => {
  const cal = {
    terms: ["2026-08-31", "2027-02-22"],
    counts: [18, 20],
    rest: {
      "2026-10-01": "国庆节",
      "2026-10-02": "国庆节",
      "2026-10-03": "国庆节",
    },
  };
  const ics = buildCalendarIcs(cal, new Date("2027-01-01T00:00:00Z"));
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.includes("X-WR-CALNAME:信大校园校历"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20260831"));
  assert.ok(ics.includes("DTEND;VALUE=DATE:20260901"));
  assert.ok(ics.includes("SUMMARY:第一学期 开学"));
  // 2026-08-31 + 17*7 + 6 = 2027-01-03
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20270103"));
  assert.ok(ics.includes("SUMMARY:第一学期 结束（共 18 周）"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20261001"));
  assert.ok(ics.includes("DTEND;VALUE=DATE:20261004"));
  assert.ok(ics.includes("SUMMARY:休课 · 国庆节"));
  assert.ok(ics.includes("UID:rest-2026-10-01-0@nuistcampus"));
  assert.throws(() => buildCalendarIcs({}), /校历尚未同步/);
  assert.ok(backupFileName("calendar", "ics").startsWith("信大校园校历-"));
});

test("检查更新：版本比较与 Release 解析", () => {
  assert.deepEqual(parseVersion("v1.9.0"), [1, 9, 0]);
  assert.equal(parseVersion("1.8"), null);
  assert.equal(compareVersions("v1.9.0", "1.8.1"), 1);
  assert.equal(compareVersions("1.8.1", "v1.8.1"), 0);
  assert.equal(compareVersions("1.8.0", "1.8.1"), -1);
  assert.equal(compareVersions("bad", "1.8.1"), 0);

  const info = describeRelease(
    {
      tag_name: "v1.10.0",
      name: "信大校园 v1.10.0",
      html_url: "https://github.com/119acc/nuist-campus/releases/tag/v1.10.0",
      published_at: "2027-02-01T10:00:00Z",
      body: "## 更新\n- 新增绩点规划\n- 修复问题\n\n---\n1. 说明",
    },
    "1.9.0",
  );
  assert.equal(info.latest, "1.10.0");
  assert.equal(info.hasUpdate, true);
  assert.equal(info.relation, 1);
  assert.equal(info.publishedAt, "2027-02-01");
  assert.ok(info.notes.includes("新增绩点规划"));
  assert.ok(info.notes.includes("修复问题"));
  assert.ok(!info.notes.includes("---"));
  assert.ok(info.notes.length <= 6);

  const same = describeRelease(
    { tag_name: "v1.9.0", html_url: "https://evil.example/x", body: "" },
    "1.9.0",
  );
  assert.equal(same.hasUpdate, false);
  assert.equal(same.relation, 0);
  assert.equal(same.url, UPDATE_PAGE);

  const lower = describeRelease({ tag_name: "v1.7.1" }, "1.8.1");
  assert.equal(lower.hasUpdate, false);
  assert.equal(lower.relation, -1);
});

test("检查更新：请求成功与 HTTP 失败", async () => {
  const okFetch = async () => ({
    ok: true,
    json: async () => ({ tag_name: "v2.0.0", html_url: "https://github.com/119acc/nuist-campus/releases/tag/v2.0.0", body: "" }),
  });
  const info = await checkLatestRelease("1.9.0", okFetch);
  assert.equal(info.hasUpdate, true);
  assert.equal(info.latest, "2.0.0");

  const badFetch = async () => ({ ok: false, status: 403 });
  await assert.rejects(() => checkLatestRelease("1.9.0", badFetch), /HTTP 403/);
  await assert.rejects(() => checkLatestRelease("1.9.0", null), /不支持检查更新/);
});

test("CSP 放行 GitHub API，其余仍保持最小权限", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(html.includes("connect-src 'self' https://api.github.com"));
  assert.ok(html.includes("default-src 'self'"));
  assert.ok(html.includes("frame-src 'none'"));
});

test("静态快捷方式指向新面板与校园地图路由", () => {
  const xml = readFileSync(
    new URL("../android/src/main/res/xml/shortcuts.xml", import.meta.url),
    "utf8",
  );
  const strings = readFileSync(
    new URL("../android/src/main/res/values/strings.xml", import.meta.url),
    "utf8",
  );
  for (const route of ["tab:schedule", "panel:empty", "panel:scores", "link:map"]) {
    assert.ok(xml.includes(`android:value="${route}"`), "缺少快捷方式路由 " + route);
  }
  assert.ok(!xml.includes("panel:alerts"));
  assert.ok(!xml.includes("panel:parcels"));
  for (const name of ["shortcut_empty", "shortcut_empty_long", "shortcut_scores", "shortcut_map"]) {
    assert.ok(strings.includes(`name="${name}"`), "缺少字符串资源 " + name);
  }
});

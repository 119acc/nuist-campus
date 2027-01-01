import { test } from "node:test";
import assert from "node:assert/strict";
import { buildWidgetTimeline, widgetStateAt } from "../src/widget-timeline.js";
import { buildExamsIcs, backupFileName } from "../src/backup.js";
import {
  parseClassroomBuildings,
  parseClassroomPayload,
  normalizePeriodGroups,
  parseRoomOccupation,
  roomIsFree,
  roomFreeInGroup,
  isNonClassroomType,
  CLASSROOM_PERIOD_FALLBACK,
} from "../src/edu-data.js";
import { add, dateKey, md, wd, stamp } from "../src/campus.js";
import { CAMPUS_PLACES } from "../src/campus-info.js";

test("小组件时间线：按上课/下课/跨天生成切换点并可选取状态", () => {
  const day = dateKey(new Date(2027, 5, 7, 8, 30, 0));
  const tomorrow = add(day, 1);
  const now = new Date(2027, 5, 7, 8, 30, 0).getTime();
  const c1 = {
    id: "c1",
    on: day,
    start: "09:00",
    end: "10:00",
    name: "高等数学",
    room: "文德N101",
    at: stamp(day, "09:00"),
    until: stamp(day, "10:00"),
  };
  const c2 = {
    id: "c2",
    on: tomorrow,
    start: "08:00",
    end: "09:00",
    name: "大学英语",
    room: "",
    at: stamp(tomorrow, "08:00"),
    until: stamp(tomorrow, "09:00"),
  };
  const courses = [{ id: "c1" }, { id: "c2" }];
  const timeline = buildWidgetTimeline({ courses, classes: [c1, c2], now, days: 3 });
  assert.equal(timeline[0].from, 0);
  assert.equal(timeline[0].label, "下一节课");
  assert.equal(timeline[0].title, "高等数学");
  assert.ok(timeline[0].sub.includes("今天 09:00"));
  assert.equal(timeline[0].today.length, 1);

  const atStart = timeline.find((s) => s.from === c1.at);
  assert.ok(atStart, "应包含上课切换点");
  assert.equal(atStart.label, "正在上课");
  assert.equal(atStart.title, "高等数学");
  assert.ok(atStart.sub.includes("文德N101"));

  const atEnd = timeline.find((s) => s.from === c1.until);
  assert.ok(atEnd, "应包含下课切换点");
  assert.equal(atEnd.label, "下一节课");
  assert.equal(atEnd.title, "大学英语");
  assert.ok(atEnd.sub.includes("明天 08:00"));
  assert.ok(atEnd.sub.includes("地点待定"));

  // 跨天切换：日期标题与今日课表同步更新
  const midnight = new Date(2027, 5, 8, 0, 0, 0).getTime();
  const nextDay = timeline.find((s) => s.from === midnight);
  assert.ok(nextDay, "应包含跨天切换点");
  assert.equal(nextDay.dateLabel, md(tomorrow) + " " + wd(tomorrow));
  assert.equal(nextDay.today.length, 1);
  assert.equal(nextDay.today[0].n, "大学英语");

  // from 严格递增，首项兜底为 0，末尾带过期提示项
  for (let i = 1; i < timeline.length; i++) {
    assert.ok(timeline[i].from > timeline[i - 1].from);
  }
  const last = timeline[timeline.length - 1];
  assert.equal(last.stale, true);
  assert.equal(last.from, Math.floor(now + 3 * 86400000));
  assert.equal(last.title, "打开 App 同步课表");
  assert.equal(last.dateLabel, "");
  assert.deepEqual(last.today, []);
});

test("小组件状态：空课表与正在上课文案", () => {
  const day = dateKey(new Date(2027, 5, 7, 9, 30, 0));
  const c = {
    id: "c",
    on: day,
    start: "09:00",
    end: "10:00",
    name: "气象学",
    room: "",
    at: stamp(day, "09:00"),
    until: stamp(day, "10:00"),
  };
  const st = widgetStateAt(c.at, { courses: [{ id: "c" }], classes: [c] });
  assert.equal(st.label, "正在上课");
  assert.equal(st.title, "气象学");
  assert.equal(st.sub, "09:00-10:00");
  const empty = widgetStateAt(c.at, { courses: [], classes: [] });
  assert.equal(empty.title, "还没有课表");
  assert.equal(empty.today.length, 0);
});

test("考试日历 ICS：包含考试起止时间、考场、座位与转义", () => {
  const rows = [
    {
      id: "CS101|2027-01-05|09:00",
      code: "CS101",
      name: "数据结构, 上机",
      date: "2027-01-05",
      start: "09:00",
      end: "11:00",
      campus: "本部",
      building: "文德楼",
      room: "文德N101",
      seat: "12",
      batch: "期末考试",
    },
  ];
  const ics = buildExamsIcs(rows, new Date("2027-01-01T00:00:00Z"));
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.includes("X-WR-CALNAME:信大校园考试"));
  assert.ok(ics.includes("DTSTART:20270105T090000"));
  assert.ok(ics.includes("DTEND:20270105T110000"));
  assert.ok(ics.includes("SUMMARY:数据结构\\, 上机 考试"));
  assert.ok(ics.includes("LOCATION:本部 文德楼 文德N101"));
  assert.ok(ics.includes("DESCRIPTION:课程代码：CS101；座位：12；批次：期末考试"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.throws(() => buildExamsIcs([]), /没有可导出的考试/);
  assert.equal(backupFileName("exams", "ics", new Date("2027-01-01T00:00:00Z")).startsWith("信大校园考试-"), true);
  assert.ok(backupFileName("ics", "ics").startsWith("信大校园课表-"));
});

test("空教室：教学楼列表解析与去重", () => {
  const raw = JSON.stringify({
    code: "0",
    datas: {
      jxlcx: {
        rows: [
          { JXLDM: "1-120", JXLMC: "文德楼" },
          { JXLDM: "1-120", JXLMC: "文德楼" },
          { JXLDM: "2-100", JXLMC: "明德楼" },
          { JXLDM: "", JXLMC: "无代码" },
        ],
      },
    },
  });
  const list = parseClassroomBuildings(raw);
  assert.deepEqual(list, [
    { code: "1-120", name: "文德楼" },
    { code: "2-100", name: "明德楼" },
  ]);
  assert.throws(() => parseClassroomBuildings(JSON.stringify({ code: "500", msg: "err" })), /教务返回/);
});

test("空教室：大节、占用串与教室行解析", () => {
  assert.deepEqual(parseRoomOccupation(null), []);
  assert.deepEqual(parseRoomOccupation(""), []);
  assert.deepEqual(parseRoomOccupation("0_04"), []);
  assert.deepEqual(parseRoomOccupation("1_01,0_04"), ["01"]);
  assert.deepEqual(parseRoomOccupation("1_02, 1_04"), ["02", "04"]);

  const groups = normalizePeriodGroups([
    { KSJC: "3", JSJC: "4", KSSJ: "10:10", JSSJ: "11:50" },
    { KSJC: "1", JSJC: "2", KSSJ: "08:00", JSSJ: "09:40" },
    { KSJC: "bad", JSJC: "2" },
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].start, 1);
  assert.equal(normalizePeriodGroups([]).length, CLASSROOM_PERIOD_FALLBACK.length);

  const payload = JSON.stringify({
    ok: true,
    date: "2027-01-04",
    term: "2026-2027-1",
    week: 18,
    weekday: 1,
    groups: [
      { KSJC: 1, JSJC: 2, KSSJ: "08:00", JSSJ: "09:40" },
      { KSJC: 3, JSJC: 4, KSSJ: "10:10", JSSJ: "11:50" },
    ],
    rooms: [
      {
        JASMC: "文德N101A",
        JASLXDM_DISPLAY: "多媒体教室",
        SKZWS: "80",
        LC: "1",
        JC1: "1_01",
        JC2: "",
        JC3: "0_04",
        JC4: "0_04",
      },
      {
        JASMC: "明德S402",
        JASLXDM_DISPLAY: "办公室",
        SKZWS: "4",
        JC1: "",
        JC2: "0_04",
        JC3: "",
        JC4: "",
      },
      {
        JASMC: "室外教室-雷丁",
        JASLXDM_DISPLAY: "自习室",
        JC1: "",
        JC2: "",
        JC3: "",
        JC4: "",
      },
    ],
  });
  const data = parseClassroomPayload(payload);
  assert.equal(data.week, 18);
  assert.equal(data.weekday, 1);
  assert.equal(data.groups.length, 2);
  assert.equal(data.rooms.length, 3);
  const r1 = data.rooms[0];
  assert.equal(r1.name, "文德N101A");
  assert.equal(r1.type, "多媒体教室");
  assert.equal(r1.seats, 80);
  assert.equal(r1.floor, 1);
  assert.equal(r1.zone, "N");
  assert.equal(r1.occupancy.length, 4);
  assert.equal(roomIsFree(r1, 1), false);
  assert.equal(roomIsFree(r1, 2), true);
  assert.equal(roomFreeInGroup(r1, data.groups[0]), 1);
  assert.equal(roomFreeInGroup(r1, data.groups[1]), 2);
  const r2 = data.rooms[1];
  assert.equal(r2.floor, 4);
  assert.equal(r2.zone, "S");
  assert.equal(isNonClassroomType(r2.type), true);
  assert.equal(isNonClassroomType(r1.type), false);
  const r3 = data.rooms[2];
  assert.equal(r3.floor, 0);
  assert.equal(r3.zone, "");
  assert.equal(r3.seats, null);
  assert.equal(roomFreeInGroup(r3, data.groups[0]), 2);
});

test("空教室：假期/非教学周/登录失效给出明确错误", () => {
  for (const [code, re] of [
    ["HOLIDAY", /不在校历范围内/],
    ["NOWEEK", /不在教学周内/],
    ["AUTH", /登录已失效/],
  ]) {
    assert.throws(
      () => parseClassroomPayload(JSON.stringify({ error: code, stage: "kxjas.calendar" })),
      (e) => e.code === code && re.test(e.message),
    );
  }
  const fallback = parseClassroomPayload(JSON.stringify({ ok: true, groups: [], rooms: [] }));
  assert.equal(fallback.groups.length, CLASSROOM_PERIOD_FALLBACK.length);
  assert.equal(fallback.rooms.length, 0);
});

test("校园常用地点数据齐全且包含官网地图入口", () => {
  assert.ok(CAMPUS_PLACES.length >= 4);
  const map = CAMPUS_PLACES.find((p) => p.id === "map");
  assert.ok(map);
  assert.ok(map.links[0].url.startsWith("https://map.nuist.edu.cn"));
  for (const p of CAMPUS_PLACES) {
    assert.ok(p.id && p.name && p.place && Array.isArray(p.links) && p.links.length > 0);
  }
});

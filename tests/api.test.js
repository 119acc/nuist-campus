import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseCalendar,
  calendarInsight,
  calendarHeadline,
  calendarEnd,
  restName,
  isRestDay,
  restRanges,
  restHint,
  skipRestDays,
} from "../src/api-model.js";
import { stamp } from "../src/campus.js";
import { reminders } from "../src/reminders.js";
import { carrierSite, mergeParcels } from "../src/free.js";
import { api } from "../provider.mjs";
const notice = {
  event: "n1",
  carrier: "中通",
  code: "3-21-12",
  at: 12345,
  address: "东苑驿站",
  num: "1234567890",
};
test("重复送达同一条通知仅存一次，保留提醒和用户备注", () => {
  const [p] = mergeParcels(
    [{ id: "a", num: notice.num, status: "运输中", note: "衣服" }],
    [notice, notice],
  );
  assert.equal(p.note, "衣服");
  assert.equal(p.status, "待取件");
  assert.equal(p.code, "3-21-12");
  assert.equal(p.log.length, 1);
  assert.equal(mergeParcels([p], [{ ...notice, event: "n2" }]).length, 1);
});
test("已签收运单不复活，取件码相同但单号不同不合并", () => {
  const [p] = mergeParcels([], [notice]);
  let result = mergeParcels(
    [{ ...p, status: "已签收" }],
    [
      { ...notice, event: "n2" },
      { ...notice, event: "n3", num: "99999999999" },
    ],
  );
  assert.equal(result.length, 2);
  assert.equal(result[1].status, "已签收");
});
test("跳转仅使用固定官网，无单号请求和付费端点", async () => {
  assert.equal(carrierSite("中通快递")[1], "https://www.zto.com/check");
  assert.equal(carrierSite("https://example.org/"), null);
  let status;
  await api(
    { method: "POST", url: "/api/track" },
    { writeHead: (s) => (status = s), end: () => {} },
  );
  assert.equal(status, 404);
});
test("公开校历页面不完整时拒绝覆盖", () =>
  assert.throws(() => parseCalendar("统一身份认证")));

test("校历解读：学期中、假期中、开学前与结束后", () => {
  const cal = { terms: ["2026-08-31", "2027-02-22"], counts: [20, 18], synced: 123 };
  assert.equal(calendarEnd(cal.terms[0], 20), "2027-01-17");
  const inTerm = calendarInsight(cal, "2026-12-31");
  assert.equal(inTerm.status, "in");
  assert.equal(inTerm.week, 18);
  assert.equal(inTerm.termIndex, 0);
  assert.equal(inTerm.remainingWeeks, 2);
  assert.equal(calendarHeadline(inTerm).title, "第 18 周");
  const winter = calendarInsight(cal, "2027-01-25");
  assert.equal(winter.status, "break");
  assert.equal(winter.termIndex, 1);
  assert.equal(winter.daysToNext, 28);
  assert.match(calendarHeadline(winter).subtitle, /春季学期开学还有 28 天/);
  const before = calendarInsight(cal, "2026-08-20");
  assert.equal(before.status, "before");
  assert.equal(before.daysToNext, 11);
  const ended = calendarInsight(cal, "2027-07-10");
  assert.equal(ended.status, "ended");
  assert.equal(calendarHeadline(ended).title, "教学周已结束");
  assert.equal(calendarInsight(null, "2026-12-31"), null);
});

const suffix = (n) => (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th");
function weeksText(month, firstDay, n) {
  return Array.from({ length: n }, (_, i) => {
    const k = i + 1;
    return `${month}月 ${k}${suffix(k)} ${k === 1 ? firstDay : 7} \n`;
  }).join("");
}
const restBlock = [
  "#REST_DAYS",
  "2026-09-25|中秋节",
  "2026-09-26|中秋节",
  "2026-09-27|中秋节",
  "2026-10-01|国庆节",
  "2026-10-02|国庆节",
  "2027-01-18|寒假",
  "2027-01-19|寒假",
].join("\n");
const calendarSample = `2026-2027学年 第一学期\n${weeksText(8, 31, 20)}第二学期\n${weeksText(2, 22, 18)}\n${restBlock}`;

test("校历解析节假日与寒暑假，并压缩成连续休课区间", () => {
  const cal = parseCalendar(calendarSample);
  assert.deepEqual(cal.counts, [20, 18]);
  assert.equal(cal.rest["2026-09-25"], "中秋节");
  assert.equal(restName(cal, "2026-09-25"), "中秋节");
  assert.equal(isRestDay(cal, "2026-09-25"), true);
  assert.equal(isRestDay(cal, "2026-09-28"), false);
  assert.deepEqual(restRanges(cal), [
    { name: "中秋节", start: "2026-09-25", end: "2026-09-27", days: 3 },
    { name: "国庆节", start: "2026-10-01", end: "2026-10-02", days: 2 },
    { name: "寒假", start: "2027-01-18", end: "2027-01-19", days: 2 },
  ]);
  assert.deepEqual(restHint(cal, "2026-09-26"), {
    kind: "today",
    text: "今天休课 · 中秋节",
  });
  assert.deepEqual(restHint(cal, "2026-09-28"), {
    kind: "next",
    text: "下次休课 · 国庆节 10月1日",
  });
  assert.equal(restHint(cal, "2027-02-01"), null);
  assert.equal(restHint({ terms: cal.terms, counts: cal.counts, rest: null }, "2026-09-26"), null);
  assert.equal(parseCalendar(calendarSample.replace("#REST_DAYS", "")).rest, null);
  const dirty = parseCalendar(
    calendarSample.replace("2026-09-25|中秋节", "not-a-rest-line"),
  );
  assert.equal(restName(dirty, "2026-09-25"), "");
  assert.equal(restName(dirty, "2026-09-26"), "中秋节");
});

test("校历休课日自动跳过课程并过滤上课提醒", () => {
  const cal = parseCalendar(calendarSample);
  const events = [
    {
      id: "a",
      name: "软件工程",
      on: "2026-09-25",
      at: stamp("2026-09-25", "08:00"),
    },
    {
      id: "b",
      name: "软件工程",
      on: "2026-09-28",
      at: stamp("2026-09-28", "08:00"),
    },
  ];
  const classes = skipRestDays(events, cal);
  assert.deepEqual(classes.map((c) => c.on), ["2026-09-28"]);
  const list = reminders({ tasks: [], parcels: [], lead: 15 }, classes);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, "b2026-09-28");
  assert.equal(list[0].at, stamp("2026-09-28", "08:00") - 15 * 60000);
});

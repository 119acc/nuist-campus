import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseCalendar,
  calendarInsight,
  calendarHeadline,
  calendarEnd,
} from "../src/api-model.js";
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

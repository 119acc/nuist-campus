import { test } from "node:test";
import assert from "node:assert/strict";
import {
  noticeDeadlineLikely,
  noticeFocus,
  noticeImportant,
} from "../src/official.js";
import { detectNoticeDeadlines } from "../src/notice-utils.js";
import {
  libraryStatus,
  filterTrafficNotices,
} from "../src/campus-info.js";
import { reminders, alarmWindow } from "../src/reminders.js";
import { makeBackup, parseBackup, backupSummary } from "../src/backup.js";

test("通知重点筛选：重要类别与报名/评教/考试类通知", () => {
  assert.equal(noticeImportant("关于2027年寒假工作安排的通知"), true);
  assert.equal(noticeDeadlineLikely("关于2027年上半年全国计算机等级考试报名的通知"), true);
  assert.equal(noticeDeadlineLikely("2026－2027学年第一学期学生网上评教通知"), true);
  assert.equal(noticeDeadlineLikely("关于学期末及寒假期间校本部至金牛湖园区往返通勤车班次调整的通知"), false);
  assert.equal(noticeFocus({ title: "关于2027年寒假工作安排的通知", important: true }), true);
  assert.equal(noticeFocus({ title: "学生网上评教通知", important: false }), true);
  assert.equal(noticeFocus({ title: "2026-2027学年第二学期本科教材拟选用结果公示", important: true }), false);
  assert.equal(noticeFocus({ title: "招标信息", important: false }), false);
});

test("通知时间识别：截止日、报名区间、次年推断与时间", () => {
  const context = { sourceDate: "2026-12-29", today: "2026-12-31" };
  const one = detectNoticeDeadlines(
    "寒假值班表应于1月12日前通过办公室工作群报送。",
    context,
  );
  assert.equal(one[0].date, "2027-01-12");
  assert.equal(one[0].time, "");
  assert.equal(one[0].reason, "截止时间");
  assert.match(one[0].quote, /1月12日前/);

  const two = detectNoticeDeadlines(
    "请于2026年12月31日17:00前完成网上评教。",
    context,
  );
  assert.equal(two[0].date, "2026-12-31");
  assert.equal(two[0].time, "17:00");

  const three = detectNoticeDeadlines(
    "报名时间：2026年12月21日至12月31日。",
    context,
  );
  assert.equal(three[0].date, "2026-12-31");
  assert.equal(three[0].reason, "办理时间");

  const four = detectNoticeDeadlines(
    "请于2027年1月12日（周二）下午5点前提交材料。",
    context,
  );
  assert.equal(four[0].time, "17:00");

  const past = detectNoticeDeadlines("请于2026年12月20日前完成。", context);
  assert.equal(past.length, 0);
  const noise = detectNoticeDeadlines(
    "学生下学期于2月22日开始上课。",
    context,
  );
  assert.equal(noise.length, 0);

  // 官网正文常把数字拆在多个 span 中，出现“1 月 1 2 日前”这类空格。
  const split = detectNoticeDeadlines(
    "各单位寒假值班表于 1 月 1 2 日前通过办公室工作群报送。",
    context,
  );
  assert.equal(split[0].date, "2027-01-12");
  assert.match(split[0].quote, /1月12/);
});

test("图书馆开放状态按本地时段计算", () => {
  assert.equal(libraryStatus(new Date(2026, 11, 31, 7, 30)).open, false);
  assert.equal(libraryStatus(new Date(2026, 11, 31, 7, 30)).label, "未开放");
  const open = libraryStatus(new Date(2026, 11, 31, 10, 0));
  assert.equal(open.open, true);
  assert.equal(open.label, "开放中");
  const closed = libraryStatus(new Date(2026, 11, 31, 22, 1));
  assert.equal(closed.open, false);
  assert.equal(closed.label, "已闭馆");
});

test("交通通知筛选只保留通勤车/班次/交通管制相关", () => {
  const list = [
    { id: "1", title: "关于学期末及寒假期间校本部至金牛湖园区往返通勤车班次调整的通知" },
    { id: "2", title: "关于举行2026年南京信息工程大学体能大赛的通知" },
    { id: "3", title: "关于2027年硕士研究生入学考试期间校园部分区域临时交通管制的公告" },
    { id: "4", title: "关于开通南京信息工程大学南苑校区（毓园社区）通勤公交的通知" },
  ];
  assert.deepEqual(
    filterTrafficNotices(list).map((x) => x.id),
    ["1", "3", "4"],
  );
});

test("通知提醒进入提醒中心并随备份导出恢复", () => {
  const data = {
    tasks: [],
    parcels: [],
    noticeReminders: [
      { id: "n1", title: "评教截止", url: "https://example.invalid/n1", at: 2000 },
    ],
  };
  const list = reminders(data, []);
  assert.equal(list.length, 1);
  assert.equal(list[0].at, 2000);
  assert.equal(list[0].label, "通知提醒");
  assert.equal(list[0].title, "评教截止");
  assert.equal(list[0].route, "notice:https%3A%2F%2Fexample.invalid%2Fn1");
  assert.equal(alarmWindow(list, 1000).length, 1);
  const snapshot = makeBackup(data, new Date("2026-12-31T09:00:00Z"));
  const parsed = parseBackup(JSON.stringify(snapshot));
  assert.equal(parsed.noticeReminders.length, 1);
  assert.equal(parsed.noticeReminders[0].title, "评教截止");
  assert.equal(backupSummary(parsed).tasks, 1);
  const dirty = parseBackup(
    JSON.stringify({
      ...snapshot,
      data: { ...snapshot.data, noticeReminders: [{ title: 1 }, null] },
    }),
  );
  assert.equal(dirty.noticeReminders.length, 0);
});

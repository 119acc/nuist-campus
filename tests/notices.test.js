import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseBulletinList,
  noticeTag,
  noticeImportant,
  extractNoticeText,
  NOTICE_CATEGORIES,
} from "../src/official.js";

const sample = `
<ul class="news_list clearfix">
  <li class="news clearfix">
    <span class="news_title">
      <span class="xuh">1</span>
      <span class="wjj"><a href="dzsw.htm" title="党政事务">[党政事务]</a></span>
      <span class="btt"><a href="info/1006/58843.htm" title="关于2027年寒假工作安排的通知">关于2027年寒假工作安排的通知</a></span>
    </span>
    <span class="news_org"><span class="arti_bm"><a href="javascript:void(0)">党委办公室、校长办公室&nbsp;</a></span></span>
    <span class="news_date"><span class="arti_bs">2026-12-29</span></span>
  </li>
  <li class="news  n2 clearfix">
    <span class="news_title">
      <span class="wjj"><a href="jxks.htm">[教学考试]</a></span>
      <span class="btt"><a href="content.jsp?urltype=news.NewsContentUrl&amp;wbtreeid=1010&amp;wbnewsid=58855" target="_blank" title="2026-2027学年第二学期本科教材拟选用结果公示">2026-2027学年第二学期本科教材拟选用结果公示</a></span>
    </span>
    <span class="news_org"><span class="arti_bm"><a href="javascript:void(0)">教务处（教师发展与教学评估中心）</a></span></span>
    <span class="news_date"><span class="arti_bs">2026-12-30</span></span>
  </li>
  <li class="news"><span class="btt"><a href="javascript:void(0)">应跳过</a></span></li>
</ul>`;

test("解析官网公告列表：栏目、标题、发布日期、单位和链接", () => {
  const items = parseBulletinList(sample);
  assert.equal(items.length, 2);
  assert.equal(items[0].title, "关于2027年寒假工作安排的通知");
  assert.equal(items[0].category, "党政事务");
  assert.equal(items[0].date, "2026-12-29");
  assert.equal(items[0].org, "党委办公室、校长办公室");
  assert.equal(items[0].url, "https://bulletin.nuist.edu.cn/info/1006/58843.htm");
  assert.equal(items[0].tag, "假期");
  assert.equal(items[0].important, true);
  assert.equal(items[1].date, "2026-12-30");
  assert.equal(items[1].category, "教学考试");
  assert.ok(items[1].url.includes("content.jsp?urltype=news.NewsContentUrl"));
  assert.equal(items[1].important, true);
});

test("公告标签与校园快讯优先选假期通知", () => {
  assert.equal(noticeTag("关于2027年上半年部分节假日安排的通知"), "假期");
  assert.equal(noticeTag("关于严明2027年元旦春节期间纪律的提醒"), "通知");
  assert.equal(noticeTag("关于做好期末考试工作的通知"), "教学");
  assert.equal(noticeTag("校园招聘双选会"), "就业");
  assert.equal(noticeTag("关于停水的通知"), "服务");
  assert.equal(noticeImportant("关于做好期末考试工作的通知"), true);
  assert.equal(noticeImportant("关于停水的通知"), false);
  parseBulletinList(sample);
});

test("正文提取从容器标签后开始，不残留 id/class 属性文本", () => {
  const html = '<html><body><div class="v_news_content"><div id="vsb_content" class="wp_articlecontent"><p>各单位：请于2027年1月16日前完成报送。</p></div><div class="share-box">分享</div></div></body></html>';
  const text = extractNoticeText(html);
  assert.equal(text, "各单位：请于2027年1月16日前完成报送。");
});

test("公告栏目覆盖学生关注与学校信息", () => {
  const ids = NOTICE_CATEGORIES.map((c) => c.id);
  assert.ok(ids.includes("student"));
  assert.ok(ids.includes("jxks"));
  assert.ok(ids.includes("dzsw"));
  const student = NOTICE_CATEGORIES.find((c) => c.id === "student");
  assert.ok(student.paths.includes("jxks.htm"));
  assert.ok(student.paths.includes("dzsw.htm"));
});

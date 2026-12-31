import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseBulletinPage, sortNoticeItems } from "../src/official.js";
import {
  termCodeFor,
  parseEduPayload,
  normalizeScores,
  parseScorePayload,
  summarizeScores,
  scoreNumber,
  isFailedScore,
  normalizeExams,
  parseExamPayload,
} from "../src/edu-data.js";
import { courseTerms, termWeeks, termContextFor } from "../src/campus.js";
import { normalizeLoaded } from "../src/store.js";

const PAGE_1 = `
<ul class="news_list">
  <li class="news">
    <span class="btt"><a href="content.jsp?urltype=news.NewsContentUrl&wbtreeid=1001&wbnewsid=1" title="关于期末考试安排的通知">关于期末考试安排的通知</a></span>
    <span class="news_date">2026-12-28</span>
  </li>
  <li class="news">
    <span class="btt"><a href="content.jsp?urltype=news.NewsContentUrl&wbtreeid=1001&wbnewsid=2">校园活动周</a></span>
    <span class="news_date">2026-12-20</span>
  </li>
</ul>
<span class="p_next p_fun"><a href="jxks/22.htm">下页</a></span>
`;

const PAGE_22 = `
<li class="news"><span class="btt"><a href="../content.jsp?wbnewsid=3" title="旧通知">旧通知</a></span><span class="news_date">2026-11-01</span></li>
<span class="p_next p_fun"><a href="21.htm">下页</a></span>
`;

test("公告栏分页解析：相对链接按当前页解析，下页地址限定公告栏域名", () => {
  const p1 = parseBulletinPage(PAGE_1, "https://bulletin.nuist.edu.cn/jxks.htm", "jxks.htm");
  assert.equal(p1.items.length, 2);
  assert.ok(p1.items[0].url.startsWith("https://bulletin.nuist.edu.cn/content.jsp?"));
  assert.equal(p1.next, "https://bulletin.nuist.edu.cn/jxks/22.htm");
  assert.equal(p1.items[0].category, "教学考试");
  const p2 = parseBulletinPage(PAGE_22, "https://bulletin.nuist.edu.cn/jxks/22.htm");
  assert.ok(p2.items[0].url.startsWith("https://bulletin.nuist.edu.cn/content.jsp?"));
  assert.equal(p2.next, "https://bulletin.nuist.edu.cn/jxks/21.htm");
  // 外域或回环下页链接一律丢弃
  const bad = parseBulletinPage(
    '<span class="p_next"><a href="https://evil.example/x.htm">下页</a></span>',
    "https://bulletin.nuist.edu.cn/jxks/22.htm",
  );
  assert.equal(bad.next, null);
  const self = parseBulletinPage(
    '<span class="p_next"><a href="22.htm">下页</a></span>',
    "https://bulletin.nuist.edu.cn/jxks/22.htm",
  );
  assert.equal(self.next, null);
});

test("通知排序：重点与时间节点通知优先，其余按日期倒序且去重", () => {
  const items = [
    { id: "a", title: "校园活动周", date: "2026-12-30" },
    { id: "b", title: "关于期末考试安排的通知", date: "2026-12-20" },
    { id: "a", title: "重复项", date: "2026-12-30" },
    { id: "c", title: "关于选课工作的通知", date: "2026-12-25" },
  ];
  const sorted = sortNoticeItems(items);
  assert.deepEqual(sorted.map((x) => x.id), ["c", "b", "a"]);
});

test("教务学期代码换算与错误载荷识别", () => {
  assert.equal(termCodeFor("2026-08-31"), "2026-2027-1");
  assert.equal(termCodeFor("2027-02-22"), "2026-2027-2");
  assert.equal(termCodeFor("2026-07-01"), "2025-2026-2");
  assert.equal(termCodeFor(""), "");
  assert.throws(
    () => parseEduPayload('{"error":"AUTH"}'),
    (e) => e.code === "AUTH" && /登录/.test(e.message),
  );
  assert.throws(() => parseEduPayload('{"error":"TIMEOUT"}'), (e) => e.code === "TIMEOUT");
  assert.throws(() => parseEduPayload("not json"), /格式异常/);
  assert.throws(() => parseEduPayload('{"code":"1","msg":"会话过期"}'), /会话过期/);
  assert.equal(parseEduPayload('{"code":"0","datas":{}}').code, "0");
});

test("教务错误载荷附带诊断信息（阶段与 HTTP 状态）", () => {
  assert.throws(
    () => parseEduPayload('{"error":"AUTH","stage":"index","status":302}'),
    (e) => e.code === "AUTH" && /HTTP 302/.test(e.detail) && /index/.test(e.detail),
  );
  assert.throws(
    () => parseEduPayload('{"error":"TIMEOUT","stage":"net"}'),
    (e) => e.code === "TIMEOUT" && e.detail === "TIMEOUT · net",
  );
});

test("教务原生查询按 /jwapp 实际地址取 Cookie 并合并 Set-Cookie", () => {
  const src = readFileSync(
    new URL("../android/src/main/java/life/nuistcampus/app/EduQuery.java", import.meta.url),
    "utf8",
  );
  assert.ok(src.includes("collectCookies(index, query)"), "应同时按应用首页与查询地址收集 Cookie");
  assert.ok(src.includes("http://"), "应兼容 WebView 落在 http 教务域时的 Cookie");
  assert.ok(src.includes("mergeSetCookies"), "首页响应的 Set-Cookie 应合并进后续 POST");
  assert.ok(src.includes("authserver."), "跳转到统一认证页应判定为未登录");
  const main = readFileSync(
    new URL("../android/src/main/java/life/nuistcampus/app/MainActivity.java", import.meta.url),
    "utf8",
  );
  assert.ok(/public boolean eduLogin\s*\(/.test(main), "eduLogin 应返回 boolean，避免误报不支持");
  assert.ok(main.includes("__eduLoginClosed"), "登录窗口关闭后应回调页面自动重试");
});

test("成绩归一化与学分绩点汇总：字段回退、挂科识别、按学期分组", () => {
  const payload = JSON.stringify({
    code: "0",
    datas: {
      xscjcx: {
        rows: [
          {
            XNXQDM_DISPLAY: "2026-2027-1", XSKCM: "高等数学", XSKCH: "MATH01",
            ZCJ_DISPLAY: "92", XF_DISPLAY: "4", XFJD_DISPLAY: "4.2",
            SFJG_DISPLAY: "通过", KSLXDM_DISPLAY: "正常考试",
          },
          {
            XNXQDM: "2026-2027-1", KCM: "大学英语", KCH: "ENG01",
            ZCJ: "55", XF: "2", XFJD: "0", SFJG: "不及格",
          },
          { XNXQDM: "2025-2026-2", KCMC: "程序设计", KCH: "CS01", ZCJMC: "优秀", XF: "3", XFJD: "4.0" },
          { XSKCM: "" },
        ],
        totalSize: 3,
      },
    },
  });
  const scores = parseScorePayload(payload);
  assert.equal(scores.length, 3);
  assert.equal(scores[0].name, "高等数学");
  assert.equal(scores[0].gradePoint, "4.2");
  const summary = summarizeScores(scores);
  assert.equal(summary.count, 3);
  assert.equal(summary.credits, 9);
  assert.equal(summary.failed, 1);
  assert.equal(summary.passed, 2);
  // GPA 只计绩点>0 的课程：(4.2*4 + 4.0*3) / 7 = 4.114
  assert.equal(summary.gpa, 4.114);
  assert.equal(summary.terms.length, 2);
  assert.equal(summary.terms[0].term, "2026-2027-1");
  assert.equal(summary.terms[0].gpa, 4.2);
  assert.equal(scoreNumber("85分"), 85);
  assert.equal(scoreNumber("良好"), 85);
  assert.equal(scoreNumber("未知"), null);
  assert.equal(isFailedScore({ score: "优秀", passStatus: "" }), false);
  assert.equal(isFailedScore({ score: "48", passStatus: "" }), true);
  assert.equal(isFailedScore({ score: "70", passStatus: "否" }), true);
  assert.equal(isFailedScore({ score: "50", passStatus: "是" }), false);
  assert.equal(
    normalizeScores([{ KCM: "带后缀学期", XNXQDM_DISPLAY: "2025-2026-2学期" }])[0].term,
    "2025-2026-2",
  );
  assert.ok(normalizeScores([{ KCM: "只有名字" }]).length === 1);
});

test("南信大视觉精修：3D 气象楼场景课程卡 + 全局南信大蓝主题 + 3D 图标", () => {
  const pages = readFileSync(new URL("../src/pages.jsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  const adaptive = readFileSync(
    new URL("../android/src/main/res/mipmap-anydpi-v26/ic_launcher.xml", import.meta.url),
    "utf8",
  );
  const shortcuts = readFileSync(
    new URL("../android/src/main/res/xml/shortcuts.xml", import.meta.url),
    "utf8",
  );
  const main = readFileSync(
    new URL("../android/src/main/java/life/nuistcampus/app/MainActivity.java", import.meta.url),
    "utf8",
  );
  assert.ok(css.includes('url("/home-hero-light.jpg")'), "浅色首页课程卡片应使用 3D 气象楼场景图");
  assert.ok(css.includes('url("/home-hero-dark.jpg")'), "深色模式课程卡片应使用夜景气象楼场景图");
  assert.ok(pages.includes("nextProgress"), "正在上课时卡片应显示下课进度条");
  assert.ok(pages.includes("明德格物"), "空课表卡片应体现南信大校训元素");
  assert.ok(css.includes("--pine: #1464d8;"), "全局主色应为南信大蓝");
  assert.ok(css.includes("--bg: #eef3fa;"), "全局浅色背景应改为清蓝雾面而非绿纸色");
  assert.ok(!css.includes("--pine: #17624e"), "不应残留旧的松绿主题色");
  assert.ok(!main.includes("0xff17624e"), "原生覆盖窗口也不应残留松绿色");
  assert.ok(adaptive.includes("<monochrome"), "自适应图标应提供 Android 13+ 单色主题图标层");
  assert.ok(shortcuts.includes("@mipmap/ic_launcher"), "静态快捷方式应使用新的自适应启动图标");
  assert.ok(main.includes("R.mipmap.ic_launcher"), "动态快捷方式应使用新的自适应启动图标");
  assert.ok(!shortcuts.includes('@drawable/icon'), "快捷方式不应使用旧方图前景");
});

test("Android 15/16 系统 UI 升级适配：全面屏内边距、启动图标与预测性返回", () => {
  const main = readFileSync(
    new URL("../android/src/main/java/life/nuistcampus/app/MainActivity.java", import.meta.url),
    "utf8",
  );
  const manifest = readFileSync(
    new URL("../android/src/main/AndroidManifest.xml", import.meta.url),
    "utf8",
  );
  const theme31 = readFileSync(
    new URL("../android/src/main/res/values-v31/themes.xml", import.meta.url),
    "utf8",
  );
  const night31 = readFileSync(
    new URL("../android/src/main/res/values-night-v31/themes.xml", import.meta.url),
    "utf8",
  );
  assert.ok(main.includes("setNavigationBarContrastEnforced(false)"), "应关闭导航栏强制对比度遮罩");
  assert.ok(main.includes("setStatusBarContrastEnforced(false)"), "应关闭状态栏强制对比度遮罩");
  assert.ok(main.includes("LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS"), "全面屏应延伸到挖孔/刘海区域");
  assert.ok(main.includes("Math.max(bars.bottom,ime.bottom)"), "底部内边距应同时适配导航栏与输入法");
  assert.ok(main.includes("containerBg=siteSurface?statusColor:bg"), "系统栏区域背景应跟随页面表面色");
  assert.ok(manifest.includes('android:enableOnBackInvokedCallback="true"'), "应显式开启预测性返回回调");
  assert.ok(manifest.includes("smallestScreenSize"), "分屏/折叠屏尺寸变化不应重建 Activity");
  assert.ok(theme31.includes("@mipmap/ic_launcher"), "启动页图标应使用自适应图标");
  assert.ok(!theme31.includes("@drawable/icon"), "启动页不应直接使用大尺寸原始 PNG");
  assert.ok(night31.includes("@mipmap/ic_launcher"), "深色启动页图标同样使用自适应图标");
  assert.ok(theme31.includes("windowLightStatusBar") && night31.includes("windowLightStatusBar"));
});

test("旧版本地数据迁移：已有数据不再弹欢迎引导，损坏的成绩缓存被丢弃", () => {
  const legacy = normalizeLoaded({ courses: [], tasks: [], parcels: [] });
  assert.equal(legacy.onboarded, true);
  assert.equal(normalizeLoaded({ onboarded: false }).onboarded, false);
  assert.equal(normalizeLoaded({ eduScores: { at: 1, rows: "bad" } }).eduScores, null);
  assert.equal(normalizeLoaded({ eduExams: { at: "x", rows: [] } }).eduExams, null);
  const ok = normalizeLoaded({ eduExams: { at: 1, term: "2026-2027-1", rows: [] } });
  assert.equal(ok.eduExams.term, "2026-2027-1");
  assert.equal(normalizeLoaded({ watchCheck: 1 }).watchCheck, true);
});

test("考试安排归一化：只保留已排时间且属于目标学期的记录，去重并按时间排序", () => {
  const rows = [
    {
      KCH: "MATH01", KCM: "高等数学", XNXQDM: "2026-2027-1", KSRQ: "2027-01-10",
      KSKSSJ: "09:00", KSJSSJ: "11:00", SFAPSJ: "1", JASMC: "明德楼 N101",
      JXLMC: "明德楼", XXXQMC: "长望", ZWH: "A12", KSMC: "期末考试",
    },
    {
      KCH: "ENG01", KCM: "大学英语", XNXQDM: "2026-2027-1", KSRQ: "2027-01-08",
      KSKSSJ: "14:00:00", KSJSSJ: "16:00:00", SFAPSJ: "1", JASMC: "文德楼 201",
    },
    { KCH: "BAD1", KCM: "未排时间", XNXQDM: "2026-2027-1", KSRQ: "2027-01-09", KSKSSJ: "", KSJSSJ: "", SFAPSJ: "1" },
    { KCH: "BAD2", KCM: "未确认", XNXQDM: "2026-2027-1", KSRQ: "2027-01-09", KSKSSJ: "09:00", KSJSSJ: "11:00", SFAPSJ: "0" },
    { KCH: "OLD1", KCM: "上学期考试", XNXQDM: "2025-2026-2", KSRQ: "2026-06-20", KSKSSJ: "09:00", KSJSSJ: "11:00", SFAPSJ: "1" },
    {
      KCH: "MATH01", KCM: "高等数学", XNXQDM: "2026-2027-1", KSRQ: "2027-01-10",
      KSKSSJ: "09:00", KSJSSJ: "11:00", SFAPSJ: "1",
    },
  ];
  const exams = parseExamPayload(JSON.stringify({ code: "0", datas: { cxxsksap: { rows } } }), "2026-2027-1");
  assert.equal(exams.length, 2);
  assert.equal(exams[0].name, "大学英语");
  assert.equal(exams[0].date, "2027-01-08");
  assert.equal(exams[0].start, "14:00");
  assert.equal(exams[1].room, "明德楼 N101");
  assert.equal(exams[1].seat, "A12");
  assert.equal(normalizeExams(rows).length, 3);
});

test("多学期课表上下文：历史学期列表、周次上限与日期对应学期", () => {
  const courses = [
    { name: "高数", term: "2026-08-31", day: 1, start: "08:00", end: "09:40", weeks: "1-16周" },
    { name: "旧课", term: "2026-02-23", day: 2, start: "10:00", end: "11:40", weeks: "1-12周" },
    { name: "调课", date: "2026-10-01", on: "2026-10-01", name: "补课", start: "14:00", end: "15:40" },
    { name: "无学期", term: "", day: 3, start: "08:00", end: "09:40", weeks: "1-8周" },
  ];
  assert.deepEqual(courseTerms(courses), ["2026-02-23", "2026-08-31"]);
  assert.equal(termWeeks(courses, "2026-08-31"), 16);
  assert.equal(termWeeks(courses, "2026-02-23"), 12);
  assert.equal(termWeeks(courses, "2030-01-01"), 20);
  const calendar = { terms: ["2026-08-31"], counts: [18] };
  const current = termContextFor("2026-10-15", calendar, courses);
  assert.deepEqual(current, { start: "2026-08-31", weeks: 18, fromCalendar: true });
  const history = termContextFor("2026-04-01", calendar, courses);
  assert.deepEqual(history, { start: "2026-02-23", weeks: 12, fromCalendar: false });
  assert.equal(termContextFor("2020-01-01", calendar, courses), null);
});

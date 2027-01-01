import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { SEARCH_FEATURES } from "../src/search.js";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

test("首页整合：核心内容在前，本周节奏 / 校历 / 倒计时收入更多折叠区", () => {
  const pages = read("src/pages.jsx");
  assert.ok(pages.includes("homeMoreToggle"));
  assert.ok(pages.includes("homeMoreBody"));
  assert.ok(pages.includes("const [showMore, setShowMore] = useState(false)"));
  assert.ok(pages.includes("本周节奏 · 校历与节点 · 重要倒计时"));
  // 折叠区中仍保留三个原有模块
  assert.ok(pages.includes("<WeekPulse ctx={ctx} />"));
  assert.ok(pages.includes("<CalendarCard ctx={ctx} />"));
  assert.ok(pages.includes("<CountdownCard ctx={ctx} />"));
  const home = pages.slice(pages.indexOf("export function Home"), pages.indexOf("export function ParcelsPanel"));
  assert.ok(home.indexOf("nextCard") < home.indexOf("todayMore"));
  assert.ok(home.indexOf("todayMore") < home.indexOf("homeMoreToggle"));
  assert.ok(home.indexOf("homeMoreToggle") < home.indexOf("<WeekPulse ctx={ctx} />"));
  // 无待取/运输中包裹时不再常驻空快递卡
  assert.ok(home.includes("pending.length > 0 || transit > 0"));
});

test("我的页面重组：学习与教务 / 校园与生活 / 数据与设置三组，入口不丢失", () => {
  const pages = read("src/pages.jsx");
  const profile = pages.slice(pages.indexOf("export function Profile"), pages.indexOf("export function SettingsPanel"));
  for (const group of ["学习与教务", "校园与生活", "数据与设置", "校园生活服务", "常用官网入口"]) {
    assert.ok(profile.includes(group), "缺少分组 " + group);
  }
  for (const panel of [
    '"scores"', '"exams"', '"empty"', '"manage"', '"term"', '"library"', '"guide"',
    '"places"', '"transport"', '"health"',
    '"backup"', '"privacy"', '"binding"', '"history"', '"about"',
  ]) {
    assert.ok(profile.includes(panel), "我的页面缺少入口 " + panel);
  }
  assert.ok(profile.includes('open("settings")'), "顶部设置入口保留");
  assert.ok(profile.includes("profileFold"), "校园服务与官网折叠收纳");
  assert.ok(!profile.includes('"privacyData"'), "隐私入口合并为统一面板");
  assert.ok(profile.includes('!["map", "bulletin", "calendar", "library"].includes(item.id)'));
});

test("设置拆页：主设置只保留偏好与入口，安全 / 更新迁入独立子面板且路由完整", () => {
  const pages = read("src/pages.jsx");
  const settings = pages.slice(pages.indexOf("export function SettingsPanel"));
  assert.ok(settings.includes("更多设置"));
  assert.ok(settings.includes('open("security")'));
  assert.ok(settings.includes('open("dataUpdate")'));
  assert.ok(settings.includes("每日课表早报"));
  assert.ok(!settings.includes("toggleAppLock"), "主设置不再内联应用锁逻辑");
  assert.ok(!settings.includes("checkUpdate"), "主设置不再内联更新逻辑");
  assert.ok(existsSync(new URL("src/SettingsSubPanels.jsx", root)));
  const sub = read("src/SettingsSubPanels.jsx");
  assert.ok(sub.includes("export function SecurityPanel"));
  assert.ok(sub.includes("export function DataUpdatePanel"));
  for (const label of ["应用锁", "自动锁定", "阻止截屏与最近任务预览", "启动时自动检查更新", "检查更新", "下载更新", "安装更新"]) {
    assert.ok(sub.includes(label), "子面板缺少 " + label);
  }
  const panels = read("src/panels.jsx");
  assert.ok(panels.includes('case "security"'));
  assert.ok(panels.includes('case "dataUpdate"'));
  const main = read("src/main.jsx");
  assert.ok(main.includes('security: "隐私与安全"'));
  assert.ok(main.includes('dataUpdate: "数据与更新"'));
  assert.ok(SEARCH_FEATURES.some((f) => f.panel === "security"));
  assert.ok(SEARCH_FEATURES.some((f) => f.panel === "dataUpdate"));
});

test("课表页细化：头部课程管理入口、分享合并为可展开面板", () => {
  const sched = read("src/SchedulePage.jsx");
  assert.ok(sched.includes('aria-label="课程管理与学期统计"'));
  assert.ok(sched.includes("shareScheduleBtn"));
  assert.ok(sched.includes("scheduleShareCard"));
  assert.ok(sched.includes("分享文字版"));
  assert.ok(sched.includes("生成竖版课表图片"));
  assert.ok(!sched.includes('className="line allCourses"'), "底部重复的课程管理长行已收纳");
});

test("成绩与考试页细化：学业工具可折叠、考试周概览默认只展示两天", () => {
  const edu = read("src/EduPanels.jsx");
  assert.ok(edu.includes("eduToolsToggle"));
  assert.ok(edu.includes("const [toolsOpen, setToolsOpen] = useState(false)"));
  assert.ok(edu.includes("学业工具"));
  assert.ok(edu.includes("eduToolsBody"));
  assert.ok(edu.includes("planGroups.slice(0, 2)"));
  assert.ok(edu.includes("examPlanMoreBtn"));
  assert.ok(edu.includes("展开其余 "));
});

test("提醒中心细化：已到时 / 即将到来分组，稍后改期默认仅对已到时展开", () => {
  const alerts = read("src/AlertsPanel.jsx");
  assert.ok(alerts.includes("overdueList"));
  assert.ok(alerts.includes("upcomingList"));
  assert.ok(alerts.includes("已到时"));
  assert.ok(alerts.includes("即将到来"));
  assert.ok(alerts.includes("alertGroupLabel"));
  assert.ok(alerts.includes("alertSnoozeToggle"));
  assert.ok(alerts.includes("const showSnooze = overdue || !!snoozeOpen[key]"));
  assert.ok(alerts.includes("SNOOZE_OPTIONS"));
});

test("视觉收口：新增组件样式齐全，分区强调色统一为品牌蓝", () => {
  const css = read("src/style.css");
  for (const cls of [
    ".homeMoreToggle", ".homeMoreBody", ".profileSubHead", ".shareScheduleBtn",
    ".eduToolsToggle", ".eduToolsBody", ".examPlanMoreBtn", ".alertGroupLabel",
    ".alertSnoozeToggle",
  ]) {
    assert.ok(css.includes(cls), "缺少样式 " + cls);
  }
  assert.ok(css.includes(".section h2:before { background: var(--pine); }"));
  assert.ok(css.includes("@media (max-width: 360px)"));
});

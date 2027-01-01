// 桌面小组件状态时间线（纯函数，便于单测）：JS 预计算未来 7 天的状态切换点，
// 原生按当前时间选取并在切换点用 AlarmManager 刷新，App 被杀或跨天后小组件也不会过期。
import { md, wd, add, dateKey } from "./campus.js";

/** 某一时刻的小组件状态（字段与原生 RemoteViews 一致）。 */
export function widgetStateAt(t, { courses = [], classes = [] } = {}) {
  const day = dateKey(new Date(t));
  const current = classes.find((c) => c.at <= t && t < c.until);
  const next = classes.find((c) => c.at > t);
  let label = "下一节课";
  let title = "信大校园";
  let sub = "打开 App 同步下一节课";
  if (current) {
    label = "正在上课";
    title = current.name;
    sub =
      current.start +
      "-" +
      current.end +
      (current.room ? " · " + current.room : "");
  } else if (next) {
    const whenDay = next.on === day ? "今天" : next.on === add(day, 1) ? "明天" : md(next.on);
    title = next.name;
    sub = whenDay + " " + next.start + " · " + (next.room || "地点待定");
  } else if (courses.length) {
    label = "课表";
    title = "暂无后续课程";
    sub = "点按打开课表";
  } else {
    label = "课表";
    title = "还没有课表";
    sub = "点按导入课表";
  }
  const today = classes
    .filter((c) => c.on === day)
    .slice(0, 4)
    .map((c) => ({ t: c.start + "-" + c.end, n: c.name, r: c.room || "" }));
  return { label, title, sub, dateLabel: md(day) + " " + wd(day), today };
}

/** 生成状态时间线：首项 from=0 兜底，后续为上课/下课/跨天切换点；连续相同状态合并。 */
export function buildWidgetTimeline({ courses = [], classes = [], now = Date.now(), days = 7 } = {}) {
  const end = now + days * 86400000;
  const transitions = new Set();
  for (const c of classes) {
    if (Number.isFinite(c.at) && c.at > now && c.at <= end) transitions.add(c.at);
    if (Number.isFinite(c.until) && c.until > now && c.until <= end) transitions.add(c.until);
  }
  const base = new Date(now);
  base.setHours(0, 0, 0, 0);
  for (let i = 1; i <= days + 1; i++) {
    const mid = new Date(base);
    mid.setDate(base.getDate() + i);
    const t = mid.getTime();
    if (t > now && t <= end) transitions.add(t);
  }
  const stamps = [...transitions].sort((a, b) => a - b);
  const first = { from: 0, ...widgetStateAt(now, { courses, classes }) };
  const out = [first];
  let prev = JSON.stringify(first);
  for (const t of stamps) {
    const state = { from: t, ...widgetStateAt(t, { courses, classes }) };
    const key = JSON.stringify(state);
    if (key === prev) continue;
    out.push(state);
    prev = key;
  }
  if (out.length >= 259) out.length = 259;
  // 超过 7 天未打开 App 时明确提示重新同步，而不是一直显示最后一天的旧状态。
  const terminalFrom = Math.floor(end);
  if (out[out.length - 1].from < terminalFrom) {
    out.push({
      from: terminalFrom,
      stale: true,
      label: "课表",
      title: "打开 App 同步课表",
      sub: "点按打开信大校园",
      dateLabel: "",
      today: [],
    });
  }
  return out;
}

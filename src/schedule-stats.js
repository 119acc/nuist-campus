// 学期课表统计（纯函数）：本周/本学期节数、早八次数、最忙星期与每日分布。
import { monday, add, day } from "./campus.js";

const WD = ["一", "二", "三", "四", "五", "六", "日"];

export function buildScheduleStats({ classes = [], term = "", today } = {}) {
  const termStart = String(term || "");
  const list = (Array.isArray(classes) ? classes : []).filter(
    (c) => c && (!termStart || !c.term || String(c.term) === termStart),
  );
  const weekStart = today ? monday(today) : "";
  const weekEnd = weekStart ? add(weekStart, 6) : "";
  const week = list.filter((c) => weekStart && c.on >= weekStart && c.on <= weekEnd);
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const c of list) {
    const d = day(c.on);
    if (d >= 1 && d <= 7) counts[d - 1]++;
  }
  const max = Math.max(0, ...counts);
  const busiestIndex = max > 0 ? counts.indexOf(max) : -1;
  const early = list.filter((c) => String(c.start || "") <= "08:30").length;
  const uniqueCourses = new Set(
    list.map((c) => String(c.term || "") + "|" + String(c.name || "").trim()),
  ).size;
  return {
    total: list.length,
    thisWeek: week.length,
    early,
    uniqueCourses,
    counts,
    busiest:
      busiestIndex >= 0
        ? { day: busiestIndex + 1, label: "周" + WD[busiestIndex], count: max }
        : null,
  };
}

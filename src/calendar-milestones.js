// 校历关键节点倒计时（纯函数）：下一个假期、本学期结束 / 下学期开学、考试周。
import { md, diff, monday } from "./campus.js";
import { restRanges, calendarEnd, activeTerm } from "./api-model.js";

export function buildCalendarMilestones(cal, today, exams = []) {
  if (!cal || typeof cal !== "object" || !today) return [];
  const out = [];

  const nextRest = restRanges(cal).find((r) => r && r.start > today);
  if (nextRest) {
    const daysLeft = diff(nextRest.start, today);
    const name = String(nextRest.name || "").trim();
    out.push({
      kind: "rest",
      title: name && name !== "休" ? name : "下一次休课",
      date: nextRest.start,
      daysLeft,
      sub:
        md(nextRest.start) +
        (nextRest.days > 1 ? " 开始 · 共 " + nextRest.days + " 天" : ""),
    });
  }

  const active = activeTerm(today, cal);
  const terms = Array.isArray(cal.terms) ? cal.terms : [];
  const counts = Array.isArray(cal.counts) ? cal.counts : [];
  let termAdded = false;
  if (active) {
    const weeks = Number(active.weeks) || 20;
    const end = calendarEnd(active.start, weeks);
    if (end >= today) {
      out.push({
        kind: "termEnd",
        title: "本学期结束",
        date: end,
        daysLeft: diff(end, today),
        sub: md(end) + " · 共 " + weeks + " 周",
      });
      termAdded = true;
    }
  }
  if (!termAdded) {
    // 假期中（上一学期已结束但 activeTerm 仍返回旧学期）或尚未开学：寻找下一个开学节点。
    const idx = terms.findIndex((t) => typeof t === "string" && t > today);
    if (idx >= 0) {
      const start = terms[idx];
      const weeks = Number(counts[idx]) || 20;
      out.push({
        kind: "termStart",
        title: (idx === 0 ? "秋季" : "春季") + "学期开学",
        date: start,
        daysLeft: diff(start, today),
        sub: md(start) + " · " + weeks + " 周",
      });
    }
  }

  const nextExam = (Array.isArray(exams) ? exams : [])
    .filter((e) => e && e.date && e.date >= today && e.start && e.end)
    .slice()
    .sort((a, b) => String(a.date + a.start).localeCompare(String(b.date + b.start)))[0];
  if (nextExam) {
    const weekStart = monday(nextExam.date);
    const daysLeft = diff(weekStart, today);
    if (daysLeft >= 0) {
      out.push({
        kind: "examWeek",
        title: "考试周",
        date: weekStart,
        daysLeft,
        sub: md(weekStart) + " 开始 · 最近一场 " + md(nextExam.date) + " " + (nextExam.name || "考试"),
      });
    }
  }

  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

export function milestoneCountdownText(m) {
  if (!m) return "";
  if (m.daysLeft > 0) return m.daysLeft + " 天后";
  if (m.kind === "examWeek") return "进行中";
  return "今天";
}

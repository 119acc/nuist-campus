// 考试周视图与冲突提醒（纯函数）：按天分组、统计同日多场、检测时间重叠与短间隔连场。
import { md, wd, monday, diff, stamp } from "./campus.js";

const toMin = (t) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || "").trim());
  return m ? +m[1] * 60 + +m[2] : NaN;
};

export function analyzeExamSchedule(rows, today, nowMs) {
  const list = (Array.isArray(rows) ? rows : [])
    .filter((e) => e && e.date && e.start && e.end)
    .slice()
    .sort((a, b) =>
      String(a.date + a.start).localeCompare(String(b.date + b.start)),
    );
  const now = Number.isFinite(Number(nowMs)) && Number(nowMs) > 0 ? Number(nowMs) : null;
  const isUpcoming = (e) => {
    if (e.date > today) return true;
    if (e.date < today) return false;
    return now === null ? true : stamp(e.date, e.end) > now;
  };
  const map = new Map();
  for (const e of list) {
    if (!map.has(e.date)) map.set(e.date, []);
    map.get(e.date).push(e);
  }
  const groups = [];
  for (const [date, raw] of [...map.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const exams = raw
      .slice()
      .sort((a, b) => toMin(a.start) - toMin(b.start));
    const warnings = [];
    for (let i = 1; i < exams.length; i++) {
      const prev = exams[i - 1];
      const cur = exams[i];
      const gap = toMin(cur.start) - toMin(prev.end);
      if (!Number.isFinite(gap)) continue;
      if (gap < 0) {
        warnings.push({
          type: "overlap",
          text: "「" + prev.name + "」与「" + cur.name + "」时间重叠",
        });
      } else if (gap <= 30) {
        warnings.push({
          type: "tight",
          text:
            "「" + prev.name + "」与「" + cur.name + "」仅间隔 " + gap + " 分钟",
        });
      }
    }
    groups.push({
      date,
      label: md(date) + " " + wd(date),
      upcoming: exams.some(isUpcoming),
      exams,
      count: exams.length,
      multi: exams.length > 1,
      warnings,
    });
  }
  const upcomingGroups = groups.filter((g) => g.upcoming && g.exams.length);
  const upcoming = list.filter(isUpcoming);
  const next = upcoming[0] || null;
  const examWeek = next
    ? { start: monday(next.date), daysLeft: diff(monday(next.date), today) }
    : null;
  return {
    groups,
    next,
    examWeek,
    total: list.length,
    upcomingCount: upcoming.length,
    multiDayCount: upcomingGroups.filter((g) => g.multi).length,
    conflictCount: groups.reduce(
      (n, g) => n + (g.upcoming ? g.warnings.length : 0),
      0,
    ),
  };
}

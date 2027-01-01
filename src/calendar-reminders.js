import {
  EXAM_LEAD_OPTIONS,
  normalizeExamLead,
} from "./reminder-prefs.js";
import { restRanges } from "./api-model.js";
import { add, stamp, md, monday, dateKey } from "./campus.js";

export function examLeadFor(data) {
  return normalizeExamLead(data?.examLead);
}

export { EXAM_LEAD_OPTIONS };

function reminderAt(date, time = "20:00") {
  try {
    return stamp(date, time);
  } catch {
    return 0;
  }
}

/**
 * 校历关键节点提醒（仅在设置开启时生成）：
 * - 假期 / 休课开始前一天 20:00；
 * - 下学期开学前 3 天 20:00；
 * - 考试周开始前一天 20:00（需要已有考试缓存）。
 * 这些是系统提示，不计入提醒中心铃铛，不占用户任务列表。
 */
export function buildCalendarNodeReminders(data, now = Date.now(), horizonDays = 60) {
  if (!data || data.calendarReminders !== true) return [];
  const cal = data.calendar;
  if (!cal || typeof cal !== "object") return [];
  const horizon = Number(now) + horizonDays * 86400000;
  const today = dateKey(new Date(now));
  const out = [];
  const push = (entry) => {
    if (entry.at > now && entry.at <= horizon) out.push({ ...entry, system: true });
  };

  for (const r of restRanges(cal)) {
    if (!r || !r.start) continue;
    const at = reminderAt(add(r.start, -1));
    const name = r.name && r.name !== "休" ? r.name : "休课";
    push({
      at,
      label: "校历提醒",
      title: "假期提醒 · " + name,
      body:
        "明天（" + md(r.start) + "）开始" + (r.days > 1 ? "，共 " + r.days + " 天" : ""),
      route: "panel:term",
      id: "cal-rest-" + r.start,
    });
  }

  const terms = Array.isArray(cal.terms) ? cal.terms : [];
  const idx = terms.findIndex((t) => typeof t === "string" && t > today);
  if (idx >= 0) {
    const start = terms[idx];
    const at = reminderAt(add(start, -3));
    push({
      at,
      label: "校历提醒",
      title: (idx === 0 ? "秋季" : "春季") + "学期即将开学",
      body: "还有 3 天开学 · " + md(start),
      route: "panel:term",
      id: "cal-term-" + start,
    });
  }

  const exams = Array.isArray(data.eduExams?.rows) ? data.eduExams.rows : [];
  const nextExam = exams
    .filter((e) => e && e.date && e.date >= today && e.start && e.end)
    .slice()
    .sort((a, b) => String(a.date + a.start).localeCompare(String(b.date + b.start)))[0];
  if (nextExam) {
    const weekStart = monday(nextExam.date);
    const at = reminderAt(add(weekStart, -1));
    push({
      at,
      label: "校历提醒",
      title: "考试周即将开始",
      body: "最近一场 " + md(nextExam.date) + " " + nextExam.start + " " + (nextExam.name || "考试"),
      route: "panel:term",
      id: "cal-exam-" + weekStart,
    });
  }

  return out.sort((a, b) => a.at - b.at);
}

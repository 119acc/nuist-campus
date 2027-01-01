// 单门课程提醒偏好的纯规则：按「学期|课程名」覆盖全局提前时间，支持关闭与跟随全局。
export const COURSE_LEAD_VALUES = [-1, 5, 10, 15, 30];
export const COURSE_REMINDER_OPTIONS = [
  { value: "", label: "跟随全局" },
  { value: "-1", label: "关闭" },
  { value: "5", label: "提前 5 分钟" },
  { value: "10", label: "提前 10 分钟" },
  { value: "15", label: "提前 15 分钟" },
  { value: "30", label: "提前 30 分钟" },
];

export function courseReminderKey(term, name) {
  return String(term ?? "") + "|" + String(name ?? "").trim();
}

export function normalizeCourseReminders(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  const entries = Object.entries(raw).slice(0, 500);
  for (const [key, value] of entries) {
    if (typeof key !== "string" || !key || key.length > 200) continue;
    const n = Number(value);
    if (COURSE_LEAD_VALUES.includes(n)) out[key] = n;
  }
  return out;
}

/** 某次课程事件最终生效的提前分钟数：-1 表示本课程关闭，0 表示不提醒。 */
export function courseLeadFor(data, c) {
  const map = data?.courseReminders;
  if (map && typeof map === "object" && !Array.isArray(map)) {
    const key = courseReminderKey(c?.term, c?.name);
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      const n = Number(map[key]);
      if (n === -1) return -1;
      if (COURSE_LEAD_VALUES.includes(n)) return n;
    }
  }
  const globalLead = Number(data?.lead);
  return [5, 10, 15, 30].includes(globalLead) ? globalLead : 0;
}

/** 返回新对象：val 为空表示恢复跟随全局，其余写入合法覆盖值。 */
export function setCourseReminderValue(map, key, val) {
  const next = { ...(map && typeof map === "object" && !Array.isArray(map) ? map : {}) };
  if (val === "" || val === null || val === undefined) {
    delete next[key];
    return next;
  }
  const n = Number(val);
  if (!COURSE_LEAD_VALUES.includes(n)) return next;
  next[key] = n;
  return next;
}

export function courseLeadLabel(value, globalLead = 0) {
  if (value === "" || value === null || value === undefined) {
    const g = Number(globalLead) || 0;
    return g ? "跟随全局 · 提前 " + g + " 分钟" : "跟随全局 · 已关闭";
  }
  const n = Number(value);
  if (n === -1) return "本课程不提醒";
  return "提前 " + n + " 分钟提醒";
}

export const EXAM_LEAD_OPTIONS = [30, 45, 60, 120];

export function normalizeExamLead(value) {
  const n = Number(value);
  return EXAM_LEAD_OPTIONS.includes(n) ? n : 45;
}

export function examLeadLabel(value) {
  return "提前 " + normalizeExamLead(value) + " 分钟";
}

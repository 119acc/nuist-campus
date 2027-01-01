// 重复提醒规则（纯函数）：每天 / 工作日 / 每周；支持本次稍后顺延而不改变后续节奏。
import { when } from "./format.js";

export const REPEAT_OPTIONS = [
  { value: "", label: "不重复" },
  { value: "daily", label: "每天" },
  { value: "workdays", label: "工作日（周一至周五）" },
  { value: "weekly", label: "每周同一天" },
];
export const REPEAT_VALUES = ["daily", "workdays", "weekly"];

export function normalizeRepeat(value) {
  return REPEAT_VALUES.includes(value) ? value : "";
}

export function normalizeRepeatUntil(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function repeatLabel(repeat, at) {
  const r = normalizeRepeat(repeat);
  if (r === "daily") return "每天重复";
  if (r === "workdays") return "工作日重复";
  if (r === "weekly") {
    if (Number.isFinite(Number(at)) && Number(at) > 0) {
      const wd = new Date(Number(at)).getDay();
      return "每周" + "日一二三四五六"[wd] + "重复";
    }
    return "每周重复";
  }
  return "";
}

/** 任务当前生效的到期时间：重复提醒稍后顺延时使用 snoozeUntil，其余使用 at。 */
export function taskDueAt(task) {
  if (!task || typeof task !== "object") return 0;
  const s = Number(task.snoozeUntil);
  if (s > 0) return s;
  const a = Number(task.at);
  return Number.isFinite(a) ? a : 0;
}

function addDays(ts, days) {
  const d = new Date(ts);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

function isWorkday(ts) {
  const w = new Date(ts).getDay();
  return w >= 1 && w <= 5;
}

/** 返回严格晚于 after 的下一次重复时间；规则非法或超过 repeatUntil 截止时返回 0。 */
export function nextOccurrence(baseAt, repeat, after = baseAt, repeatUntil = 0) {
  const r = normalizeRepeat(repeat);
  const base = Number(baseAt);
  const limit = Math.max(base, Number(after) || base);
  const until = normalizeRepeatUntil(repeatUntil);
  if (!r || !Number.isFinite(base) || base <= 0) return 0;
  let cur = base;
  let guard = 0;
  if (r === "workdays") {
    cur = addDays(base, 1);
    while (!isWorkday(cur) && guard < 5000) {
      cur = addDays(cur, 1);
      guard++;
    }
    while (cur <= limit && guard < 5000) {
      cur = addDays(cur, 1);
      while (!isWorkday(cur) && guard < 5000) {
        cur = addDays(cur, 1);
        guard++;
      }
      guard++;
    }
    if (rarely(cur, limit)) return 0;
    if (until && cur > until) return 0;
    return cur;
  }
  const step = r === "weekly" ? 7 : 1;
  cur = addDays(cur, step);
  while (cur <= limit && guard < 5000) {
    cur = addDays(cur, step);
    guard++;
  }
  if (rarely(cur, limit)) return 0;
  if (until && cur > until) return 0;
  return cur;
}

function rarely(cur, limit) {
  return !Number.isFinite(cur) || cur <= limit || cur - limit > 100 * 365 * 86400000;
}

/** 完成本次重复提醒：清空本次稍后时间，并把下一次推进到 now 之后；超过截止日期则结束系列。 */
export function advanceRecurringTask(task, now = Date.now()) {
  const r = normalizeRepeat(task?.repeat);
  if (!r) return task;
  const base = Number(task.at) || 0;
  const ref = Math.max(Number(now) || 0, base);
  const until = normalizeRepeatUntil(task.repeatUntil);
  const next = nextOccurrence(base, r, ref, until);
  const { snoozeUntil, ...rest } = task;
  if (!next) return { ...rest, repeat: r, done: true };
  return { ...rest, repeat: r, at: next };
}

/** 跳过下一次重复提醒（保持原节奏，不改时间点）。 */
export function skipRecurringTask(task, now = Date.now()) {
  const r = normalizeRepeat(task?.repeat);
  if (!r) return task;
  const base = Number(task.at) || 0;
  const ref = Math.max(base, Number(now) || 0);
  const until = normalizeRepeatUntil(task.repeatUntil);
  const next = nextOccurrence(base, r, ref, until);
  const { snoozeUntil, ...rest } = task;
  if (!next) return { ...rest, repeat: r, done: true };
  return { ...rest, repeat: r, at: next };
}

/**
 * 展开未来 days 天内的重复提醒系统闹钟（不含主任务自身那一条）。
 * 主任务由 reminders() 单独输出；若主任务已过期，也会补出 now 之后的下一次。
 */
export function expandRecurringTaskAlarms(tasks, now = Date.now(), days = 21) {
  const out = [];
  const horizon = now + days * 86400000;
  for (const t of Array.isArray(tasks) ? tasks : []) {
    if (!t || t.done) continue;
    const repeat = normalizeRepeat(t.repeat);
    if (!repeat) continue;
    const base = Number(t.at) || 0;
    if (!base) continue;
    const until = normalizeRepeatUntil(t.repeatUntil);
    // 主任务本身负责 base（或 snoozeUntil）那一次；这里只补出严格晚于当前/基准的未来发生。
    let cursor = base > now ? nextOccurrence(base, repeat, base, until) : nextOccurrence(base, repeat, now, until);
    let guard = 0;
    while (cursor && cursor <= horizon && guard < 60) {
      out.push({
        at: cursor,
        label: (t.kind || "日程") + "提醒",
        title: t.title || (t.kind || "日程") + "提醒",
        body: repeatLabel(repeat, cursor) + " · " + when(cursor),
        route: "panel:alerts",
        id: String(t.id) + "@" + cursor,
      });
      cursor = nextOccurrence(cursor, repeat, cursor, until);
      guard++;
    }
  }
  return out;
}

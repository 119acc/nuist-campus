// 首页周节奏与课表统计：纯函数计算，不修改任何课程数据。
import { add, md } from "./campus.js";
import { minutes } from "./timetable.js";
import { restName as calendarRest } from "./api-model.js";
import { courseColorIndex } from "./colors.js";

const WD_NAMES = "一二三四五六日";

/** 未来时间差的短中文倒计时（不含「后」字，方便直接拼接）。 */
export function countdownText(target, now = Date.now()) {
  const ms = Number(target) - Number(now);
  if (!(ms > 0)) return "已到时";
  const mins = Math.max(1, Math.ceil(ms / 60000));
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const rest = mins % 60;
  if (days >= 1) return hours ? `${days} 天 ${hours} 小时` : `${days} 天`;
  if (hours >= 1) return rest ? `${hours} 小时 ${rest} 分` : `${hours} 小时`;
  return `${rest} 分钟`;
}

/** 一周 7 天的课程数、休课和颜色点，供首页周节奏条与课表周概览使用。 */
export function weekDayPills(mondayKey, classes, calendar, today) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = add(mondayKey, i);
    const events = (classes || []).filter((c) => c.on === date);
    const rest = calendarRest(calendar, date);
    const colors = [...new Set(events.map((c) => courseColorIndex(c)))].slice(0, 3);
    return {
      date,
      wd: WD_NAMES[i],
      dayNum: +date.slice(-2),
      count: events.length,
      rest: !!rest,
      isToday: date === today,
      colors,
    };
  });
}

export function weekRhythmSummary(classes, mondayKey, calendar, now) {
  const end = add(mondayKey, 7);
  const weekEvents = (classes || []).filter((c) => c.on >= mondayKey && c.on < end);
  const remaining = weekEvents.filter((c) => c.until > now).length;
  let freeDays = 0;
  let restDays = 0;
  for (let i = 0; i < 7; i++) {
    const date = add(mondayKey, i);
    if (calendarRest(calendar, date)) restDays++;
    else if (!weekEvents.some((c) => c.on === date)) freeDays++;
  }
  return { total: weekEvents.length, remaining, freeDays, restDays };
}

/** 当日课程之间的明显空档（>= 45 分钟），用于日视图节奏提示。 */
export function freeWindows(dayEvents, fromTime = "08:00", toTime = "21:30") {
  const from = minutes(fromTime);
  const to = minutes(toTime);
  const spans = (dayEvents || [])
    .map((c) => [Math.max(from, minutes(c.start)), Math.min(to, minutes(c.end))])
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [a, b] of spans) {
    const last = merged[merged.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  const gaps = [];
  let cursor = from;
  for (const [a, b] of merged) {
    if (a - cursor >= 45) gaps.push({ from: cursor, to: a, mins: a - cursor });
    cursor = Math.max(cursor, b);
  }
  if (to - cursor >= 45) gaps.push({ from: cursor, to, mins: to - cursor });
  return gaps.map((g) => ({
    ...g,
    text: `${fmtMin(g.from)}–${fmtMin(g.to)}`,
  }));
}

function fmtMin(m) {
  return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
}

export function dateShort(date) {
  return md(date);
}

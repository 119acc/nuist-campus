// 课表时间冲突检查：同一日期、时间重叠、课程名不同才算冲突。
import { schedule, courseNameKey, md } from "./campus.js";

function overlaps(a, b) {
  return (
    a.id !== b.id &&
    a.on === b.on &&
    a.start < b.end &&
    b.start < a.end &&
    courseNameKey(a) !== courseNameKey(b)
  );
}

/**
 * 找出课表中互不相同课程之间的时间重叠。
 * filterNames 存在时只报告至少一方属于这些课程名的冲突（导入预览用）。
 */
export function conflictPairs(courses, filterNames = null) {
  const events = schedule(courses || []);
  const byDate = new Map();
  for (const e of events) {
    if (filterNames && !filterNames.has(courseNameKey(e))) continue;
    if (!byDate.has(e.on)) byDate.set(e.on, []);
    byDate.get(e.on).push(e);
  }
  const allEvents = events;
  const found = new Map();
  for (const [date, list] of byDate) {
    const sameDay = allEvents.filter((e) => e.on === date);
    for (const a of list) {
      for (const b of sameDay) {
        if (!overlaps(a, b)) continue;
        const names = [courseNameKey(a), courseNameKey(b)].sort();
        const key = [date, names[0], names[1]].join("|");
        if (found.has(key)) continue;
        found.set(key, {
          on: date,
          a: names[0],
          b: names[1],
          start: a.start < b.start ? a.start : b.start,
          end: a.end > b.end ? a.end : b.end,
        });
      }
    }
  }
  return [...found.values()].sort(
    (x, y) => x.on.localeCompare(y.on) || x.start.localeCompare(y.start),
  );
}

/** 候选课程与现有课程之间的冲突（保存/调课前的确认用）。 */
export function conflictsWith(courses, candidate) {
  const name = courseNameKey(candidate);
  const others = (courses || []).filter(
    (c) => c.id !== candidate.id && courseNameKey(c) !== name,
  );
  return conflictPairs([...others, candidate], new Set([name]));
}

export function conflictSummary(pairs, max = 2) {
  if (!pairs.length) return "";
  const shown = pairs
    .slice(0, max)
    .map((p) => `${md(p.on)} ${p.a} 与 ${p.b}`)
    .join("；");
  return pairs.length > max ? shown + ` 等 ${pairs.length} 处` : shown;
}

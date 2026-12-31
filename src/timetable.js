// 课表网格排版：节次时间 → 网格起止行；同一天重叠课程 → 自动分栏。
export const PERIODS = [
  { n: 1, start: "08:00", end: "08:45" },
  { n: 2, start: "08:55", end: "09:40" },
  { n: 3, start: "10:10", end: "10:55" },
  { n: 4, start: "11:05", end: "11:50" },
  { n: 5, start: "13:45", end: "14:30" },
  { n: 6, start: "14:40", end: "15:25" },
  { n: 7, start: "15:55", end: "16:40" },
  { n: 8, start: "16:50", end: "17:35" },
  { n: 9, start: "18:45", end: "19:30" },
  { n: 10, start: "19:40", end: "20:25" },
  { n: 11, start: "20:35", end: "21:20" },
  { n: 12, start: "21:25", end: "22:00" },
];

export const GRID_ROWS = PERIODS.length;

export function minutes(value) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value || ""));
  return m ? +m[1] * 60 + +m[2] : NaN;
}

/** 课程起止时间落在第几节；返回 1 起始行与跨节数。 */
export function gridSlot(course) {
  const from = minutes(course?.start);
  const to = minutes(course?.end);
  let start = 0;
  for (let i = 0; i < PERIODS.length; i++) {
    if (minutes(PERIODS[i].start) <= from) start = i;
  }
  let end = PERIODS.findIndex((p) => minutes(p.end) >= to);
  if (end < start) end = start;
  if (end < 0) end = PERIODS.length - 1;
  return { start: start + 1, span: Math.max(1, end - start + 1) };
}

function overlaps(a, b) {
  return (
    a.pos.start <= b.pos.start + b.pos.span - 1 &&
    b.pos.start <= a.pos.start + a.pos.span - 1
  );
}

/**
 * 把一周课程排进网格：
 * - 按星期分组，再按开始节次、跨节数排序；
 * - 时间重叠的课程归入同一簇，自动均分为多列并依次占 lane；
 * - 返回 [{ ...course, dayNum, pos, lane, lanes }]。
 */
export function layoutWeek(events, dayOf) {
  const list = (events || []).map((c) => {
    const dayNum = dayOf ? dayOf(c) : Number(c.dayNum || c.day || 0);
    return { ...c, dayNum, pos: gridSlot(c) };
  });
  const result = [];
  for (let d = 1; d <= 7; d++) {
    const dayBlocks = list
      .filter((b) => b.dayNum === d)
      .sort(
        (a, b) =>
          a.pos.start - b.pos.start ||
          b.pos.span - a.pos.span ||
          String(a.name || "").localeCompare(String(b.name || "")),
      );
    if (!dayBlocks.length) continue;
    // 传递闭包分栏：与簇内任意一节课重叠的块都并入该簇
    const seen = new Set();
    for (let i = 0; i < dayBlocks.length; i++) {
      if (seen.has(i)) continue;
      const group = new Set([i]);
      const queue = [i];
      seen.add(i);
      while (queue.length) {
        const cur = queue.shift();
        for (let j = 0; j < dayBlocks.length; j++) {
          if (seen.has(j)) continue;
          if (!overlaps(dayBlocks[cur], dayBlocks[j])) continue;
          seen.add(j);
          group.add(j);
          queue.push(j);
        }
      }
      const members = [...group].sort((a, b) => a - b);
      members.forEach((index, lane) => {
        result.push({
          ...dayBlocks[index],
          lane,
          lanes: members.length,
        });
      });
    }
  }
  return result;
}

/** 课表块里只显示教学楼/教室，去掉适配脚本附带的校区后缀，避免窄格被截断。 */
export function shortRoom(room) {
  const text = String(room || "").trim();
  if (!text) return "";
  return (
    text
      .replace(/[（(][^）)]*(?:校区|大学|学院)[）)]\s*$/g, "")
      .replace(/\s+/g, " ")
      .trim() || text
  );
}

/**
 * 当前时间在一周网格中的行坐标（0..12，配合 height: 576px 计算百分比位置）：
 * 上课时段内线性推进，课间休息时停在下一节开始位置；非作息时段返回 null。
 */
export function gridTimeProgress(minuteOfDay) {
  const t = Number(minuteOfDay);
  if (!Number.isFinite(t)) return null;
  const first = minutes(PERIODS[0].start);
  const last = minutes(PERIODS[PERIODS.length - 1].end);
  if (t < first || t > last) return null;
  for (let i = 0; i < PERIODS.length; i++) {
    const pStart = minutes(PERIODS[i].start);
    const pEnd = minutes(PERIODS[i].end);
    if (t >= pStart && t <= pEnd) return (i + (t - pStart) / (pEnd - pStart)) / GRID_ROWS;
    if (i + 1 < PERIODS.length && t < minutes(PERIODS[i + 1].start))
      return (i + 1) / GRID_ROWS;
  }
  return 1;
}

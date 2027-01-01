// 空教室筛选、默认大节与文本整理（纯函数，便于单测）。
import { isNonClassroomType, roomFreeInGroup, roomIsFree } from "./edu-data.js";

export function minutesOf(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 默认选中的大节：当天优先当前/下一大节；全部结束后选最后一个大节；其他日期选第一个大节。 */
export function pickDefaultGroup(groups, date, today, now = new Date()) {
  if (!Array.isArray(groups) || !groups.length) return null;
  if (date === today) {
    const mins = now.getHours() * 60 + now.getMinutes();
    const cur = groups.find((g) => {
      const end = minutesOf(g.endTime);
      return end === null || mins < end;
    });
    return cur ? cur.start : groups[groups.length - 1].start;
  }
  return groups[0].start;
}

/** 房间在当天所有小节都空闲（占用数组存在且全部为空）。 */
export function roomFreeAllDay(room) {
  const occ = room?.occupancy;
  return Array.isArray(occ) && occ.length > 0 && occ.every((list) => Array.isArray(list) && list.length === 0);
}

function typeRank(room) {
  const t = room?.type || "";
  return !t || t.includes("教室") || t.includes("自习") ? 0 : 1;
}

/**
 * 过滤与排序某教学楼的教室：
 * - regularOnly 时隐藏办公室/休息室；
 * - floor 为 "all" 或具体楼层（0 表示无法推断的「其他」）；
 * - group 为所选大节，只保留该时段至少有一节空闲的教室；
 * - allDay 为 true 时只保留当天所有小节全空的教室。
 * 返回 [{ room, free, total, allDayFree }]，全空教室排前。
 */
export function filterClassrooms(
  rooms,
  { group, floor = "all", regularOnly = true, allDay = false } = {},
) {
  const list = Array.isArray(rooms) ? rooms : [];
  if (!group) return [];
  const total = group.end - group.start + 1;
  return list
    .filter((r) => !regularOnly || !isNonClassroomType(r.type))
    .filter((r) => floor === "all" || r.floor === floor)
    .map((room) => ({
      room,
      free: roomFreeInGroup(room, group),
      total,
      allDayFree: roomFreeAllDay(room),
    }))
    .filter((x) => (allDay ? x.allDayFree : x.free > 0))
    .sort(
      (a, b) =>
        (b.free === b.total ? 1 : 0) - (a.free === a.total ? 1 : 0) ||
        Number(b.allDayFree) - Number(a.allDayFree) ||
        b.free - a.free ||
        typeRank(a.room) - typeRank(b.room) ||
        (a.room.floor === 0 ? 999 : a.room.floor) - (b.room.floor === 0 ? 999 : b.room.floor) ||
        a.room.name.localeCompare(b.room.name, "zh"),
    );
}

/** 把空教室结果整理成可复制的文本清单。 */
export function formatClassroomText({ buildingName, dateLabel, groupLabel, items = [], limit = 60 }) {
  const lines = [
    "信大校园 · 空教室",
    [buildingName || "教学楼", dateLabel || "", groupLabel || ""].filter(Boolean).join(" · "),
    `空闲 ${items.length} 间：`,
  ];
  items.slice(0, limit).forEach((x, i) => {
    const r = x.room || x;
    const meta = [r.type, r.seats ? r.seats + " 座" : ""].filter(Boolean).join(" · ");
    lines.push(`${i + 1}. ${r.name}${meta ? "（" + meta + "）" : ""}`);
  });
  if (items.length > limit) lines.push(`… 其余 ${items.length - limit} 间已省略`);
  lines.push("数据来自教务空教室查询，仅供自习参考");
  return lines.join("\n");
}

export { roomIsFree };

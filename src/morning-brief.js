// 每日课表早报（纯函数）：按设定时间，为未来 N 天里有课的日期生成通知提醒。
import { add, dateKey, stamp, md, wd } from "./campus.js";
import { restName } from "./api-model.js";

export const MORNING_BRIEF_OPTIONS = [
  { value: 0, label: "关闭" },
  { value: 420, label: "07:00" },
  { value: 450, label: "07:30" },
  { value: 480, label: "08:00" },
];

export function normalizeMorningBrief(value) {
  const n = Number(value);
  return MORNING_BRIEF_OPTIONS.some((o) => o.value === n) ? n : 0;
}

export function morningBriefLabel(value) {
  const n = normalizeMorningBrief(value);
  return MORNING_BRIEF_OPTIONS.find((o) => o.value === n)?.label || "关闭";
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

/** 生成未来 days 天（含今天，仅未到提醒时间）的课表早报；无课与校历休课日不生成。 */
export function buildMorningBriefs(data, classes, now = Date.now(), days = 14) {
  const minutes = normalizeMorningBrief(data?.morningBrief);
  if (!minutes) return [];
  const hhmm = pad2(Math.floor(minutes / 60)) + ":" + pad2(minutes % 60);
  const today = dateKey(new Date(now));
  const out = [];
  for (let i = 0; i < days; i++) {
    const date = add(today, i);
    const at = stamp(date, hhmm);
    if (!(at > now)) continue;
    if (restName(data?.calendar, date)) continue;
    const list = (classes || [])
      .filter((c) => c && c.on === date)
      .sort((a, b) => a.at - b.at);
    if (!list.length) continue;
    const first = list[0];
    const room = first.room ? " · " + first.room : "";
    out.push({
      at,
      label: "课表早报",
      title: "今日课表 · " + list.length + " 节",
      body:
        "第 1 节 " + first.start + " " + first.name + room +
        (list.length > 1 ? " · 共 " + list.length + " 节" : ""),
      route: "schedule:" + date,
      id: "brief-" + date + "-" + minutes,
      date,
    });
  }
  return out;
}

export function morningBriefPreview(classes, date) {
  const list = (classes || []).filter((c) => c && c.on === date).sort((a, b) => a.at - b.at);
  if (!list.length) return "";
  const first = list[0];
  return (
    md(date) + " " + wd(date) + " · " + list.length + " 节课 · " +
    first.start + " " + first.name + (first.room ? " · " + first.room : "")
  );
}

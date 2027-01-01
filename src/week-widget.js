// 本周课表桌面小组件数据（纯函数，便于单测）：一次推送整周 7 天的课程概览，
// 原生按当前日期选取对应一天并高亮，跨天由现有小组件时间线闹钟唤醒刷新。
import { monday, add, dateKey, md, week } from "./campus.js";
import { restName } from "./api-model.js";

const WD = ["一", "二", "三", "四", "五", "六", "日"];

export function buildWeekWidgetPayload({
  courses = [],
  classes = [],
  calendar = null,
  term = "",
  now = Date.now(),
} = {}) {
  const today = dateKey(new Date(now));
  const start = monday(today);
  let total = 0;
  const days = [];
  for (let i = 0; i < 7; i++) {
    const date = add(start, i);
    const list = (classes || [])
      .filter((c) => c && c.on === date)
      .sort((a, b) => a.at - b.at);
    total += list.length;
    const items = list.slice(0, 4).map((c) => ({
      t: c.start + "-" + c.end,
      n: c.name,
      r: c.room || "",
    }));
    const rest = restName(calendar, date);
    days.push({
      date,
      wd: WD[i],
      label: "周" + WD[i],
      count: list.length,
      rest: !!rest,
      restName: rest || "",
      items,
    });
  }
  const current = (classes || []).find((c) => c.at <= now && now < c.until);
  const next = (classes || []).find((c) => c.at > now);
  let nextText = "接下来没有课";
  if (!(courses || []).length) nextText = "还没有课表，点按导入";
  else if (current)
    nextText = "正在上 " + current.name + " · " + current.end + " 下课";
  else if (next) {
    const when =
      next.on === today ? "今天" : next.on === add(today, 1) ? "明天" : md(next.on);
    nextText =
      "下一节 " + when + " " + next.start + " " + next.name +
      (next.room ? " · " + next.room : "");
  }
  let weekLabel = "本周";
  if (term) {
    try {
      const w = week(today, term);
      if (w >= 1 && w <= 30) weekLabel = "第 " + w + " 周";
    } catch {}
  }
  return JSON.stringify({
    weekStart: start,
    weekLabel,
    total,
    days,
    nextText,
    generatedAt: now,
  });
}

// 考试倒计时小组件数据（纯函数）：过滤已结束考试、按时间排序并限制条数。
import { stamp, md, wd } from "./campus.js";

export function buildExamWidgetPayload(eduExams, nowMs = Date.now(), limit = 12) {
  const exams = (eduExams?.rows || [])
    .filter((e) => e && e.date && e.start && e.end)
    .map((e) => ({
      name: e.name || "考试",
      date: e.date,
      start: e.start,
      end: e.end,
      at: stamp(e.date, e.start),
      endAt: stamp(e.date, e.end),
      dateLabel: md(e.date) + " " + wd(e.date),
      time: e.start + "-" + e.end,
      room: [e.building, e.room].filter(Boolean).join(" "),
      seat: e.seat || "",
    }))
    .filter((e) => Number.isFinite(e.at) && Number.isFinite(e.endAt) && e.endAt > nowMs)
    .sort((a, b) => a.at - b.at)
    .slice(0, limit);
  return JSON.stringify({ hasData: !!eduExams, exams });
}

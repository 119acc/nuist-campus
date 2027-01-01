// 学期报告数据（纯函数）：聚合当前学期课表统计、成绩摘要与考试安排，全部来自本机缓存。
import { buildScheduleStats } from "./schedule-stats.js";
import { buildAcademicSummary } from "./academic-summary.js";
import { analyzeExamSchedule } from "./exam-insights.js";
import { termCodeFor } from "./edu-data.js";

export function termReportTitle(term) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(term || ""));
  if (!m) return "本学期";
  const y = Number(m[1]);
  const month = Number(m[2]);
  if (month >= 8) return y + "-" + (y + 1) + " 秋季学期";
  return y - 1 + "-" + y + " 春季学期";
}

export function buildTermReport({ data = {}, term = "", classes = [], today = "", now = Date.now() } = {}) {
  const stats = buildScheduleStats({ classes, term, today });
  const termCode = termCodeFor(term);
  const allScoreRows = Array.isArray(data.eduScores?.rows) ? data.eduScores.rows : [];
  const scoreRows = termCode
    ? allScoreRows.filter((r) => r && String(r.term || "") === termCode)
    : allScoreRows;
  const academic = scoreRows.length ? buildAcademicSummary(scoreRows) : null;
  const allExamRows = Array.isArray(data.eduExams?.rows) ? data.eduExams.rows : [];
  const examCacheTerm = String(data.eduExams?.term || "");
  const examMismatch = !!(termCode && examCacheTerm && examCacheTerm !== termCode);
  const examRows = examMismatch ? [] : allExamRows;
  const examPlan = analyzeExamSchedule(examRows, today, now);
  return {
    term: String(term || ""),
    termCode,
    termName: termReportTitle(term),
    generatedAt: now,
    stats,
    hasGrades: !!academic,
    gpa: academic?.summary?.gpa ?? null,
    credits: academic?.summary?.credits ?? null,
    gpCredits: academic?.summary?.gpCredits ?? null,
    courseCount: academic?.summary?.count ?? 0,
    failed: academic?.summary?.failed ?? 0,
    best: academic?.best || null,
    worst: academic?.worst || null,
    distribution: academic?.distribution || [],
    scoresAt: Number(data.eduScores?.at) || 0,
    scoresOtherCache: allScoreRows.length > 0 && scoreRows.length === 0,
    scoresCachedTotal: allScoreRows.length,
    hasExams: examRows.length > 0,
    examCount: examPlan.total,
    upcomingExamCount: examPlan.upcomingCount,
    examCacheTerm,
    examCacheAt: Number(data.eduExams?.at) || 0,
    examOtherCache: examMismatch && allExamRows.length > 0,
    doneTasks: (data.tasks || []).filter((t) => t && t.done).length,
  };
}

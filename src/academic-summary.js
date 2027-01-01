// 学期学业摘要（纯函数）：基于教务成绩行计算学期 GPA 变化、学分进度、代表课程与成绩分布。
import { summarizeScores, scoreNumber, isFailedScore, isRiskScore } from "./edu-data.js";

const round = (n, digits = 2) => {
  const p = 10 ** digits;
  return Math.round(n * p) / p;
};

function creditOf(r) {
  const c = parseFloat(r?.credit);
  return Number.isFinite(c) && c > 0 ? c : 0;
}

export function buildAcademicSummary(rows) {
  const list = Array.isArray(rows) ? rows.filter((r) => r && typeof r === "object") : [];
  if (!list.length) return null;
  const summary = summarizeScores(list);
  const gpaTerms = summary.terms.filter((t) => t.gpa !== null && t.gpa > 0);
  const latestTerm = gpaTerms[0] || null;
  const prevTerm = gpaTerms[1] || null;
  const delta =
    latestTerm && prevTerm ? round(latestTerm.gpa - prevTerm.gpa, 2) : null;

  const scored = list
    .map((r) => ({
      name: r.name || "未命名课程",
      score: scoreNumber(r.score),
      gradePoint: parseFloat(r.gradePoint),
      credit: creditOf(r),
      scoreText: r.score || "",
    }))
    .filter(
      (r) =>
        Number.isFinite(r.gradePoint) && r.gradePoint > 0 && r.credit > 0,
    );
  const byGp = [...scored].sort(
    (a, b) =>
      b.gradePoint - a.gradePoint ||
      (Number(b.score) || 0) - (Number(a.score) || 0),
  );
  const best = byGp[0] || null;
  const worst = byGp.length > 1 ? byGp[byGp.length - 1] : null;

  const buckets = [
    { key: "90", label: "90+", count: 0 },
    { key: "80", label: "80-89", count: 0 },
    { key: "70", label: "70-79", count: 0 },
    { key: "60", label: "60-69", count: 0 },
    { key: "fail", label: "<60", count: 0 },
    { key: "other", label: "其他", count: 0 },
  ];
  let passedCredits = 0;
  let failedCredits = 0;
  let riskCount = 0;
  for (const r of list) {
    if (isRiskScore(r)) riskCount++;
    const credit = creditOf(r);
    if (isFailedScore(r)) failedCredits += credit;
    else passedCredits += credit;
    const n = scoreNumber(r.score);
    let bucket;
    if (n === null) bucket = buckets[5];
    else if (n >= 90) bucket = buckets[0];
    else if (n >= 80) bucket = buckets[1];
    else if (n >= 70) bucket = buckets[2];
    else if (n >= 60) bucket = buckets[3];
    else bucket = buckets[4];
    bucket.count++;
  }
  return {
    summary,
    termsCount: summary.terms.length,
    credits: {
      total: summary.credits,
      passed: round(passedCredits),
      failed: round(failedCredits),
      gp: summary.gpCredits,
    },
    latestTerm: latestTerm
      ? {
          term: latestTerm.term,
          gpa: latestTerm.gpa,
          credits: latestTerm.credits,
          count: latestTerm.records.length,
        }
      : null,
    prevTerm: prevTerm
      ? { term: prevTerm.term, gpa: prevTerm.gpa }
      : null,
    delta,
    best,
    worst,
    distribution: buckets.filter((b) => b.count > 0),
    riskCount,
    failedCount: summary.failed,
  };
}

/** GPA 环比变化文案。 */
export function gpaDeltaText(delta) {
  if (delta === null || delta === undefined || !Number.isFinite(Number(delta)))
    return "暂无上学期可比数据";
  const n = Number(delta);
  if (Math.abs(n) < 0.005) return "与上学期持平";
  return (n > 0 ? "较上学期 +" : "较上学期 ") + n.toFixed(2);
}

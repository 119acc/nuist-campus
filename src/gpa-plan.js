// 绩点规划与成绩摘要数据（纯函数，便于单测；不涉及任何网络请求）。
import { isFailedScore } from "./edu-data.js";

function round(n, digits = 2) {
  const p = 10 ** digits;
  return Math.round(n * p) / p;
}

function num(value) {
  if (value === null || value === undefined || value === "") return NaN;
  return Number(value);
}

/**
 * 目标绩点规划：当前累计绩点与已修学分 + 计划学分，反推本学期需要达到的平均绩点。
 * 说明：加权绩点只统计有绩点的课程，earnedCredits 应传带绩点的学分（summary.gpCredits）。
 */
export function planTargetGpa({
  currentGpa,
  earnedCredits,
  targetGpa,
  plannedCredits,
  maxGpa = 5,
}) {
  const cur = num(currentGpa);
  const earned = num(earnedCredits);
  const target = num(targetGpa);
  const planned = num(plannedCredits);
  if (!Number.isFinite(cur) || cur < 0 || !Number.isFinite(earned) || earned < 0) {
    return { ok: false, reason: "invalid", message: "暂无绩点数据（需要至少一门有绩点的课程）" };
  }
  if (!Number.isFinite(target) || target <= 0 || target > maxGpa) {
    return { ok: false, reason: "invalid", message: `目标绩点需在 0–${maxGpa} 之间` };
  }
  if (!Number.isFinite(planned) || planned <= 0) {
    return { ok: false, reason: "invalid", message: "请输入大于 0 的计划学分" };
  }
  const need = (target * (earned + planned) - cur * earned) / planned;
  const rounded = round(need, 2);
  if (need > maxGpa + 1e-9) {
    return {
      ok: false,
      reason: "impossible",
      need: round(need, 3),
      message: `即使本学期全部拿到 ${maxGpa} 绩点，也达不到目标 ${target}`,
    };
  }
  if (need <= 0) {
    return {
      ok: true,
      required: 0,
      need: round(need, 3),
      message: `保持当前成绩即可达到目标 ${target}（本学期无最低绩点要求）`,
    };
  }
  return {
    ok: true,
    required: Math.min(maxGpa, rounded),
    need: round(need, 3),
    message: `本学期平均绩点需达到 ${rounded} 以上`,
  };
}

export function shortTermLabel(term) {
  const m = /^(\d{4})-(\d{4})-([12])/.exec(String(term || ""));
  return m ? m[1].slice(2) + (m[3] === "1" ? "秋" : "春") : "其他";
}

/**
 * 重修绩点模拟：把某门课程按预期绩点重新计入加权绩点。
 * - 原课程未计入 GPA（绩点 0 / 空）：新增该课程学分与新绩点；
 * - 原课程已计入 GPA：替换该课程绩点贡献，学分数不变。
 */
export function simulateRetake({ summary, record, newGradePoint, maxGpa = 5 } = {}) {
  const s = summary || {};
  const cur = num(s.gpa);
  const earned = num(s.gpCredits);
  const credit = num(record?.credit);
  const newGp = num(newGradePoint);
  if (!Number.isFinite(cur) || !Number.isFinite(earned) || earned < 0) {
    return { ok: false, message: "暂无绩点数据，无法模拟重修影响" };
  }
  if (!record) return { ok: false, message: "请选择一门课程" };
  if (!Number.isFinite(credit) || credit <= 0) {
    return { ok: false, message: "该课程缺少有效学分" };
  }
  if (!Number.isFinite(newGp) || newGp < 0 || newGp > maxGpa) {
    return { ok: false, message: `请输入 0–${maxGpa} 的预期绩点` };
  }
  const oldGp = num(record.gradePoint);
  const countedBefore = Number.isFinite(oldGp) && oldGp > 0;
  const oldCredits = countedBefore ? credit : 0;
  const oldWeighted = countedBefore ? oldGp * credit : 0;
  const newCredits = earned - oldCredits + credit;
  const newWeighted = cur * earned - oldWeighted + newGp * credit;
  const newGpa = newCredits > 0 ? round(newWeighted / newCredits, 3) : cur;
  const delta = round(newGpa - cur, 3);
  return {
    ok: true,
    oldGpa: cur,
    newGpa,
    delta,
    newCredits: round(newCredits, 2),
    message: `重修后加权绩点约 ${newGpa}（${delta >= 0 ? "+" : ""}${delta}）`,
  };
}

/** 生成成绩摘要卡所需数据：课程明细默认不包含，开启后也最多展示 maxRows 门。 */
export function buildScoreCardData(
  summary,
  rows = [],
  { includeDetails = false, maxRows = 24 } = {},
) {
  const s = summary || {};
  const list = Array.isArray(rows) ? rows : [];
  const details = includeDetails
    ? list.slice(0, Math.max(0, maxRows)).map((r) => ({
        name: String(r?.name || "课程").slice(0, 28),
        term: shortTermLabel(r?.term),
        score: String(r?.score || "—"),
        credit: String(r?.credit || ""),
        gradePoint: String(r?.gradePoint || ""),
        failed: isFailedScore(r),
      }))
    : [];
  return {
    gpa: s.gpa ?? null,
    credits: s.credits ?? 0,
    count: s.count ?? list.length,
    failed: s.failed ?? 0,
    passed: s.passed ?? Math.max(0, (s.count ?? list.length) - (s.failed ?? 0)),
    includeDetails: !!includeDetails,
    details,
    truncated: includeDetails && list.length > maxRows,
  };
}

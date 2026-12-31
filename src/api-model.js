import { dateKey, day, add, diff, week, md } from "./campus.js";
function matches(text, pattern) {
  const results = [];
  let m;
  while ((m = pattern.exec(text))) results.push(m);
  return results;
}
export function parseCalendar(text) {
  const academic = /(\d{4})\s*[-–]\s*(\d{4})学年\s*第一学期/.exec(text);
  if (
    !academic ||
    +academic[2] !== +academic[1] + 1 ||
    !text.includes("第二学期")
  )
    throw Error("校历格式变化，请核对学校原文");
  const rows = [
    ...matches(text, /(\d{1,2})月\s+1st\s+(?:\d+月)?(\d{1,2})(?=\s)/g),
  ];
  if (rows.length !== 2) throw Error("校历不完整");
  const terms = rows.map((r, i) => {
    const d = new Date(+academic[i + 1], +r[1] - 1, +r[2], 12);
    if (
      d.getMonth() + 1 !== +r[1] ||
      d.getDate() !== +r[2] ||
      day(dateKey(d)) !== 1
    )
      throw Error("第一周日期异常");
    return dateKey(d);
  });
  const counts = text
    .split("第一学期")
    .pop()
    .split("第二学期")
    .map((t) =>
      [...matches(t, /\d+月\s+(\d+)(?:st|nd|rd|th)\s+/g)].map((m) =>
        Number(m[1]),
      ),
    );
  if (
    counts.some(
      (a) => a.length < 12 || a.length > 30 || !a.every((w, i) => w === i + 1),
    )
  )
    throw Error("周次不连续");
  const rest = parseRestBlock(text);
  return { terms, counts: counts.map((a) => a.length), rest, synced: Date.now() };
}

/** 原生/网页读取器会在校历正文后附加 #REST_DAYS 段，每行：YYYY-MM-DD|节日名或寒假/暑假。 */
function parseRestBlock(text) {
  const at = text.indexOf("#REST_DAYS");
  if (at < 0) return null;
  const rest = {};
  for (const line of text.slice(at).split(/\r?\n/).slice(1)) {
    const m = /^(\d{4}-\d{2}-\d{2})\|([^|\r\n]{1,20})$/.exec(line.trim());
    if (!m) continue;
    const name = m[2].trim();
    if (name) rest[m[1]] = name;
  }
  return rest;
}

/** 某个日期是否在学校校历标注的休课日（法定节假日或寒暑假）。 */
export function restName(cal, date) {
  const rest = cal?.rest;
  if (!rest || typeof rest !== "object" || Array.isArray(rest)) return "";
  return typeof rest[date] === "string" ? rest[date] : "";
}
export function isRestDay(cal, date) {
  return !!restName(cal, date);
}
export function skipRestDays(events, cal) {
  return (events || []).filter((c) => !isRestDay(cal, c?.on));
}

/**
 * 把逐日休课标记压缩成连续区间：
 * [{ name, start, end, days }]，用于校历详情和下一次休课提示。
 */
export function restRanges(cal) {
  const rest = cal?.rest;
  if (!rest || typeof rest !== "object" || Array.isArray(rest)) return [];
  const dates = Object.keys(rest)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const out = [];
  for (const date of dates) {
    const name = String(rest[date] || "休").trim().slice(0, 12) || "休";
    const last = out[out.length - 1];
    if (last && last.name === name && add(last.end, 1) === date) {
      last.end = date;
      last.days += 1;
    } else {
      out.push({ name, start: date, end: date, days: 1 });
    }
  }
  return out;
}

/** 首页校历卡片上的休课提示：今天休课优先，其次展示下一次休课。 */
export function restHint(cal, today) {
  const name = restName(cal, today);
  if (name) return { kind: "today", text: `今天休课 · ${name}` };
  const next = restRanges(cal).find((r) => r.start > today);
  if (next) return { kind: "next", text: `下次休课 · ${next.name} ${md(next.start)}` };
  return null;
}
export function activeTerm(s, cal) {
  if (!cal?.terms) return null;
  let i = cal.terms[1] <= s ? 1 : 0;
  return s >= cal.terms[i]
    ? { start: cal.terms[i], weeks: cal.counts[i] }
    : null;
}

export function calendarEnd(start, weeks) {
  return add(start, weeks * 7 - 1);
}

/**
 * 校历缓存是否需要刷新：
 * - 缺少学期/周数/休课信息，或距上次同步超过 7 天；
 * - 学年结束两周后仍停留在旧学年校历（新学年校历可能已发布），且同步已超过 1 天。
 */
export function calendarStale(cal, today, now = Date.now()) {
  if (!cal?.terms?.length || !cal?.counts?.length || !cal?.rest) return true;
  const age = now - (cal.synced || 0);
  if (age >= 7 * 86400000) return true;
  const last = cal.terms.length - 1;
  const lastEnd = calendarEnd(cal.terms[last], cal.counts[last] || 20);
  if (today && diff(today, lastEnd) > 14 && age > 86400000) return true;
  return false;
}

/**
 * 扫描校历 + 当前日期，提炼首页卡片的重点信息。
 * status: in（教学中）/ break（假期中，等下一学期）/ before（开学前）/ ended（学年结束）。
 */
export function calendarInsight(cal, today) {
  if (!cal?.terms?.length || !cal?.counts?.length) return null;
  const y = Number(String(cal.terms[0]).slice(0, 4));
  const schoolYear = Number.isFinite(y) ? `${y}-${y + 1}学年` : "";
  const termName = (i) => (i === 0 ? "秋季学期" : "春季学期");
  const synced = cal.synced || 0;
  const current = activeTerm(today, cal);
  if (current) {
    const idx = cal.terms[1] === current.start ? 1 : 0;
    const w = week(today, current.start);
    const weeks = current.weeks;
    const end = calendarEnd(current.start, weeks);
    if (w >= 1 && w <= weeks) {
      const dayIn = diff(today, current.start) + 1;
      return {
        status: "in",
        week: w,
        weeks,
        start: current.start,
        end,
        termIndex: idx,
        termName: termName(idx),
        schoolYear,
        remainingWeeks: weeks - w,
        progress: Math.max(3, Math.min(100, Math.round((dayIn / (weeks * 7)) * 100))),
        synced,
      };
    }
    const nextIdx = idx + 1;
    if (nextIdx < cal.terms.length && cal.terms[nextIdx] > today) {
      const nextStart = cal.terms[nextIdx];
      return {
        status: "break",
        termIndex: nextIdx,
        termName: termName(nextIdx),
        schoolYear,
        nextStart,
        daysToNext: diff(nextStart, today),
        lastEnd: end,
        progress: 100,
        synced,
      };
    }
    return {
      status: "ended",
      termIndex: idx,
      termName: termName(idx),
      schoolYear,
      lastEnd: end,
      progress: 100,
      synced,
    };
  }
  const first = cal.terms[0];
  if (today < first) {
    return {
      status: "before",
      termIndex: 0,
      termName: termName(0),
      schoolYear,
      nextStart: first,
      daysToNext: diff(first, today),
      progress: 0,
      synced,
    };
  }
  return null;
}

/** 把校历解读转换成首页卡片/详情页共用的标题、说明与进度。 */
export function calendarHeadline(insight) {
  if (!insight) return null;
  const year = insight.schoolYear ? insight.schoolYear + " · " : "";
  switch (insight.status) {
    case "in":
      return {
        title: `第 ${insight.week} 周`,
        subtitle: `距本学期结束还有 ${insight.remainingWeeks} 周`,
        meta: `${md(insight.start)} – ${md(insight.end)} · 共 ${insight.weeks} 周`,
        progress: insight.progress,
      };
    case "break":
      return {
        title: "假期中",
        subtitle: `距${insight.termName}开学还有 ${insight.daysToNext} 天`,
        meta: `${year}下一学期 ${md(insight.nextStart)} 开学`,
        progress: 100,
      };
    case "before":
      return {
        title: "假期中",
        subtitle: `距${insight.termName}开学还有 ${insight.daysToNext} 天`,
        meta: `${year}${md(insight.nextStart)} 开学`,
        progress: 0,
      };
    case "ended":
      return {
        title: "教学周已结束",
        subtitle: `上一学期至 ${md(insight.lastEnd)} 结束`,
        meta: `${year}${insight.termName}已结束`,
        progress: 100,
      };
    default:
      return null;
  }
}

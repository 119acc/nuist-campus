export const campus = {
  name: "南京信息工程大学",
  id: "nuist",
  weekCount: 20,
  calendar:
    "https://i.nuist.edu.cn/qljfwapp/sys/lwSchoolCalendar/schoolYearCalendar.do",
  portal: "https://jwxt.nuist.edu.cn/",
  map: "https://map.nuist.edu.cn/",
  bulletin: "https://bulletin.nuist.edu.cn/",
};
export const pad = (n) => String(n).padStart(2, "0");
export const dateKey = (d) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
export const local = (s) => new Date(s + "T12:00:00");
export const add = (s, i) => {
  let d = local(s);
  d.setDate(d.getDate() + i);
  return dateKey(d);
};
export const day = (s) => local(s).getDay() || 7;
export const monday = (s) => add(s, 1 - day(s));
export const diff = (s, start) =>
  Math.round((local(s) - local(start)) / 86400000);
export const week = (s, start) => Math.floor(diff(s, start) / 7) + 1;
export const md = (s) => +s.slice(5, 7) + "月" + +s.slice(8) + "日";
export const wd = (s) => "周" + " 一二三四五六日"[day(s)];
export const time = (d) => pad(d.getHours()) + ":" + pad(d.getMinutes());
export const stamp = (s, t) => new Date(s + "T" + t + ":00").getTime();
/** 没有校历数据时的兜底学期基准：秋季 8-31，春季 2-22（仅用于离线/首次启动的临时推算）。 */
export const termFor = (s) => {
  const y = Number(String(s || "").slice(0, 4)) || new Date().getFullYear();
  const m = Number(String(s || "").slice(5, 7)) || 1;
  if (m >= 8) return y + "-08-31";
  if (m >= 2) return y + "-02-22";
  return y - 1 + "-08-31";
};
export function id() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(bytes, (v, i) =>
    ([4, 6, 8, 10].includes(i) ? "-" : "") + v.toString(16).padStart(2, "0")
  ).join("");
}
export function collect(items, fn) {
  const out = [];
  items.forEach((value, index) => out.push(...fn(value, index)));
  return out;
}
export function weeks(input) {
  let raw = String(input)
    .replace(/[第周()（）\s]/g, "")
    .replace(/[，、]/g, ",")
    .replace(/[~至–—]/g, "-");
  let parity = raw.includes("单") ? 1 : raw.includes("双") ? 0 : -1;
  let set = new Set();
  for (let span of raw.replace(/[单双]/g, "").split(",")) {
    let m = /^(\d+)(?:-(\d+))?$/.exec(span);
    if (!m || +m[1] < 1 || +(m[2] || m[1]) > 30 || +(m[2] || m[1]) < +m[1])
      throw Error("周次请填 1–30 以内的范围，如 1-16单 或 1,3,5");
    for (let n = +m[1]; n <= +(m[2] || m[1]); n++)
      if (parity < 0 || n % 2 === parity) set.add(n);
  }
  if (!set.size) throw Error("周次没有匹配到任何一周");
  return [...set].sort((a, b) => a - b);
}
export function datesFor(c) {
  return c.date
    ? [c.date]
    : weeks(c.weeks).map((n) => add(c.term, (n - 1) * 7 + c.day - 1));
}
export function schedule(list) {
  return collect(list, (c) =>
      datesFor(c)
        .filter((date) => !c.skip?.includes(date))
        .map((date) => ({
          ...c,
          on: date,
          at: stamp(date, c.start),
          until: stamp(date, c.end),
        })),
    )
    .sort((a, b) => a.at - b.at);
}
export function adjust(list, c, to) {
  let reduced = list.map((x) =>
    x.id === c.id ? { ...x, skip: [...(x.skip || []), c.on] } : x,
  );
  if (to)
    reduced.push({
      id: id(),
      date: to.date,
      name: c.name,
      room: to.room,
      teacher: c.teacher,
      start: to.start,
      end: to.end,
      term: c.term,
      color: c.color,
    });
  return reduced;
}
export const courseNameKey = (c) => String(c?.name || "").trim();
export const courseGroupKey = (c) =>
  String(c?.term || "") + "|" + courseNameKey(c);

/** 仅保留常规排课记录（排除单次补课/调课记录），用于整门课删除等批量操作。 */
export const recurringRecords = (records) =>
  (records || []).filter((c) => c && !c.date);

/** 按白名单取出课程的可持久化字段，避免把事件运行时字段（on/at/pos/lane 等）写进课表。 */
export function pickCourseFields(c) {
  const out = {};
  if (!c || typeof c !== "object") return out;
  if (typeof c.id === "string" && c.id) out.id = c.id;
  for (const k of ["name", "weeks", "date", "room", "teacher", "term"]) {
    if (typeof c[k] === "string" && c[k]) out[k] = c[k];
  }
  if (Number.isInteger(c.day)) out.day = c.day;
  if (typeof c.start === "string" && c.start) out.start = c.start;
  if (typeof c.end === "string" && c.end) out.end = c.end;
  if (Number.isInteger(c.color)) out.color = c.color;
  if (Array.isArray(c.skip) && c.skip.length)
    out.skip = c.skip.filter((d) => typeof d === "string");
  return out;
}

const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 校验并归一化单条课程；结构不合法时返回 null（备份恢复、旧数据加载时使用）。 */
export function sanitizeCourse(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = String(raw.name ?? "").trim().slice(0, 120);
  if (!name) return null;
  const start = String(raw.start ?? "").trim();
  const end = String(raw.end ?? "").trim();
  if (!CLOCK_RE.test(start) || !CLOCK_RE.test(end) || start >= end) return null;
  const idValue =
    typeof raw.id === "string" && raw.id ? raw.id : typeof raw.id === "number" ? String(raw.id) : id();
  const date = DATE_ONLY_RE.test(String(raw.date ?? "")) ? String(raw.date) : "";
  let out;
  if (date) {
    out = { id: idValue, name, date, start, end };
    if (DATE_ONLY_RE.test(String(raw.term ?? ""))) out.term = String(raw.term);
  } else {
    const term = DATE_ONLY_RE.test(String(raw.term ?? "")) ? String(raw.term) : "";
    const dayNum = Number(raw.day);
    const weeksExpr = String(raw.weeks ?? "").trim();
    if (!term || !Number.isInteger(dayNum) || dayNum < 1 || dayNum > 7) return null;
    try {
      weeks(weeksExpr);
    } catch {
      return null;
    }
    out = { id: idValue, name, term, day: dayNum, weeks: weeksExpr, start, end };
  }
  if (typeof raw.room === "string" && raw.room.trim()) out.room = raw.room.trim().slice(0, 120);
  if (typeof raw.teacher === "string" && raw.teacher.trim())
    out.teacher = raw.teacher.trim().slice(0, 80);
  if (Number.isInteger(raw.color) && raw.color >= 0 && raw.color < 12) out.color = raw.color;
  if (Array.isArray(raw.skip)) {
    const skip = [...new Set(raw.skip.filter((d) => typeof d === "string" && DATE_ONLY_RE.test(d)))].slice(0, 80);
    if (skip.length) out.skip = skip;
  }
  return out;
}
/** 整门课分组：同名同期课程归为一门，旧学期单独归档。 */
export function groupCourses(courses) {
  const map = new Map();
  for (const c of courses || []) {
    const key = courseGroupKey(c);
    if (!map.has(key)) {
      map.set(key, {
        key,
        name: courseNameKey(c) || "未命名课程",
        term: String(c.term || ""),
        color: Number.isInteger(c.color) ? c.color : undefined,
        records: [],
      });
    }
    const g = map.get(key);
    g.records.push(c);
    if (g.color === undefined && Number.isInteger(c.color)) g.color = c.color;
  }
  return [...map.values()];
}
export function uniqueCourseCount(courses) {
  return new Set((courses || []).map(courseGroupKey)).size;
}

/** 课表记录中出现过的历史学期起始日（升序、去重，仅常规排课记录）。 */
export function courseTerms(courses) {
  const set = new Set();
  for (const c of courses || []) {
    if (!c || c.date) continue;
    const term = String(c.term || "");
    if (DATE_ONLY_RE.test(term)) set.add(term);
  }
  return [...set].sort();
}

/** 某学期在课表记录中出现的最大周次（历史学期周次网格与周数显示用）。 */
export function termWeeks(courses, term) {
  let max = 0;
  for (const c of courses || []) {
    if (!c || c.date || String(c.term || "") !== String(term)) continue;
    try {
      for (const n of weeks(c.weeks)) if (n > max) max = n;
    } catch {}
  }
  return max || 20;
}

/** 根据选中日期推断学期：优先校历学期（含准确周数），其次历史课程记录中的学期。 */
export function termContextFor(date, calendar, courses) {
  const calTerms = Array.isArray(calendar?.terms) ? calendar.terms : [];
  const all = [...new Set([...calTerms, ...courseTerms(courses)])].sort();
  let pick = null;
  for (const start of all) if (start <= date) pick = start;
  if (!pick) return null;
  const idx = calTerms.indexOf(pick);
  if (idx >= 0)
    return {
      start: pick,
      weeks: calendar.counts?.[idx] || termWeeks(courses, pick),
      fromCalendar: true,
    };
  return { start: pick, weeks: termWeeks(courses, pick), fromCalendar: false };
}
function occKey(c, on) {
  return [String(c.name || "").trim(), on || c.date || c.on, c.start, c.end].join("|");
}

function seriesKey(c) {
  const name = String(c.name || "").trim();
  return c.date
    ? ["date", name, c.date, c.start, c.end].join("|")
    : ["term", name, String(c.term || ""), Number(c.day) || 0, c.start, c.end].join("|");
}

/** 把周次数字数组压缩为 1-8 / 1-16单 / 1,3,5 形式，压缩结果仍由 weeks() 精确还原。 */
export function formatWeeks(input) {
  const set = [...new Set((input || []).map(Number))]
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 30)
    .sort((a, b) => a - b);
  if (!set.length) return "1-16";
  const min = set[0], max = set[set.length - 1];
  const odd = set.every((n) => n % 2 === 1);
  const even = set.every((n) => n % 2 === 0);
  if (odd && set.length === (max - min) / 2 + 1) return min === max ? String(min) : `${min}-${max}单`;
  if (even && set.length === (max - min) / 2 + 1) return `${min}-${max}双`;
  const parts = [];
  for (let i = 0; i < set.length; ) {
    let end = i;
    while (end + 1 < set.length && set[end + 1] - set[end] === 1) end++;
    parts.push(end === i ? String(set[i]) : `${set[i]}-${set[end]}`);
    i = end + 1;
  }
  return parts.join(",");
}

/**
 * 智能合并课表：
 * - 用「课程名 + 日期 + 起止时间」判定同一课次，教室变化不会再生成重叠的重复课；
 * - 同一排课系列（同学期/星期/起止时间）自动同步教务新教室、教师，并合并周次；
 * - 返回 merged（合并后完整记录）、added（纯新增记录）、updated（被更新的旧记录）以及统计数。
 */
export function planImportMerge(oldList, incomingList) {
  const old = (oldList || []).map((c) => ({ ...c }));
  const incoming = (incomingList || []).filter((c) => c && c.name);
  const bySeries = new Map();
  old.forEach((c) => {
    const key = seriesKey(c);
    if (!bySeries.has(key)) bySeries.set(key, []);
    bySeries.get(key).push(c);
  });
  const updatedSeries = new Set();
  const updatedRecords = [];
  for (const c of incoming) {
    const matches = bySeries.get(seriesKey(c)) || [];
    for (const target of matches) {
      const next = { ...target };
      if (c.room) next.room = c.room;
      if (c.teacher) next.teacher = c.teacher;
      if (!c.date && c.weeks) {
        next.weeks = formatWeeks([...weeks(target.weeks || "1-16"), ...weeks(c.weeks)]);
      }
      const changed =
        next.room !== target.room ||
        next.teacher !== target.teacher ||
        next.weeks !== target.weeks;
      if (changed && !updatedRecords.includes(target)) {
        updatedRecords.push(next);
        Object.assign(target, next);
      }
      if (changed) updatedSeries.add(seriesKey(c));
    }
  }

  const seen = new Set(schedule(old).map((e) => occKey(e, e.on)));
  const added = [];
  let unchanged = 0;
  for (const c of incoming) {
    const dates = datesFor(c).filter((d) => !(c.skip || []).includes(d));
    let fresh = 0;
    const skip = [];
    for (const on of dates) {
      const k = occKey(c, on);
      if (seen.has(k)) skip.push(on);
      else {
        seen.add(k);
        fresh++;
      }
    }
    if (fresh > 0) added.push({ ...c, skip });
    else if (!updatedSeries.has(seriesKey(c))) unchanged++;
  }
  const updatedSet = new Set(updatedRecords.map((r) => r.id));
  const mergedOld = old.map((c) =>
    updatedSet.has(c.id)
      ? updatedRecords.find((r) => r.id === c.id) || c
      : c,
  );
  const merged = [...mergedOld, ...added];
  return {
    merged,
    added,
    updated: updatedRecords,
    addedCount: added.length,
    updatedCount: updatedSeries.size,
    unchanged: Math.max(0, unchanged),
  };
}

export function mergeCourses(old, incoming) {
  return planImportMerge(old, incoming).added;
}
export function until(ms) {
  let mins = Math.max(0, Math.ceil(ms / 60000));
  return mins < 60
    ? mins + " 分钟"
    : Math.floor(mins / 60) +
        " 小时" +
        (mins % 60 ? " " + (mins % 60) + " 分" : "");
}
export const initial = () => ({
  courses: [],
  parcels: [],
  tasks: [],
  noticeReminders: [],
  history: [],
  uses: {},
  theme: "auto",
  lead: 0,
  term: "",
  scheduleView: "week",
  lastImport: null,
  savedNotices: [],
  readNotices: [],
  watchKeywords: [],
  noticeCache: {},
  ackAlarmsAt: 0,
  onboarded: false,
  watchCheck: false,
  eduScores: null,
  eduExams: null,
  favoriteBuildings: [],
  favoritePlaces: [],
  autoUpdateCheck: true,
  morningBrief: 0,
  courseReminders: {},
  examLead: 45,
  calendarReminders: false,
  homeLayout: {
    courses: true,
    tasks: true,
    parcels: true,
    week: true,
    calendar: true,
    countdown: true,
    moreOpen: false,
    order: ["courses", "tasks", "parcels"],
    moreOrder: ["week", "calendar", "countdown"],
  },
});

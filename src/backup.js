// 本地备份与课表导出：生成/校验 JSON 备份，导出标准 ICS 日历。
import { sanitizeCourse, schedule, uniqueCourseCount, add } from "./campus.js";
import { restRanges } from "./api-model.js";
import { APP_VERSION } from "./version.js";
import { normalizeMorningBrief } from "./morning-brief.js";
import { normalizeCourseReminders, normalizeExamLead } from "./reminder-prefs.js";
import { normalizeHomeLayout } from "./home-layout.js";

export const BACKUP_APP = "nuist-campus";
export const BACKUP_FORMAT = 1;

function dateStamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return (
    d.getFullYear() +
    p(d.getMonth() + 1) +
    p(d.getDate()) +
    "-" +
    p(d.getHours()) +
    p(d.getMinutes())
  );
}

/** 导出用快照：只保留用户数据与偏好，不含通知缓存和临时状态。 */
export function makeBackup(data, now = new Date()) {
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    version: APP_VERSION,
    exportedAt: now.toISOString(),
    data: {
      courses: data.courses || [],
      parcels: data.parcels || [],
      tasks: data.tasks || [],
      noticeReminders: data.noticeReminders || [],
      savedNotices: data.savedNotices || [],
      readNotices: data.readNotices || [],
      watchKeywords: data.watchKeywords || [],
      scheduleView: data.scheduleView === "day" ? "day" : "week",
      lastImport: data.lastImport || null,
      history: data.history || [],
      uses: data.uses || {},
      theme: data.theme || "auto",
      lead: Number(data.lead) || 0,
      term: data.term || "",
      ackAlarmsAt: Number(data.ackAlarmsAt) || 0,
      onboarded: !!data.onboarded,
      watchCheck: !!data.watchCheck,
      calendar: data.calendar || null,
      favoriteBuildings: data.favoriteBuildings || [],
      favoritePlaces: data.favoritePlaces || [],
      autoUpdateCheck: data.autoUpdateCheck !== false,
      morningBrief: normalizeMorningBrief(data.morningBrief),
      courseReminders: normalizeCourseReminders(data.courseReminders),
      examLead: normalizeExamLead(data.examLead),
      calendarReminders: data.calendarReminders === true,
      homeLayout: normalizeHomeLayout(data.homeLayout),
    },
  };
}

/** 校验并归一化备份文件；格式不对直接抛错，不污染当前数据。 */
function safeHttpUrl(value) {
  try {
    const u = new URL(String(value || ""));
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
  } catch {
    return "";
  }
}

export function parseBackup(text) {
  let obj;
  try {
    obj = JSON.parse(String(text || ""));
  } catch {
    throw Error("备份文件不是有效的 JSON");
  }
  if (!obj || typeof obj !== "object") throw Error("备份文件内容为空");
  if (obj.app !== BACKUP_APP || obj.format !== BACKUP_FORMAT)
    throw Error("这不是信大校园的备份文件");
  const src = obj.data;
  if (!src || typeof src !== "object" || !Array.isArray(src.courses))
    throw Error("备份文件缺少课表数据");
  if (src.courses.length > 3000) throw Error("备份中的课程数量异常");
  // 逐条校验并归一化：缺周次/星期/时间或时间倒挂的坏记录直接丢弃，避免恢复后启动即崩溃。
  const courses = src.courses.map(sanitizeCourse).filter(Boolean);
  const parcels = Array.isArray(src.parcels)
    ? src.parcels.filter((p) => p && typeof p === "object").slice(0, 1000)
    : [];
  const tasks = Array.isArray(src.tasks)
    ? src.tasks.filter((t) => t && typeof t === "object").slice(0, 500)
    : [];
  const noticeReminders = Array.isArray(src.noticeReminders)
    ? src.noticeReminders
        .filter(
          (r) =>
            r &&
            typeof r === "object" &&
            typeof r.title === "string" &&
            !!safeHttpUrl(r.url) &&
            Number.isFinite(Number(r.at)),
        )
        .slice(0, 200)
        .map((r) => ({
          id: typeof r.id === "string" ? r.id : String(r.id || r.url),
          title: r.title,
          url: safeHttpUrl(r.url),
          sourceDate: typeof r.sourceDate === "string" ? r.sourceDate : "",
          at: Number(r.at),
          createdAt: Number(r.createdAt) || 0,
        }))
    : [];
  const theme = ["auto", "light", "dark"].includes(src.theme)
    ? src.theme
    : "auto";
  const lead = [0, 5, 10, 15, 30].includes(Number(src.lead))
    ? Number(src.lead)
    : 0;
  const savedNotices = Array.isArray(src.savedNotices)
    ? src.savedNotices
        .filter((n) => n && typeof n.title === "string" && !!safeHttpUrl(n.url))
        .slice(0, 200)
        .map((n) => ({
          id: String(n.id || safeHttpUrl(n.url)),
          title: n.title.slice(0, 200),
          url: safeHttpUrl(n.url),
          date: typeof n.date === "string" ? n.date.slice(0, 20) : "",
          org: typeof n.org === "string" ? n.org.slice(0, 80) : "",
          category: typeof n.category === "string" ? n.category.slice(0, 30) : "",
          tag: typeof n.tag === "string" ? n.tag.slice(0, 12) : "",
          savedAt: Number(n.savedAt) || 0,
        }))
    : [];
  const readNotices = Array.isArray(src.readNotices)
    ? [
        ...new Set(
          src.readNotices
            .filter((x) => typeof x === "string" && x.length < 600)
            .slice(0, 1000),
        ),
      ]
    : [];
  const watchKeywords = Array.isArray(src.watchKeywords)
    ? [
        ...new Set(
          src.watchKeywords
            .filter((x) => typeof x === "string")
            .map((x) => x.trim().slice(0, 12))
            .filter(Boolean),
        ),
      ].slice(0, 8)
    : [];
  const favoriteList = (value) =>
    Array.isArray(value)
      ? [
          ...new Set(
            value.filter((x) => typeof x === "string" && x && x.length <= 80),
          ),
        ].slice(0, 20)
      : [];
  const lastImport =
    src.lastImport && typeof src.lastImport === "object"
      ? {
          source: String(src.lastImport.source || "导入").slice(0, 20),
          at: Number(src.lastImport.at) || 0,
          records: Number(src.lastImport.records) || 0,
          courses: Number(src.lastImport.courses) || 0,
          termStart: String(src.lastImport.termStart || "").slice(0, 10),
          mode: src.lastImport.mode === "replace" ? "replace" : "merge",
        }
      : null;
  const restored = {
    courses,
    parcels,
    tasks,
    noticeReminders,
    savedNotices,
    readNotices,
    watchKeywords,
    scheduleView: src.scheduleView === "day" ? "day" : "week",
    lastImport,
    history: Array.isArray(src.history) ? src.history.slice(0, 80) : [],
    uses: src.uses && typeof src.uses === "object" ? src.uses : {},
    theme,
    lead,
    term: typeof src.term === "string" ? src.term : "",
    ackAlarmsAt: Number(src.ackAlarmsAt) || 0,
    onboarded: !!src.onboarded,
    watchCheck: !!src.watchCheck,
    eduScores: null,
    eduExams: null,
    noticeCache: {},
    favoriteBuildings: favoriteList(src.favoriteBuildings),
    favoritePlaces: favoriteList(src.favoritePlaces),
    autoUpdateCheck: src.autoUpdateCheck !== false,
    morningBrief: normalizeMorningBrief(src.morningBrief),
    courseReminders: normalizeCourseReminders(src.courseReminders),
    examLead: normalizeExamLead(src.examLead),
    calendarReminders: src.calendarReminders === true,
    homeLayout: normalizeHomeLayout(src.homeLayout),
  };
  if (src.calendar && typeof src.calendar === "object")
    restored.calendar = src.calendar;
  return restored;
}

export function backupSummary(restored) {
  return {
    courses: uniqueCourseCount(restored.courses || []),
    records: (restored.courses || []).length,
    parcels: (restored.parcels || []).length,
    tasks:
      (restored.tasks || []).length + (restored.noticeReminders || []).length,
  };
}

function icsEscape(value) {
  return String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function icsTime(date, time) {
  return date.replace(/-/g, "") + "T" + String(time || "00:00").replace(":", "") + "00";
}

/** 把当前所有课次导出为 ICS（本地时间，无时区偏移；每节课一个 VEVENT）。 */
export function buildIcs(courses, now = new Date()) {
  const events = schedule(courses || []);
  if (!events.length) throw Error("当前没有可导出的课程");
  if (events.length > 2000) throw Error("课次过多，无法一次性导出日历");
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NUIST Campus//Timetable//ZH",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:" + icsEscape("信大校园课表"),
  ];
  for (const c of events) {
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + icsEscape(String(c.id || "course") + "-" + c.on) + "@nuistcampus",
      "DTSTAMP:" + stamp,
      "DTSTART:" + icsTime(c.on, c.start),
      "DTEND:" + icsTime(c.on, c.end),
      "SUMMARY:" + icsEscape(c.name),
    );
    if (c.room) lines.push("LOCATION:" + icsEscape(c.room));
    if (c.teacher) lines.push("DESCRIPTION:" + icsEscape("教师：" + c.teacher));
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

/** 把考试安排导出为 ICS（每场考试一个 VEVENT，含考场、座位与批次）。 */
export function buildExamsIcs(rows, now = new Date()) {
  const list = (rows || [])
    .filter((e) => e && e.date && e.start && e.end)
    .slice()
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  if (!list.length) throw Error("当前没有可导出的考试");
  if (list.length > 500) throw Error("考试过多，无法一次性导出");
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NUIST Campus//Exams//ZH",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:" + icsEscape("信大校园考试"),
  ];
  for (const e of list) {
    const title = (e.name || "考试") + " 考试";
    const place = [e.campus, e.building, e.room].filter(Boolean).join(" ");
    const desc = [
      e.code ? "课程代码：" + e.code : "",
      e.seat ? "座位：" + e.seat : "",
      e.batch ? "批次：" + e.batch : "",
    ]
      .filter(Boolean)
      .join("；");
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + icsEscape(String(e.id || e.code || e.name) + "-" + e.date) + "@nuistcampus",
      "DTSTAMP:" + stamp,
      "DTSTART:" + icsTime(e.date, e.start),
      "DTEND:" + icsTime(e.date, e.end),
      "SUMMARY:" + icsEscape(title),
    );
    if (place) lines.push("LOCATION:" + icsEscape(place));
    if (desc) lines.push("DESCRIPTION:" + icsEscape(desc));
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

function icsDate(date) {
  return String(date || "").replace(/-/g, "");
}

/** 把校历导出为 ICS：学期开学/结束（整日事件）与节假日/寒暑假休课区间。 */
export function buildCalendarIcs(calendar, now = new Date()) {
  const terms = (Array.isArray(calendar?.terms) ? calendar.terms : []).filter((d) =>
    /^\d{4}-\d{2}-\d{2}$/.test(String(d || "")),
  );
  const counts = Array.isArray(calendar?.counts) ? calendar.counts : [];
  const ranges = restRanges(calendar).filter(
    (r) => /^\d{4}-\d{2}-\d{2}$/.test(r.start) && /^\d{4}-\d{2}-\d{2}$/.test(r.end),
  );
  if (!terms.length && !ranges.length) throw Error("校历尚未同步，无法导出校历");
  if (terms.length + ranges.length > 400) throw Error("校历条目过多，无法一次性导出");
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const names = ["第一学期", "第二学期", "第三学期", "第四学期"];
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NUIST Campus//Calendar//ZH",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:" + icsEscape("信大校园校历"),
  ];
  terms.forEach((start, i) => {
    const label = names[i] || "第" + (i + 1) + "学期";
    lines.push(
      "BEGIN:VEVENT",
      "UID:term-" + i + "-start@nuistcampus",
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + icsDate(start),
      "DTEND;VALUE=DATE:" + icsDate(add(start, 1)),
      "SUMMARY:" + icsEscape(label + " 开学"),
      "END:VEVENT",
    );
    const weeks = Number(counts[i]) || 0;
    if (weeks > 0) {
      const end = add(start, weeks * 7 - 1);
      lines.push(
        "BEGIN:VEVENT",
        "UID:term-" + i + "-end@nuistcampus",
        "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + icsDate(end),
        "DTEND;VALUE=DATE:" + icsDate(add(end, 1)),
        "SUMMARY:" + icsEscape(label + " 结束（共 " + weeks + " 周）"),
        "END:VEVENT",
      );
    }
  });
  ranges.forEach((r, i) => {
    lines.push(
      "BEGIN:VEVENT",
      "UID:rest-" + r.start + "-" + i + "@nuistcampus",
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + icsDate(r.start),
      "DTEND;VALUE=DATE:" + icsDate(add(r.end, 1)),
      "SUMMARY:" + icsEscape("休课 · " + r.name),
      "END:VEVENT",
    );
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

export function saveTextFile(name, mime, content) {
  if (typeof window !== "undefined" && window.Connect?.saveTextFile) {
    window.Connect.saveTextFile(name, mime, content);
    return "native";
  }
  const blob = new Blob([content], { type: mime + ";charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "browser";
}

export function backupFileName(kind, ext, now = new Date()) {
  const prefix =
    kind === "ics"
      ? "信大校园课表-"
      : kind === "exams"
        ? "信大校园考试-"
        : kind === "calendar"
          ? "信大校园校历-"
          : kind === "scores"
            ? "信大校园成绩-"
            : kind === "secure"
              ? "信大校园加密备份-"
              : "信大校园备份-";
  return prefix + dateStamp(now) + "." + ext;
}

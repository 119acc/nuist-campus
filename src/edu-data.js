// 教务成绩 / 考试安排：原生桥查询 + 响应归一化与绩点统计（纯函数，便于单测）。
const str = (row, keys) => {
  for (const k of keys) {
    const v = row?.[k];
    if (v != null && String(v).trim() !== "") return String(v).trim();
  }
  return "";
};

/** 由学期第一周周一日期换算教务的 XNXQDM（如 2026-08-31 → 2026-2027-1，2027-02-22 → 2026-2027-2）。 */
export function termCodeFor(termStart) {
  const m = /^(\d{4})-(\d{2})/.exec(String(termStart || ""));
  if (!m) return "";
  const y = Number(m[1]), month = Number(m[2]);
  if (month >= 8) return y + "-" + (y + 1) + "-1";
  return y - 1 + "-" + y + "-2";
}

export function parseEduPayload(raw) {
  let obj;
  try {
    obj = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    throw Error("教务返回格式异常");
  }
  if (!obj || typeof obj !== "object") throw Error("教务返回为空");
  if (obj.error) {
    const message =
      obj.error === "AUTH"
        ? "教务登录已失效，请先登录教务"
        : obj.error === "TIMEOUT"
          ? "教务响应超时，请稍后再试"
          : "教务服务暂时无法访问";
    const err = Error(message);
    err.code = obj.error;
    err.detail = [obj.error, obj.stage, obj.status ? "HTTP " + obj.status : ""]
      .filter(Boolean)
      .join(" · ");
    throw err;
  }
  if (String(obj.code ?? "") !== "0")
    throw Error(obj.msg ? "教务返回：" + obj.msg : "教务查询失败（错误码 " + String(obj.code ?? "") + "）");
  return obj;
}

function rowsOf(payload, preferredSection) {
  const datas = payload?.datas;
  if (!datas || typeof datas !== "object") return [];
  if (preferredSection && Array.isArray(datas[preferredSection]?.rows))
    return datas[preferredSection].rows;
  for (const v of Object.values(datas)) {
    if (v && Array.isArray(v.rows)) return v.rows;
  }
  return [];
}

/** 教务「学生成绩」行 → 归一化记录（字段名兼容不同年份的 *_DISPLAY 变体）。 */
export function normalizeScores(rows) {
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row !== "object") continue;
    const name = str(row, ["XSKCM", "KCM", "KCMC", "KCM_DISPLAY"]);
    if (!name) continue;
    const rawTerm = str(row, ["XNXQDM_DISPLAY", "XNXQDM", "XNXQ"]);
    // 统一成 2026-2027-1 形式，避免 *_DISPLAY 带“学期”后缀导致同一学期被拆成两组。
    const termMatch = /(\d{4}-\d{4}-[12])/.exec(rawTerm);
    out.push({
      term: termMatch ? termMatch[1] : rawTerm,
      name,
      code: str(row, ["XSKCH", "KCH", "KCH_DISPLAY"]),
      score: str(row, ["ZCJ_DISPLAY", "ZCJ", "ZCJMC"]),
      credit: str(row, ["XF_DISPLAY", "XF"]),
      gradePoint: str(row, ["XFJD_DISPLAY", "XFJD", "JDF"]),
      passStatus: str(row, ["SFJG_DISPLAY", "SFJG", "SFJGMC"]),
      examType: str(row, ["KSLXDM_DISPLAY", "KSXZDM_DISPLAY", "KSLX", "KSXZ"]),
      usualScore: str(row, ["PSCJ_DISPLAY", "PSCJ"]),
      finalScore: str(row, ["QMCJ_DISPLAY", "QMCJ"]),
      retake: str(row, ["CXCKDM_DISPLAY", "CXCKDM"]),
    });
  }
  return out;
}

export function parseScorePayload(payload) {
  const obj = parseEduPayload(payload);
  return normalizeScores(rowsOf(obj, "xscjcx"));
}

/** 等级制成绩折算百分制（仅用于判断是否及格/展示参考）。 */
export function scoreNumber(score) {
  const value = parseFloat(String(score || "").replace(/分/g, "").trim());
  if (Number.isFinite(value)) return value;
  const map = {
    优秀: 95, 优: 95, 良好: 85, 良: 85, 中等: 75, 中: 75,
    及格: 60, 合格: 60, 通过: 60,
    不及格: 0, 不合格: 0, 不通过: 0,
  };
  return map[String(score || "").trim()] ?? null;
}

export function isFailedScore(record) {
  const status = String(record?.passStatus || "").trim();
  if (/不及格|不合格|不通过/.test(status)) return true;
  if (status === "否") return true;
  if (status === "是") return false;
  if (/及格|合格|通过/.test(status)) return false;
  const n = scoreNumber(record?.score);
  return n !== null && n < 60;
}

const round = (n, digits = 2) => {
  const p = 10 ** digits;
  return Math.round(n * p) / p;
};

/**
 * 汇总成绩：总学分、通过/挂科门数、加权平均绩点（按学分加权 XFJD），并按学期分组。
 * 只统计绩点 > 0 的课程参与 GPA；未知/空白绩点不计入 GPA 但计入学分与门数。
 */
export function summarizeScores(scores) {
  let weighted = 0, gpCredits = 0, credits = 0, passed = 0, failed = 0, count = 0;
  const terms = new Map();
  for (const s of scores || []) {
    count++;
    const credit = parseFloat(s.credit) || 0;
    const gp = parseFloat(s.gradePoint);
    credits += credit;
    if (isFailedScore(s)) failed++;
    else passed++;
    const key = s.term || "未知学期";
    if (!terms.has(key))
      terms.set(key, { term: key, credits: 0, weighted: 0, gpCredits: 0, records: [] });
    const t = terms.get(key);
    t.credits += credit;
    t.records.push(s);
    if (Number.isFinite(gp) && gp > 0 && credit > 0) {
      weighted += gp * credit;
      gpCredits += credit;
      t.weighted += gp * credit;
      t.gpCredits += credit;
    }
  }
  const termList = [...terms.values()]
    .map((t) => ({
      term: t.term,
      credits: round(t.credits),
      gpa: t.gpCredits ? round(t.weighted / t.gpCredits, 3) : null,
      records: t.records,
    }))
    .sort((a, b) => b.term.localeCompare(a.term));
  return {
    count,
    credits: round(credits),
    passed,
    failed,
    gpa: gpCredits ? round(weighted / gpCredits, 3) : null,
    gpCredits: round(gpCredits),
    terms: termList,
  };
}

/** 需要重点关注/复盘的课程：未通过，或重修/补考/重考。 */
export function isRiskScore(record) {
  if (isFailedScore(record)) return true;
  return /重修|补考|重考|重新学习/.test(String(record?.retake || ""));
}

function csvCell(value) {
  const s = String(value ?? "");
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/** 成绩导出 CSV（带 UTF-8 BOM，方便 Excel / WPS 直接打开）。 */
export function buildScoresCsv(rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) throw Error("当前没有可导出的成绩");
  const head = [
    "学期",
    "课程名称",
    "课程代码",
    "成绩",
    "学分",
    "绩点",
    "平时分",
    "期末分",
    "考试类型",
    "修读类型",
    "是否通过",
  ];
  const lines = [head.map(csvCell).join(",")];
  for (const r of list) {
    lines.push(
      [
        r.term,
        r.name,
        r.code,
        r.score,
        r.credit,
        r.gradePoint,
        r.usualScore,
        r.finalScore,
        r.examType,
        r.retake,
        isFailedScore(r) ? "未通过" : "通过",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return "\ufeff" + lines.join("\r\n") + "\r\n";
}

function normalizeDate(v) {
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(String(v || "").trim());
  if (!m) return "";
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return "";
  return y + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0");
}

function clockValue(v) {
  const m = /(\d{1,2}):(\d{2})/.exec(String(v ?? "").trim());
  if (!m) return "";
  const h = Number(m[1]), min = Number(m[2]);
  if (h > 23 || min > 59) return "";
  return String(h).padStart(2, "0") + ":" + String(min).padStart(2, "0");
}

/** 教务「我的考试安排」行 → 归一化考试（未排时间/跨学期/格式异常的行跳过，按课程+时间去重）。 */
export function normalizeExams(rows, expectedTerm = "") {
  const out = [];
  const seen = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row !== "object") continue;
    const term = String(row.XNXQDM ?? "").trim();
    if (expectedTerm && term && term !== expectedTerm) continue;
    if (String(row.SFAPSJ ?? "").trim() !== "1") continue;
    const date = normalizeDate(row.KSRQ);
    const start = clockValue(row.KSKSSJ);
    const end = clockValue(row.KSJSSJ);
    if (!date || !start || !end || end < start) continue;
    const code = str(row, ["KCH"]);
    const name = str(row, ["KCM"]) || code;
    if (!name) continue;
    const key = (code || name) + "|" + date + "|" + start;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: key,
      code,
      name,
      date,
      start,
      end,
      room: str(row, ["JASMC"]),
      building: str(row, ["JXLMC"]),
      campus: str(row, ["XXXQMC"]),
      seat: str(row, ["ZWH"]),
      batch: str(row, ["KSMC"]),
    });
  }
  return out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

export function parseExamPayload(payload, expectedTerm = "") {
  const obj = parseEduPayload(payload);
  return normalizeExams(rowsOf(obj, "cxxsksap"), expectedTerm);
}

// —— 原生桥异步查询（Android：MainActivity Bridge.eduQuery / eduQueryResult / eduLogin）——
const pending = new Map();
let seq = 0;
const loginListeners = new Set();
if (typeof window !== "undefined") {
  // 原生教务登录窗口关闭后回调（true=点了「完成，返回应用」，false=取消/返回）。
  window.__eduLoginClosed = (ok) => {
    for (const fn of [...loginListeners]) {
      try {
        fn(ok !== false);
      } catch {}
    }
  };
  window.__nativeEduQuery = (token) => {
    const job = pending.get(token);
    if (!job) return;
    pending.delete(token);
    clearTimeout(job.timer);
    let raw = "";
    try {
      raw = window.Connect?.eduQueryResult?.(token) || "";
    } catch {
      raw = "";
    }
    if (raw) job.resolve(raw);
    else job.reject(Error("教务暂未返回数据"));
  };
}

/** 调用原生教务查询：kind = "scores" | "exams" | "classroomBuildings" | "classroomRooms"；返回原始 JSON 字符串。 */
export function eduQuery(kind, termCode = "", timeoutMs = 25000) {
  const bridge = typeof window !== "undefined" ? window.Connect : null;
  if (!bridge?.eduQuery) return Promise.reject(Error("仅 Android 版支持教务查询"));
  return new Promise((resolve, reject) => {
    const token = "q" + ++seq + "_" + Date.now();
    const timer = setTimeout(() => {
      if (pending.delete(token)) reject(Error("教务查询超时，请检查网络后重试"));
    }, timeoutMs);
    pending.set(token, { resolve, reject, timer });
    try {
      bridge.eduQuery(kind, termCode || "", token);
    } catch {
      pending.delete(token);
      clearTimeout(timer);
      reject(Error("无法发起教务查询"));
    }
  });
}

/** 打开原生教务登录窗口（登录后返回应用即可重新查询）。 */
export function eduLogin() {
  try {
    return Boolean(window.Connect?.eduLogin?.());
  } catch {
    return false;
  }
}

/** 订阅原生教务登录窗口关闭事件，返回取消函数。 */
export function onEduLoginClosed(fn) {
  loginListeners.add(fn);
  return () => loginListeners.delete(fn);
}

// —— 空教室查询（教务 kxjas 模块） ——

/** 占用类型代码兜底（接口暂未返回字典时使用）。 */
export const CLASSROOM_OCCUPATION_NAMES = {
  "01": "教学",
  "02": "考试",
  "03": "调课（待审核）",
  "04": "借用",
  "05": "屏蔽",
  "06": "实验教学",
  "07": "实验借用",
};

/** 接口未返回大节定义时的兜底（2026-09 实测时段）。 */
export const CLASSROOM_PERIOD_FALLBACK = [
  { start: 1, end: 2, startTime: "08:00", endTime: "09:40" },
  { start: 3, end: 4, startTime: "10:10", endTime: "11:50" },
  { start: 5, end: 6, startTime: "13:45", endTime: "15:25" },
  { start: 7, end: 8, startTime: "15:55", endTime: "17:35" },
  { start: 9, end: 11, startTime: "18:45", endTime: "21:20" },
];

/** 教学楼列表：datas.jxlcx.rows → [{code, name}]。 */
export function parseClassroomBuildings(raw) {
  const obj = parseEduPayload(raw);
  const rows = rowsOf(obj, "jxlcx");
  const out = [];
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const code = str(row, ["JXLDM", "code"]);
    const name = str(row, ["JXLMC", "name"]);
    if (!code || !name || seen.has(code)) continue;
    seen.add(code);
    out.push({ code, name });
  }
  return out;
}

/** 大节定义（KSJC/JSJC/KSSJ/JSSJ）→ [{start,end,startTime,endTime}]，无效时回退内置时段。 */
export function normalizePeriodGroups(rows) {
  const groups = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const start = parseInt(row?.KSJC, 10);
    const end = parseInt(row?.JSJC, 10);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || start < 1) continue;
    const startTime = String(row?.KSSJ ?? "").trim().slice(0, 5);
    const endTime = String(row?.JSSJ ?? "").trim().slice(0, 5);
    groups.push({ start, end, startTime, endTime });
  }
  if (!groups.length) return CLASSROOM_PERIOD_FALLBACK.map((g) => ({ ...g }));
  groups.sort((a, b) => a.start - b.start);
  return groups;
}

/** 单节占用串（如 "1_01,0_04"）→ 已占用类型代码数组；空/全 0_ 视为空闲。 */
export function parseRoomOccupation(value) {
  if (value == null) return [];
  const text = String(value).trim();
  if (!text) return [];
  const out = [];
  for (const part of text.split(",")) {
    const s = part.trim();
    if (s.startsWith("1_")) out.push(s.slice(2));
  }
  return out;
}

function roomFromRow(row, maxPeriod) {
  const name = String(row?.JASMC ?? "").trim();
  if (!name) return null;
  const type = String(row?.JASLXDM_DISPLAY ?? "").trim();
  const seatsRaw = parseInt(row?.SKZWS, 10);
  const floorRaw = parseInt(row?.LC, 10);
  const nameDigit = /\d/.exec(name);
  const floor = Number.isFinite(floorRaw) ? floorRaw : nameDigit ? parseInt(nameDigit[0], 10) : 0;
  const zoneMatch = /([A-Za-z])\d/.exec(name);
  const occupancy = [];
  for (let p = 1; p <= maxPeriod; p++) occupancy.push(parseRoomOccupation(row?.["JC" + p]));
  return {
    name,
    type,
    seats: Number.isFinite(seatsRaw) ? seatsRaw : null,
    floor,
    zone: zoneMatch ? zoneMatch[1].toUpperCase() : "",
    occupancy,
  };
}

/** 教务给出的房间类型里这些默认不算可自习教室（办公室、休息室）。 */
export function isNonClassroomType(type) {
  return /办公室|休息室/.test(String(type || ""));
}

export function roomIsFree(room, period) {
  return period >= 1 && period <= room.occupancy.length && room.occupancy[period - 1].length === 0;
}

export function roomFreeInGroup(room, group) {
  let free = 0;
  for (let p = group.start; p <= group.end; p++) if (roomIsFree(room, p)) free++;
  return free;
}

/** 原生 classroomRooms 组合响应 → { date, term, week, weekday, groups, rooms }。 */
export function parseClassroomPayload(payload) {
  let obj;
  try {
    obj = typeof payload === "string" ? JSON.parse(payload) : payload;
  } catch {
    const err = Error("空教室查询返回格式异常");
    err.code = "BAD";
    throw err;
  }
  if (!obj || typeof obj !== "object") {
    const err = Error("空教室查询返回为空");
    err.code = "BAD";
    throw err;
  }
  if (obj.error) {
    const messages = {
      AUTH: "教务登录已失效，请先登录教务",
      TIMEOUT: "教务响应超时，请稍后再试",
      HOLIDAY: "该日期不在校历范围内（可能处于假期）",
      NOWEEK: "该日期不在教学周内（可能为考试周或假期）",
      NET: "教务服务暂时无法访问",
    };
    const err = Error(messages[obj.error] || "空教室查询失败");
    err.code = obj.error;
    err.detail = [obj.error, obj.stage, obj.status ? "HTTP " + obj.status : ""]
      .filter(Boolean)
      .join(" · ");
    throw err;
  }
  if (!obj.ok) {
    const err = Error("空教室查询失败");
    err.code = "BAD";
    throw err;
  }
  const groups = normalizePeriodGroups(obj.groups);
  const maxPeriod = groups.reduce((m, g) => Math.max(m, g.end), 0);
  const rooms = (Array.isArray(obj.rooms) ? obj.rooms : [])
    .map((row) => roomFromRow(row, maxPeriod))
    .filter(Boolean);
  return {
    date: String(obj.date || ""),
    term: String(obj.term || ""),
    week: Number(obj.week) || 0,
    weekday: Number(obj.weekday) || 0,
    groups,
    rooms,
  };
}

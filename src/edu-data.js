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
    terms: termList,
  };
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

/** 调用原生教务查询：kind = "scores" | "exams"；返回原始 JSON 字符串。 */
export function eduQuery(kind, termCode = "") {
  const bridge = typeof window !== "undefined" ? window.Connect : null;
  if (!bridge?.eduQuery) return Promise.reject(Error("仅 Android 版支持教务查询"));
  return new Promise((resolve, reject) => {
    const token = "q" + ++seq + "_" + Date.now();
    const timer = setTimeout(() => {
      if (pending.delete(token)) reject(Error("教务查询超时，请检查网络后重试"));
    }, 25000);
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

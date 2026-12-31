// 从学校通知正文中保守识别时间节点，仅生成候选交给用户确认，不自动代替用户设提醒。
const DATE_RE = /(?:(\d{4})\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/g;
const DEADLINE_CUE =
  /截止|截至|前完成|前提交|前报送|前将|前登录|前通过|前在|前到|前办理|前确认|前缴费|前打印|前填写|前核对|之前|日前/;
const WINDOW_CUE =
  /(报名|申请|填报|提交|确认|缴费|打印|评教|选课|退课|登记|核对|注册|预约|试音)(时间|日期|工作)?/;
const ACTION_CUE = /(报名|申请|填报|提交|确认|缴费|打印|评教|选课|退课|预约)(时间|日期|工作)?/;
const PAD = (n) => String(n).padStart(2, "0");

function validDate(y, m, d) {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function resolveDate(yearText, monthText, dayText, sourceDate, today) {
  const m = Number(monthText);
  const d = Number(dayText);
  const base = today || new Date().toISOString().slice(0, 10);
  let year = yearText
    ? Number(yearText)
    : Number(String(sourceDate || base).slice(0, 4));
  if (!validDate(year, m, d)) return "";
  let date = `${year}-${PAD(m)}-${PAD(d)}`;
  if (!yearText && sourceDate) {
    const source = String(sourceDate);
    const candidate = `${year}-${PAD(m)}-${PAD(d)}`;
    // 12 月底通知里写“1月12日前”，应归到次年。
    const delta =
      (Date.UTC(year, m - 1, d) - Date.UTC(+source.slice(0, 4), +source.slice(5, 7) - 1, +source.slice(8, 10))) /
      86400000;
    if (delta < -180) {
      year += 1;
      if (!validDate(year, m, d)) return "";
      date = `${year}-${PAD(m)}-${PAD(d)}`;
    }
  }
  return date;
}

function parseTimeAfter(text) {
  const head =
    /^\s*(?:[（(][^）)]{0,18}[）)])?\s*(?:(上午|早上|下午|晚上|中午)\s*)?(\d{1,2})\s*(?:[:：]\s*(\d{1,2})|[点时](?:\s*(\d{1,2})\s*分?)?)/.exec(
      text,
    );
  if (!head) return "";
  let h = Number(head[2]);
  const min = Number(head[3] ?? head[4] ?? 0);
  const period = head[1] || "";
  if ((period === "下午" || period === "晚上") && h < 12) h += 12;
  if (period === "中午" && h < 11) h += 12;
  if (h < 0 || h > 23 || min < 0 || min > 59) return "";
  return `${PAD(h)}:${PAD(min)}`;
}

function shortQuote(sentence, start, end) {
  const from = Math.max(0, start - 32);
  const to = Math.min(sentence.length, end + 36);
  const text = sentence
    .slice(from, to)
    .replace(/\s*([年月日号])\s*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return (from > 0 ? "…" : "") + text + (to < sentence.length ? "…" : "");
}

/**
 * 在通知正文里识别可能的时间节点：
 * - 含「截止/截至/请于…前」等句子的截止时间；
 * - 含「报名时间/申请时间/确认时间」等办理时间的起止区间，取区间结束日；
 * - 只保留今天及以后、去重，最多返回 5 条；每条带原文摘录供核对。
 */
export function detectNoticeDeadlines(
  text,
  { sourceDate = "", today = new Date().toISOString().slice(0, 10) } = {},
) {
  const plain = String(text || "")
    .replace(/\u00a0/g, " ")
    // 官网正文常把数字拆在多个 span 里，去掉数字之间的空白，避免“1 月 1 2 日”识别失败。
    .replace(/(?<=\d)\s+(?=\d)/g, "")
    .replace(/[ \t\r\n]+/g, " ")
    .trim();
  const sentences = plain
    .split(/[。；;！!？?\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);
  const out = [];
  const seen = new Set();
  for (const sentence of sentences) {
    const hasDeadline = DEADLINE_CUE.test(sentence);
    const hasWindow = WINDOW_CUE.test(sentence);
    if (!hasDeadline && !hasWindow) continue;
    const dates = [];
    DATE_RE.lastIndex = 0;
    let match;
    while ((match = DATE_RE.exec(sentence))) {
      const date = resolveDate(match[1], match[2], match[3], sourceDate, today);
      if (!date) continue;
      dates.push({
        date,
        start: match.index,
        end: match.index + match[0].length,
      });
    }
    if (!dates.length) continue;
    let picked = dates[dates.length - 1];
    if (hasDeadline) {
      const explicit = dates.filter((d) => {
        const before = sentence.slice(Math.max(0, d.start - 8), d.start);
        const after = sentence.slice(d.end, d.end + 12);
        return (
          /截止|截至|请于|务必于|须于|于/.test(before) || /前|之前/.test(after)
        );
      });
      if (explicit.length) picked = explicit[explicit.length - 1];
    }
    if (today && picked.date < today) continue;
    const time = parseTimeAfter(sentence.slice(picked.end, picked.end + 26));
    const reason = hasDeadline
      ? "截止时间"
      : ACTION_CUE.test(sentence)
        ? "办理时间"
        : "原文时间";
    const key = picked.date + "|" + time;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      date: picked.date,
      time,
      reason,
      quote: shortQuote(sentence, picked.start, picked.end),
    });
  }
  return out
    .sort((a, b) =>
      (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")),
    )
    .slice(0, 5);
}

// 通知个人化工具：收藏、已读、关注词与正文摘要，全部为纯函数，不访问网络。
import { noticeFocus } from "./official.js";

export const WATCH_PRESETS = ["选课", "考试", "奖学金", "放假", "实习", "竞赛", "讲座", "医保", "四六级", "就业"];

export function cleanKeywords(list) {
  const out = [];
  for (const raw of list || []) {
    const text = String(raw || "").replace(/^#+/, "").trim().slice(0, 12);
    if (text && !out.includes(text)) out.push(text);
  }
  return out.slice(0, 8);
}

export function normalizeSavedNotice(item, now = Date.now()) {
  return {
    id: String(item.id || item.url || ""),
    title: String(item.title || "").slice(0, 200),
    url: String(item.url || ""),
    date: String(item.date || "").slice(0, 20),
    org: String(item.org || "").slice(0, 80),
    category: String(item.category || "").slice(0, 30),
    tag: String(item.tag || "").slice(0, 12),
    savedAt: Number(item.savedAt) || now,
  };
}

export function isNoticeSaved(list, item) {
  const key = item?.id || item?.url;
  return (list || []).some((n) => n.id === key || n.url === item?.url);
}

export function toggleSavedNotice(list, item, now = Date.now()) {
  if (!item?.url || !item?.title) return list || [];
  const key = item.id || item.url;
  const current = list || [];
  if (isNoticeSaved(current, item))
    return current.filter((n) => n.id !== key && n.url !== item.url);
  return [normalizeSavedNotice(item, now), ...current].slice(0, 200);
}

export function markNoticeRead(list, id) {
  if (!id) return list || [];
  const set = new Set(list || []);
  set.delete(String(id));
  const next = [String(id), ...set];
  return next.slice(0, 1000);
}

export function mergeNoticeLists(lists, { focusFirst = false } = {}) {
  const map = new Map();
  for (const list of lists || []) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item?.url || map.has(item.url)) continue;
      map.set(item.url, item);
    }
  }
  return [...map.values()].sort((a, b) => {
    if (focusFirst) {
      const diff = (noticeFocus(b) ? 1 : 0) - (noticeFocus(a) ? 1 : 0);
      if (diff) return diff;
    }
    return String(b.date || "").localeCompare(String(a.date || ""));
  });
}

export function matchesKeywords(item, keywords) {
  const words = cleanKeywords(keywords);
  if (!words.length) return false;
  const haystack = [item?.title, item?.org, item?.category, item?.tag]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return words.some((w) => haystack.includes(w.toLowerCase()));
}

const NOISE_RE =
  /^(各学院|各部门|各位同学|全体师生|特此通知|特此公告|通知)$|分享到|上一篇|下一篇|版权所有|主办单位|承办单位|责任编辑|审核人|浏览次数|发布时间|发布日期|附件下载|相关阅读|打印本页|关闭窗口|设为首页|加入收藏/;
const INFO_RE = /时间|地点|截止|报名|对象|要求|安排|方式|材料|网址|系统|名额|费用|考试|选课|提醒/;

/**
 * 从公告正文中提炼简短摘要：跳过称呼、落款和导航噪声，优先保留带时间/事项的信息句，
 * 保持原文语序，最多输出约 560 字。
 */
export function summarizeNoticeText(text, maxLen = 560) {
  let clean = String(text || "").replace(/\s+/g, " ").trim();
  // 官网常把数字拆进多个 span，先合并日期中的多余空格（如“1 月 1 6 日”→“1月16日”）。
  clean = clean
    .replace(/\d{4}\s*年\s*\d{1,2}(?:\s+\d)?\s*月\s*\d{1,2}(?:\s+\d)?\s*[日号]?/g, (m) => m.replace(/\s+/g, ""))
    .replace(/\d{1,2}(?:\s+\d)?\s*月\s*\d{1,2}(?:\s+\d)?\s*[日号]/g, (m) => m.replace(/\s+/g, ""))
    .replace(/\d{4}\s+年/g, (m) => m.replace(/\s+/g, ""))
    .replace(/([：:；;])\s+/g, "$1")
    .replace(/([一-龥、-〿＀-￯])\s+/g, "$1")
    .replace(/\s+([一-龥、-〿＀-￯])/g, "$1")
    .replace(/^(?:各|全校)?(?:学院|部门|单位|师生|老师|同学)(?:[、，][^：\s]{1,12}){0,10}[：:]\s*/u, "")
    .trim();
  if (!clean) return "";
  const pieces = clean
    .split(/(?<=[。！？；])/u)
    .map((s) => s.trim())
    .filter(Boolean);
  const candidates = [];
  pieces.forEach((sentence, index) => {
    if (NOISE_RE.test(sentence)) return;
    if (/^(附[:：]|附件[:：])/u.test(sentence) && sentence.length < 30) return;
    if (sentence.length < 10) return;
    let score = 2;
    if (/\d{4}\s*年|\d{1,2}\s*月\s*\d{1,2}\s*[日号]|20\d{2}-\d{1,2}-\d{1,2}/.test(sentence)) score += 4;
    if (INFO_RE.test(sentence)) score += 2;
    if (sentence.length > 220) score -= 2;
    if (index < 4) score += 1;
    candidates.push({ sentence, index, score });
  });
  if (!candidates.length) return clean.slice(0, maxLen);
  const first = candidates.slice(0, 4);
  const highValue = candidates
    .filter((c) => c.score >= 6 && !first.includes(c))
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);
  const chosen = [...first, ...highValue]
    .sort((a, b) => a.index - b.index)
    .map((c) => c.sentence);
  let out = "";
  for (const s of chosen) {
    if (out && (out + s).length > maxLen) break;
    out += s;
    if (out.length >= maxLen * 0.85) break;
  }
  return out || clean.slice(0, maxLen);
}

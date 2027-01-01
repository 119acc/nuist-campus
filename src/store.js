import { get, set, update, del, keys } from "idb-keyval";
import { initial, sanitizeCourse } from "./campus.js";
import { normalizeMorningBrief } from "./morning-brief.js";
import { normalizeCourseReminders, normalizeExamLead } from "./reminder-prefs.js";
import { normalizeHomeLayout } from "./home-layout.js";
const enc = new TextEncoder(),
  dec = new TextDecoder();
let key;

/** 归一化从本机加密库读出的旧数据：补齐默认字段、清掉类型异常项与不合法的课程记录。 */
export function normalizeLoaded(parsed) {
  const data = {
    ...initial(),
    ...(parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {}),
  };
  for (const k of [
    "courses",
    "parcels",
    "tasks",
    "noticeReminders",
    "history",
    "savedNotices",
    "readNotices",
    "watchKeywords",
    "favoriteBuildings",
    "favoritePlaces",
  ]) {
    if (!Array.isArray(data[k])) data[k] = [];
  }
  for (const k of ["favoriteBuildings", "favoritePlaces"]) {
    data[k] = [
      ...new Set(data[k].filter((x) => typeof x === "string" && x && x.length <= 80)),
    ].slice(0, 20);
  }
  data.courses = data.courses.map(sanitizeCourse).filter(Boolean);
  data.parcels = data.parcels.filter((p) => p && typeof p === "object" && p.id != null);
  data.tasks = data.tasks.filter(
    (t) => t && typeof t === "object" && Number.isFinite(Number(t.at)),
  );
  data.noticeReminders = data.noticeReminders.filter(
    (r) => r && typeof r === "object" && typeof r.url === "string",
  );
  if (!data.uses || typeof data.uses !== "object" || Array.isArray(data.uses)) data.uses = {};
  if (!data.noticeCache || typeof data.noticeCache !== "object" || Array.isArray(data.noticeCache))
    data.noticeCache = {};
  // v1.5 之前的老数据没有 onboarded 字段：已有本地数据的用户直接视为已完成引导，不再弹欢迎页。
  if (parsed && typeof parsed === "object" && !("onboarded" in parsed)) data.onboarded = true;
  data.onboarded = !!data.onboarded;
  data.watchCheck = !!data.watchCheck;
  data.autoUpdateCheck = data.autoUpdateCheck !== false;
  data.morningBrief = normalizeMorningBrief(data.morningBrief);
  data.courseReminders = normalizeCourseReminders(data.courseReminders);
  data.examLead = normalizeExamLead(data.examLead);
  data.calendarReminders = data.calendarReminders === true;
  data.homeLayout = normalizeHomeLayout(data.homeLayout);
  // 成绩/考试缓存结构异常时丢弃，避免渲染时迭代到非数组。
  for (const k of ["eduScores", "eduExams"]) {
    const c = data[k];
    if (c != null && (typeof c !== "object" || !Array.isArray(c.rows) || !Number.isFinite(Number(c.at))))
      data[k] = null;
  }
  return data;
}

export async function load() {
  const candidate = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  await update("deviceKey", (k) => k || candidate);
  key = await get("deviceKey");
  let record = await get("campus-v1");
  if (!record) return initial();
  try {
    const json = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: record.iv },
      key,
      record.data,
    );
    return normalizeLoaded(JSON.parse(dec.decode(json)));
  } catch (e) {
    // 旧版本数据损坏、密钥丢失或格式不兼容时，重置本地缓存，避免应用卡在启动失败页。
    console.warn("本地数据无法读取，已重置", e);
    await del("campus-v1");
    return initial();
  }
}
let queue = Promise.resolve();
export function save(snapshot) {
  queue = queue
    .catch(() => {})
    .then(async () => {
      let iv = crypto.getRandomValues(new Uint8Array(12));
      let data = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        enc.encode(JSON.stringify(snapshot)),
      );
      await set("campus-v1", { iv, data });
    });
  return queue;
}
export async function erase() {
  await queue.catch(() => {});
  try {
    const all = await keys();
    for (const k of all) {
      if (typeof k === "string" && k.startsWith("nuist.localBackups.")) await del(k);
    }
  } catch {}
  await del("campus-v1");
  await del("deviceKey");
  try {
    window.Connect?.clearWebData?.();
    window.Connect?.schedule?.("[]");
  } catch {}
  location.reload();
}

/** 使用本机设备密钥加密任意 JSON 文本（用于本地滚动备份，不落明文）。 */
export async function sealLocal(text) {
  if (!key) throw Error("本地密钥尚未就绪");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    enc.encode(String(text)),
  );
  return { iv, data };
}

/** 解密本机设备密钥加密的文本。 */
export async function openLocal(record) {
  if (!key) throw Error("本地密钥尚未就绪");
  if (!record || !record.iv || !record.data) throw Error("本地备份数据不完整");
  const json = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: record.iv },
    key,
    record.data,
  );
  return dec.decode(json);
}

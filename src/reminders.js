import { when } from "./format.js";

export function reminders(data, all) {
  return [
    ...(data.tasks || [])
      .filter((t) => !t.done)
      .map((t) => ({
        at: t.at,
        label: (t.kind || "日程") + "提醒",
        title: t.title || (t.kind || "日程") + "提醒",
        body: (t.kind || "日程") + "提醒 · " + when(t.at),
        route: "panel:alerts",
        id: t.id,
      })),
    ...(data.noticeReminders || []).map((r) => ({
      at: r.at,
      label: "通知提醒",
      title: r.title,
      body: "通知提醒 · 点击查看摘要与原文",
      route: "notice:" + encodeURIComponent(r.url || ""),
      id: r.id,
    })),
    ...(data.parcels || [])
      .filter((p) => p.status === "待取件" && p.remind)
      .map((p) => ({
        at: p.remind,
        label: "取件提醒",
        title: (p.carrier || "快递") + " · 取件提醒",
        body: p.address || "点击查看取件码与驿站位置",
        route: "parcel:" + encodeURIComponent(p.id || ""),
        id: p.id,
      })),
    ...(data.lead
      ? (all || []).map((c) => ({
          at: c.at - data.lead * 60000,
          label: "上课提醒",
          title: "上课提醒 · " + c.name,
          body: c.start + " 上课" + (c.room ? " · " + c.room : " · 点击查看课表"),
          route: "schedule:" + c.on,
          id: c.id + c.on,
        }))
      : []),
  ].sort((a, b) => a.at - b.at);
}
/** 已到时间但尚未确认的提醒（上课提醒由课表页展示，不计入铃铛抖动）。 */
export function overdueAlarms(list, now = Date.now()) {
  return (list || []).filter(
    (t) => t && t.at <= now && !String(t.label || "").startsWith("上课"),
  );
}

/** 是否有"新到期且尚未查看"的提醒：用户在提醒中心确认后 ackAt 更新，铃铛停止抖动。 */
export function hasDue(list, now = Date.now(), ackAt = 0) {
  const ack = Number(ackAt) || 0;
  return overdueAlarms(list, now).some((t) => t.at > ack);
}

const CLASS_HORIZON = 35 * 86400000;
const MAX_ALARMS = 160;

/** 原生闹钟排程：自定义/取件提醒全部保留；上课提醒滚动排未来 35 天。 */
export function alarmWindow(list, now = Date.now()) {
  const horizon = now + CLASS_HORIZON;
  const fixed = list.filter((t) => t.at > now && t.label !== "上课提醒");
  const classes = list.filter(
    (t) => t.at > now && t.label === "上课提醒" && t.at <= horizon,
  );
  return [...fixed, ...classes].sort((a, b) => a.at - b.at).slice(0, MAX_ALARMS);
}

export async function permission() {
  if (window.Connect) {
    window.Connect.notifyAccess();
    return;
  }
  if (!("Notification" in window)) throw Error("当前环境仅支持应用内提醒");
  let access = await Notification.requestPermission();
  if (access !== "granted") throw Error("请在系统设置中允许通知");
}
export async function alertNow(item) {
  if (!window.Connect && window.Notification?.permission === "granted") {
    const obj = typeof item === "string" ? { title: item, body: "打开信大校园查看详情" } : item || {};
    const title = "信大校园 · " + (obj.title || obj.label || "提醒");
    const body = obj.body || "打开信大校园查看详情";
    let reg = await navigator.serviceWorker?.getRegistration();
    if (reg)
      await reg.showNotification(title, {
        body,
      });
    else new Notification(title, { body });
  }
}

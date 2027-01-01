import { when } from "./format.js";
import { courseLeadFor } from "./reminder-prefs.js";
import { buildMorningBriefs } from "./morning-brief.js";
import { taskDueAt, expandRecurringTaskAlarms } from "./recurrence.js";
import { buildCalendarNodeReminders } from "./calendar-reminders.js";

export function reminders(data, all, now = Date.now()) {
  const classReminders = [];
  for (const c of all || []) {
    const lead = courseLeadFor(data, c);
    if (!(lead > 0)) continue;
    classReminders.push({
      at: c.at - lead * 60000,
      label: "上课提醒",
      title: "上课提醒 · " + c.name,
      body: c.start + " 上课" + (c.room ? " · " + c.room : " · 点击查看课表"),
      route: "schedule:" + c.on,
      id: c.id + c.on,
    });
  }
  return [
    ...(data.tasks || [])
      .filter((t) => !t.done)
      .map((t) => {
        const due = taskDueAt(t);
        return {
          at: due,
          label: (t.kind || "日程") + "提醒",
          title: t.title || (t.kind || "日程") + "提醒",
          body: (t.kind || "日程") + "提醒 · " + when(due) + (t.repeat ? " · 重复" : ""),
          route: "panel:alerts",
          id: t.id,
        };
      }),
    ...expandRecurringTaskAlarms(data.tasks, now),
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
    ...buildMorningBriefs(data, all, now),
    ...buildCalendarNodeReminders(data, now),
    ...classReminders,
  ].sort((a, b) => a.at - b.at);
}
/** 已到时间但尚未确认的提醒（上课提醒、课表早报与校历系统提示不计入铃铛抖动）。 */
export function overdueAlarms(list, now = Date.now()) {
  return (list || []).filter(
    (t) =>
      t &&
      !t.system &&
      t.at <= now &&
      !String(t.label || "").startsWith("上课") &&
      t.label !== "课表早报",
  );
}

/** 是否有"新到期且尚未查看"的提醒：用户在提醒中心确认后 ackAt 更新，铃铛停止抖动。 */
export function hasDue(list, now = Date.now(), ackAt = 0) {
  const ack = Number(ackAt) || 0;
  return overdueAlarms(list, now).some((t) => t.at > ack);
}

export const CLASS_HORIZON = 35 * 86400000;
export const MAX_ALARMS = 160;

/** 用户待处理提醒数：只统计真实待办 / 通知提醒 / 取件提醒，不含系统排程与上课提醒。 */
export function pendingReminderCount(data, now = Date.now()) {
  const d = data || {};
  const tasks = (d.tasks || []).filter((t) => t && !t.done).length;
  const notices = (d.noticeReminders || []).length;
  const parcels = (d.parcels || []).filter(
    (p) =>
      p &&
      p.status === "待取件" &&
      p.remind &&
      p.remind > now - 86400000,
  ).length;
  return tasks + notices + parcels;
}

/** 原生闹钟排程信息：返回排程列表、是否被 160 条上限截断以及下一条系统提醒。 */
export function alarmWindowInfo(list, now = Date.now()) {
  const horizon = now + CLASS_HORIZON;
  const upcoming = (list || []).filter((t) => t && t.at > now);
  const fixed = upcoming.filter((t) => t.label !== "上课提醒");
  const classes = upcoming.filter(
    (t) => t.label === "上课提醒" && t.at <= horizon,
  );
  const eligible = [...fixed, ...classes].sort((a, b) => a.at - b.at);
  const items = eligible.slice(0, MAX_ALARMS);
  return {
    items,
    eligible: eligible.length,
    scheduled: items.length,
    truncated: Math.max(0, eligible.length - items.length),
    next: items[0] || null,
  };
}

/** 原生闹钟排程：自定义/取件提醒全部保留；上课提醒滚动排未来 35 天。 */
export function alarmWindow(list, now = Date.now()) {
  return alarmWindowInfo(list, now).items;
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

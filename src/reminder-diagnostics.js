// 提醒健康诊断与通知权限状态（纯函数 + 环境读取），用于设置页与提醒中心状态提示。
import {
  reminders,
  pendingReminderCount,
  alarmWindowInfo,
} from "./reminders.js";

export function permissionStateFrom(env) {
  const w = env || (typeof window !== "undefined" ? window : null);
  if (!w) return "unsupported";
  if (w.Connect && typeof w.Connect.notifyEnabled === "function") {
    try {
      return w.Connect.notifyEnabled() ? "granted" : "denied";
    } catch {
      return "unknown";
    }
  }
  if (w.Connect) return "unknown";
  if (typeof w.Notification !== "undefined" && w.Notification) {
    const p = w.Notification.permission;
    if (p === "granted" || p === "denied" || p === "default") return p;
    return "unknown";
  }
  return "unsupported";
}

export function permissionStateLabel(state) {
  if (state === "granted") return "已开启 · 系统本地通知可正常弹出";
  if (state === "denied") return "未开启 · 提醒不会在系统通知栏弹出";
  if (state === "default") return "尚未授权 · 点按允许通知";
  if (state === "unknown") return "未检测到状态 · 点按检查系统设置";
  return "当前环境不支持系统通知";
}

export function buildDiagnosticsFromAlarms(data, alarms, now = Date.now()) {
  const d = data || {};
  const list = Array.isArray(alarms) ? alarms : [];
  const activeTasks = (d.tasks || []).filter((t) => t && !t.done);
  const notices = (d.noticeReminders || []).length;
  const parcels = (d.parcels || []).filter(
    (p) => p && p.status === "待取件" && p.remind && p.remind > now - 86400000,
  ).length;
  const win = alarmWindowInfo(list, now);
  return {
    pending: pendingReminderCount(d, now),
    tasks: activeTasks.length,
    notices,
    parcels,
    recurring: activeTasks.filter((t) => !!t.repeat).length,
    system: list.filter((t) => t && t.system && t.at > now).length,
    totalFuture: list.filter((t) => t && t.at > now).length,
    scheduled: win.scheduled,
    truncated: win.truncated,
    next: win.next || null,
  };
}

export function buildReminderDiagnostics(data, classes, now = Date.now()) {
  return buildDiagnosticsFromAlarms(data, reminders(data, classes, now), now);
}

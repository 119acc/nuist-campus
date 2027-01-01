// 提醒中心「稍后提醒」的纯状态更新函数（原位改期，避免产生重复提醒）。
import { normalizeRepeat } from "./recurrence.js";

export const SNOOZE_OPTIONS = [
  { minutes: 10, label: "稍后 10 分钟" },
  { minutes: 60, label: "稍后 1 小时" },
];

export function snoozeAt(now, minutes) {
  const m = Number(minutes);
  const safe = Number.isFinite(m) && m > 0 ? m : 10;
  return (Number(now) || Date.now()) + safe * 60000;
}

export function snoozeTaskList(tasks, id, now, minutes) {
  const at = snoozeAt(now, minutes);
  return (Array.isArray(tasks) ? tasks : []).map((t) => {
    if (!t || t.id !== id) return t;
    // 重复提醒只顺延本次（记录 snoozeUntil），不改变 at 的重复节奏。
    if (normalizeRepeat(t.repeat)) return { ...t, snoozeUntil: at };
    return { ...t, at, done: false };
  });
}

export function snoozeNoticeReminderList(list, id, now, minutes) {
  const at = snoozeAt(now, minutes);
  return (Array.isArray(list) ? list : []).map((r) =>
    r && r.id === id ? { ...r, at } : r,
  );
}

export function snoozeParcelReminderList(parcels, id, now, minutes) {
  const at = snoozeAt(now, minutes);
  return (Array.isArray(parcels) ? parcels : []).map((p) =>
    p && p.id === id ? { ...p, remind: at } : p,
  );
}

export function snoozeLabel(minutes) {
  return Number(minutes) === 60 ? "1 小时" : (Number(minutes) || 10) + " 分钟";
}

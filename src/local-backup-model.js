// 本地自动滚动备份的纯规则（便于单测）：保留最近 N 份、判断是否到自动备份间隔。
export const LOCAL_BACKUP_LIMIT = 3;
export const AUTO_BACKUP_INTERVAL = 24 * 60 * 60 * 1000;

export function hasBackupContent(data) {
  if (!data || typeof data !== "object") return false;
  return (
    (Array.isArray(data.courses) && data.courses.length > 0) ||
    (Array.isArray(data.parcels) && data.parcels.length > 0) ||
    (Array.isArray(data.tasks) && data.tasks.length > 0) ||
    (Array.isArray(data.savedNotices) && data.savedNotices.length > 0) ||
    (Array.isArray(data.noticeReminders) && data.noticeReminders.length > 0)
  );
}

export function shouldAutoBackup(lastAt, now = Date.now(), interval = AUTO_BACKUP_INTERVAL) {
  const t = Number(lastAt) || 0;
  if (!t) return true;
  const n = Number(now);
  if (!Number.isFinite(n) || n < t) return true;
  return n - t >= interval;
}

export function sortLocalBackups(metas) {
  return (Array.isArray(metas) ? metas : [])
    .filter((m) => m && typeof m.id === "string" && m.id && Number.isFinite(Number(m.at)))
    .map((m) => ({ ...m, at: Number(m.at) }))
    .sort((a, b) => b.at - a.at);
}

export function pruneLocalBackups(metas, limit = LOCAL_BACKUP_LIMIT) {
  const max = Math.max(1, Number(limit) || LOCAL_BACKUP_LIMIT);
  const sorted = sortLocalBackups(metas);
  return { keep: sorted.slice(0, max), remove: sorted.slice(max) };
}

export function formatLocalBackupTime(at) {
  const d = new Date(Number(at) || 0);
  if (!Number.isFinite(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return (
    d.getMonth() + 1 + "月" + d.getDate() + "日 " + p(d.getHours()) + ":" + p(d.getMinutes())
  );
}

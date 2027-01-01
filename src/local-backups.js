// 本地自动滚动备份：用设备密钥加密后存入 IndexedDB，仅保留最近 3 份，不上传网络。
import { get, set, del } from "idb-keyval";
import { makeBackup, parseBackup, backupSummary } from "./backup.js";
import { sealLocal, openLocal } from "./store.js";
import { APP_VERSION } from "./version.js";
import {
  LOCAL_BACKUP_LIMIT,
  pruneLocalBackups,
  shouldAutoBackup,
  hasBackupContent,
  sortLocalBackups,
} from "./local-backup-model.js";

const META_KEY = "nuist.localBackups.meta";
const KEY_PREFIX = "nuist.localBackups.";

async function readMeta() {
  try {
    const value = await get(META_KEY);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function notify() {
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nuist-local-backups"));
    }
  } catch {}
}

export async function listLocalBackups() {
  return sortLocalBackups(await readMeta());
}

export async function saveLocalBackup(data, { now = Date.now(), reason = "manual" } = {}) {
  const payload = JSON.stringify(makeBackup(data, new Date(now)));
  if (payload.length > 600_000) throw Error("本地备份内容过大");
  const sealed = await sealLocal(payload);
  const restored = parseBackup(payload);
  const stats = backupSummary(restored);
  const id = String(now) + "-" + Math.random().toString(36).slice(2, 8);
  await set(KEY_PREFIX + id, sealed);
  const entry = {
    id,
    at: now,
    reason: reason === "auto" ? "auto" : "manual",
    version: APP_VERSION,
    size: payload.length,
    courses: stats.courses,
    parcels: stats.parcels,
    tasks: stats.tasks,
  };
  const current = await readMeta();
  const { keep, remove } = pruneLocalBackups([entry, ...current], LOCAL_BACKUP_LIMIT);
  for (const item of remove) {
    try {
      await del(KEY_PREFIX + item.id);
    } catch {}
  }
  await set(META_KEY, keep);
  notify();
  return entry;
}

export async function readLocalBackup(id) {
  const record = await get(KEY_PREFIX + id);
  if (!record) throw Error("本地备份不存在或已清理");
  const text = await openLocal(record);
  return parseBackup(text);
}

export async function deleteLocalBackup(id) {
  try {
    await del(KEY_PREFIX + id);
  } catch {}
  const meta = await readMeta();
  await set(
    META_KEY,
    meta.filter((m) => m && m.id !== id),
  );
  notify();
}

export async function maybeAutoBackup(data, now = Date.now()) {
  if (!hasBackupContent(data)) return null;
  const meta = sortLocalBackups(await readMeta());
  const lastAt = meta[0]?.at || 0;
  if (!shouldAutoBackup(lastAt, now)) return null;
  return saveLocalBackup(data, { now, reason: "auto" });
}

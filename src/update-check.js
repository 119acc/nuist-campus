// 应用内检查更新：读取 GitHub 最新 Release、选择安装包资产并缓存检查结果。
export const UPDATE_API = "https://api.github.com/repos/119acc/nuist-campus/releases/latest";
export const UPDATE_PAGE = "https://github.com/119acc/nuist-campus/releases/latest";
export const UPDATE_CACHE_KEY = "nuist.update.cache";
export const UPDATE_TRY_KEY = "nuist.update.lastTry";
export const UPDATE_INTERVAL = 24 * 60 * 60 * 1000;
const ASSET_PREFIX = /^https:\/\/github\.com\/119acc\/nuist-campus\/releases\/download\//;

export function parseVersion(value) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/i.exec(String(value || "").trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** 返回 1 表示 a > b，-1 表示 a < b，0 表示相同或无法解析。 */
export function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) {
    if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  }
  return 0;
}

export function parseSha256(digest) {
  const m = /^sha256:([a-f0-9]{64})$/i.exec(String(digest || "").trim());
  return m ? m[1].toLowerCase() : "";
}

/** 归一化 GitHub Release 响应；只接受本仓库的 Releases / 资产链接，最多摘取 6 行更新说明。 */
export function describeRelease(json, currentVersion) {
  const tag = String(json?.tag_name || "").trim();
  const latest = tag.replace(/^v/i, "") || String(currentVersion || "");
  const hasUpdate = compareVersions(latest, currentVersion) > 0;
  const body = String(json?.body || "").replace(/\r/g, "").trim();
  const notes = body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !/^#+$/.test(line) && !/^-{3,}$/.test(line) && !/^```/.test(line))
    .map((line) => line.replace(/^#+\s*/, "").replace(/^[-*]\s*/, "").slice(0, 120))
    .slice(0, 6);
  const rawUrl = String(json?.html_url || "");
  const url = /^https:\/\/github\.com\/119acc\/nuist-campus\/releases\/(tag|download)\//.test(rawUrl)
    ? rawUrl
    : UPDATE_PAGE;
  const assets = Array.isArray(json?.assets)
    ? json.assets
        .map((a) => ({
          name: String(a?.name || "").trim(),
          size: Number(a?.size) || 0,
          digest: String(a?.digest || ""),
          url: ASSET_PREFIX.test(String(a?.browser_download_url || ""))
            ? String(a.browser_download_url)
            : "",
        }))
        .filter((a) => a.name && a.url)
        .slice(0, 10)
    : [];
  return {
    latest,
    tag,
    hasUpdate,
    relation: compareVersions(latest, currentVersion),
    url,
    name: String(json?.name || (tag ? "信大校园 " + tag : "信大校园")).slice(0, 80),
    notes,
    publishedAt: String(json?.published_at || "").slice(0, 10),
    assets,
  };
}

/** 按安装渠道选择安装包：正式版选 NUIST-Campus.apk，debug 升级包选对应 debug 包。 */
export function selectUpdateAsset(assets, channel = "release") {
  const name =
    channel === "debug" ? "NUIST-Campus-upgrade-debug.apk" : "NUIST-Campus.apk";
  return (
    (Array.isArray(assets) ? assets : []).find(
      (a) => a && a.name === name && ASSET_PREFIX.test(String(a.url || "")),
    ) || null
  );
}

export async function checkLatestRelease(currentVersion, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== "function") throw Error("当前环境不支持检查更新");
  const res = await fetchImpl(UPDATE_API + "?t=" + Date.now(), {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store",
  });
  if (!res.ok) throw Error("GitHub 返回 HTTP " + res.status);
  const json = await res.json();
  if (!json || typeof json !== "object" || !json.tag_name) throw Error("Release 数据格式异常");
  return describeRelease(json, currentVersion);
}

export function readUpdateCache() {
  try {
    if (typeof localStorage === "undefined") return null;
    const o = JSON.parse(localStorage.getItem(UPDATE_CACHE_KEY) || "null");
    return o && o.info ? o : null;
  } catch {
    return null;
  }
}

export function writeUpdateCache(info) {
  if (!info) return;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(UPDATE_CACHE_KEY, JSON.stringify({ at: Date.now(), info }));
    }
  } catch {}
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("nuist-update", { detail: info }));
    }
  } catch {}
}

export function readUpdateAttempt() {
  try {
    if (typeof localStorage === "undefined") return 0;
    return Number(localStorage.getItem(UPDATE_TRY_KEY)) || 0;
  } catch {
    return 0;
  }
}

export function markUpdateAttempt(now = Date.now()) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(UPDATE_TRY_KEY, String(now));
    }
  } catch {}
}

export function shouldAutoCheck(lastAttempt, now = Date.now()) {
  const last = Number(lastAttempt) || 0;
  return !last || now - last >= UPDATE_INTERVAL;
}

export function formatBytes(bytes) {
  const v = Number(bytes);
  if (!Number.isFinite(v) || v <= 0) return "";
  if (v < 1024 * 1024) return Math.round(v / 1024) + " KB";
  return (v / 1024 / 1024).toFixed(2) + " MB";
}

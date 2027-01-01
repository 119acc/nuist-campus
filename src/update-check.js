// 应用内检查更新：读取 GitHub 最新 Release 并比较版本号（只提示更新，不自动下载安装）。
export const UPDATE_API = "https://api.github.com/repos/119acc/nuist-campus/releases/latest";
export const UPDATE_PAGE = "https://github.com/119acc/nuist-campus/releases/latest";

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

/** 归一化 GitHub Release 响应；只接受本仓库的 Releases 链接，最多摘取 6 行更新说明。 */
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
  return {
    latest,
    tag,
    hasUpdate,
    relation: compareVersions(latest, currentVersion),
    url,
    name: String(json?.name || (tag ? "信大校园 " + tag : "信大校园")).slice(0, 80),
    notes,
    publishedAt: String(json?.published_at || "").slice(0, 10),
  };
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

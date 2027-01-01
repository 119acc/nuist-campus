import React, { useEffect, useState } from "react";
import {
  Lock,
  ShieldCheck,
  ChevronRight,
  RefreshCw,
  Download,
  Info,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { APP_VERSION } from "./version";
import {
  checkLatestRelease,
  UPDATE_PAGE,
  readUpdateCache,
  writeUpdateCache,
  compareVersions,
  selectUpdateAsset,
  parseSha256,
  formatBytes,
} from "./update-check.js";
import {
  DEFAULT_HOME_LAYOUT,
  HOME_LAYOUT_OPTIONS,
  HOME_LAYOUT_CORE,
  normalizeHomeLayout,
  moveHomeLayoutItem,
} from "./home-layout.js";

function SectionHead({ children }) {
  return (
    <div className="section">
      <h2>{children}</h2>
    </div>
  );
}

/** 设置子页：首页布局自定义（模块开关、组内排序 + 「更多」区默认展开）。 */
export function HomeLayoutPanel({ ctx }) {
  const { data, update } = ctx;
  const layout = normalizeHomeLayout(data.homeLayout);
  const optMap = Object.fromEntries(HOME_LAYOUT_OPTIONS.map((o) => [o.key, o]));
  const setKey = (key) => (e) => {
    update({ homeLayout: { ...layout, [key]: e.target.checked } });
  };
  function move(key, dir) {
    update({ homeLayout: moveHomeLayoutItem(layout, key, dir) });
  }
  function renderGroup(keys) {
    return keys.map((key, idx) => {
      const o = optMap[key];
      if (!o) return null;
      return (
        <div className="line homeLayoutRow" key={key}>
          <span className="grow">
            {o.label}
            <small>{o.desc}</small>
          </span>
          <span className="homeLayoutMoves">
            <button
              type="button"
              className="iconGhostBtn"
              aria-label={"上移 " + o.label}
              disabled={idx === 0}
              onClick={() => move(key, -1)}
            >
              <ChevronUp size={14} />
            </button>
            <button
              type="button"
              className="iconGhostBtn"
              aria-label={"下移 " + o.label}
              disabled={idx === keys.length - 1}
              onClick={() => move(key, 1)}
            >
              <ChevronDown size={14} />
            </button>
          </span>
          <input
            type="checkbox"
            className="lockSwitch"
            checked={layout[key]}
            aria-label={o.label}
            onChange={setKey(key)}
          />
        </div>
      );
    });
  }
  return (
    <>
      <SectionHead>首页布局</SectionHead>
      <div className="card settings homeLayoutCard">
        <div className="homeLayoutGroupLabel">
          核心信息区 <small>直接展示在首页，可调整先后顺序</small>
        </div>
        {renderGroup(layout.order)}
        <div className="homeLayoutGroupLabel">
          更多折叠区 <small>展开后按以下顺序展示已开启模块</small>
        </div>
        {renderGroup(layout.moreOrder)}
        <label className="line homeLayoutRow">
          <span className="grow">
            默认展开「更多」区
            <small>进入首页时直接展开已启用的本周节奏、校历节点与重要倒计时</small>
          </span>
          <input
            type="checkbox"
            className="lockSwitch"
            checked={layout.moreOpen}
            aria-label="默认展开更多区"
            onChange={setKey("moreOpen")}
          />
        </label>
      </div>
      <div className="row homeLayoutActions">
        <button
          type="button"
          className="soft grow"
          onClick={() => update({ homeLayout: normalizeHomeLayout() })}
        >
          恢复默认布局
        </button>
      </div>
      <p className="manageHint">
        关闭后首页会隐藏对应模块，仍可通过搜索、课表页、校园页或「我的」进入；布局偏好会随备份迁移。
      </p>
    </>
  );
}

/** 设置子页：隐私与安全（应用锁、截屏保护、教务缓存与登录态入口）。 */
export function SecurityPanel({ ctx }) {
  const { data, open, tip } = ctx;
  const lockBridge = typeof window !== "undefined" ? window.Connect : null;
  const canLock = !!(lockBridge && lockBridge.setAppLock);
  const [lockEnabled, setLockEnabled] = useState(false);
  const [lockAvailable, setLockAvailable] = useState(true);
  const [lockDelay, setLockDelay] = useState(30000);
  const [lockSecureFlag, setLockSecureFlag] = useState(false);
  useEffect(() => {
    if (!canLock) {
      setLockAvailable(false);
      return;
    }
    const refreshLock = () => {
      try {
        setLockEnabled(!!lockBridge.appLockEnabled?.());
        setLockAvailable(!!lockBridge.appLockAvailable?.());
        const d = Number(lockBridge.appLockDelay?.());
        setLockDelay([0, 30000, 60000, 300000].includes(d) ? d : 30000);
        setLockSecureFlag(!!lockBridge.appLockSecureFlag?.());
      } catch {}
    };
    refreshLock();
    document.addEventListener("visibilitychange", refreshLock);
    return () => document.removeEventListener("visibilitychange", refreshLock);
  }, []);
  function toggleAppLock(e) {
    const want = e.target.checked;
    if (!canLock) {
      tip("仅 Android 版支持应用锁");
      return;
    }
    if (want && !lockAvailable) {
      tip("请先在系统设置中设置锁屏密码或指纹");
      return;
    }
    try {
      const ok = lockBridge.setAppLock(want);
      if (!ok) {
        e.target.checked = false;
        tip("开启失败，请确认系统已设置锁屏密码或指纹");
        return;
      }
      setLockEnabled(want);
      tip(want ? "已开启应用锁" : "已关闭应用锁");
    } catch {
      e.target.checked = false;
      tip("设置应用锁失败");
    }
  }
  return (
    <>
      <p className="manageHint">
        应用锁使用系统指纹或锁屏密码验证；开启截屏保护后系统截屏与最近任务缩略图不会显示应用内容。
      </p>
      <SectionHead>应用锁</SectionHead>
      <div className="card settings">
        <label className="line">
          <Lock size={18} />
          <span className="grow">
            应用锁
            <small>
              {!canLock
                ? "仅 Android 版支持"
                : !lockAvailable
                  ? "请先在系统设置中设置锁屏密码或指纹"
                  : lockEnabled
                    ? "已开启 · 冷启动或离开达到延迟时间后需验证"
                    : "使用系统指纹 / 锁屏密码保护课表与成绩"}
            </small>
          </span>
          <input
            type="checkbox"
            className="lockSwitch"
            checked={lockEnabled}
            disabled={!canLock}
            onChange={toggleAppLock}
            aria-label="应用锁"
          />
        </label>
        {canLock && lockEnabled && (
          <>
            <label className="line">
              <Lock size={18} />
              <span className="grow">
                自动锁定
                <small>离开应用达到该时间后返回需重新验证</small>
              </span>
              <select
                value={lockDelay}
                aria-label="自动锁定延迟"
                onChange={(e) => {
                  const ms = Number(e.target.value);
                  try {
                    if (lockBridge.setAppLockDelay?.(ms)) {
                      setLockDelay(ms);
                      tip("已更新自动锁定时间");
                    } else {
                      tip("设置自动锁定时间失败");
                    }
                  } catch {
                    tip("设置自动锁定时间失败");
                  }
                }}
              >
                <option value={0}>立即</option>
                <option value={30000}>30 秒</option>
                <option value={60000}>1 分钟</option>
                <option value={300000}>5 分钟</option>
              </select>
            </label>
            <label className="line">
              <ShieldCheck size={18} />
              <span className="grow">
                阻止截屏与最近任务预览
                <small>
                  {lockSecureFlag
                    ? "已开启 · 系统会拦截截屏并隐藏切换缩略图"
                    : "开启后系统截屏与任务缩略图不显示应用内容"}
                </small>
              </span>
              <input
                type="checkbox"
                className="lockSwitch"
                checked={lockSecureFlag}
                onChange={(e) => {
                  const want = e.target.checked;
                  try {
                    const ok = lockBridge.setAppLockSecureFlag?.(want);
                    if (ok) {
                      setLockSecureFlag(want);
                      tip(want ? "已开启截屏保护" : "已关闭截屏保护");
                    } else {
                      e.target.checked = !want;
                      tip("设置截屏保护失败");
                    }
                  } catch {
                    e.target.checked = !want;
                    tip("设置截屏保护失败");
                  }
                }}
                aria-label="阻止截屏与最近任务预览"
              />
            </label>
            <button
              className="line"
              onClick={() => {
                try {
                  lockBridge.lockAppNow?.();
                } catch {
                  tip("无法立即锁定");
                }
              }}
            >
              <ShieldCheck size={18} />
              <span className="grow">
                立即锁定
                <small>立刻验证应用锁是否正常工作</small>
              </span>
              <ChevronRight size={16} />
            </button>
          </>
        )}
      </div>

      <SectionHead>教务与本地数据</SectionHead>
      <div className="card settings">
        <button className="line" onClick={() => open("privacy")}>
          <ShieldCheck size={18} />
          <span className="grow">
            隐私与数据
            <small>
              {data.eduScores || data.eduExams
                ? "已缓存成绩 / 考试数据 · 清理缓存、退出教务与清除本机数据"
                : "成绩 / 考试缓存、教务登录态与本机存储说明"}
            </small>
          </span>
          <ChevronRight size={16} />
        </button>
      </div>
    </>
  );
}

/** 设置子页：数据与更新（自动检查更新、检查更新 / 下载安装、隐私与关于入口）。 */
export function DataUpdatePanel({ ctx }) {
  const { data, update, open, tip } = ctx;
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateInfo, setUpdateInfo] = useState(() => {
    const cached = readUpdateCache();
    if (
      cached?.info?.hasUpdate &&
      Array.isArray(cached.info.assets) &&
      cached.info.assets.length > 0 &&
      compareVersions(cached.info.latest, APP_VERSION) > 0
    ) {
      return { kind: "done", ...cached.info };
    }
    return null;
  });
  const [updateState, setUpdateState] = useState(null);
  const [updateError, setUpdateError] = useState("");
  const [updateChannel, setUpdateChannel] = useState("release");
  const nativeUpdate =
    typeof window !== "undefined" &&
    window.Connect?.startUpdateDownload &&
    window.Connect?.installUpdate
      ? window.Connect
      : null;
  useEffect(() => {
    const onUpdate = (e) => {
      const info = e?.detail;
      if (info?.hasUpdate && compareVersions(info.latest, APP_VERSION) > 0) {
        setUpdateInfo({ kind: "done", ...info });
      }
    };
    window.addEventListener("nuist-update", onUpdate);
    try {
      const ch = window.Connect?.updateChannel?.();
      if (ch === "debug" || ch === "release") setUpdateChannel(ch);
    } catch {}
    return () => window.removeEventListener("nuist-update", onUpdate);
  }, []);
  useEffect(() => {
    if (!nativeUpdate?.updateDownloadState) return;
    let stop = false;
    const poll = () => {
      try {
        const raw = nativeUpdate.updateDownloadState();
        const st = JSON.parse(raw || "{}");
        if (!stop) setUpdateState(st);
      } catch {}
    };
    poll();
    const timer = setInterval(poll, 800);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, []);
  function openReleaseUrl(url) {
    try {
      if (window.Connect?.openSite && window.Connect.openSite(url, "检查更新")) return;
    } catch {}
    window.open(url, "_blank", "noopener,noreferrer");
  }
  async function checkUpdate() {
    if (updateBusy) return;
    setUpdateBusy(true);
    setUpdateInfo(null);
    setUpdateError("");
    try {
      const info = await checkLatestRelease(APP_VERSION);
      setUpdateInfo({ kind: "done", ...info });
      writeUpdateCache(info);
      if (info.hasUpdate) tip("发现新版本 v" + info.latest);
      else if (info.relation < 0) tip("当前 v" + APP_VERSION + " 高于 GitHub 最新发布 v" + info.latest);
      else tip("当前已是最新版本 v" + APP_VERSION);
    } catch (e) {
      setUpdateInfo({ kind: "error", message: e.message || "网络异常" });
    } finally {
      setUpdateBusy(false);
    }
  }
  const updateAsset =
    updateInfo?.kind === "done" && updateInfo.hasUpdate
      ? selectUpdateAsset(updateInfo.assets, updateChannel)
      : null;
  const updateBlocked =
    !!(updateError && /签名|版本|无效/.test(updateError)) ||
    !!(updateState?.state === "error" && /签名|无效|大小/.test(updateState.message || ""));
  function startUpdate() {
    if (!nativeUpdate) {
      openReleaseUrl(updateInfo?.url || UPDATE_PAGE);
      return;
    }
    if (!updateAsset) {
      setUpdateError("未找到匹配当前安装渠道的安装包，请前往发布页手动下载");
      return;
    }
    if (!updateAsset.size || updateAsset.size > 150 * 1024 * 1024) {
      setUpdateError("安装包大小异常，请前往发布页手动下载");
      return;
    }
    setUpdateError("");
    setUpdateState({ state: "downloading", progress: 0, message: "正在下载更新…" });
    try {
      const ok = nativeUpdate.startUpdateDownload(
        updateAsset.url,
        updateAsset.name,
        parseSha256(updateAsset.digest),
        String(updateAsset.size),
      );
      if (!ok) {
        setUpdateState({ state: "error", progress: 0, message: "无法开始下载，请稍后重试" });
      }
    } catch {
      setUpdateState({ state: "error", progress: 0, message: "无法开始下载，请稍后重试" });
    }
  }
  function installDownloaded() {
    if (!nativeUpdate?.installUpdate) return;
    try {
      const code = String(nativeUpdate.installUpdate() || "");
      const messages = {
        NEED_PERMISSION: "请在系统设置中允许「安装未知应用」，返回后再次点击「安装更新」",
        SIGNATURE_MISMATCH: "安装包签名与当前版本不一致，请前往发布页手动下载对应安装包",
        ALREADY_LATEST: "安装包版本未高于当前版本",
        INVALID_APK: "安装包无效，请重新下载",
        NO_FILE: "安装包不存在，请重新下载",
      };
      if (code === "OK") {
        setUpdateError("");
        tip("已打开系统安装器，请确认安装");
      } else if (code === "NEED_PERMISSION") {
        setUpdateError("");
        tip(messages.NEED_PERMISSION);
      } else {
        setUpdateError(messages[code] || "无法安装更新，请前往发布页手动下载");
        try {
          nativeUpdate.resetUpdateState?.();
        } catch {}
        setUpdateState({ state: "idle", progress: 0, message: "" });
      }
    } catch {
      setUpdateError("无法安装更新，请前往发布页手动下载");
    }
  }
  return (
    <>
      <p className="manageHint">
        当前版本 v{APP_VERSION}。更新包只从 GitHub Releases 下载，校验大小、SHA-256、包名、版本号与签名后交由系统安装器确认安装，不会静默安装。
      </p>
      <SectionHead>应用更新</SectionHead>
      <div className="card">
        <label className="line">
          <RefreshCw size={18} />
          <span className="grow">
            启动时自动检查更新
            <small>每天最多检查一次，有更新时在「我的 → 设置」显示提示</small>
          </span>
          <input
            type="checkbox"
            className="lockSwitch"
            checked={data.autoUpdateCheck !== false}
            onChange={(e) => update({ autoUpdateCheck: e.target.checked })}
            aria-label="启动时自动检查更新"
          />
        </label>
        <button className="line" onClick={checkUpdate} disabled={updateBusy}>
          <RefreshCw size={18} className={updateBusy ? "spin" : ""} />
          <span className="grow">
            检查更新
            <small>
              {updateBusy
                ? "正在检查 GitHub Releases…"
                : "对比 GitHub 最新 Release、下载并安装更新"}
            </small>
          </span>
          <ChevronRight size={16} />
        </button>
      </div>
      {updateInfo?.kind === "done" && updateInfo.hasUpdate && (
        <div className="card updateCard" role="status">
          <div className="updateTop">
            <b>发现新版本 v{updateInfo.latest}</b>
            <small>
              {updateInfo.publishedAt ? "发布于 " + updateInfo.publishedAt : "当前 v" + APP_VERSION}
            </small>
          </div>
          {updateInfo.notes?.length > 0 && (
            <ul className="updateNotes">
              {updateInfo.notes.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          )}
          {updateAsset ? (
            <small className="updateAsset">
              安装包：{updateAsset.name} · {formatBytes(updateAsset.size)}
              {parseSha256(updateAsset.digest) ? " · 已提供 SHA-256 校验值" : ""}
              {nativeUpdate ? "" : " · 当前环境请前往发布页下载"}
            </small>
          ) : (
            <small className="updateAsset">
              未找到匹配当前安装渠道的安装包，请前往发布页手动下载
            </small>
          )}
          {updateError && (
            <p className="error" role="alert">
              {updateError}
            </p>
          )}
          {nativeUpdate && updateAsset && updateState?.state === "downloading" ? (
            <div className="updateProgress" role="status">
              <div className="updateProgressBar">
                <i
                  style={{
                    width: Math.max(0, Math.min(100, Number(updateState.progress) || 0)) + "%",
                  }}
                />
              </div>
              <small>
                正在下载更新… {Math.round(Number(updateState.progress) || 0)}%
              </small>
            </div>
          ) : nativeUpdate && updateAsset && updateState?.state === "ready" ? (
            <div className="row">
              <button className="primary grow" onClick={installDownloaded}>
                <Download size={15} />
                安装更新
              </button>
              <button className="soft grow" onClick={() => openReleaseUrl(updateInfo.url)}>
                发布页
              </button>
            </div>
          ) : (
            <div className="row">
              {nativeUpdate && updateAsset && !updateBlocked ? (
                <button className="primary grow" onClick={startUpdate}>
                  <Download size={15} />
                  {updateState?.state === "error" ? "重新下载更新" : "下载更新"}
                </button>
              ) : (
                <button className="primary grow" onClick={() => openReleaseUrl(updateInfo.url)}>
                  前往下载页
                </button>
              )}
              {nativeUpdate && updateAsset && (
                <button className="soft grow" onClick={() => openReleaseUrl(updateInfo.url)}>
                  发布页
                </button>
              )}
            </div>
          )}
          {updateState?.state === "error" && updateState.message && (
            <small className="updateErr">{updateState.message}</small>
          )}
          <small className="manageHint">
            更新包仅从 GitHub Releases 下载，校验大小、SHA-256、包名、版本号与签名证书后交由系统安装器确认安装，不会静默安装。
          </small>
        </div>
      )}
      {updateInfo?.kind === "done" && !updateInfo.hasUpdate && (
        <div className="card updateCard" role="status">
          <b>{updateInfo.relation < 0 ? "GitHub 尚未发布更新的版本" : "当前已是最新版本"}</b>
          <small>
            当前 v{APP_VERSION} · GitHub 最新发布 v{updateInfo.latest}
            {updateInfo.relation < 0 ? "（本地版本更高，可能尚未发布到 GitHub）" : ""}
          </small>
        </div>
      )}
      {updateInfo?.kind === "error" && (
        <div className="card updateCard" role="alert">
          <b>检查更新失败</b>
          <small>{updateInfo.message}（可稍后重试或直接打开发布页）</small>
          <div className="row">
            <button className="soft grow" onClick={() => openReleaseUrl(UPDATE_PAGE)}>
              打开发布页
            </button>
          </div>
        </div>
      )}

      <SectionHead>数据与关于</SectionHead>
      <div className="card">
        <button className="line" onClick={() => open("privacy")}>
          <ShieldCheck size={18} />
          <span className="grow">
            隐私与数据
            <small>成绩 / 考试缓存、登录态与本机数据清理</small>
          </span>
          <ChevronRight size={16} />
        </button>
        <button className="line" onClick={() => open("about")}>
          <Info size={18} />
          <span className="grow">
            数据来源与关于
            <small>非官方校园工具 · 开源许可与数据边界</small>
          </span>
          <small>v{APP_VERSION}</small>
          <ChevronRight size={16} />
        </button>
      </div>
      <p className="manageHint">
        设置保存在本机；检查更新只访问 GitHub Releases 接口，不会上传课表或成绩数据。
      </p>
    </>
  );
}

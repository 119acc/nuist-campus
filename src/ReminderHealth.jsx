import React, { useEffect, useMemo, useState } from "react";
import {
  Bell,
  ChevronRight,
  AlertTriangle,
  Clock3,
  CalendarClock,
} from "lucide-react";
import { when } from "./format.js";
import { permission } from "./reminders.js";
import {
  buildDiagnosticsFromAlarms,
  permissionStateFrom,
  permissionStateLabel,
} from "./reminder-diagnostics.js";

export function useNotificationPermission() {
  const [state, setState] = useState(() => permissionStateFrom());
  useEffect(() => {
    const refresh = () => setState(permissionStateFrom());
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 5000);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      clearInterval(timer);
    };
  }, []);
  async function ask() {
    const native = typeof window !== "undefined" ? window.Connect : null;
    if (native?.notifyEnabled) {
      if (native.openNotifySettings) native.openNotifySettings();
      else native.notifyAccess?.();
      setTimeout(() => setState(permissionStateFrom()), 800);
      return;
    }
    try {
      await permission();
    } catch {}
    setState(permissionStateFrom());
  }
  return {
    state,
    label: permissionStateLabel(state),
    ok: state === "granted",
    canAsk: state !== "unsupported" && state !== "granted" && state !== "unknown",
    ask,
  };
}

/** 设置页「系统通知权限」行：实时显示授权状态。 */
export function NotificationStatusRow() {
  const perm = useNotificationPermission();
  return (
    <button
      type="button"
      className="line notifyStatusRow"
      onClick={() => {
        if (perm.state !== "granted") perm.ask();
        else {
          const native = typeof window !== "undefined" ? window.Connect : null;
          native?.openNotifySettings?.();
        }
      }}
      disabled={perm.state === "unsupported"}
    >
      <Bell size={18} />
      <span className="grow">
        系统通知权限
        <small>{perm.label}</small>
      </span>
      {perm.ok ? (
        <span className="statusPill ok">已开启</span>
      ) : perm.state === "unsupported" ? (
        <span className="statusPill">不支持</span>
      ) : (
        <span className="statusPill warn">去开启</span>
      )}
      {perm.state !== "unsupported" && <ChevronRight size={16} />}
    </button>
  );
}

/** 提醒诊断卡：待处理数、下次系统提醒、排程数量与超限警告。 */
export function ReminderDiagnosticsCard({ ctx, compact = false }) {
  const perm = useNotificationPermission();
  const diag = useMemo(
    () => buildDiagnosticsFromAlarms(ctx.data, ctx.alarms, ctx.now),
    [ctx.data, ctx.alarms, ctx.now],
  );
  const issues = !perm.ok || diag.truncated > 0;
  if (compact && !issues) return null;
  return (
    <div className={"card reminderHealthCard" + (compact ? " compact" : "")}>
      <div className="reminderHealthHead">
        <span className="reminderHealthIcon">
          <CalendarClock size={16} />
        </span>
        <span className="grow">
          <b>提醒诊断</b>
          <small>排程完全在本机完成，可在这里检查是否正常</small>
        </span>
      </div>
      <div className="reminderHealthGrid">
        <div>
          <small>待处理提醒</small>
          <b>{diag.pending}</b>
          <em>
            待办 {diag.tasks} · 通知 {diag.notices} · 取件 {diag.parcels}
          </em>
        </div>
        <div>
          <small>已排程闹钟</small>
          <b>{diag.scheduled}</b>
          <em>重复任务 {diag.recurring} 条</em>
        </div>
      </div>
      <div className="reminderHealthNext">
        <Clock3 size={14} />
        <span className="grow">
          {diag.next ? (
            <>
              下一条：<b>{diag.next.title || diag.next.label}</b> · {when(diag.next.at)}
            </>
          ) : (
            "暂无未来系统提醒"
          )}
        </span>
      </div>
      {!perm.ok && (
        <div className="reminderHealthWarn">
          <AlertTriangle size={14} />
          <span className="grow">{perm.label}</span>
          {perm.state !== "unsupported" && (
            <button type="button" className="soft" onClick={perm.ask}>
              去开启
            </button>
          )}
        </div>
      )}
      {diag.truncated > 0 && (
        <div className="reminderHealthWarn">
          <AlertTriangle size={14} />
          <span className="grow">
            系统闹钟最多排程 160 条，当前有 {diag.truncated} 条提醒超出上限未排程。
            建议减少重复提醒展开或关闭部分上课提醒。
          </span>
        </div>
      )}
    </div>
  );
}

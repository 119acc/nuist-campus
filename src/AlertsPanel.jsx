import React from "react";
import {
  Bell,
  Plus,
  Check,
  X,
  Settings2,
  Clock3,
  Package,
  Trash2,
  ChevronRight,
} from "lucide-react";
import { countdownText } from "./insights.js";
import { when } from "./format.js";
import { Empty } from "./pages.jsx";

/** 统一提醒中心：合并自定义、通知与取件提醒，支持完成、取消单条提醒与快捷计时。 */
export function AlertsPanel({ ctx }) {
  const { data, now, open } = ctx;
  const tasks = (data.tasks || []).filter((t) => !t.done);
  const doneTasks = (data.tasks || []).filter((t) => t.done);
  const noticeReminders = (data.noticeReminders || []).slice().sort((a, b) => a.at - b.at);
  const parcelReminders = (data.parcels || []).filter(
    (p) => p.status === "待取件" && p.remind && p.remind > now - 86400000,
  );
  const upcomingClasses = data.lead
    ? (ctx.classes || []).filter((c) => c.at - data.lead * 60000 > now).slice(0, 4)
    : [];
  const hasPending = tasks.length || noticeReminders.length || parcelReminders.length;

  const combined = [
    ...tasks.map((t) => ({ type: "task", at: t.at, item: t })),
    ...noticeReminders.map((r) => ({ type: "notice", at: r.at, item: r })),
    ...parcelReminders.map((p) => ({ type: "parcel", at: p.remind, item: p })),
  ].sort((a, b) => a.at - b.at);

  return (
    <div className="alertsPanel">
      <div className="row alertsTopActions">
        <button className="primary grow" onClick={() => open("task", "日程")}>
          <Plus size={17} />
          新建提醒
        </button>
        <button className="soft" onClick={() => open("settings")}>
          <Settings2 size={16} />
          提醒偏好
        </button>
      </div>

      <div className="quickTimers">
        <button
          type="button"
          onClick={() => ctx.addQuickTask("洗衣取衣", "洗衣", 35 * 60000)}
        >
          洗衣 35 分钟
        </button>
        <button
          type="button"
          onClick={() => ctx.addQuickTask("学习打卡", "日程", 45 * 60000)}
        >
          专注 45 分钟
        </button>
        <button
          type="button"
          onClick={() => ctx.addQuickTask("稍后备忘", "日程", 10 * 60000)}
        >
          10 分钟后提醒
        </button>
      </div>

      <small className="alertsSystemNote">
        {window.Connect
          ? "提醒通过系统闹钟在本地触发；系统省电策略可能造成轻微延迟，通知权限在「提醒偏好」中管理。"
          : "网页模式仅在页面打开期间检查提醒，请保持页面运行。"}
      </small>

      {!hasPending && (
        <div className="card">
          <Empty
            icon={Bell}
            title="暂无待处理提醒"
            desc="点上方新建提醒，或在校园通知里设置截止日提醒"
          />
        </div>
      )}

      {hasPending > 0 && (
        <div className="card alertGroups">
          {combined.map(({ type, at, item }) => {
            const overdue = at <= now;
            const timing = overdue
              ? "已到时"
              : countdownText(at, now) + "后";
            if (type === "task")
              return (
                <div className="alertRow" key={"t" + item.id}>
                  <span className="alertTypeIcon">
                    <Bell size={16} />
                  </span>
                  <span className="grow">
                    <b>{item.title || item.kind || "提醒"}</b>
                    <small>
                      {when(at)} · {timing} · {item.kind || "日程"}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="alertDoneBtn"
                    aria-label={"完成提醒 " + item.title}
                    onClick={() => ctx.completeTask(item.id)}
                  >
                    <Check size={14} />
                    完成
                  </button>
                  <button
                    type="button"
                    className="iconGhostBtn"
                    aria-label={"删除提醒 " + item.title}
                    onClick={() => ctx.deleteTask(item.id)}
                  >
                    <X size={14} />
                  </button>
                </div>
              );
            if (type === "notice")
              return (
                <div className="alertRow" key={"n" + item.id}>
                  <button
                    type="button"
                    className="alertMainBtn"
                    onClick={() =>
                      ctx.open("noticeDetail", {
                        id: item.url,
                        title: item.title,
                        url: item.url,
                        date: item.sourceDate || "",
                      })
                    }
                  >
                    <span className="alertTypeIcon notice">
                      <Bell size={16} />
                    </span>
                    <span className="grow">
                      <b>{item.title}</b>
                      <small>
                        {when(at)} · {timing}
                      </small>
                    </span>
                    <ChevronRight size={15} />
                  </button>
                  <button
                    type="button"
                    className="iconGhostBtn"
                    aria-label={"移除通知提醒 " + item.title}
                    onClick={() => ctx.removeNoticeReminder(item.id)}
                  >
                    <X size={14} />
                  </button>
                </div>
              );
            return (
              <div className="alertRow" key={"p" + item.id}>
                <button
                  type="button"
                  className="alertMainBtn"
                  onClick={() => open("package", item)}
                >
                  <span className="alertTypeIcon parcel">
                    <Package size={16} />
                  </span>
                  <span className="grow">
                    <b>{item.carrier || "快递"} · 取件提醒</b>
                    <small>
                      {when(at)} · {timing}
                    </small>
                  </span>
                  <ChevronRight size={15} />
                </button>
                <button
                  type="button"
                  className="iconGhostBtn"
                  aria-label="取消这个包裹的提醒"
                  onClick={() => ctx.cancelParcelReminder(item.id)}
                >
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {upcomingClasses.length > 0 && (
        <>
          <div className="sectionMini alertsSubHead">
            <b>系统上课提醒</b>
            <small>提前 {data.lead} 分钟 · 校历休课日已跳过</small>
          </div>
          <div className="card classReminderList">
            {upcomingClasses.map((c) => (
              <button
                type="button"
                className="line"
                key={c.id + c.on}
                onClick={() => ctx.go(1, c.on)}
              >
                <Clock3 size={17} />
                <span className="grow">
                  {c.name}
                  <small>
                    {c.on.slice(5)} {c.start} · {c.room || "地点待定"}
                  </small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </>
      )}

      {doneTasks.length > 0 && (
        <div className="doneCleanRow">
          <span>已完成 {doneTasks.length} 条提醒</span>
          <button type="button" onClick={ctx.clearDoneTasks}>
            <Trash2 size={13} />
            清理记录
          </button>
        </div>
      )}
    </div>
  );
}

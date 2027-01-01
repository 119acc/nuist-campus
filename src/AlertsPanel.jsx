import React, { useState } from "react";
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
  CalendarDays,
} from "lucide-react";
import { countdownText } from "./insights.js";
import { when } from "./format.js";
import { Empty } from "./pages.jsx";
import { courseLeadFor } from "./reminder-prefs.js";
import { SNOOZE_OPTIONS } from "./reminder-actions.js";
import { taskDueAt, repeatLabel } from "./recurrence.js";
import { ReminderDiagnosticsCard } from "./ReminderHealth.jsx";

/** 统一提醒中心：按已到时 / 即将到来分组，支持完成、稍后改期、取消与快捷计时。 */
export function AlertsPanel({ ctx }) {
  const { data, now, open } = ctx;
  const [snoozeOpen, setSnoozeOpen] = useState({});
  const tasks = (data.tasks || []).filter((t) => !t.done);
  const doneTasks = (data.tasks || []).filter((t) => t.done);
  const noticeReminders = (data.noticeReminders || []).slice().sort((a, b) => a.at - b.at);
  const parcelReminders = (data.parcels || []).filter(
    (p) => p.status === "待取件" && p.remind && p.remind > now - 86400000,
  );
  const upcomingClasses = (ctx.classes || [])
    .map((c) => ({ ...c, _lead: courseLeadFor(data, c) }))
    .filter((c) => c._lead > 0 && c.at - c._lead * 60000 > now)
    .slice(0, 4);
  const hasPending = tasks.length || noticeReminders.length || parcelReminders.length;

  const combined = [
    ...tasks.map((t) => ({ type: "task", at: taskDueAt(t), item: t })),
    ...noticeReminders.map((r) => ({ type: "notice", at: r.at, item: r })),
    ...parcelReminders.map((p) => ({ type: "parcel", at: p.remind, item: p })),
  ].sort((a, b) => a.at - b.at);
  const overdueList = combined.filter((x) => x.at <= now);
  const upcomingList = combined.filter((x) => x.at > now);
  const calendarList = (ctx.alarms || [])
    .filter((t) => t && t.system && t.label === "校历提醒" && t.at > now)
    .slice(0, 6);

  function rowKey(entry) {
    const prefix = entry.type === "task" ? "t" : entry.type === "notice" ? "n" : "p";
    return prefix + entry.item.id;
  }

  function doSnooze(entry, minutes) {
    const id = entry.item.id;
    if (entry.type === "task") ctx.snoozeTask(id, minutes);
    else if (entry.type === "notice") ctx.snoozeNoticeReminder(id, minutes);
    else ctx.snoozeParcelReminder(id, minutes);
    setSnoozeOpen((s) => ({ ...s, [rowKey(entry)]: false }));
  }

  function renderRow(entry) {
    const { type, at, item } = entry;
    const key = rowKey(entry);
    const overdue = at <= now;
    const timing = overdue ? "已到时" : countdownText(at, now) + "后";
    const showSnooze = overdue || !!snoozeOpen[key];
    const toggleSnooze = () =>
      setSnoozeOpen((s) => ({ ...s, [key]: !s[key] }));
    const snoozeRow = showSnooze && (
      <div className="alertSnoozeRow">
        {SNOOZE_OPTIONS.map((opt) => (
          <button
            type="button"
            key={opt.minutes}
            onClick={() => doSnooze(entry, opt.minutes)}
          >
            {opt.label}
          </button>
        ))}
      </div>
    );
    const toggleBtn = !overdue && (
      <button
        type="button"
        className="alertSnoozeToggle"
        aria-label={"改期提醒 " + (item.title || item.name || "")}
        aria-expanded={!!snoozeOpen[key]}
        onClick={toggleSnooze}
      >
        <Clock3 size={13} />
        改期
      </button>
    );

    if (type === "task")
      return (
        <div className="alertRowWrap" key={key}>
          <div className="alertRow">
            <button
              type="button"
              className="alertMainBtn alertTaskMain"
              aria-label={"编辑提醒 " + (item.title || item.kind || "")}
              onClick={() => ctx.open("taskEdit", item)}
            >
              <span className="alertTypeIcon">
                <Bell size={16} />
              </span>
              <span className="grow">
                <b>{item.title || item.kind || "提醒"}</b>
                <small>
                  {when(at)} · {timing} · {item.kind || "日程"}
                  {item.repeat ? " · " + repeatLabel(item.repeat, item.at) : ""} · 点按编辑
                </small>
              </span>
            </button>
            {toggleBtn}
            <button
              type="button"
              className="alertDoneBtn"
              aria-label={(item.repeat ? "完成本次提醒 " : "完成提醒 ") + item.title}
              onClick={() => ctx.completeTask(item.id)}
            >
              <Check size={14} />
              {item.repeat ? "完成本次" : "完成"}
            </button>
            <button
              type="button"
              className="iconGhostBtn"
              aria-label={(item.repeat ? "删除重复提醒（整个系列）" : "删除提醒 ") + item.title}
              onClick={() => {
                if (item.repeat) {
                  ctx.confirm("删除后这条重复提醒的整个系列都会移除。", () =>
                    ctx.deleteTask(item.id),
                  );
                } else {
                  ctx.deleteTask(item.id);
                }
              }}
            >
              <X size={14} />
            </button>
          </div>
          {snoozeRow}
        </div>
      );

    if (type === "notice")
      return (
        <div className="alertRowWrap" key={key}>
          <div className="alertRow">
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
            {toggleBtn}
            <button
              type="button"
              className="iconGhostBtn"
              aria-label={"移除通知提醒 " + item.title}
              onClick={() => ctx.removeNoticeReminder(item.id)}
            >
              <X size={14} />
            </button>
          </div>
          {snoozeRow}
        </div>
      );

    return (
      <div className="alertRowWrap" key={key}>
        <div className="alertRow">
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
          {toggleBtn}
          <button
            type="button"
            className="iconGhostBtn"
            aria-label="取消这个包裹的提醒"
            onClick={() => ctx.cancelParcelReminder(item.id)}
          >
            <X size={14} />
          </button>
        </div>
        {snoozeRow}
      </div>
    );
  }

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

      <ReminderDiagnosticsCard ctx={ctx} compact />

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
          {overdueList.length > 0 && (
            <>
              <div className="alertGroupLabel overdue">
                <span>已到时</span>
                <small>{overdueList.length} 条</small>
              </div>
              {overdueList.map(renderRow)}
            </>
          )}
          {upcomingList.length > 0 && (
            <>
              <div className="alertGroupLabel">
                <span>即将到来</span>
                <small>{upcomingList.length} 条</small>
              </div>
              {upcomingList.map(renderRow)}
            </>
          )}
        </div>
      )}

      {upcomingClasses.length > 0 && (
        <>
          <div className="sectionMini alertsSubHead">
            <b>系统上课提醒</b>
            <small>按课程设置提前时间 · 校历休课日已跳过</small>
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
                    {c.on.slice(5)} {c.start} · {c.room || "地点待定"} · 提前 {c._lead} 分钟
                  </small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </>
      )}

      {calendarList.length > 0 && (
        <>
          <div className="sectionMini alertsSubHead">
            <b>校历与考试周提醒</b>
            <small>系统本地通知 · 可在提醒偏好中关闭</small>
          </div>
          <div className="card classReminderList calendarReminderList">
            {calendarList.map((r) => (
              <button
                type="button"
                className="line"
                key={r.id}
                onClick={() => ctx.open("term")}
              >
                <CalendarDays size={17} />
                <span className="grow">
                  {r.title}
                  <small>
                    {r.body} · {when(r.at)}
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

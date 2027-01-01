import React, { useState, useMemo } from "react";
import { ChevronRight, Check, ShieldCheck, Copy, MapPin, Pencil, Clock3, UserRound, CalendarDays, ClipboardCheck } from "lucide-react";
import { LibraryPanel, AcademicGuidePanel, GuideItemPanel, TransportPanel, HealthPanel } from "./CampusInfo";
import { NoticeReminderPanel } from "./NoticeReminder";
import { NoticeDetailPanel } from "./NoticeDetail.jsx";
import { AlertsPanel } from "./AlertsPanel.jsx";
import { WeekPickerPanel } from "./ScheduleExtras.jsx";
import { when } from "./format.js";
import { FreeTrack, NoticeSettings } from "./ParcelTools.jsx";
import { activeTerm, skipRestDays } from "./api-model";
import { id, schedule, md, wd, week, adjust, recurringRecords, courseNameKey, groupCourses, uniqueCourseCount } from "./campus";
import { lifeApps, openAppMarket } from "./adapters";
import { CAMPUS_LINKS } from "./official";
import { CourseForm, GroupForm, Importer, Term, ParcelForm, TaskForm, BackupPanel } from "./forms";
import { APP_VERSION } from "./version";
import { shortRoom, minutes } from "./timetable";
import { courseColorIndex } from "./colors";
import { erase } from "./store";
import { Head, Recent, ParcelsPanel, SettingsPanel } from "./pages";
import { ScoresPanel, ExamsPanel } from "./EduPanels.jsx";
import { ClassroomsPanel } from "./ClassroomsPanel.jsx";
import { PlacesPanel } from "./PlacesPanel.jsx";
import { buildCourseCard, shareCardCanvas } from "./shareCard.js";
import { SearchPanel } from "./SearchPanel.jsx";
import { PrivacyHubPanel } from "./PrivacyPanel.jsx";
import { SecurityPanel, DataUpdatePanel, HomeLayoutPanel } from "./SettingsSubPanels.jsx";
import { TermReportPanel } from "./TermReportPanel.jsx";
import {
  COURSE_REMINDER_OPTIONS,
  courseReminderKey,
  courseLeadLabel,
  setCourseReminderValue,
} from "./reminder-prefs.js";
import { buildScheduleStats } from "./schedule-stats.js";

/** 单门课程提醒时间选择：按「学期|课程名」覆盖全局上课提醒。 */
function CourseReminderSelect({ ctx, name, term }) {
  const { data, update, tip } = ctx;
  const key = courseReminderKey(term, name);
  const map =
    data.courseReminders &&
    typeof data.courseReminders === "object" &&
    !Array.isArray(data.courseReminders)
      ? data.courseReminders
      : {};
  const has = Object.prototype.hasOwnProperty.call(map, key);
  const value = has ? String(map[key]) : "";
  const globalLead = [5, 10, 15, 30].includes(Number(data.lead))
    ? Number(data.lead)
    : 0;
  return (
    <label className="line courseReminderRow">
      <Clock3 size={18} />
      <span className="grow">
        本课程提醒
        <small>{courseLeadLabel(value, globalLead)}</small>
      </span>
      <select
        value={value}
        aria-label="本课程提醒时间"
        onChange={(e) => {
          const raw = e.target.value;
          update({
            courseReminders: setCourseReminderValue(data.courseReminders, key, raw),
          });
          tip(
            raw === ""
              ? "已恢复跟随全局提醒"
              : raw === "-1"
                ? "已关闭这门课的提醒"
                : "本课程已设置为提前 " + raw + " 分钟提醒",
          );
        }}
      >
        {COURSE_REMINDER_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.value === ""
              ? globalLead
                ? "跟随全局（提前 " + globalLead + " 分钟）"
                : "跟随全局（关闭）"
              : o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function ManagePanel({ ctx }) {
  const { data, term, open, classes, today } = ctx;
  const [scope, setScope] = useState("current");
  const currentTerm = String(term || "");
  const inCurrent = (c) => !c.term || String(c.term) === currentTerm;
  const scoped =
    scope === "current" ? data.courses.filter(inCurrent) : data.courses;
  const groups = groupCourses(scoped);
  const archived = uniqueCourseCount(data.courses.filter((c) => !inCurrent(c)));
  const pendingParcels = data.parcels.filter((p) => p.status === "待取件").length;
  const stats = useMemo(
    () => buildScheduleStats({ classes, term: currentTerm, today }),
    [classes, currentTerm, today],
  );
  return (
    <>
      <div className="scopeTabs" role="tablist" aria-label="学期范围">
        <button
          role="tab"
          aria-selected={scope === "current"}
          className={scope === "current" ? "active" : ""}
          onClick={() => setScope("current")}
        >
          当前学期
        </button>
        <button
          role="tab"
          aria-selected={scope === "all"}
          className={scope === "all" ? "active" : ""}
          onClick={() => setScope("all")}
        >
          全部学期
        </button>
      </div>
      <p className="manageHint">
        {scope === "current"
          ? `当前学期共 ${groups.length} 门课` +
            (archived ? `，另有 ${archived} 门旧学期课程已归档` : "")
          : `共 ${groups.length} 门课（含旧学期归档）`}
      </p>
      {scope === "current" && stats.total > 0 && (
        <div className="card scheduleStatsCard">
          <div className="scheduleStatsHead">
            <b>学期课表统计</b>
            <small>
              本学期 {stats.uniqueCourses} 门课 · 共 {stats.total} 节
            </small>
          </div>
          <div className="scheduleStatsGrid">
            <div>
              <small>本周</small>
              <b>{stats.thisWeek}</b>
              <em>节</em>
            </div>
            <div>
              <small>早八</small>
              <b>{stats.early}</b>
              <em>节</em>
            </div>
            <div>
              <small>最忙</small>
              <b>{stats.busiest ? stats.busiest.label : "—"}</b>
              <em>{stats.busiest ? stats.busiest.count + " 节" : "暂无"}</em>
            </div>
          </div>
          <div className="scheduleStatsBars" aria-hidden="true">
            {stats.counts.map((n, i) => (
              <span key={i}>
                <i
                  style={{
                    height:
                      Math.max(4, Math.round((n / Math.max(1, stats.busiest?.count || 1)) * 100)) + "%",
                  }}
                />
                <small>{"一二三四五六日"[i]}</small>
              </span>
            ))}
          </div>
        </div>
      )}
      <button
        type="button"
        className="soft termReportEntryBtn"
        onClick={() => open("termReport")}
      >
        <ClipboardCheck size={16} />
        学期报告 · 汇总课表、成绩与考试
        <ChevronRight size={15} />
      </button>
      {!groups.length && <p>尚未添加课程</p>}
      <div className="groupList">
        {groups.map((g) => (
          <button
            key={g.key}
            className="line manageCourseRow"
            onClick={() =>
              open("courseGroup", { name: g.name, term: g.term })
            }
          >
            <i
              className={
                "courseDot c" +
                courseColorIndex({ color: g.color, name: g.name })
              }
            />
            <span className="grow">
              {g.name}
              <small>
                {g.records.length} 段安排
                {g.term ? ` · ${g.term}` : " · 未设学期"}
                {g.records.some((c) => c.skip?.length)
                  ? ` · 停课 ${g.records.reduce((n, c) => n + (c.skip?.length || 0), 0)} 次`
                  : ""}
              </small>
            </span>
            <ChevronRight />
          </button>
        ))}
      </div>
      <button className="soft" onClick={() => open("course")}>
        手动添加课程
      </button>
      <button className="linkBtn" onClick={() => open("import")}>
        从教务或文件导入
      </button>
    </>
  );
}

function CourseGroupPanel({ ctx, x }) {
  const { data, open, finish } = ctx;
  const name = courseNameKey(x);
  const term = String(x.term || "");
  const records = data.courses.filter(
    (c) => courseNameKey(c) === name && String(c.term || "") === term,
  );
  if (!records.length) return <p>这门课已不存在</p>;
  const recurring = recurringRecords(records);
  const singleCount = records.length - recurring.length;
  const ids = recurring.map((r) => r.id);
  return (
    <>
      <h2 className="eventTitle">
        <i className={"courseDot c" + courseColorIndex(records[0])} />
        {name}
      </h2>
      <p>
        {records.length} 段安排 · {term ? "学期从 " + term + " 开始" : "未设置学期"}
      </p>
      <div className="groupRecords">
        {records.map((c) => (
          <button
            key={c.id}
            className="line"
            onClick={() => open("event", c)}
          >
            <span className="grow">
              {c.date
                ? md(c.date)
                : "周" + " 一二三四五六日"[c.day] + " · " + c.weeks + " 周"}
              <small>
                {c.start}–{c.end} · {shortRoom(c.room) || "地点待定"}
                {c.skip?.length ? " · 停课 " + c.skip.length + " 次" : ""}
              </small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
      <div className="card courseReminderCard">
        <CourseReminderSelect ctx={ctx} name={name} term={term} />
      </div>
      <div className="row">
        <button
          className="soft grow"
          onClick={() => open("groupEdit", { name, term })}
        >
          改名 / 调色
        </button>
        {recurring.length > 0 && (
          <button
            className="primary grow"
            onClick={() =>
              ctx.confirm(
                `删除「${name}」整门课的 ${recurring.length} 段常规安排？` +
                  (singleCount
                    ? `${singleCount} 条单独的补课/调课安排将保留。`
                    : "删除后无法恢复。"),
                () =>
                  finish(
                    {
                      courses: data.courses.filter((c) => !ids.includes(c.id)),
                    },
                    singleCount ? `整门课已删除，已保留 ${singleCount} 条单次安排` : "整门课已删除",
                  ),
              )
            }
          >
            删除整门课
          </button>
        )}
      </div>
      {recurring.length === 0 && (
        <p className="manageHint">
          这门课目前只剩 {singleCount} 条单次补课/调课安排，点开其中一条可单独删除或改回常规排课。
        </p>
      )}
    </>
  );
}

function CourseDetailPanel({ ctx, x }) {
  const { data, now, open, finish, confirm } = ctx;
  const nameKey = courseNameKey(x);
  const xTerm = String(x.term || "");
  const groupRecords = data.courses.filter(
    (c) => courseNameKey(c) === nameKey && String(c.term || "") === xTerm,
  );
  const records = groupRecords.length ? groupRecords : [x];
  const recurring = recurringRecords(groupRecords.length ? groupRecords : x.date ? [] : [x]);
  const singleCount = Math.max(0, groupRecords.length - recurring.length);
  let planned = [];
  try {
    planned = schedule(records);
  } catch {
    planned = [];
  }
  const actual = skipRestDays(planned, data.calendar);
  const pausedByCalendar = Math.max(0, planned.length - actual.length);
  const total = actual.length;
  const done = actual.filter((e) => e.until < now).length;
  const ongoing = actual.find((e) => e.at <= now && now < e.until);
  const next = actual.find((e) => e.at > now);
  const progress = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const dayAt = x.on || x.date || "";
  const dateText = /^\d{4}-\d{2}-\d{2}$/.test(dayAt)
    ? `${dayAt.slice(0, 4)}年${md(dayAt)} ${wd(dayAt)}`
    : "周" + " 一二三四五六日"[x.day];
  const active = x.on ? activeTerm(x.on, data.calendar) : null;
  const weekNo = x.on && active ? week(x.on, active.start) : 0;
  const showWeek = weekNo >= 1 && !!active && weekNo <= active.weeks;
  const weeksLabel = x.weeks
    ? String(x.weeks).replace(/周$/, "") + " 周"
    : showWeek
      ? "第 " + weekNo + " 周"
      : x.date
        ? "单次安排"
        : "常规排课";
  const startMin = minutes(x.start);
  const endMin = minutes(x.end);
  const duration =
    Number.isFinite(startMin) && Number.isFinite(endMin) && endMin > startMin
      ? endMin - startMin
      : null;
  const otherToday = x.on
    ? (ctx.classes || ctx.all || [])
        .filter(
          (e) =>
            e.on === x.on &&
            !(e.id === x.id && e.start === x.start && e.end === x.end),
        )
        .sort((a, b) => a.at - b.at)
    : [];
  let nextLabel = "课程状态";
  let nextMain = total ? "本学期课程已结束" : "暂无排课信息";
  let nextSub = "";
  if (ongoing) {
    nextLabel = "正在上课中";
    nextMain = `${ongoing.start}–${ongoing.end} · ${shortRoom(ongoing.room) || "地点待定"}`;
    nextSub = next
      ? `下一次 ${md(next.on)} ${wd(next.on)} ${next.start}`
      : "之后暂无后续安排";
  } else if (next) {
    nextLabel = "下一次课";
    nextMain = `${md(next.on)} ${wd(next.on)} ${next.start}–${next.end}`;
    nextSub = [shortRoom(next.room) || "地点待定", next.teacher]
      .filter(Boolean)
      .join(" · ");
  }
  return (
    <div className="courseDetail">
      <div className={"courseHero c" + courseColorIndex(x)}>
        <div className="courseHeroTop">
          <i className="courseHeroDot" />
          <div className="grow">
            <h2>{x.name}</h2>
            <p className="courseHeroWhen">
              {dateText}
              {x.on && otherToday.length > 0
                ? ` · 当天 ${otherToday.length + 1} 节课`
                : ""}
            </p>
          </div>
        </div>
        <div className="courseHeroTime">
          <b>
            {x.start} – {x.end}
          </b>
          {duration && <em>{duration} 分钟</em>}
        </div>
      </div>

      <div className="courseFacts">
        <div className="courseFact wide">
          <span className="courseFactIcon">
            <MapPin size={17} />
          </span>
          <span className="grow">
            <small>上课地点</small>
            <b>{x.room || "教室未填写"}</b>
          </span>
        </div>
        <div className="courseFact">
          <span className="courseFactIcon">
            <UserRound size={17} />
          </span>
          <span className="grow">
            <small>任课教师</small>
            <b>{x.teacher || "未填写"}</b>
          </span>
        </div>
        <div className="courseFact">
          <span className="courseFactIcon">
            <CalendarDays size={17} />
          </span>
          <span className="grow">
            <small>上课周次</small>
            <b>{weeksLabel}</b>
          </span>
        </div>
      </div>

      <div className="card courseReminderCard">
        <CourseReminderSelect ctx={ctx} name={x.name} term={x.term} />
      </div>

      <div className="courseProgress">
        <div className="courseProgressHead">
          <b>本学期进度</b>
          <span>{total ? `已完成 ${done}/${total} 次` : "暂无排课"}</span>
        </div>
        {total > 0 && (
          <>
            <div className="courseProgressBar">
              <i style={{ width: progress + "%" }} />
            </div>
            <div className="courseProgressMeta">
              <span>已结束 {done} 次</span>
              <span>待上 {total - done} 次</span>
            </div>
          </>
        )}
        {pausedByCalendar > 0 && (
          <small className="coursePausedNote">
            校历休课已自动跳过 {pausedByCalendar} 次
          </small>
        )}
        <div className="courseNext">
          <Clock3 size={15} />
          <span className="grow">
            <b>{nextLabel}</b>
            <small>
              {nextMain}
              {nextSub ? " · " + nextSub : ""}
            </small>
          </span>
        </div>
      </div>

      {otherToday.length > 0 && (
        <div className="courseDayOther">
          <div className="courseSectionTitle">
            <b>当天其他课程</b>
            <small>{otherToday.length} 节</small>
          </div>
          <div className="courseDayList">
            {otherToday.slice(0, 4).map((c) => (
              <div className="courseDayItem" key={c.id + c.on}>
                <span className="courseDayTime">{c.start}</span>
                <span className="grow">
                  <b>{c.name}</b>
                  <small>{shortRoom(c.room) || "地点待定"}</small>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {x.skip?.length > 0 && (
        <div className="courseSkipList">
          <div className="courseSectionTitle">
            <b>停课记录</b>
            <small>{x.skip.length} 条</small>
          </div>
          <div className="courseDayList">
            {x.skip.map((d) => (
              <div className="courseSkipRow" key={d}>
                <span className="grow">{d} 已停课</span>
                <button
                  onClick={() =>
                    finish(
                      {
                        courses: data.courses.map((c) =>
                          c.id === x.id
                            ? { ...c, skip: c.skip.filter((s) => s !== d) }
                            : c,
                        ),
                      },
                      "已恢复原课次，请单独检查补课安排",
                    )
                  }
                >
                  恢复
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {groupRecords.length > 1 && (
        <button
          className="courseManageRow"
          onClick={() =>
            open("courseGroup", { name: x.name, term: x.term })
          }
        >
          <span className="grow">
            <b>整门课管理</b>
            <small>共 {groupRecords.length} 段安排 · 改名、调色或删除</small>
          </span>
          <ChevronRight size={17} />
        </button>
      )}

      <button
        className="soft courseShareBtn"
        onClick={() => {
          try {
            const canvas = buildCourseCard({
              name: x.name,
              time: `${x.start} – ${x.end}`,
              duration: duration ? `${duration} 分钟` : "",
              dateText,
              room: x.room,
              teacher: x.teacher,
              weeksLabel,
              progressText: total ? `本学期进度 · 已完成 ${done}/${total} 次` : "",
              progress,
            });
            const mode = shareCardCanvas(canvas, `信大校园-${x.name}.png`, x.name);
            ctx.tip(
              mode === "native"
                ? "已打开系统分享"
                : mode === "download"
                  ? "已保存课程图片"
                  : "生成课程图片失败",
            );
          } catch {
            ctx.tip("生成课程图片失败");
          }
        }}
      >
        生成课程分享卡
      </button>

      <div className={"courseActions" + (x.on ? "" : " single")}>
        <button className="primary" onClick={() => open("course", x)}>
          <Pencil size={14} />
          编辑安排
        </button>
        {x.on && (
          <>
            <button className="soft" onClick={() => open("move", x)}>
              单次调课
            </button>
            <button
              className="soft"
              onClick={() =>
                confirm("取消 " + x.on + " 这一次课？", () =>
                  finish({ courses: adjust(data.courses, x) }, "本次已停课"),
                )
              }
            >
              本次停课
            </button>
          </>
        )}
      </div>

      <div className="courseDeleteLinks">
        {groupRecords.length > 1 && recurring.length > 0 ? (
          <button
            className="courseDeleteLink"
            onClick={() =>
              confirm(
                `删除「${x.name}」整门课的 ${recurring.length} 段常规安排？` +
                  (singleCount
                    ? `${singleCount} 条单独的补课/调课安排将保留。`
                    : "删除后无法恢复。"),
                () =>
                  finish(
                    {
                      courses: data.courses.filter(
                        (c) => !recurring.some((r) => r.id === c.id),
                      ),
                    },
                    singleCount ? `整门课已删除，已保留 ${singleCount} 条单次安排` : "整门课已删除",
                  ),
              )
            }
          >
            删除整门课（{recurring.length} 段常规）
          </button>
        ) : (
          <button
            className="courseDeleteLink"
            onClick={() =>
              x.date
                ? confirm("仅删除这次单次调课安排？", () =>
                    finish(
                      { courses: data.courses.filter((c) => c.id !== x.id) },
                      "已删除这次单次安排",
                    ),
                  )
                : confirm("确定删除这门课程？", () =>
                    finish(
                      { courses: data.courses.filter((c) => c.id !== x.id) },
                      "课程已删除",
                    ),
                  )
            }
          >
            {x.date ? "删除这次单次安排" : "删除课程"}
          </button>
        )}
        {x.date && groupRecords.length > 1 && recurring.length > 0 && (
          <button
            className="courseDeleteLink"
            onClick={() =>
              confirm("仅删除这次单次调课安排？", () =>
                finish(
                  { courses: data.courses.filter((c) => c.id !== x.id) },
                  "已删除这次单次安排",
                ),
              )
            }
          >
            仅删除这次单次安排
          </button>
        )}
      </div>
    </div>
  );
}

function LifeAppInfoPanel({ ctx, appKey }) {
  const app = lifeApps[appKey];
  if (!app) return <p className="manageHint">入口不存在。</p>;
  function findInStore() {
    ctx.log({
      kind: appKey,
      id: Date.now().toString(36),
      title: app.label + " · " + app.name,
      at: Date.now(),
    });
    const ok = openAppMarket(app.pkg);
    ctx.dismiss();
    if (!ok) {
      ctx.openOfficial(
        "https://sj.qq.com/appdetail/" + app.pkg,
        app.name + " 官方下载页",
      );
      ctx.tip("未识别到系统应用商店，已跳转官方下载页");
    }
  }
  function openWechat() {
    const ok = window.Connect?.launch("com.tencent.mm");
    if (ok) {
      ctx.dismiss();
      ctx.tip("已打开微信，请搜索「7MA出行」小程序");
    } else {
      ctx.tip("未检测到已安装的微信");
    }
  }
  const isMiniProgram = appKey === "bike";
  return (
    <div className="lifeAppPanel">
      <div className="lifeAppHead">
        <b>{app.name}</b>
        <span className="pill">当前未安装</span>
      </div>
      <p>{app.description}</p>
      <div className="guideSummaryCard">
        <b>{isMiniProgram ? "使用微信小程序" : "为什么不直接跳网页下载？"}</b>
        <p>
          {isMiniProgram
            ? "「7MA 出行」通过微信小程序提供骑行服务，不需要单独安装 App。"
            : "饮水洗浴、洗衣与支付都依赖官方 App 内的账号和设备连接，下载请在手机自带应用商店完成，不在网页里绕弯。"}
        </p>
      </div>
      <div className="guideActions">
        {isMiniProgram ? (
          <>
            <button className="primary" onClick={openWechat}>
              打开微信
            </button>
            <button className="soft" onClick={findInStore}>
              未安装微信？在应用商店查找微信
            </button>
          </>
        ) : (
          <button className="primary" onClick={findInStore}>
            在手机应用商店中查找「{app.name}」
          </button>
        )}
        <button className="soft" onClick={() => ctx.dismiss()}>
          暂不打开
        </button>
        <small className="manageHint">
          应用商店调用的是手机自带商店应用（不跳浏览器）；仅当设备未内置商店时，回退到内嵌官方下载页。
        </small>
      </div>
    </div>
  );
}

function Panel({ ctx, kind, x }) {
  let { data, now, classes, open, finish, update, tip, confirm } = ctx;
  switch (kind) {
    case "term":
      return <Term ctx={ctx} />;
    case "course":
    case "move":
      return <CourseForm ctx={ctx} c={x} move={kind === "move"} />;
    case "import":
      return <Importer ctx={ctx} />;
    case "backup":
      return <BackupPanel ctx={ctx} />;
    case "settings":
      return <SettingsPanel ctx={ctx} />;
    case "security":
      return <SecurityPanel ctx={ctx} />;
    case "dataUpdate":
      return <DataUpdatePanel ctx={ctx} />;
    case "homeLayout":
      return <HomeLayoutPanel ctx={ctx} />;
    case "termReport":
      return <TermReportPanel ctx={ctx} />;
    case "search":
      return <SearchPanel ctx={ctx} />;
    case "privacyData":
      return <PrivacyHubPanel ctx={ctx} />;
    case "library":
      return <LibraryPanel ctx={ctx} />;
    case "guide":
      return <AcademicGuidePanel ctx={ctx} />;
    case "guideItem":
      return <GuideItemPanel ctx={ctx} id={x} />;
    case "lifeApp":
      return <LifeAppInfoPanel ctx={ctx} appKey={x} />;
    case "transport":
      return <TransportPanel ctx={ctx} />;
    case "health":
      return <HealthPanel ctx={ctx} />;
    case "noticeRemind":
      return <NoticeReminderPanel ctx={ctx} item={x} />;
    case "manage":
      return <ManagePanel ctx={ctx} />;
    case "courseGroup":
      return <CourseGroupPanel ctx={ctx} x={x} />;
    case "groupEdit":
      return <GroupForm ctx={ctx} x={x} />;
    case "event":
      return <CourseDetailPanel ctx={ctx} x={x} />;
    case "parcels":
      return <ParcelsPanel ctx={ctx} />;
    case "parcel":
      return <ParcelForm ctx={ctx} p={x} />;
    case "noticeDetail":
      return <NoticeDetailPanel ctx={ctx} item={x} />;
    case "weekPick":
      return <WeekPickerPanel ctx={ctx} />;
    case "package":
      x = data.parcels.find((p) => p.id === x.id) || x;
      return (
        <>
          <h2>
            {x.carrier} · {x.status}
          </h2>
          {x.code && (
            <button className="code" onClick={() => ctx.copy(x.code)}>
              {x.code}
              <Copy />
            </button>
          )}
          <p>{x.address || "未填地址"}</p>
          <div className="row">
            {x.address && (
              <button className="soft grow" onClick={() => ctx.copy(x.address)}>
                复制取件地址
              </button>
            )}
            <button
              className="soft grow"
              onClick={() => {
                const mapLink = CAMPUS_LINKS.find((item) => item.id === "map");
                if (mapLink) ctx.openCampus(mapLink);
              }}
            >
              打开校园地图
            </button>
          </div>
          {x.num && (
            <button className="line" onClick={() => ctx.copy(x.num)}>
              运单号 {x.num}
              <Copy />
            </button>
          )}
          <p>
            {x.note || "暂无物流备注"}
            {x.remind && x.status === "待取件"
              ? " · 提醒 " + when(x.remind)
              : ""}
          </p>
          <FreeTrack ctx={ctx} p={x} />
          {x.event && <small>来自本机通知，请核对取件信息。</small>}
          {x.log?.map((l) => (
            <small key={l.at}>
              {when(l.at)}　{l.status} ·{" "}
              {l.source || "本机记录"}
            </small>
          ))}
          <div className="row">
            <button className="soft grow" onClick={() => open("parcel", x)}>
              编辑快递
            </button>
            {x.status !== "已签收" && (
              <button className="primary grow" onClick={() => ctx.sign(x)}>
                标记已签收
              </button>
            )}
          </div>
          <button
            className="danger"
            onClick={() =>
              confirm("删除这个包裹及本机记录？", () =>
                finish(
                  { parcels: data.parcels.filter((p) => p.id !== x.id) },
                  "包裹已删除",
                ),
              )
            }
          >
            删除快递
          </button>
        </>
      );
    case "binding":
      return <NoticeSettings ctx={ctx} />;
    case "task":
      return <TaskForm ctx={ctx} kind={x || "日程"} />;
    case "taskEdit":
      return <TaskForm ctx={ctx} task={x} />;
    case "history":
      return (
        <>
          <Recent ctx={ctx} expanded />
          {data.history.length > 0 && (
            <button
              className="danger"
              onClick={() =>
                confirm("清空最近访问记录？", () =>
                  finish({ history: [] }, "已清空"),
                )
              }
            >
              清空最近访问
            </button>
          )}
        </>
      );
    case "alerts":
      return <AlertsPanel ctx={ctx} />;
    case "privacy":
      return <PrivacyHubPanel ctx={ctx} />;
    case "about":
      return (
        <>
          <div className="card aboutCard">
            <img src="/icon192.png" alt="" />
            <div>
              <h2>信大校园</h2>
              <small>NUIST Campus · v{APP_VERSION}</small>
            </div>
          </div>
          <p>
            面向南京信息工程大学学生的独立校园工具：聚合课表与教务导入、校历休课、取件提醒、官方地图、官网通知重点摘要与办事信息。
          </p>
          <Head>数据与边界</Head>
          <div className="card sourceNotes">
            <div><b>地图与通知</b><small>南信大官方地图与信息公告栏公开页面，内容以学校原文为准。</small></div>
            <div><b>校历与节假日</b><small>自动读取学校公开校历，休课日自动暂停课程与上课提醒。</small></div>
            <div><b>账号与隐私</b><small>不保存统一身份认证账号密码；课表、取件码与提醒仅存本机加密存储。</small></div>
            <div><b>开源说明</b><small>基于 MIT 许可的 nuist-connect 另起项目并独立重构；本项目同样遵循 MIT 开源协议。</small></div>
          </div>
        </>
      );
    case "confirm":
      return (
        <>
          <p>{x.message}</p>
          <div className="row">
            <button className="soft grow" onClick={ctx.back}>
              取消
            </button>
            <button className="primary grow" onClick={x.action}>
              确认
            </button>
          </div>
        </>
      );
    case "scores":
      return <ScoresPanel ctx={ctx} />;
    case "exams":
      return <ExamsPanel ctx={ctx} />;
    case "empty":
      return <ClassroomsPanel ctx={ctx} />;
    case "places":
      return <PlacesPanel ctx={ctx} />;
    case "onboard":
      return (
        <div className="onboardCard">
          <h2 className="eventTitle">欢迎使用信大校园</h2>
          <p className="manageHint">
            南京信息工程大学非官方学生工具，课表、提醒与成绩都只保存在本机，不保存账号密码。
          </p>
          <ul className="onboardList">
            <li>
              <i>1</i>
              <span>把课表带进来：教务系统一键导入，或 Excel / ICS 导入，支持自动配色与冲突提示。</span>
            </li>
            <li>
              <i>2</i>
              <span>首页看下一节课、校历休课与待办；校园页看官网通知、地图与常用服务。</span>
            </li>
            <li>
              <i>3</i>
              <span>桌面小组件与长按快捷方式可随时查看下一节课；登录教务后还能查成绩与考试安排。</span>
            </li>
          </ul>
          <div className="onboardActions">
            <button
              className="primary"
              onClick={() => {
                ctx.finish({ onboarded: true });
                ctx.open("import");
              }}
            >
              从教务导入课表
            </button>
            <button
              className="soft"
              onClick={() => {
                ctx.finish({ onboarded: true });
                ctx.go(2);
              }}
            >
              先逛逛校园
            </button>
            <button className="linkBtn" onClick={() => ctx.finish({ onboarded: true })}>
              跳过，直接开始
            </button>
          </div>
        </div>
      );
  }
}

export { Panel };

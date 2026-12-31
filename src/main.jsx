import React, { useState, useEffect, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  CalendarDays,
  Compass,
  UserRound,
  X,
  ChevronRight,
  Check,
  Timer,
  Clock3,
  Bell,
  History,
  BookOpen,
  ShieldCheck,
  ArrowLeft,
  Plus,
  Copy,
  Info,
  MapPin,
  Pencil,
} from "lucide-react";
import {
  LibraryPanel,
  AcademicGuidePanel,
  GuideItemPanel,
  TransportPanel,
  HealthPanel,
} from "./CampusInfo";
import { NoticeReminderPanel } from "./NoticeReminder";
import { NoticeDetailPanel } from "./NoticeDetail.jsx";
import { AlertsPanel } from "./AlertsPanel.jsx";
import { WeekPickerPanel } from "./ScheduleExtras.jsx";
import { when } from "./format.js";
import { toggleSavedNotice, isNoticeSaved, markNoticeRead } from "./notices-local.js";
import { FreeTrack, NoticeSettings } from "./ParcelTools.jsx";
import { mergeParcels } from "./free";
import { activeTerm, skipRestDays } from "./api-model";
import { load, save, erase } from "./store";
import {
  id,
  schedule,
  termFor,
  dateKey,
  md,
  wd,
  week,
  time,
  adjust,
  courseNameKey,
  groupCourses,
  uniqueCourseCount,
} from "./campus";
import { reminders, permission, syncNative, alertNow } from "./reminders";
import { lifeApps, launchLifeApp, openAppMarket, installedLifePackages } from "./adapters";
import { CAMPUS_LINKS, fetchNotices } from "./official";
import { fetchSchoolCalendar } from "./calendar-sync";
import {
  CourseForm,
  GroupForm,
  Importer,
  Term,
  ParcelForm,
  TaskForm,
  BackupPanel,
} from "./forms";
import { APP_VERSION } from "./version";
import { shortRoom, minutes } from "./timetable";
import { courseColorIndex } from "./colors";
import { Home, Profile, Recent, Head, ParcelsPanel, SettingsPanel } from "./pages";
import { Schedule } from "./SchedulePage.jsx";
import Campus from "./CampusPage.jsx";
import "./style.css";

const titles = {
  import: "导入课表",
  term: "校历与教学周",
  course: "添加课程",
  event: "课程详情",
  move: "单次调课",
  manage: "课程管理",
  courseGroup: "整门课管理",
  groupEdit: "整门课设置",
  backup: "备份与导出",
  settings: "设置",
  library: "图书馆助手",
  guide: "学业办事指南",
  guideItem: "办事指南详情",
  lifeApp: "校园生活服务",
  transport: "校园交通",
  health: "校医院与心理支持",
  noticeRemind: "通知提醒",
  noticeDetail: "通知详情",
  weekPick: "选择周次",
  parcel: "添加快递",
  parcels: "快递",
  package: "包裹详情",
  binding: "取件通知设置",
  history: "最近访问",
  alerts: "提醒中心",
  task: "新建提醒",
  privacy: "本地数据与隐私",
  about: "数据来源与关于",
  confirm: "确认操作",
};

function ManagePanel({ ctx }) {
  const { data, term, open } = ctx;
  const [scope, setScope] = useState("current");
  const currentTerm = String(term || "");
  const inCurrent = (c) => !c.term || String(c.term) === currentTerm;
  const scoped =
    scope === "current" ? data.courses.filter(inCurrent) : data.courses;
  const groups = groupCourses(scoped);
  const archived = uniqueCourseCount(data.courses.filter((c) => !inCurrent(c)));
  const pendingParcels = data.parcels.filter((p) => p.status === "待取件").length;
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
  const ids = records.map((r) => r.id);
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
      <div className="row">
        <button
          className="soft grow"
          onClick={() => open("groupEdit", { name, term })}
        >
          改名 / 调色
        </button>
        <button
          className="primary grow"
          onClick={() =>
            ctx.confirm(
              `删除「${name}」整门课共 ${records.length} 段安排？单独的补课安排将保留。`,
              () =>
                finish(
                  {
                    courses: data.courses.filter((c) => !ids.includes(c.id)),
                  },
                  "整门课已删除",
                ),
            )
          }
        >
          删除整门课
        </button>
      </div>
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
        {groupRecords.length > 1 ? (
          <button
            className="courseDeleteLink"
            onClick={() =>
              confirm(
                `删除「${x.name}」整门课（共 ${groupRecords.length} 段安排）？单独的补课安排将保留。`,
                () =>
                  finish(
                    {
                      courses: data.courses.filter(
                        (c) => !groupRecords.some((r) => r.id === c.id),
                      ),
                    },
                    "整门课已删除",
                  ),
              )
            }
          >
            删除整门课（{groupRecords.length} 段）
          </button>
        ) : (
          <button
            className="courseDeleteLink"
            onClick={() =>
              confirm("确定删除这门课程？", () =>
                finish(
                  { courses: data.courses.filter((c) => c.id !== x.id) },
                  "课程已删除",
                ),
              )
            }
          >
            删除课程
          </button>
        )}
        {x.date && groupRecords.length > 1 && (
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
      ctx.tip("当前设备未识别到系统应用商店，已改为内嵌打开下载页");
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
      return (
        <>
          <p>
            信大校园是独立开发的校园工具，非学校官方应用。课表、包裹、访问记录及通知缓存均保存在当前设备本地加密存储中；清除应用或浏览器数据会将这些内容删除。
          </p>
          <p>
            校园地图与通知公告直接读取学校官网公开页面，通知内容以官网原文为准；打开外部链接后适用对应网站的隐私政策。取件通知仅在授权后于手机本地识别，不会上传取件码或运单号。应用不读取、不保存统一身份认证账号密码。
          </p>
          <p>
            Android 版「清除全部本地数据」还会一并清除教务窗口登录 Cookie、取件通知监听缓存和已排好的系统提醒。
          </p>
          <button
            className="danger"
            onClick={() =>
              confirm(
                "永久删除本机课表、包裹、记录、提醒、偏好及教务登录态？此操作无法撤销。",
                () => {
                  window.Connect?.setParcelOptions?.(false, false, true);
                  erase();
                },
              )
            }
          >
            清除全部本地数据
          </button>
        </>
      );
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
  }
}

function App({ seed }) {
  useEffect(() => {
    window.startupReady();
  }, []);
  let [data, set] = useState(seed),
    [now, tick] = useState(Date.now),
    [page, tab] = useState(0),
    [stack, push] = useState([]),
    [selected, select] = useState(dateKey(new Date())),
    [themeMode, setThemeMode] = useState("light"),
    [toast, tell] = useState(""),
    [keyboard, setKeyboard] = useState(false),
    [failed, fail] = useState(false);
  const [installedPkgs, setInstalledPkgs] = useState(() => installedLifePackages());
  useEffect(() => {
    if (page === 3) setInstalledPkgs(installedLifePackages());
  }, [page]);
  let timer = useRef(),
    last = useRef(Date.now()),
    calendarFetch = useRef(null),
    lastBarsMode = useRef(""),
    dataRef = useRef(data),
    sheet = useRef();
  dataRef.current = data;
  useEffect(() => {
    // 一次性剔除旧版本遗留的无用字段（如已淘汰的承运商编码目录），避免继续写入本地加密库。
    set((d) => {
      if (!d.directory && d.adaptive === undefined) return d;
      const { directory, adaptive, ...rest } = d;
      return rest;
    });
    function onFocusIn(e) {
      if (e.target?.matches?.("input, textarea, select")) setKeyboard(true);
    }
    function onFocusOut() {
      setTimeout(() => {
        if (!document.activeElement?.matches?.("input, textarea, select")) setKeyboard(false);
      }, 80);
    }
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);
  function ensureCalendar(force = false) {
    const cal = data.calendar;
    const fresh =
      cal?.terms?.length &&
      cal?.counts?.length &&
      cal.rest &&
      Date.now() - (cal.synced || 0) < 7 * 86400000;
    if (!force && fresh) return Promise.resolve(cal);
    if (calendarFetch.current) return calendarFetch.current;
    calendarFetch.current = fetchSchoolCalendar()
      .then((c) => {
        if (!c?.terms?.length || !c?.counts?.length)
          throw Error("未能获取有效校历");
        const next = { ...c, synced: c.synced || Date.now() };
        set((d) => ({ ...d, calendar: next }));
        return next;
      })
      .finally(() => {
        calendarFetch.current = null;
      });
    return calendarFetch.current;
  }
  useEffect(() => {
    const saved = data.noticeCache?.student;
    if (saved && Date.now() - saved.at < 30 * 60 * 1000) return;
    let stop = false;
    fetchNotices("student")
      .then((items) => {
        if (stop) return;
        set((d) => ({
          ...d,
          noticeCache: {
            ...(d.noticeCache || {}),
            student: { at: Date.now(), items },
          },
        }));
      })
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, []);
  // 校历只自动读取：没有数据、旧数据缺少节假日信息或超过 7 天时后台更新一次。
  useEffect(() => {
    const cal = data.calendar;
    if (
      cal?.terms?.length &&
      cal?.counts?.length &&
      cal.rest &&
      Date.now() - (cal.synced || 0) < 7 * 86400000
    )
      return;
    const timer = setTimeout(() => {
      ensureCalendar().catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, []);
  let today = dateKey(new Date(now)),
    term = activeTerm(today, data.calendar)?.start || data.calendar?.terms?.[0] || termFor(today);
  let all = useMemo(() => schedule(data.courses), [data.courses]);
  let classes = useMemo(
    () => skipRestDays(all, data.calendar),
    [all, data.calendar],
  );
  let alarms = useMemo(() => reminders(data, classes), [data, classes]);
  let due = alarms.some((t) => t.at <= now && !t.label.startsWith("上课"));
  let top = stack[stack.length - 1];
  function tip(s) {
    tell(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => tell(""), 3000);
  }
  const importing = useRef(false);
  useEffect(() => {
    const bridge = window.Connect;
    if (!bridge?.parcelEvents) return;
    function receive() {
      if (document.hidden) return;
      if (bridge.goParcels()) {
        push([{ kind: "parcels" }]);
      }
      if (importing.current) return;
      let incoming = JSON.parse(bridge.parcelEvents());
      if (!incoming.length) return;
      importing.current = true;
      set((d) => ({
        ...d,
        parcels: mergeParcels(d.parcels, incoming),
        pendingAck: incoming.map((t) => t.event),
      }));
    }
    receive();
    const handle = setInterval(receive, 2600);
    document.addEventListener("visibilitychange", receive);
    return () => {
      clearInterval(handle);
      document.removeEventListener("visibilitychange", receive);
    };
  }, []);
  function update(delta) {
    set((d) => ({ ...d, ...delta }));
  }
  function open(kind, x) {
    push((s) => [...s, { kind, x }]);
  }
  function back() {
    push((s) => s.slice(0, -1));
  }
  function finish(delta, message) {
    update(delta);
    push([]);
    if (message) tip(message);
  }
  function go(i, date) {
    if (i === 1) select(date || today);
    tab(i);
    window.scrollTo(0, 0);
  }
  function log(h) {
    set((d) => {
      const same = (x) =>
        h.url && x.url
          ? x.url === h.url
          : x.kind === h.kind && x.title === h.title;
      return {
        ...d,
        history: [h, ...d.history.filter((x) => !same(x))].slice(0, 80),
        uses: h.kind
          ? { ...d.uses, [h.kind]: (d.uses[h.kind] || 0) + 1 }
          : d.uses,
      };
    });
  }
  function openOfficial(url, title, kind = "link") {
    if (typeof url !== "string" || !url) return;
    log({
      kind,
      id: id(),
      title: title || "校园服务",
      url,
      at: Date.now(),
    });
    if (url.startsWith("http://") || url.startsWith("https://")) {
      if (window.Connect?.openSite && window.Connect.openSite(url, title || ""))
        return;
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    if (/^(tel|mailto|sms):/i.test(url)) {
      window.location.href = url;
      return;
    }
    tip("不支持的链接格式");
  }
  function downloadPdf(url, name) {
    if (!url) return;
    try {
      if (window.Connect?.downloadFile?.(url, name || "")) return;
    } catch {}
    openOfficial(url, name || "官方资料", "pdf");
  }
  function openCampus(item) {
    if (!item) return;
    if (item.id === "bulletin") {
      go(2);
      return;
    }
    if (item.id === "library") {
      open("library");
      return;
    }
    if (item.id === "calendar") {
      open("term");
      return;
    }
    openOfficial(item.url, item.label, item.id);
  }
  function openLife(key) {
    const app = lifeApps[key];
    if (!app) return;
    const installed = installedLifePackages();
    setInstalledPkgs(installed);
    if (app.pkg && installed.has(app.pkg) && launchLifeApp(key)) {
      log({
        kind: key,
        id: id(),
        title: app.label + " · " + app.name,
        at: Date.now(),
      });
      if (key === "bike" && window.Connect)
        tip("已打开微信，请在微信内搜索「7MA出行」小程序");
      return;
    }
    open("lifeApp", key);
  }
  function cacheNotices(category, payload) {
    set((d) => ({
      ...d,
      noticeCache: { ...(d.noticeCache || {}), [category]: payload },
    }));
  }
  function sign(p) {
    update({
      parcels: data.parcels.map((x) =>
        x.id === p.id
          ? {
              ...p,
              status: "已签收",
              remind: 0,
              log: [{ at: Date.now(), status: "已签收" }, ...(p.log || [])],
            }
          : x,
      ),
    });
    tip("已签收，可在包裹详情中修改");
  }
  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      tip("已复制");
    } catch {
      tip("请长按内容复制");
    }
  }
  function markRead(item) {
    const key = item?.id || item?.url;
    if (!key) return;
    set((d) =>
      (d.readNotices || []).includes(key)
        ? d
        : { ...d, readNotices: markNoticeRead(d.readNotices, key) },
    );
  }
  function markAllRead(ids) {
    set((d) => {
      const set = new Set(d.readNotices || []);
      for (const key of ids || []) if (key) set.add(key);
      return { ...d, readNotices: [...set].slice(0, 1000) };
    });
    tip("当前列表已全部标为已读");
  }
  function toggleSaveNotice(item) {
    const was = isNoticeSaved(dataRef.current.savedNotices, item);
    set((d) => ({
      ...d,
      savedNotices: toggleSavedNotice(d.savedNotices, item),
    }));
    tip(was ? "已取消收藏" : "已收藏到「我的收藏」");
  }
  function openNotice(item) {
    if (!item?.url) return;
    markRead(item);
    log({
      kind: "notice",
      id: item.id || item.url,
      title: item.title,
      url: item.url,
      at: Date.now(),
    });
    open("noticeDetail", item);
  }
  async function shareNotice(item) {
    const text = `${item.title || "校园通知"}\n${item.url || ""}`.trim();
    try {
      if (window.Connect?.shareText) {
        window.Connect.shareText(item.title || "校园通知", text);
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: item.title || "校园通知", text });
        return;
      }
    } catch {
      // 用户取消系统分享时无需报错。
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      tip("已复制通知标题与链接，可直接粘贴分享");
    } catch {
      tip("请复制上方原文链接进行分享");
    }
  }
  function completeTask(taskId) {
    set((d) => ({
      ...d,
      tasks: (d.tasks || []).map((t) => (t.id === taskId ? { ...t, done: true } : t)),
    }));
    tip("已完成这条提醒");
  }
  function deleteTask(taskId) {
    set((d) => ({ ...d, tasks: (d.tasks || []).filter((t) => t.id !== taskId) }));
    tip("已删除提醒");
  }
  function clearDoneTasks() {
    set((d) => ({ ...d, tasks: (d.tasks || []).filter((t) => !t.done) }));
    tip("已清理已完成记录");
  }
  function removeNoticeReminder(reminderId) {
    set((d) => ({
      ...d,
      noticeReminders: (d.noticeReminders || []).filter((r) => r.id !== reminderId),
    }));
    tip("已移除通知提醒");
  }
  function cancelParcelReminder(parcelId) {
    set((d) => ({
      ...d,
      parcels: (d.parcels || []).map((p) => (p.id === parcelId ? { ...p, remind: 0 } : p)),
    }));
    tip("已取消该包裹的提醒");
  }
  function addQuickTask(title, kind, offsetMs) {
    permission().catch(() => {});
    set((d) => ({
      ...d,
      tasks: [{ id: id(), kind, title, at: Date.now() + offsetMs }, ...(d.tasks || [])],
    }));
    tip(`已添加「${title}」`);
  }
  function handleRoute(route) {
    if (!route) return;
    if (route.startsWith("schedule:")) {
      const date = route.slice(9);
      select(/^\d{4}-\d{2}-\d{2}$/.test(date) ? date : dateKey(new Date()));
      tab(1);
      window.scrollTo(0, 0);
      return;
    }
    if (route.startsWith("panel:")) {
      const kind = route.slice(6);
      if (kind === "parcels" || kind === "alerts") {
        push([{ kind }]);
        return;
      }
    }
    if (route.startsWith("parcel:")) {
      const pid = decodeURIComponent(route.slice(7));
      const parcel = (dataRef.current.parcels || []).find((p) => String(p.id) === pid);
      push(parcel ? [{ kind: "package", x: parcel }] : [{ kind: "parcels" }]);
      return;
    }
    if (route.startsWith("notice:")) {
      const url = decodeURIComponent(route.slice(7));
      const d = dataRef.current;
      const rem = (d.noticeReminders || []).find((r) => r.url === url);
      const cached = Object.values(d.noticeCache || {})
        .flatMap((c) => (Array.isArray(c?.items) ? c.items : []))
        .find((i) => i.url === url);
      const item =
        cached || {
          id: url,
          title: rem?.title || "校园通知",
          url,
          date: rem?.sourceDate || "",
        };
      markRead(item);
      push([{ kind: "noticeDetail", x: item }]);
    }
  }
  useEffect(() => {
    function pollRoute() {
      try {
        const route = window.Connect?.consumeRoute?.();
        if (route) handleRoute(route);
      } catch {}
    }
    pollRoute();
    const timer = setInterval(pollRoute, 1200);
    document.addEventListener("visibilitychange", pollRoute);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", pollRoute);
    };
  }, []);
  let ctx = {
    data,
    now,
    today,
    term,
    selected,
    select,
    all,
    classes,
    ensureCalendar,
    themeMode,
    open,
    go,
    update,
    tip,
    finish,
    back,
    copy,
    log,
    sign,
    openOfficial,
    openWeb: openOfficial,
    downloadPdf,
    openCampus,
    installedPkgs,
    openLife,
    cacheNotices,
    dismiss: () => push([]),
    markRead,
    markAllRead,
    toggleSaveNotice,
    openNotice,
    shareNotice,
    completeTask,
    deleteTask,
    clearDoneTasks,
    removeNoticeReminder,
    cancelParcelReminder,
    addQuickTask,
    due,
    alarms,
    confirm: (message, action) => open("confirm", { message, action }),
  };
  useEffect(() => {
    let i = setInterval(() => tick(Date.now()), 4000);
    return () => clearInterval(i);
  }, []);
  useEffect(() => {
    const { pendingAck, directory, adaptive, ...snapshot } = data;
    save(snapshot)
      .then(() => {
        fail(false);
        if (pendingAck) {
          window.Connect?.parcelAck(JSON.stringify(pendingAck));
          importing.current = false;
          set((d) =>
            d.pendingAck === pendingAck ? { ...d, pendingAck: undefined } : d,
          );
        }
      })
      .catch(() => {
        fail(true);
        importing.current = false;
      });
    syncNative(alarms);
  }, [data]);
  useEffect(() => {
    for (let t of alarms)
      if (t.at <= now && t.at > last.current) {
        tip((t.title || t.label) + " · 时间到了");
        alertNow(t).catch(() => {});
      }
    last.current = now;
  }, [now]);
  useEffect(() => {
    const dark = matchMedia("(prefers-color-scheme:dark)");
    function systemMode() {
      try {
        const nativeMode = window.Connect?.systemTheme?.();
        if (nativeMode === "dark" || nativeMode === "light") return nativeMode;
      } catch {}
      return dark.matches ? "dark" : "light";
    }
    function apply() {
      const mode = data.theme === "auto" ? systemMode() : data.theme;
      document.documentElement.dataset.mode = mode;
      document.documentElement.style.colorScheme = mode;
      setThemeMode(mode);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", mode === "dark" ? "#101512" : "#f4f0e6");
      try {
        if (lastBarsMode.current !== mode || lastBarsMode.current === "") {
          window.Connect?.setSystemBars?.(mode === "dark");
          lastBarsMode.current = mode;
        }
      } catch {}
    }
    apply();
    const poll = setInterval(apply, 2000);
    if (dark.addEventListener) dark.addEventListener("change", apply);
    else dark.addListener(apply);
    document.addEventListener("visibilitychange", apply);
    return () => {
      clearInterval(poll);
      if (dark.removeEventListener) dark.removeEventListener("change", apply);
      else dark.removeListener(apply);
      document.removeEventListener("visibilitychange", apply);
    };
  }, [data.theme]);
  useEffect(() => {
    document.body.style.overflow = top ? "hidden" : "";
    window.goBack = () => {
      if (top) {
        back();
        return true;
      }
      if (page) {
        go(0);
        return true;
      }
      return false;
    };
    function key(e) {
      if (e.key === "Escape") window.goBack();
    }
    document.addEventListener("keydown", key);
    if (sheet.current) {
      sheet.current.scrollTop = 0;
      sheet.current
        .querySelector(".bar button")
        ?.focus({ preventScroll: true });
    }
    return () => document.removeEventListener("keydown", key);
  }, [top, page]);
  let Page = [Home, Schedule, Campus, Profile][page];
  return (
    <>
      <main className="pageMain" inert={!!top}>
        <Page ctx={ctx} />
      </main>
      <nav inert={!!top} className={keyboard ? "kbdHide" : ""}>
        <i className="dockThumb" style={{ transform: `translateX(${page * 100}%)` }} />
        {[House, CalendarDays, Compass, UserRound].map((Icon, i) => (
          <button
            key={i}
            className={i === page ? "active" : ""}
            onClick={() => go(i)}
          >
            <span>
              <Icon size={20} strokeWidth={i === page ? 2.4 : 2} />
            </span>
            {["首页", "课表", "校园", "我的"][i]}
          </button>
        ))}
      </nav>
      {top && (
        <div
          className="scrim"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) push([]);
          }}
        >
          <section
            className="sheet"
            role="dialog"
            aria-modal="true"
            ref={sheet}
          >
            <i className="sheetGrabber" />
            <div className="bar">
              {stack.length > 1 && (
                <button className="circle" aria-label="返回" onClick={back}>
                  <ArrowLeft size={18} />
                </button>
              )}
              <h2>
                {top.x?.id && top.kind === "course"
                  ? "编辑课程"
                  : top.x?.id && top.kind === "parcel"
                    ? "编辑快递"
                    : titles[top.kind]}
              </h2>
              <button
                className="circle"
                aria-label="关闭"
                onClick={() => push([])}
              >
                <X size={18} />
              </button>
            </div>
            <Panel key={stack.length + top.kind} ctx={ctx} {...top} />
          </section>
        </div>
      )}
      {(toast || failed) && (
        <div className="toast" role="status" key={failed ? "__failed" : toast}>
          <Info size={15} />
          <span>{failed ? "本机保存失败，请检查存储空间" : toast}</span>
        </div>
      )}
    </>
  );
}

load()
  .then((seed) =>
    createRoot(document.getElementById("root"), {
      onUncaughtError: (err, info) => {
        try { window.__lastCrash = String(err?.stack || err) + "\n" + String(info?.componentStack || ""); } catch {}
        console.error("信大校园界面异常", err, info?.componentStack);
        window.startupFailed("UI");
      },
    }).render(<App seed={seed} />),
  )
  .catch((e) => {
    console.error(e);
    window.startupFailed("DATA");
  });
if (import.meta.env.PROD && !window.Connect && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(console.error);

import React, { useState, useRef, useEffect } from "react";
import {
  Bell,
  Bike,
  GlassWater,
  ClipboardCheck,
  WashingMachine,
  CalendarDays,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Clock3,
  Plus,
  Package,
  ArrowUpRight,
  FileUp,
  History,
  ShieldCheck,
  Sun,
  Moon,
  Monitor,
  Settings2,
  Copy,
  Check,
  Search,
  ArrowRight,
  Timer,
  Map,
  Megaphone,
  Library,
  Mail,
  Compass,
  CalendarRange,
  BriefcaseBusiness,
  Wifi,
  BookOpen,
  Info,
  GraduationCap,
  Save,
  Globe,
  List,
  CalendarClock,
  AlarmClockCheck,
  DoorOpen,
  MapPin,
  RefreshCw,
  Lock,
} from "lucide-react";
import {
  campus,
  md,
  wd,
  add,
  day,
  monday,
  week,
  until,
  dateKey,
  uniqueCourseCount,
  diff,
  stamp,
  time,
} from "./campus";
import { APP_VERSION } from "./version";
import { readUpdateCache, compareVersions } from "./update-check.js";
import { NoticeEntry } from "./ParcelTools.jsx";
import {
  activeTerm,
  calendarInsight,
  calendarHeadline,
  restName,
  restHint,
} from "./api-model";
import { lifeApps, statuses } from "./adapters";
import { CAMPUS_LINKS } from "./official";
import { permission, pendingReminderCount } from "./reminders";
import { PERIODS, GRID_ROWS, layoutWeek, shortRoom } from "./timetable";
import { courseColorIndex } from "./colors";
import { countdownText, weekRhythmSummary } from "./insights";
import { when } from "./format";
import { WeekPulse } from "./ScheduleExtras.jsx";
import { MORNING_BRIEF_OPTIONS, morningBriefLabel } from "./morning-brief.js";
import { EXAM_LEAD_OPTIONS } from "./reminder-prefs.js";
import { buildCalendarMilestones, milestoneCountdownText } from "./calendar-milestones.js";
import { normalizeHomeLayout, hasMoreModules } from "./home-layout.js";
import { taskDueAt } from "./recurrence.js";
import { NotificationStatusRow, ReminderDiagnosticsCard } from "./ReminderHealth.jsx";

const linkIcons = {
  map: Map,
  school: GraduationCap,
  portal: Compass,
  calendar: CalendarRange,
  library: Library,
  mail: Mail,
  notice: Megaphone,
  vpn: Wifi,
  jobs: BriefcaseBusiness,
  website: Globe,
  water: GlassWater,
  wash: WashingMachine,
  learn: ClipboardCheck,
  bike: Bike,
};

export function LinkIcon({ kind, tone, size = 24 }) {
  const Icon = linkIcons[kind] || Compass;
  return (
    <span className={"tile " + (tone || kind)}>
      <Icon size={size} strokeWidth={2} />
    </span>
  );
}

export function Head({ children, action, onClick }) {
  return (
    <div className="section">
      <h2>{children}</h2>
      {action && (
        <button onClick={onClick}>
          {action}
          <ChevronRight size={15} />
        </button>
      )}
    </div>
  );
}

export function Empty({ icon: Icon, title, desc, children }) {
  return (
    <div className="empty">
      <Icon size={30} />
      <b>{title}</b>
      <small>{desc}</small>
      {children}
    </div>
  );
}

export function CourseRow({ ctx, c, onOpen }) {
  const past = c.until <= ctx.now;
  const live = c.at <= ctx.now && ctx.now < c.until;
  return (
    <button
      className={["courseRow", "c" + courseColorIndex(c), live ? "live" : "", past ? "past" : ""]
        .filter(Boolean)
        .join(" ")}
      onClick={() => (onOpen ? onOpen(c) : ctx.open("event", c))}
    >
      <span className="lessonTime">
        <b>{c.start}</b>
        <small>{c.end}</small>
      </span>
      <span className="grow">
        <b>{c.name}</b>
        <small>
          {[shortRoom(c.room), c.teacher, c.date ? "单次" : c.weeks ? c.weeks + "周" : ""]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </span>
      {live ? <em className="liveTag">上课中</em> : <ChevronRight size={17} />}
    </button>
  );
}

export function Recent({ ctx, expanded = false }) {
  const list = ctx.data.history.slice(0, expanded ? 80 : 3);
  if (!list.length)
    return (
      <div className="blank">
        <History size={18} />
        打开校园服务后，最近访问会显示在这里
      </div>
    );
  return (
    <div>
      {list.map((h) => {
        const link = CAMPUS_LINKS.find((x) => x.id === h.kind);
        const app = lifeApps[h.kind];
        return (
          <button
            key={h.id}
            className="line"
            onClick={() => {
              if (link) ctx.openCampus(link);
              else if (app) ctx.openLife(h.kind);
              else if (h.kind === "notice" && h.url)
                ctx.open("noticeDetail", { ...h, id: h.id || h.url });
              else if (h.url) ctx.openOfficial(h.url, h.title);
            }}
          >
            {link ? (
              <LinkIcon kind={link.icon} tone={link.tone} size={19} />
            ) : app ? (
              <LinkIcon kind={app.icon} tone={h.kind} size={19} />
            ) : (
              <History size={18} />
            )}
            <span className="grow">{h.title}</span>
            <small>{md(dateKey(new Date(h.at)))}</small>
            <ChevronRight size={15} />
          </button>
        );
      })}
    </div>
  );
}

function CalendarCard({ ctx }) {
  const cal = ctx.data.calendar;
  const insight = calendarInsight(cal, ctx.today);
  const restTip = restHint(cal, ctx.today);
  const milestones = buildCalendarMilestones(
    cal,
    ctx.today,
    ctx.data.eduExams?.rows || [],
  );
  const head = insight
    ? calendarHeadline(insight)
    : (() => {
        const w = week(ctx.today, ctx.term);
        const inTerm = w > 0 && w <= 20;
        return {
          title: inTerm ? "第 " + w + " 周" : "教学周外",
          subtitle: "校历暂未读取，点按查看",
          meta: "将自动读取学校公开校历",
          progress: inTerm ? Math.max(3, Math.min(100, Math.round((w / 20) * 100))) : 0,
        };
      })();
  return (
    <button
      className="calendarCard card"
      onClick={() => ctx.open("term")}
      aria-label="校历解读，查看详情"
    >
      <div className="calHead">
        <span className="calIcon">
          <CalendarRange size={19} />
        </span>
        <span className="grow">
          <b>校历解读</b>
          <small>
            {insight
              ? insight.schoolYear + " · " + insight.termName
              : "南信大校历"}
          </small>
        </span>
        <span className="calAction">
          <ChevronRight size={17} />
        </span>
      </div>
      <div className="calMain">
        <b>{head.title}</b>
        <span>{head.subtitle}</span>
      </div>
      <div className="calBar">
        <i style={{ width: head.progress + "%" }} />
      </div>
      <small className="calMeta">{head.meta}</small>
      {restTip && (
        <small className={"calRestHint" + (restTip.kind === "today" ? " live" : "")}>
          <CalendarDays size={12} />
          {restTip.text}
        </small>
      )}
      {milestones.length > 0 && (
        <div className="calMilestones">
          {milestones.slice(0, 3).map((m) => (
            <span className={"calMilestone " + m.kind} key={m.kind}>
              <b>{m.title}</b>
              <em>{milestoneCountdownText(m)}</em>
              <small>{m.sub}</small>
            </span>
          ))}
        </div>
      )}
    </button>
  );
}

function heroDayText(hero, today) {
  return hero.on === today ? "今天" : hero.on === add(today, 1) ? "明天" : md(hero.on);
}

/** 重要倒计时：来自考试安排、考试任务与通知提醒，展示最近 3 条。 */
function CountdownCard({ ctx }) {
  const { data, today, now, open } = ctx;
  const items = [];
  const examKeys = new Set();
  for (const e of data.eduExams?.rows || []) {
    if (!e?.date || e.date < today) continue;
    const title = e.name + " 考试";
    examKeys.add(title + "|" + e.date);
    items.push({
      key: "exam-" + e.id,
      kind: "考试",
      title,
      date: e.date,
      start: e.start,
      target: stamp(e.date, e.start),
      route: () => open("exams"),
    });
  }
  for (const r of data.noticeReminders || []) {
    if (!r?.url || !Number.isFinite(Number(r.at))) continue;
    const d = dateKey(new Date(r.at));
    if (d < today) continue;
    items.push({
      key: "notice-" + (r.id || r.url),
      kind: "通知截止",
      title: r.title,
      date: d,
      start: time(new Date(r.at)),
      target: Number(r.at),
      route: () =>
        open("noticeDetail", { id: r.url, title: r.title, url: r.url, date: r.sourceDate || "" }),
    });
  }
  for (const t of data.tasks || []) {
    if (!t || t.done || t.kind !== "考试" || !(Number(t.at) > now)) continue;
    const d = dateKey(new Date(t.at));
    // 考试面板里的考试加入提醒后，不再重复显示同一条考试倒计时。
    if (examKeys.has(t.title + "|" + d)) continue;
    items.push({
      key: "task-" + t.id,
      kind: "考试",
      title: t.title,
      date: d,
      start: time(new Date(t.at)),
      target: Number(t.at),
      route: () => open("alerts"),
    });
  }
  const soon = items.sort((a, b) => a.target - b.target).slice(0, 3);
  if (!soon.length) return null;
  return (
    <>
      <Head action="提醒中心" onClick={() => open("alerts")}>
        重要倒计时
      </Head>
      <div className="card countdownCard">
        {soon.map((it) => {
          const days = diff(it.date, today);
          return (
            <button className="line countdownRow" key={it.key} onClick={it.route}>
              <span className="countdownDays">
                <b>{days === 0 ? "今天" : days}</b>
                <small>{days === 0 ? "" : "天后"}</small>
              </span>
              <span className="grow">
                {it.title}
                <small>
                  {md(it.date)}
                  {it.start ? " " + it.start : ""} · {it.kind}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          );
        })}
      </div>
    </>
  );
}

export function Home({ ctx }) {
  const { now, today, classes, data, open, go } = ctx;
  const layout = normalizeHomeLayout(data.homeLayout);
  const [showMore, setShowMore] = useState(false);
  useEffect(() => {
    setShowMore(layout.moreOpen);
  }, [layout.moreOpen]);
  const todayRest = restName(data.calendar, today);
  const next = classes.find((c) => c.at > now);
  const current = classes.find((c) => c.at <= now && now < c.until);
  const hero = current || next;
  const pending = data.parcels.filter((p) => p.status === "待取件");
  const transit = data.parcels.filter((p) => p.status === "运输中").length;
  const tasks = [
    ...data.tasks.filter((t) => !t.done).map((t) => ({ ...t, at: taskDueAt(t) })),
    ...(data.noticeReminders || []),
  ]
    .sort((a, b) => a.at - b.at)
    .slice(0, 2);
  const todayCourses = classes.filter((c) => c.on === today);
  const shownToday = todayCourses.slice(0, 3);
  const hour = new Date(now).getHours();
  const greeting =
    hour < 6 ? "夜深了" : hour < 11 ? "早上好" : hour < 14 ? "中午好" : hour < 18 ? "下午好" : "晚上好";
  const weekSummary = weekRhythmSummary(classes, monday(today), data.calendar, now);
  const nextMilestone = buildCalendarMilestones(
    data.calendar,
    today,
    data.eduExams?.rows || [],
  )[0];
  const hasMore = hasMoreModules(layout);
  const moreTitle =
    layout.week && layout.calendar && layout.countdown
      ? "本周节奏 · 校历与节点 · 重要倒计时"
      : layout.moreOrder
          .filter((k) => layout[k])
          .map((k) =>
            k === "week" ? "本周节奏" : k === "calendar" ? "校历与节点" : "重要倒计时",
          )
          .join(" · ");
  const moreSummary =
    [
      layout.week
        ? weekSummary.total
          ? "本周 " + weekSummary.total + " 节"
          : weekSummary.freeDays === 7
            ? "本周暂无课程"
            : ""
        : "",
      layout.calendar && nextMilestone
        ? nextMilestone.title + " " + milestoneCountdownText(nextMilestone)
        : "",
      layout.countdown && !layout.week && !layout.calendar ? "考试与截止倒计时" : "",
    ]
      .filter(Boolean)
      .join(" · ") || "展开查看";

  return (
    <>
      <header className="homeHeader">
        <div className="brandMark">
          <img src="/icon192.png" alt="" />
        </div>
        <div className="grow">
          <small>NUIST CAMPUS</small>
          <h1>信大校园</h1>
        </div>
        <button
          className="circle"
          aria-label="自定义首页布局"
          onClick={() => open("homeLayout")}
        >
          <List size={18} />
        </button>
        <button
          className={"circle alertBell" + (ctx.due ? " ringing" : "")}
          aria-label="提醒中心"
          onClick={() => open("alerts")}
        >
          <Bell size={20} />
          {(tasks.length > 0 || ctx.due) && <i />}
        </button>
      </header>

      <div className="dateBar">
        <span className="dateMain">
          <strong>{md(today)}</strong>
          <small>{wd(today)}</small>
        </span>
        <span className="greetText">{greeting}</span>
      </div>

      <button
        className="homeSearch"
        onClick={() => open("search")}
        aria-label="全局搜索课程、通知、地点与功能"
      >
        <Search size={17} />
        <span>搜索课程、通知、地点与功能</span>
        <ChevronRight size={16} />
      </button>

      <div className="homeFlow">
      {todayRest && (
        <div className="homeRestNotice" style={{ order: -1 }}>
          <CalendarDays size={16} />
          <span className="grow">
            <b>今天校历休课 · {todayRest}</b>
            <small>今日课程和上课提醒已自动暂停</small>
          </span>
        </div>
      )}

      <button
        className={"nextCard" + (hero ? "" : " empty") + (current ? " live" : "")}
        style={{ order: 0 }}
        onClick={() =>
          hero
            ? go(1, hero.on)
            : data.courses.length
              ? go(1)
              : open("import")
        }
      >
        {hero && (
          <div className="nextTop">
            <span className="nextLabel">
              <i className={"nextPulse" + (current ? " on" : "")} />
              {current ? "正在上课" : "下一节课"}
            </span>
            <span className="nextEta">
              {current
                ? "距下课 " + until(hero.until - now)
                : hero.at - now < 86400000
                  ? until(hero.at - now) + "后"
                  : Math.floor((hero.at - now) / 86400000) + " 天后"}
            </span>
          </div>
        )}
        {hero ? (
          <>
            <div className="nextBody">
              <div className="nextTime">
                <b>{hero.start}</b>
                <small>{hero.end}</small>
              </div>
              <div className="nextInfo">
                <h2>{hero.name}</h2>
                <p>{[hero.room, hero.teacher].filter(Boolean).join(" · ") || "地点待定"}</p>
              </div>
            </div>
            {current && (
              <div className="nextProgress" aria-hidden="true">
                <i
                  style={{
                    width: Math.max(
                      4,
                      Math.min(100, Math.round(((now - hero.at) / (hero.until - hero.at)) * 100)),
                    ) + "%",
                  }}
                />
              </div>
            )}
            <div className="nextFoot">
              <span>
                {heroDayText(hero, today)} · {md(hero.on)}
              </span>
              <span>
                查看课表 <ArrowRight size={14} />
              </span>
            </div>
          </>
        ) : (
          <>
            <h2>{data.courses.length ? "接下来没有课" : "把课表装进口袋"}</h2>
            <p>
              {data.courses.length
                ? "查看本周其他时间的课程安排"
                : "明德格物 · 立己达人"}
            </p>
            <span className="nextCta">
              {data.courses.length ? "打开课表" : "开始导入"}
              <ArrowRight size={15} />
            </span>
          </>
        )}
      </button>

      {layout.courses && !todayRest && todayCourses.length > 0 && (
        <div className="homeModule" style={{ order: layout.order.indexOf("courses") + 1 }}>
          <Head action="打开课表" onClick={() => go(1, today)}>
            今日课程 · 共 {todayCourses.length} 节
          </Head>
          <div className="card todayMore">
            {shownToday.map((c) => (
              <CourseRow ctx={ctx} c={c} key={c.id + c.on} onOpen={(ev) => go(1, ev.on)} />
            ))}
            {todayCourses.length > shownToday.length && (
              <button className="soft moreCoursesBtn" onClick={() => go(1, today)}>
                查看其余 {todayCourses.length - shownToday.length} 节课
                <ArrowRight size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      {layout.tasks && tasks.length > 0 && (
        <div className="homeModule" style={{ order: layout.order.indexOf("tasks") + 1 }}>
          <Head action="提醒中心" onClick={() => open("alerts")}>
            待办提醒
          </Head>
          <div className="card homeTaskCard">
            {tasks.map((t) => (
              <button className="line" key={t.id} onClick={() => open("alerts")}>
                <Timer size={18} />
                <span className="grow">
                  {t.title}
                  <small>
                    {t.at > now
                      ? countdownText(t.at, now) + "后 · " + when(t.at)
                      : "已到提醒时间"}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </div>
      )}

      {layout.parcels && (pending.length > 0 || transit > 0) && (
        <div className="homeModule" style={{ order: layout.order.indexOf("parcels") + 1 }}>
          <button className="parcelStrip parcelCard card" onClick={() => open("parcels")}>
            <span className="parcelGlyph">
              <Package size={21} />
            </span>
            <span className="grow">
              <small>快递取件</small>
              <b>
                {pending.length
                  ? "待取 " + pending.length + " 件"
                  : transit + " 件运输中"}
              </b>
              <em className="parcelSub">
                {pending.length
                  ? [pending[0]?.address, pending[0]?.code ? "" : "取件码待补充"]
                      .filter(Boolean)
                      .join(" · ") || "点按查看取件码"
                  : "点按查看物流进度"}
              </em>
            </span>
            {pending.length > 0 && pending[0]?.code ? (
              <em className="codePill">{pending[0].code}</em>
            ) : null}
            <ChevronRight size={17} />
          </button>
        </div>
      )}

      {hasMore && (
        <div className="homeMoreWrap" style={{ order: 9 }}>
          <button
            type="button"
            className={"homeMoreToggle" + (showMore ? " open" : "")}
            aria-expanded={showMore}
            onClick={() => setShowMore((v) => !v)}
          >
            <span className="homeMoreIcon">
              <CalendarDays size={17} />
            </span>
            <span className="grow">
              <b>{moreTitle}</b>
              <small>{moreSummary}</small>
            </span>
            <ChevronDown size={17} />
          </button>

          {showMore && (
            <div className="homeMoreBody">
              <div className="homeMoreModule" style={{ order: layout.moreOrder.indexOf("week") }}>
                {layout.week && <WeekPulse ctx={ctx} />}
              </div>
              <div className="homeMoreModule" style={{ order: layout.moreOrder.indexOf("calendar") }}>
                {layout.calendar && <CalendarCard ctx={ctx} />}
              </div>
              <div className="homeMoreModule" style={{ order: layout.moreOrder.indexOf("countdown") }}>
                {layout.countdown && <CountdownCard ctx={ctx} />}
              </div>
            </div>
          )}
        </div>
      )}
      </div>
    </>
  );
}

export function ParcelsPanel({ ctx }) {
  const [filter, set] = useState("全部");
  const [q, search] = useState("");
  const counts = Object.fromEntries(
    statuses.map((s) => [
      s,
      ctx.data.parcels.filter((p) => p.status === s).length,
    ]),
  );
  const shown = ctx.data.parcels.filter(
    (p) =>
      (filter === "全部" || filter === p.status) &&
      [p.num, p.carrier, p.address, p.code]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <div className="parcelTop">
        <button className="primary grow" onClick={() => ctx.open("parcel")}>
          <Plus size={17} />
          添加快递 / 粘贴识别
        </button>
      </div>

      <div className="parcelStats">
        {statuses.map((s) => (
          <button
            key={s}
            className={"statTile " + (filter === s ? "active" : "")}
            onClick={() => set(filter === s ? "全部" : s)}
          >
            <b>{counts[s] || 0}</b>
            <small>{s}</small>
          </button>
        ))}
      </div>

      <div className="card parcelNotice">
        <NoticeEntry ctx={ctx} />
      </div>

      {ctx.data.parcels.length > 0 && (
        <label className="search">
          <Search size={18} />
          <input
            placeholder="搜索公司、取件码、地址或运单号"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      )}

      {!ctx.data.parcels.length && (
        <div className="card">
          <Empty
            icon={Package}
            title="还没有快递"
            desc="点上方「添加快递」，粘贴取件短信自动识别"
          />
        </div>
      )}
      {ctx.data.parcels.length > 0 && !shown.length && (
        <div className="card">
          <Empty
            icon={Package}
            title={q ? "未找到匹配结果" : "暂无" + filter + "包裹"}
            desc="换个关键词，或切换上方状态筛选"
          />
        </div>
      )}
      {shown.map((p) => (
        <div key={p.id} className="card package">
          <button onClick={() => ctx.open("package", p)}>
            <span className="row packageHead">
              <Package size={17} />
              <b className="grow">{p.carrier || "其他快递"}</b>
              <small className={"statusPill " + p.status}>{p.status}</small>
              <ChevronRight size={16} />
            </span>
            <strong>{p.code || p.num}</strong>
            <small>
              {p.address || p.trace?.items[0]?.text || p.note || "查看包裹详情"}
            </small>
          </button>
          {p.status === "待取件" && (
            <div className="row packageActions">
              {p.code && (
                <button className="soft grow" onClick={() => ctx.copy(p.code)}>
                  <Copy size={16} />
                  复制取件码
                </button>
              )}
              <button className="soft grow" onClick={() => ctx.sign(p)}>
                <Check size={16} />
                已取件
              </button>
            </div>
          )}
        </div>
      ))}
    </>
  );
}

export function Profile({ ctx }) {
  const { data, open } = ctx;
  const pending = data.parcels.filter((p) => p.status === "待取件").length;
  const [hasUpdate, setHasUpdate] = useState(() => {
    const info = readUpdateCache()?.info;
    return !!info?.hasUpdate && compareVersions(info.latest, APP_VERSION) > 0;
  });
  useEffect(() => {
    const refresh = () => {
      const info = readUpdateCache()?.info;
      setHasUpdate(!!info?.hasUpdate && compareVersions(info.latest, APP_VERSION) > 0);
    };
    window.addEventListener("nuist-update", refresh);
    refresh();
    return () => window.removeEventListener("nuist-update", refresh);
  }, []);
  const officialLinks = CAMPUS_LINKS.filter(
    (item) => !["map", "bulletin", "calendar", "library"].includes(item.id),
  );
  return (
    <>
      <header>
        <div className="pageTitle">
          <small>校园服务与个人入口</small>
          <h1>我的</h1>
        </div>
        <button className="chip" onClick={() => open("settings")}>
          <Settings2 size={16} />
          设置
          {hasUpdate && <i className="updateDot" aria-label="发现新版本" />}
        </button>
      </header>

      <div className="card profileCard">
        <img src="/icon192.png" alt="" />
        <div className="grow">
          <h2>信大校园</h2>
          <small>NUIST Campus · v{APP_VERSION}</small>
          <span className="pill">非官方 · 本地优先</span>
        </div>
      </div>

      <div className="statRow">
        <button className="statCard" onClick={() => open("manage")}>
          <b>
            {uniqueCourseCount(
              data.courses.filter(
                (c) => !c.term || String(c.term) === String(ctx.term || ""),
              ),
            )}
          </b>
          <small>本学期课程</small>
        </button>
        <button className="statCard" onClick={() => open("parcels")}>
          <b>{pending}</b>
          <small>待取快递</small>
        </button>
        <button className="statCard" onClick={() => open("alerts")}>
          <b>{pendingReminderCount(data, ctx.now)}</b>
          <small>待提醒</small>
        </button>
      </div>

      <Head>学习与教务</Head>
      <div className="card">
        {[
          ["scores", "成绩查询", "教务成绩、绩点趋势、学业摘要与重修模拟", GraduationCap],
          ["exams", "考试安排", "考试周视图、考场、提醒与 .ics 导出", CalendarClock],
          ["empty", "空教室查询", "按教学楼、日期与大节查找空闲教室", DoorOpen],
          ["manage", "课程管理", "课程分组、调课停课、单课提醒与学期统计", CalendarDays],
          ["termReport", "学期报告", "汇总学期课表、成绩与考试，并生成分享图", ClipboardCheck],
          ["term", "校历与教学周", "校历节点倒计时、休课提示与 .ics 导出", CalendarRange],
          ["library", "图书馆助手", "开馆状态、借阅与图书馆官网入口", Library],
          ["guide", "学业办事指南", "选课、缓考、成绩单、学生证等官方流程", BookOpen],
        ].map(([k, s, d, Icon]) => (
          <button key={k} className="line" onClick={() => open(k)}>
            <Icon size={19} />
            <span className="grow">
              {s}
              <small>{d}</small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>

      <details className="profileFold card">
        <summary>
          <span className="profileFoldIcon">
            <Compass size={18} />
          </span>
          <span className="grow">
            <b>校园与生活</b>
            <small>校园地点、交通、校医院、生活服务与常用官网</small>
          </span>
          <ChevronDown size={17} />
        </summary>
        <div className="profileFoldBody">
          <div className="profileSubHead">
            <b>校园服务</b>
            <small>常用地点与出行、健康信息</small>
          </div>
          <div className="card profileMiniList">
            {[
              ["places", "校园常用地点", "图书馆、校医院、教学楼与官方地图", MapPin],
              ["transport", "校园交通", "南苑 / 金牛湖通勤与交通调整通知", Compass],
              ["health", "校医院与心理支持", "就医路线、心理中心与应急电话", ShieldCheck],
            ].map(([k, s, d, Icon]) => (
              <button key={k} className="line" onClick={() => open(k)}>
                <Icon size={19} />
                <span className="grow">
                  {s}
                  <small>{d}</small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
          <div className="profileSubHead">
            <b>校园生活服务</b>
            <small>已安装状态自动识别，未安装时提供官方入口</small>
          </div>
          <div className="lifeGrid">
            {Object.entries(lifeApps).map(([key, app]) => (
              <button key={key} className="lifeItem" onClick={() => ctx.openLife(key)}>
                <LinkIcon kind={app.icon} tone={key} size={24} />
                <span className="grow">
                  <b>{app.label}</b>
                  <small>
                    {app.name}
                    {ctx.installedPkgs
                      ? ctx.installedPkgs.has(app.pkg)
                        ? " · 已安装"
                        : " · 未安装"
                      : ""}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
          <div className="profileSubHead">
            <b>常用官网入口</b>
            <small>教务系统、融合门户、邮箱、VPN 等</small>
          </div>
          <div className="card serviceGrid">
            {officialLinks.map((item) => (
              <button key={item.id} onClick={() => ctx.openCampus(item)}>
                <LinkIcon kind={item.icon} tone={item.tone} size={23} />
                <span>{item.label}</span>
                <small>{item.sub}</small>
              </button>
            ))}
          </div>
        </div>
      </details>

      <Head>数据与设置</Head>
      <div className="card">
        {[
          ["backup", "备份与导出", "JSON / 加密备份、本地自动备份与 ICS 导出", Save],
          ["privacy", "隐私与数据", "成绩 / 考试缓存、教务登录态与本机存储说明", ShieldCheck],
          ["binding", "取件通知设置", "通知自动识别与物流查询说明", Package],
          ["history", "最近访问", "最近打开的官网页面", History],
          ["about", "数据来源与关于", "非官方说明、数据边界与开源许可 · v" + APP_VERSION, Info],
        ].map(([k, s, d, Icon]) => (
          <button key={k} className="line" onClick={() => open(k)}>
            <Icon size={19} />
            <span className="grow">
              {s}
              <small>{d}</small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
      <footer>信大校园 · 非官方学生工具</footer>
    </>
  );
}

/** 独立设置页：偏好、通知权限、数据隐私与关于。 */
export function SettingsPanel({ ctx }) {
  const { data, update, open, tip } = ctx;
  const activeMode =
    data.theme === "auto"
      ? "跟随系统 · " + (ctx.themeMode === "dark" ? "深色" : "浅色")
      : data.theme === "dark"
        ? "深色"
        : "浅色";
  const nativeAlarm =
    typeof window !== "undefined" && window.Connect?.exactAlarmStatus
      ? window.Connect
      : null;
  const [exactAllowed, setExactAllowed] = useState(() => {
    try {
      return nativeAlarm ? !!nativeAlarm.exactAlarmStatus() : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (!nativeAlarm) return;
    const refresh = () => {
      try {
        setExactAllowed(!!nativeAlarm.exactAlarmStatus());
      } catch {}
    };
    refresh();
    const timer = setInterval(refresh, 3000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return (
    <>
      <Head>外观</Head>
      <div className="card settings">
        <div className="settingHead">
          <b>外观模式</b>
          <small>{activeMode}</small>
        </div>
        <div className="seg">
          {[
            ["auto", "系统", Monitor],
            ["light", "浅色", Sun],
            ["dark", "深色", Moon],
          ].map(([k, n, Icon]) => (
            <button
              key={k}
              className={data.theme === k ? "active" : ""}
              onClick={() => update({ theme: k })}
            >
              <Icon size={15} />
              {n}
            </button>
          ))}
        </div>
      </div>

      <Head>课表偏好</Head>
      <div className="card settings">
        <div className="settingHead">
          <b>默认课表视图</b>
          <small>课表页也可随时切换</small>
        </div>
        <div className="seg">
          {[
            ["week", "周视图"],
            ["day", "日视图"],
          ].map(([k, n]) => (
            <button
              key={k}
              className={(data.scheduleView || "week") === k ? "active" : ""}
              onClick={() => update({ scheduleView: k })}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <Head>提醒偏好</Head>
      <div className="card settings">
        <label className="line">
          <span className="grow">上课提醒</span>
          <select
            value={data.lead}
            onChange={(e) => {
              update({ lead: +e.target.value });
              if (+e.target.value)
                permission().catch((e) => ctx.tip(e.message));
            }}
          >
            {[0, 5, 10, 15, 30].map((v) => (
              <option key={v} value={v}>
                {v ? "提前 " + v + " 分钟" : "关闭"}
              </option>
            ))}
          </select>
        </label>
        <label className="line">
          <span className="grow">
            每日课表早报
            <small>
              {data.morningBrief
                ? "每天 " + morningBriefLabel(data.morningBrief) + " 播报当天课程；休课 / 无课不提醒"
                : "每天定时通知当天课程，休课 / 无课不提醒"}
            </small>
          </span>
          <select
            value={data.morningBrief || 0}
            aria-label="每日课表早报时间"
            onChange={(e) => {
              const v = +e.target.value;
              update({ morningBrief: v });
              if (v) permission().catch((err) => ctx.tip(err.message));
            }}
          >
            {MORNING_BRIEF_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.value ? o.label : "关闭"}
              </option>
            ))}
          </select>
        </label>
        <label className="line">
          <span className="grow">
            考试提醒提前量
            <small>在考试安排中「加入提醒」时按此时长提前通知</small>
          </span>
          <select
            value={Number(data.examLead) || 45}
            aria-label="考试提醒提前量"
            onChange={(e) => {
              update({ examLead: Number(e.target.value) });
              permission().catch((err) => ctx.tip(err.message));
            }}
          >
            {EXAM_LEAD_OPTIONS.map((v) => (
              <option key={v} value={v}>
                提前 {v} 分钟
              </option>
            ))}
          </select>
        </label>
        <label className="line">
          <span className="grow">
            校历关键节点提醒
            <small>假期开始前一天、开学前 3 天、考试周开始前一天 20:00 提醒</small>
          </span>
          <input
            type="checkbox"
            className="lockSwitch"
            checked={data.calendarReminders === true}
            aria-label="校历关键节点提醒"
            onChange={(e) => {
              update({ calendarReminders: e.target.checked });
              if (e.target.checked)
                permission().catch((err) => ctx.tip(err.message));
            }}
          />
        </label>
        <NotificationStatusRow />
        {nativeAlarm && (
          <button
            className="line"
            onClick={() => {
              try {
                nativeAlarm.requestExactAlarm?.();
                tip("已打开精确闹钟授权页，允许后返回即可");
              } catch {
                tip("无法打开系统设置");
              }
            }}
          >
            <AlarmClockCheck size={18} />
            <span className="grow">
              精确闹钟
              <small>
                {exactAllowed
                  ? "已允许 · 上课与考试提醒更准时"
                  : "未允许 · 省电模式下提醒可能延迟"}
              </small>
            </span>
            {!exactAllowed && <ChevronRight size={16} />}
          </button>
        )}
        <small className="manageHint settingsInlineHint">
          单门课程的独立提醒时间可在课程详情或整门课管理中设置。
        </small>
      </div>

      <Head>提醒诊断</Head>
      <ReminderDiagnosticsCard ctx={ctx} />

      <Head>更多设置</Head>
      <div className="card settings">
        <button className="line" onClick={() => open("homeLayout")}>
          <Settings2 size={18} />
          <span className="grow">
            首页布局
            <small>选择首页展示的课程、待办、快递与校历模块</small>
          </span>
          <ChevronRight size={16} />
        </button>
        <button className="line" onClick={() => open("security")}>
          <Lock size={18} />
          <span className="grow">
            隐私与安全
            <small>应用锁、自动锁定、截屏保护与教务缓存清理</small>
          </span>
          <ChevronRight size={16} />
        </button>
        <button className="line" onClick={() => open("dataUpdate")}>
          <RefreshCw size={18} />
          <span className="grow">
            数据与更新
            <small>启动自动检查更新、下载安装更新与版本信息</small>
          </span>
          <ChevronRight size={16} />
        </button>
        <button className="line" onClick={() => open("about")}>
          <Info size={18} />
          <span className="grow">
            数据来源与关于
            <small>非官方说明、数据边界与开源许可</small>
          </span>
          <small>v{APP_VERSION}</small>
          <ChevronRight size={16} />
        </button>
      </div>
      <p className="manageHint">
        设置保存在本机；选择「系统」时会跟随手机深浅色自动切换。
      </p>
    </>
  );
}

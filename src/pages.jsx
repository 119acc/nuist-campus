import React, { useState, useRef } from "react";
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
  BookOpenText,
  BookOpen,
  Info,
  GraduationCap,
  Save,
  Globe,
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
} from "./campus";
import { APP_VERSION } from "./version";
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
import { permission } from "./reminders";
import { PERIODS, GRID_ROWS, layoutWeek, shortRoom } from "./timetable";
import { courseColorIndex } from "./colors";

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
  return (
    <button
      className={[
        "courseRow",
        "c" + courseColorIndex(c),
        c.at <= ctx.now && ctx.now < c.until ? "live" : "",
      ]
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
          {[
            shortRoom(c.room),
            c.teacher,
            c.date ? md(c.date) : c.weeks + "周",
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </span>
      <ChevronRight size={17} />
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
          查看详情
          <ChevronRight size={14} />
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
    </button>
  );
}

export function Home({ ctx }) {
  const { now, today, term, all, classes, data, open, go } = ctx;
  const w = week(today, term);
  const maxW = activeTerm(today, data.calendar)?.weeks || 20;
  const todayRest = restName(data.calendar, today);
  const next = classes.find((c) => c.at > now);
  const current = classes.find((c) => c.at <= now && now < c.until);
  const pending = data.parcels.filter((p) => p.status === "待取件");
  const transit = data.parcels.filter((p) => p.status === "运输中").length;
  const tasks = [
    ...data.tasks.filter((t) => !t.done),
    ...(data.noticeReminders || []),
  ].sort((a, b) => a.at - b.at);
  const laterToday =
    next && next.on === today
      ? classes.filter((c) => c.on === today && c.at > next.at)
      : [];
  const nextDay =
    next &&
    (next.on === today
      ? "今天"
      : next.on === add(today, 1)
        ? "明天"
        : md(next.on));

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
          aria-label="提醒中心"
          onClick={() => open("alerts")}
        >
          <Bell size={20} />
          {(tasks.length > 0 || ctx.due) && <i />}
        </button>
      </header>

      <button className="dateBar" onClick={() => open("term")}>
        <span className="dateMain">
          <strong>{md(today)}</strong>
          <small>{wd(today)}</small>
        </span>
        <span className="weekPill">
          {w > 0 && w <= maxW ? "第 " + w + " 周" : "教学周外"}
          <ChevronDown size={14} />
        </span>
      </button>

      {todayRest && (
        <div className="homeRestNotice">
          <CalendarDays size={16} />
          <span className="grow">
            <b>今天校历休课 · {todayRest}</b>
            <small>今日课程和上课提醒已自动暂停</small>
          </span>
        </div>
      )}

      <button
        className={"nextCard" + (next ? "" : " empty")}
        onClick={() =>
          next
            ? go(1, next.on)
            : data.courses.length
              ? go(1)
              : open("import")
        }
      >
        <div className="nextTop">
          <span className="nextLabel">
            <BookOpenText size={15} />
            下一节课
          </span>
          {next && (
            <span className="nextEta">
              {next.at - now < 86400000
                ? until(next.at - now) + "后"
                : Math.floor((next.at - now) / 86400000) + " 天后"}
            </span>
          )}
        </div>
        {next ? (
          <>
            <div className="nextBody">
              <div className="nextTime">
                <b>{next.start}</b>
                <small>{next.end}</small>
              </div>
              <div className="nextInfo">
                <h2>{next.name}</h2>
                <p>
                  {[next.room, next.teacher].filter(Boolean).join(" · ") ||
                    "地点待定"}
                </p>
              </div>
            </div>
            <div className="nextFoot">
              <span>
                {nextDay} · {md(next.on)}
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
                : "教务系统一键导入，或使用 Excel / ICS"}
            </p>
            <span className="nextCta">
              {data.courses.length ? "打开课表" : "开始导入"}
              <ArrowRight size={15} />
            </span>
          </>
        )}
      </button>

      <CalendarCard ctx={ctx} />

      <button className="parcelStrip parcelCard card" onClick={() => open("parcels")}>
        <span className="parcelGlyph">
          <Package size={21} />
        </span>
        <span className="grow">
          <small>快递取件</small>
          <b>
            {pending.length
              ? "待取 " + pending.length + " 件"
              : transit
                ? transit + " 件运输中"
                : "暂无待取包裹"}
          </b>
          <em className="parcelSub">
            {pending.length
              ? [
                  pending[0]?.address,
                  pending[0]?.code ? "" : "取件码待补充",
                ]
                  .filter(Boolean)
                  .join(" · ") || "点按查看取件码"
              : "粘贴取件短信可自动识别取件码"}
          </em>
        </span>
        {pending.length > 0 && pending[0]?.code ? (
          <em className="codePill">{pending[0].code}</em>
        ) : null}
        <ChevronRight size={17} />
      </button>

      {(tasks.length > 0 || current) && (
        <>
          <Head>进行中</Head>
          <div className="card">
            {current && (
              <button className="line" onClick={() => go(1, current.on)}>
                <BookOpenText size={18} />
                <span className="grow">
                  {current.name}
                  <small>上课中 · {current.room || current.start}</small>
                </span>
                <ChevronRight />
              </button>
            )}
            {tasks.map((t) => (
              <button
                className="line"
                key={t.id}
                onClick={() => open("alerts")}
              >
                <Timer size={18} />
                <span className="grow">
                  {t.title}
                  <small>
                    {t.at > now ? until(t.at - now) + "后提醒" : "已到提醒时间"}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))}
          </div>
        </>
      )}

      {laterToday.length > 0 && (
        <>
          <Head action="打开课表" onClick={() => go(1)}>
            今天还有 {laterToday.length} 节
          </Head>
          <div className="card todayMore">
            {laterToday.map((c) => (
              <CourseRow
                ctx={ctx}
                c={c}
                key={c.id + c.on}
                onOpen={(ev) => go(1, ev.on)}
              />
            ))}
          </div>
        </>
      )}
    </>
  );
}

export function Schedule({ ctx }) {
  const { open, selected, select, today, term, all, classes, data, tip } = ctx;
  const touch = useRef(null);
  const swiped = useRef(false);
  const mondayKey = monday(selected);
  const active = activeTerm(selected, data.calendar);
  const termStart = active?.start || term;
  const w = week(selected, termStart);
  const maxW = active?.weeks || 20;
  const weekEvents = classes.filter((c) => monday(c.on) === mondayKey);
  const laidOut = layoutWeek(weekEvents, (c) => day(c.on));
  const dayEvents = classes.filter((c) => c.on === selected);
  const rawDayCount = all.filter((c) => c.on === selected).length;
  const selectedRest = restName(data.calendar, selected);
  const todayIndex =
    today >= mondayKey && today <= add(mondayKey, 6) ? day(today) - 1 : -1;

  function addAtCell(e) {
    if (swiped.current) return;
    if (e.target.closest?.(".ttCourse")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const col = Math.max(
      0,
      Math.min(6, Math.floor(((e.clientX - rect.left) / rect.width) * 7)),
    );
    const cellDate = add(mondayKey, col);
    const rest = restName(data.calendar, cellDate);
    if (rest) {
      tip(`${md(cellDate)} ${rest} · 校历休课`);
      return;
    }
    const row = Math.max(
      0,
      Math.min(
        GRID_ROWS - 1,
        Math.floor(((e.clientY - rect.top) / rect.height) * GRID_ROWS),
      ),
    );
    const period = PERIODS[row];
    open("course", {
      day: col + 1,
      term: termStart,
      start: period.start,
      end: period.end,
    });
  }

  return (
    <>
      <header>
        <div className="pageTitle">
          <small>
            {selected.slice(0, 4)} · {w > 0 && w <= maxW ? "第 " + w + " 周" : "教学周外"}
          </small>
          <h1>课表</h1>
        </div>
        <button className="chip" onClick={() => open("import")}>
          <FileUp size={16} />
          导入
        </button>
        <button
          className="circle blue"
          aria-label="添加课程"
          onClick={() => open("course")}
        >
          <Plus size={20} />
        </button>
      </header>

      <div
        className="card timetableCard"
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) touch.current = { x: t.clientX, y: t.clientY };
          swiped.current = false;
        }}
        onTouchCancel={() => {
          touch.current = null;
        }}
        onTouchEnd={(e) => {
          const s = touch.current;
          touch.current = null;
          if (!s) return;
          const t = e.changedTouches[0];
          if (!t) return;
          const dx = t.clientX - s.x;
          const dy = t.clientY - s.y;
          if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
            swiped.current = true;
            select(add(selected, dx < 0 ? 7 : -7));
            setTimeout(() => {
              swiped.current = false;
            }, 350);
          }
        }}
        onClickCapture={(e) => {
          if (swiped.current) {
            e.stopPropagation();
            e.preventDefault();
          }
        }}
      >
        <div className="ttNav">
          <button
            className="ttArrow"
            onClick={() => select(add(selected, -7))}
            aria-label="上一周"
          >
            <ChevronLeft size={17} />
          </button>
          <button className="ttWeek" onClick={() => open("term")}>
            <span>{w > 0 && w <= maxW ? "第 " + w + " 周" : "教学周外"}</span>
            <small>
              {md(mondayKey)} – {md(add(mondayKey, 6))}
            </small>
          </button>
          <div className="ttNavRight">
            {selected !== today && (
              <button className="ttToday" onClick={() => select(today)}>
                今天
              </button>
            )}
            <button
              className="ttArrow"
              onClick={() => select(add(selected, 7))}
              aria-label="下一周"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>

        <div className="ttDays">
          <span className="ttDaySpacer" />
          {Array.from("一二三四五六日", (s, i) => {
            const date = add(mondayKey, i);
            const rest = restName(data.calendar, date);
            return (
              <button
                key={date}
                className={[
                  date === today ? "today" : "",
                  date === selected ? "selected" : "",
                  rest ? "rest" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => select(date)}
                aria-label={
                  md(date) + " 周" + s + (rest ? " · " + rest + "休课" : "")
                }
              >
                <small>{s}</small>
                <b>{+date.slice(-2)}</b>
                {rest && <em className="ttRestTag">休</em>}
              </button>
            );
          })}
        </div>

        {data.courses.length === 0 ? (
          <div className="ttEmpty">
            <CalendarDays size={28} />
            <b>还没有课表</b>
            <small>从教务系统一键导入，或使用 Excel / ICS</small>
            <button className="primary" onClick={() => open("import")}>
              <FileUp size={16} />
              导入课表
            </button>
          </div>
        ) : (
          <>
            <div className="ttBody">
              <div className="ttAxis" aria-hidden="true">
                {PERIODS.map((p) => (
                  <span key={p.n}>
                    <b>{p.n}</b>
                    <small>{p.start}</small>
                  </span>
                ))}
              </div>
              <div className="ttGrid" onClick={addAtCell}>
                {Array.from({ length: 7 }, (_, i) => {
                  const date = add(mondayKey, i);
                  if (!restName(data.calendar, date)) return null;
                  return (
                    <i
                      key={"rest-" + date}
                      className="ttRestCol"
                      style={{
                        left: `${(i / 7) * 100}%`,
                        width: `${100 / 7}%`,
                      }}
                    />
                  );
                })}
                {todayIndex >= 0 && (
                  <i
                    className="ttTodayCol"
                    style={{
                      left: `${(todayIndex / 7) * 100}%`,
                      width: `${100 / 7}%`,
                    }}
                  />
                )}
                {laidOut.map((b) => {
                  const color = courseColorIndex(b);
                  const span = b.pos.span;
                  const room = shortRoom(b.room);
                  return (
                    <div
                      key={b.id + b.on}
                      className="ttSlot"
                      style={{
                        gridColumn: day(b.on),
                        gridRow: `${b.pos.start} / span ${span}`,
                      }}
                    >
                      <button
                        className={"ttCourse c" + color}
                        data-span={span}
                        style={
                          b.lanes > 1
                            ? {
                                left: `${(b.lane / b.lanes) * 100}%`,
                                width: `${100 / b.lanes}%`,
                              }
                            : undefined
                        }
                        title={`${b.name} ${b.start}-${b.end}${room ? " " + room : ""}`}
                        onClick={(e) => {
                          if (swiped.current) return;
                          e.stopPropagation();
                          open("event", b);
                        }}
                      >
                        <span className="ttCourseName">{b.name}</span>
                        {room && <span className="ttCourseRoom">{room}</span>}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="ttHint">
              左右滑动切换周 · 点空白格添加，休课日自动暂停
            </p>
          </>
        )}
      </div>

      <Head
        action={selected === today ? "管理课程" : "回到今天"}
        onClick={() => (selected === today ? open("manage") : select(today))}
      >
        {md(selected)} {wd(selected)}
      </Head>
      {selectedRest ? (
        <div className="card restNotice">
          <span className="restNoticeIcon">
            <CalendarDays size={19} />
          </span>
          <span className="grow">
            <b>{selectedRest} · 校历休课</b>
            <small>
              {rawDayCount > 0
                ? `按学校校历休课，当天 ${rawDayCount} 节课程已自动暂停，不会触发上课提醒`
                : "按学校校历休课，当天课程与上课提醒已自动暂停"}
            </small>
          </span>
        </div>
      ) : (
        <div className="card courseList">
          {dayEvents.length ? (
            dayEvents.map((c) => <CourseRow ctx={ctx} key={c.id + c.on} c={c} />)
          ) : (
            <div className="dayEmpty">
              <CalendarDays size={19} />
              <span>这一天没有课程安排</span>
            </div>
          )}
        </div>
      )}

      <button className="line allCourses" onClick={() => open("manage")}>
        <Settings2 size={19} />
        <span className="grow">
          全部课程与调课记录
          <small>{data.courses.length} 条课程 · 本周 {weekEvents.length} 节</small>
        </span>
        <ChevronRight />
      </button>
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
          添加快递
        </button>
        <button className="soft" onClick={() => ctx.open("directory")}>
          查公司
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
  const officialLinks = CAMPUS_LINKS.filter(
    (item) => !["map", "bulletin"].includes(item.id),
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
          <b>{ctx.alarms.filter((t) => t.at > ctx.now).length}</b>
          <small>待提醒</small>
        </button>
      </div>

      <Head>官方服务</Head>
      <div className="card serviceGrid">
        {officialLinks.map((item) => (
          <button key={item.id} onClick={() => ctx.openCampus(item)}>
            <LinkIcon kind={item.icon} tone={item.tone} size={23} />
            <span>{item.label}</span>
            <small>{item.sub}</small>
          </button>
        ))}
      </div>

      <Head>校园生活</Head>
      <div className="lifeGrid">
        {Object.entries(lifeApps).map(([key, app]) => (
          <button key={key} className="lifeItem" onClick={() => ctx.openLife(key)}>
            <LinkIcon kind={app.icon} tone={key} size={24} />
            <span className="grow">
              <b>{app.label}</b>
              <small>{app.name}</small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>

      <Head>学习与校园信息</Head>
      <div className="card">
        {[
          ["guide", "学业办事指南", "选课、缓考、成绩单、学生证等官方流程", BookOpen],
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

      <Head>功能与数据</Head>
      <div className="card">
        {[
          ["alerts", "提醒中心", Bell],
          ["binding", "取件通知与查物流", Package],
          ["backup", "备份与导出", Save],
          ["history", "最近访问", History],
        ].map(([k, s, Icon]) => (
          <button key={k} className="line" onClick={() => open(k)}>
            <Icon />
            <span className="grow">{s}</span>
            <ChevronRight />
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
  function askPermission() {
    permission()
      .then(() =>
        tip(window.Connect ? "请确认系统通知权限" : "已开启通知"),
      )
      .catch((e) => tip(e.message));
  }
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
        <button className="line" onClick={askPermission}>
          <Bell size={18} />
          <span className="grow">
            系统通知权限
            <small>上课、取件与自定义提醒</small>
          </span>
          <ChevronRight size={16} />
        </button>
      </div>

      <Head>数据与关于</Head>
      <div className="card">
        <button className="line" onClick={() => open("privacy")}>
          <ShieldCheck size={18} />
          <span className="grow">本地数据与隐私</span>
          <ChevronRight size={16} />
        </button>
        <button className="line" onClick={() => open("about")}>
          <Info size={18} />
          <span className="grow">数据来源与关于</span>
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

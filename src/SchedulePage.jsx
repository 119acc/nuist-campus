import React, { useRef, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileUp,
  MapPin,
  Plus,
  Settings2,
  Share2,
  Image as ImageIcon,
} from "lucide-react";
import { buildWeekCard, shareCardCanvas } from "./shareCard.js";
import { add, day, md, wd, monday, week, termContextFor } from "./campus.js";
import { restName } from "./api-model.js";
import {
  GRID_ROWS,
  PERIODS,
  gridSlot,
  gridTimeProgress,
  layoutWeek,
  shortRoom,
} from "./timetable.js";
import { courseColorIndex } from "./colors.js";
import { CourseRow, Head } from "./pages.jsx";
import { freeWindows } from "./insights.js";

export function Schedule({ ctx }) {
  const { open, selected, select, today, now, term, all, classes, data, tip } = ctx;
  const view = data.scheduleView === "day" ? "day" : "week";
  const touch = useRef(null);
  const innerRef = useRef(null);
  const swiped = useRef(false);
  const [slideDir, setSlideDir] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);

  const mondayKey = monday(selected);
  const active = termContextFor(selected, data.calendar, data.courses);
  const termStart = active?.start || term;
  const w = week(selected, termStart);
  const maxW = active?.weeks || 20;
  const weekLabel = w > 0 && w <= maxW ? "第 " + w + " 周" : "教学周外";
  const weekEvents = classes.filter((c) => monday(c.on) === mondayKey);
  const laidOut = layoutWeek(weekEvents, (c) => day(c.on));
  const dayEvents = classes.filter((c) => c.on === selected);
  const rawDayCount = all.filter((c) => c.on === selected).length;
  const selectedRest = restName(data.calendar, selected);
  const todayIndex =
    today >= mondayKey && today <= add(mondayKey, 6) ? day(today) - 1 : -1;
  const nowDate = new Date(now);
  const nowProgress = gridTimeProgress(nowDate.getHours() * 60 + nowDate.getMinutes());
  const nextToday = dayEvents.find((c) => c.at > now);
  const gaps = freeWindows(dayEvents);
  const courseTerms = new Set(data.courses.map((c) => c.term).filter(Boolean));
  const termMismatch =
    !!active &&
    data.courses.length > 0 &&
    courseTerms.size > 0 &&
    !courseTerms.has(active.start);

  function resetDragVisual() {
    const el = innerRef.current;
    if (el) {
      el.style.transition = "";
      el.style.transform = "";
      el.style.animation = "";
    }
  }

  function stepBy(deltaDays, direction) {
    resetDragVisual();
    setSlideDir(direction);
    select(add(selected, deltaDays));
  }

  function addAtCell(e) {
    if (swiped.current) return;
    if (e.target.closest?.(".ttCourse")) return;
    const grid = e.currentTarget;
    const rect = grid.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const col = Math.max(0, Math.min(6, Math.floor(((e.clientX - rect.left) / rect.width) * 7)));
    const cellDate = add(mondayKey, col);
    const rest = restName(data.calendar, cellDate);
    if (rest) {
      tip(`${md(cellDate)} ${rest} · 校历休课`);
      return;
    }
    const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(((e.clientY - rect.top) / rect.height) * GRID_ROWS)));
    const period = PERIODS[row];
    open("course", {
      day: col + 1,
      term: termStart,
      start: period.start,
      end: period.end,
    });
  }

  const animClass = slideDir === 1 ? "slideNext" : slideDir === -1 ? "slidePrev" : "";

  function weekText() {
    const lines = [`信大校园 · ${weekLabel}（${md(mondayKey)}–${md(add(mondayKey, 6))}）`];
    for (let i = 0; i < 7; i++) {
      const date = add(mondayKey, i);
      const rest = restName(data.calendar, date);
      const list = weekEvents
        .filter((c) => c.on === date)
        .sort((a, b) => a.at - b.at);
      if (rest) {
        lines.push(`${wd(date)} ${md(date)} · ${rest}休课`);
      } else if (!list.length) {
        lines.push(`${wd(date)} ${md(date)} · 无课`);
      } else {
        lines.push(`${wd(date)} ${md(date)}`);
        list.forEach((c) =>
          lines.push(
            `  ${c.start}-${c.end} ${c.name}${c.room ? " · " + shortRoom(c.room) : ""}`,
          ),
        );
      }
    }
    return lines.join("\n");
  }

  async function shareWeek() {
    const text = weekText();
    try {
      if (window.Connect?.shareText) {
        window.Connect.shareText("本周课表", text);
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: "本周课表", text });
        return;
      }
    } catch {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      tip("已复制本周课表，可直接粘贴分享");
    } catch {
      tip("当前环境不支持分享，请稍后重试");
    }
  }

  function shareWeekCard() {
    try {
      const days = [];
      for (let i = 0; i < 7; i++) {
        const date = add(mondayKey, i);
        const rest = restName(data.calendar, date);
        const list = weekEvents
          .filter((c) => c.on === date)
          .sort((a, b) => a.at - b.at);
        days.push({
          wd: "周" + "一二三四五六日"[i],
          date: md(date),
          rest: rest || "",
          isToday: date === today,
          items: list.slice(0, 4).map((c) => ({
            time: c.start + "-" + c.end,
            name: c.name,
            room: shortRoom(c.room),
            color: courseColorIndex(c),
          })),
        });
      }
      const canvas = buildWeekCard({
        weekLabel,
        rangeText: `${md(mondayKey)} – ${md(add(mondayKey, 6))}`,
        days,
      });
      const mode = shareCardCanvas(canvas, `信大校园-${weekLabel}.png`, `${weekLabel} 课表`);
      tip(
        mode === "native"
          ? "已打开系统分享"
          : mode === "download"
            ? "已保存课表图片"
            : "生成课表图片失败",
      );
    } catch {
      tip("生成课表图片失败");
    }
  }

  return (
    <>
      <header>
        <div className="pageTitle">
          <small>
            {selected.slice(0, 4)} · {weekLabel}
          </small>
          <h1>课表</h1>
        </div>
        <button className="chip" onClick={() => open("import")}>
          <FileUp size={16} />
          导入
        </button>
        <button
          className="circle"
          aria-label="课程管理与学期统计"
          onClick={() => open("manage")}
        >
          <Settings2 size={18} />
        </button>
        <button className="circle blue" aria-label="添加课程" onClick={() => open("course")}>
          <Plus size={20} />
        </button>
      </header>

      {termMismatch && (
        <div className="card termSwitchHint">
          <CalendarDays size={18} />
          <span className="grow">
            <b>当前学期课表尚未导入</b>
            <small>
              本学期 {md(active.start)} 开学，现有 {courseTerms.size} 个学期课程记录
            </small>
          </span>
          <button className="soft" onClick={() => open("import")}>
            导入
          </button>
        </div>
      )}

      <div
        className="card timetableCard"
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) touch.current = { x: t.clientX, y: t.clientY };
          swiped.current = false;
        }}
        onTouchMove={(e) => {
          const s = touch.current;
          const t = e.touches[0];
          if (!s || !t) return;
          const dx = t.clientX - s.x;
          const dy = t.clientY - s.y;
          if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.25 && innerRef.current) {
            innerRef.current.style.animation = "none";
            innerRef.current.style.transition = "none";
            innerRef.current.style.transform = `translate3d(${Math.round(dx * 0.35)}px,0,0)`;
          }
        }}
        onTouchCancel={() => {
          touch.current = null;
          resetDragVisual();
        }}
        onTouchEnd={(e) => {
          const s = touch.current;
          touch.current = null;
          resetDragVisual();
          if (!s) return;
          const t = e.changedTouches[0];
          if (!t) return;
          const dx = t.clientX - s.x;
          const dy = t.clientY - s.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            swiped.current = true;
            const dir = dx < 0 ? 1 : -1;
            stepBy(dir * (view === "week" ? 7 : 1), dir);
            setTimeout(() => {
              swiped.current = false;
            }, 380);
          }
        }}
        onClickCapture={(e) => {
          if (swiped.current) {
            e.stopPropagation();
            e.preventDefault();
          }
        }}
      >
        <div className="ttViewBar">
          <div className="segMini" role="tablist" aria-label="课表视图">
            <button
              role="tab"
              aria-selected={view === "week"}
              className={view === "week" ? "active" : ""}
              onClick={() => {
                setSlideDir(0);
                ctx.update({ scheduleView: "week" });
              }}
            >
              周视图
            </button>
            <button
              role="tab"
              aria-selected={view === "day"}
              className={view === "day" ? "active" : ""}
              onClick={() => {
                setSlideDir(0);
                ctx.update({ scheduleView: "day" });
              }}
            >
              日视图
            </button>
          </div>
          <small>
            {view === "week" ? `本周 ${weekEvents.length} 节` : `当日 ${dayEvents.length} 节`}
          </small>
        </div>

        <div className="ttNav">
          <button
            className="ttArrow"
            onClick={() => stepBy(view === "week" ? -7 : -1, -1)}
            aria-label={view === "week" ? "上一周" : "前一天"}
          >
            <ChevronLeft size={17} />
          </button>
          <button className="ttWeek" onClick={() => open("weekPick")} aria-label="选择周次">
            <span>
              {view === "week" ? weekLabel : `${md(selected)} ${wd(selected)}`}
              <ChevronDown size={13} />
            </span>
            <small>
              {view === "week"
                ? `${md(mondayKey)} – ${md(add(mondayKey, 6))}`
                : `${weekLabel} · 点按切换周次`}
            </small>
          </button>
          <div className="ttNavRight">
            {selected !== today && (
              <button className="ttToday" onClick={() => {
                resetDragVisual();
                setSlideDir(today > selected ? 1 : -1);
                select(today);
              }}>
                今天
              </button>
            )}
            <button
              className="ttArrow"
              onClick={() => stepBy(view === "week" ? 7 : 1, 1)}
              aria-label={view === "week" ? "下一周" : "后一天"}
            >
              <ChevronRight size={17} />
            </button>
          </div>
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
        ) : view === "week" ? (
          <div key={mondayKey} ref={innerRef} className={"ttSlideInner " + animClass}>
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
                    onClick={() => {
                      setSlideDir(0);
                      select(date);
                    }}
                    aria-label={md(date) + " 周" + s + (rest ? " · " + rest + "休课" : "")}
                  >
                    <small>{s}</small>
                    <b>{+date.slice(-2)}</b>
                    {rest && <em className="ttRestTag">休</em>}
                  </button>
                );
              })}
            </div>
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
                      style={{ left: `${(i / 7) * 100}%`, width: `${100 / 7}%` }}
                    />
                  );
                })}
                {todayIndex >= 0 && (
                  <i
                    className="ttTodayCol"
                    style={{ left: `${(todayIndex / 7) * 100}%`, width: `${100 / 7}%` }}
                  />
                )}
                {todayIndex >= 0 && nowProgress !== null && (
                  <i className="ttNowLine" style={{ top: `${nowProgress * 100}%` }} />
                )}
                {laidOut.map((b) => {
                  const color = courseColorIndex(b);
                  const span = b.pos.span;
                  const room = shortRoom(b.room);
                  return (
                    <div
                      key={b.id + b.on}
                      className="ttSlot"
                      style={{ gridColumn: day(b.on), gridRow: `${b.pos.start} / span ${span}` }}
                    >
                      <button
                        className={"ttCourse c" + color}
                        data-span={span}
                        style={
                          b.lanes > 1
                            ? { left: `${(b.lane / b.lanes) * 100}%`, width: `${100 / b.lanes}%` }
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
            <p className="ttHint">左右滑翻周 · 点周次选周 · 点空白加课 · 休课日自动暂停</p>
          </div>
        ) : (
          <div key={selected} ref={innerRef} className={"dayViewWrap " + animClass}>
            {selectedRest ? (
              <div className="dayRestBox">
                <CalendarDays size={26} />
                <b>{selectedRest} · 校历休课</b>
                <small>
                  {rawDayCount > 0
                    ? `原定 ${rawDayCount} 节课已按学校校历自动暂停，不触发上课提醒`
                    : "休课日与上课提醒已自动暂停"}
                </small>
              </div>
            ) : dayEvents.length ? (
              <>
                <div className="daySummaryStrip">
                  <span>
                    <b>{dayEvents.length}</b> 节课
                  </span>
                  <small>
                    {gaps.length
                      ? "空档 " + gaps.slice(0, 2).map((g) => g.text).join("、")
                      : "课程较紧凑 · 无 45 分钟以上空档"}
                  </small>
                </div>
                <div className="dayTimeline">
                  {dayEvents.map((c) => {
                    const pos = gridSlot(c);
                    const live = c.at <= now && now < c.until;
                    const isNext = c.id === nextToday?.id && c.on === today;
                    const past = c.until <= now;
                    return (
                      <button
                        key={c.id + c.on}
                        className={"dayEventCard c" + courseColorIndex(c) + (past ? " past" : "") + (live ? " live" : "")}
                        onClick={() => open("event", c)}
                      >
                        <span className="dayEventTime">
                          <b>{c.start}</b>
                          <small>{c.end}</small>
                          <em>
                            第{pos.start}
                            {pos.span > 1 ? "-" + (pos.start + pos.span - 1) : ""}节
                          </em>
                        </span>
                        <span className="grow">
                          <b className="dayEventName">{c.name}</b>
                          <small>
                            <MapPin size={11} />
                            {c.room || "地点待定"}
                          </small>
                          {c.teacher && <small className="dayEventTeacher">{c.teacher}</small>}
                        </span>
                        {live ? (
                          <em className="liveTag">上课中</em>
                        ) : isNext ? (
                          <em className="nextTag">下一节</em>
                        ) : past ? (
                          <small className="pastTag">已结束</small>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="dayViewEmpty">
                <b>这一天没有课程</b>
                <small>可享受完整自由安排，或手动添加课程</small>
                <div className="row">
                  <button
                    className="soft grow"
                    onClick={() =>
                      open("course", { day: day(selected), term: termStart, start: "08:00", end: "09:40" })
                    }
                  >
                    按周重复
                  </button>
                  <button
                    className="soft grow"
                    onClick={() =>
                      open("course", { date: selected, term: termStart, start: "08:00", end: "09:40" })
                    }
                  >
                    只加这一天
                  </button>
                </div>
              </div>
            )}
            <p className="ttHint">左右滑切换前一天 / 后一天 · 点课程看详情与调课</p>
          </div>
        )}
      </div>

      <button
        type="button"
        className={"shareScheduleBtn" + (shareOpen ? " open" : "")}
        aria-expanded={shareOpen}
        onClick={() => setShareOpen((v) => !v)}
      >
        <Share2 size={18} />
        <span className="grow">
          分享本周课表
          <small>
            {weekLabel} · {md(mondayKey)}–{md(add(mondayKey, 6))} · 文字版 / 竖版图片
          </small>
        </span>
        <ChevronDown size={16} />
      </button>
      {shareOpen && (
        <div className="card scheduleShareCard">
          <button
            className="line"
            onClick={() => {
              setShareOpen(false);
              shareWeek();
            }}
          >
            <Share2 size={18} />
            <span className="grow">
              分享文字版
              <small>发送或复制本周课表文字清单</small>
            </span>
            <ChevronRight size={16} />
          </button>
          <button
            className="line"
            onClick={() => {
              setShareOpen(false);
              shareWeekCard();
            }}
          >
            <ImageIcon size={18} />
            <span className="grow">
              生成竖版课表图片
              <small>可直接发到班级群或保存到相册</small>
            </span>
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      {view === "week" && (
        <>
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
        </>
      )}
    </>
  );
}

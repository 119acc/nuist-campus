import React, { useState, useEffect, useRef } from "react";
import { when } from "./format.js";
import {
  FileUp,
  Download,
  ExternalLink,
  CalendarDays,
  Trash2,
  ClipboardPaste,
  Check,
  ChevronRight,
  Sparkles,
  Loader2,
  FileSpreadsheet,
  RotateCcw,
  GraduationCap,
  ShieldCheck,
  Upload,
  Save,
  CalendarPlus,
} from "lucide-react";
import {
  id,
  day,
  dateKey,
  md,
  wd,
  monday,
  week,
  stamp,
  time,
  mergeCourses,
  weeks,
  campus,
  adjust,
  courseNameKey,
} from "./campus";
import {
  calendarInsight,
  calendarHeadline,
  calendarEnd,
  restRanges,
} from "./api-model";
import { readCourses } from "./imports";
import { parseEduCourses, hasEduBridge } from "./edu";
import { statuses, parseNotice } from "./adapters";
import { permission } from "./reminders";
import {
  COURSE_PALETTE_SIZE,
  COURSE_COLOR_NAMES,
  autoColorIndex,
  assignCourseColors,
  courseColorIndex,
  isValidColor,
  recolorCourse,
} from "./colors";
import { shortRoom } from "./timetable";
import { conflictsWith, conflictPairs, conflictSummary } from "./conflicts";
import {
  makeBackup,
  parseBackup,
  backupSummary,
  buildIcs,
  saveTextFile,
  backupFileName,
} from "./backup";
import { APP_VERSION } from "./version";
function record(entries) {
  const result = Object.create(null);
  for (const [name, value] of entries) result[name] = value;
  return result;
}
export const stampInput = (n) => dateKey(new Date(n)) + "T" + time(new Date(n));
export function Form({ onSave, children, label = "保存" }) {
  let [error, set] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        try {
          onSave(
            record(
              [...new FormData(e.currentTarget)].map(([k, v]) => [k, v.trim()]),
            ),
          );
        } catch (e) {
          set(e.message);
        }
      }}
    >
      {children}
      {error && <p className="error">{error}</p>}
      <button className="primary">{label}</button>
    </form>
  );
}
export function Field({ label, ...attrs }) {
  return (
    <label className="field">
      {label}
      <input maxLength={100} {...attrs} />
    </label>
  );
}
function Times({ c }) {
  return (
    <div className="row">
      <Field
        label="开始"
        type="time"
        name="start"
        required
        defaultValue={c.start || "08:00"}
      />
      <Field
        label="结束"
        type="time"
        name="end"
        required
        defaultValue={c.end || "09:35"}
      />
    </div>
  );
}
function ColorPicker({ color, setColor, name, hint }) {
  const autoPreview = autoColorIndex(name || "课程");
  return (
    <>
      <div className="colorHead">
        <span>课程颜色</span>
        <button
          type="button"
          className={"colorAutoBtn" + (color < 0 ? " active" : "")}
          onClick={() => setColor(-1)}
          aria-pressed={color < 0}
        >
          <Sparkles size={13} />
          自动配色
          {color < 0 ? <Check size={13} /> : null}
        </button>
      </div>
      <div className="colorGrid" role="group" aria-label="课程颜色">
        {Array.from({ length: COURSE_PALETTE_SIZE }, (_, i) => (
          <button
            key={i}
            type="button"
            className={"colorSwatch c" + i + (color === i ? " active" : "")}
            onClick={() => setColor(i)}
            title={COURSE_COLOR_NAMES[i]}
            aria-label={COURSE_COLOR_NAMES[i]}
            aria-pressed={color === i}
          />
        ))}
      </div>
      <input type="hidden" name="color" value={color} />
      <small className="colorNote">
        {color < 0
          ? "同一门课共用一种颜色，改名后会重新匹配"
          : "已选择 " + COURSE_COLOR_NAMES[color] + " · 同名课程一起生效"}
        {color < 0 && name
          ? "，当前使用「" + COURSE_COLOR_NAMES[autoPreview] + "」"
          : ""}
      </small>
      {hint ? <small className="colorNote">{hint}</small> : null}
    </>
  );
}

export function CourseForm({ ctx, c = {}, move = false }) {
  let { data, finish, term, selected } = ctx;
  let [color, setColor] = useState(isValidColor(c.color) ? c.color : -1);
  let [pendingConflict, setPendingConflict] = useState(null);
  const conflictRef = useRef(null);
  let single = move || !!c.date;
  let current = week(selected, term);
  useEffect(() => {
    if (pendingConflict)
      conflictRef.current?.scrollIntoView({ block: "nearest" });
  }, [pendingConflict]);
  return (
    <Form
      label={move ? "确认调课" : "保存课程"}
      onSave={(v) => {
        if (v.start >= v.end) throw Error("结束时间须晚于开始时间");
        if (move) {
          const next = adjust(data.courses, c, v);
          const moved =
            next.length > data.courses.length ? next[next.length - 1] : null;
          const conflicts = moved ? conflictsWith(next, moved) : [];
          const commit = () =>
            finish(
              { courses: next },
              conflicts.length ? "已调课，冲突课程已分栏显示" : "已调整本次课程",
            );
          if (conflicts.length) {
            setPendingConflict({
              message:
                conflictSummary(conflicts) +
                " 时间重叠。保存后会并排分栏显示。",
              commit,
            });
            return;
          }
          return commit();
        }
        if (!v.name) throw Error("请填写课程名称");
        if (!single) weeks(v.weeks);
        let item = {
          ...c,
          ...v,
          id: c.id || id(),
          term: c.term || term,
          day: Number(v.day) || day(v.date),
        };
        delete item.color;
        const picked = Number(v.color);
        if (isValidColor(picked)) item.color = picked;
        let courses = [...data.courses.filter((x) => x.id !== item.id), item];
        if (isValidColor(item.color))
          courses = recolorCourse(courses, item.name, item.color);
        else courses = assignCourseColors(courses);
        const conflicts = conflictsWith(courses, item);
        const commit = () =>
          finish(
            { courses },
            conflicts.length ? "课程已保存，冲突课程已分栏显示" : "课程已保存",
          );
        if (conflicts.length) {
          setPendingConflict({
            message:
              conflictSummary(conflicts) +
              " 时间重叠。保存后两门课会在课表中并排分栏显示。",
            commit,
          });
          return;
        }
        setPendingConflict(null);
        commit();
      }}
    >
      {move ? (
        <b>
          {c.name} · 原定 {md(c.on)}
        </b>
      ) : (
        <Field
          label="课程名称"
          required
          name="name"
          defaultValue={c.name}
          placeholder="如 电路原理"
        />
      )}
      {single ? (
        <Field
          type="date"
          required
          label="上课日期"
          name="date"
          defaultValue={c.on || c.date}
        />
      ) : (
        <>
          <div className="row">
            <label className="field">
              星期
              <select name="day" defaultValue={c.day || day(selected)}>
                {Array.from("一二三四五六日", (s, i) => (
                  <option key={s} value={i + 1}>
                    周{s}
                  </option>
                ))}
              </select>
            </label>
            <Field
              label="周次"
              name="weeks"
              defaultValue={
                c.weeks ||
                (current > 16 && current <= 30 ? String(current) : "1-16")
              }
              required
            />
          </div>
          <small>
            第 1 周从 {c.term || term} 开始，可填 1-16单、2-18双 或 1,3,5
          </small>
        </>
      )}
      <Times c={c} />
      <Field label="教室" name="room" defaultValue={c.room} />
      {!move && <Field label="教师" name="teacher" defaultValue={c.teacher} />}
      {!move && (
        <div className="field">
          <ColorPicker color={color} setColor={setColor} name={c.name} />
        </div>
      )}
      {pendingConflict && (
        <div
          className="previewConflict conflictInline"
          role="alert"
          ref={conflictRef}
        >
          <b>检测到上课时间重叠</b>
          <small>{pendingConflict.message}</small>
          <div className="row">
            <button
              type="button"
              className="soft grow"
              onClick={() => setPendingConflict(null)}
            >
              返回修改
            </button>
            <button
              type="button"
              className="primary grow"
              onClick={() => {
                const p = pendingConflict;
                setPendingConflict(null);
                p.commit();
              }}
            >
              仍然保存
            </button>
          </div>
        </div>
      )}
    </Form>
  );
}

/** 整门课共享的设置：改名与颜色同步到同名同学期的所有安排。 */
export function GroupForm({ ctx, x }) {
  const { data, finish } = ctx;
  const name = courseNameKey(x);
  const term = String(x.term || "");
  const records = data.courses.filter(
    (c) => courseNameKey(c) === name && String(c.term || "") === term,
  );
  const first = records[0] || {};
  let [color, setColor] = useState(isValidColor(first.color) ? first.color : -1);
  return (
    <Form
      label="保存整门课"
      onSave={(v) => {
        const nextName = String(v.name || "").trim();
        if (!nextName) throw Error("请填写课程名称");
        if (nextName !== name) {
          const clash = data.courses.some(
            (c) =>
              courseNameKey(c) === nextName && String(c.term || "") === term,
          );
          if (clash) throw Error("当前学期已有同名课程，请直接编辑该课程");
        }
        const picked = Number(v.color);
        let courses = data.courses.map((c) => {
          if (courseNameKey(c) !== name || String(c.term || "") !== term)
            return c;
          const item = { ...c, name: nextName };
          if (isValidColor(picked)) item.color = picked;
          else delete item.color;
          return item;
        });
        if (isValidColor(picked))
          courses = recolorCourse(courses, nextName, picked);
        else courses = assignCourseColors(courses);
        finish({ courses }, "整门课已更新");
      }}
    >
      <p>
        共 {records.length} 段安排；这里只改课程名和颜色，各段的上课时间、教室、周次保持不变。
      </p>
      <Field
        label="课程名称"
        required
        name="name"
        defaultValue={name}
        placeholder="如 电路原理"
      />
      <div className="field">
        <ColorPicker
          color={color}
          setColor={setColor}
          name={name}
          hint="保存后，这门课的所有安排一起生效。"
        />
      </div>
    </Form>
  );
}
export function Term({ ctx }) {
  const cal = ctx.data.calendar;
  const insight = calendarInsight(cal, ctx.today);
  const head = calendarHeadline(insight);
  const ranges = restRanges(cal);
  const nextRest = ranges.find((r) => r.start > ctx.today);
  const terms = cal?.terms?.length
    ? cal.terms.map((start, i) => ({
        start,
        end: calendarEnd(start, cal.counts[i]),
        weeks: cal.counts[i],
        index: i,
      }))
    : [];
  const stale =
    !cal?.terms?.length ||
    !cal?.counts?.length ||
    !cal.rest ||
    Date.now() - (cal.synced || 0) >= 7 * 86400000;
  const [checking, setChecking] = useState(stale);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!stale) return;
    let alive = true;
    setChecking(true);
    setError("");
    Promise.resolve(ctx.ensureCalendar?.())
      .catch((e) => {
        if (alive) setError(e?.message || "暂时无法读取学校校历");
      })
      .finally(() => {
        if (alive) setChecking(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  return (
    <>
      <div className="card calDetail">
        <div className="calHead">
          <span className="calIcon">
            <CalendarDays size={19} />
          </span>
          <span className="grow">
            <b>校历解读</b>
            <small>
              {insight
                ? insight.schoolYear + " · " + insight.termName
                : "自动读取学校校历"}
            </small>
          </span>
        </div>
        {head ? (
          <>
            <div className="calMain">
              <b>{head.title}</b>
              <span>{head.subtitle}</span>
            </div>
            <div className="calBar">
              <i style={{ width: head.progress + "%" }} />
            </div>
            <small className="calMeta">{head.meta}</small>
          </>
        ) : (
          <p className="manageHint">
            {checking
              ? "正在自动读取学校校历…"
              : error
                ? "暂时无法读取学校校历，将自动重试；也可以点下方打开官网校历。"
                : "尚未读取学校校历，打开本页时会自动获取。"}
          </p>
        )}
        {cal?.synced ? (
          <small className="calSynced">
            校历更新于：{when(cal.synced)}
          </small>
        ) : null}
      </div>

      {terms.length > 0 && (
        <div className="card termList">
          {terms.map((t) => (
            <div
              key={t.start}
              className={
                "termRow" + (insight?.termIndex === t.index ? " current" : "")
              }
            >
              <span className="termBadge">{t.index === 0 ? "秋" : "春"}</span>
              <span className="grow">
                <b>{t.index === 0 ? "秋季学期" : "春季学期"}</b>
                <small>
                  {md(t.start)} – {md(t.end)} · 共 {t.weeks} 周
                </small>
              </span>
              {insight?.termIndex === t.index && <em>当前</em>}
            </div>
          ))}
        </div>
      )}

      {ranges.length > 0 ? (
        <>
          <div className="restHeading">
            <b>节假日与休课</b>
            <small>自动读取学校校历，休课日不上课、不提醒</small>
          </div>
          <div className="card termList restList">
            {ranges.map((r) => {
              const active = r.start <= ctx.today && ctx.today <= r.end;
              const upcoming = nextRest && nextRest.start === r.start;
              const past = r.end < ctx.today;
              return (
                <div
                  key={r.start + r.name}
                  className={
                    "termRow restRow" +
                    (active ? " current" : "") +
                    (past ? " past" : "")
                  }
                >
                  <span className="termBadge">休</span>
                  <span className="grow">
                    <b>{r.name}</b>
                    <small>
                      {r.start === r.end
                        ? `${md(r.start)} ${wd(r.start)}`
                        : `${md(r.start)} – ${md(r.end)}`}{" "}
                      · {r.days} 天
                    </small>
                  </span>
                  {active ? <em>今天休课</em> : upcoming ? <em>下一次</em> : null}
                </div>
              );
            })}
          </div>
        </>
      ) : cal?.rest ? (
        <p className="manageHint">校历暂未标注节假日或寒暑假。</p>
      ) : cal ? (
        <p className="manageHint">
          {checking
            ? "正在自动更新节假日信息…"
            : "节假日信息会在下次自动读取校历后显示。"}
        </p>
      ) : null}

      <button
        type="button"
        className="primary"
        onClick={() => ctx.openOfficial(campus.calendar, "南信大校历")}
      >
        <ExternalLink size={16} />
        打开官网校历
      </button>
      <small className="calAutoNote">
        校历与节假日均自动读取自学校官方校历，无需手动设置。
      </small>
    </>
  );
}
function groupPreviewCourses(items) {
  const map = new Map();
  for (const c of items || []) {
    const name = String(c?.name || "未命名课程").trim() || "未命名课程";
    if (!map.has(name)) {
      map.set(name, { name, color: courseColorIndex(c), items: [] });
    }
    map.get(name).items.push(c);
  }
  return [...map.values()];
}

export function Importer({ ctx }) {
  let [preview, setPreview] = useState(null),
    [message, msg] = useState(""),
    [busy, toggle] = useState(false),
    [replacing, setReplacing] = useState(false);
  const eduReady = hasEduBridge();
  let poll = useRef(null);
  const msgRef = useRef(null);
  const live = useRef({ courses: ctx.data.courses, term: ctx.term });
  live.current = { courses: ctx.data.courses, term: ctx.term };

  function stopPoll() {
    if (poll.current) clearInterval(poll.current);
    poll.current = null;
  }

  function buildPreview(parsed, startDate) {
    const existing = live.current.courses;
    const colored = assignCourseColors(parsed);
    const added = mergeCourses(existing, colored);
    const addedIds = new Set(added.map((c) => c.id));
    const merged = assignCourseColors([...existing, ...added]);
    const addedItems = merged.filter((c) => addedIds.has(c.id));
    const replace = assignCourseColors(colored);
    const previewItems = addedItems.length ? addedItems : replace;
    const names = new Set(colored.map((c) => String(c.name || "").trim()));
    return {
      termStart: startDate,
      addedCount: added.length,
      duplicates: colored.length - added.length,
      addedItems,
      merged,
      replace,
      conflicts: conflictPairs(merged, names),
      replaceConflicts: conflictPairs(replace),
      groups: groupPreviewCourses(previewItems),
      summary: {
        sessions: colored.length,
        courses: names.size,
        colors: new Set(previewItems.map((c) => courseColorIndex(c))).size,
      },
    };
  }

  function applyEduResult(raw) {
    stopPoll();
    toggle(false);
    try {
      const payload = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (!payload || payload.error) throw Error(payload?.error || "教务返回为空");
      const startDate = monday(
        payload.termStart || live.current.term || dateKey(new Date()),
      );
      const parsed = parseEduCourses(payload.courses, payload.slots, startDate);
      if (!parsed.length) {
        setPreview(null);
        msg("未识别到课程，请确认已登录且该学期课表已发布。");
        return;
      }
      setPreview(buildPreview(parsed, startDate));
      setReplacing(false);
      msg("");
    } catch (e) {
      setPreview(null);
      msg("教务数据解析失败 · " + e.message);
    }
  }

  useEffect(() => {
    window.__onEduResult = (raw) => applyEduResult(raw);
    window.__onEduError = (err) => {
      stopPoll();
      toggle(false);
      setPreview(null);
      msg(String(err || "教务导入未完成"));
    };
    return () => {
      stopPoll();
      if (window.__onEduResult) window.__onEduResult = null;
      if (window.__onEduError) window.__onEduError = null;
    };
  }, []);

  useEffect(() => {
    if (!preview) return;
    const sheet = document.querySelector(".sheet");
    if (sheet) sheet.scrollTop = 0;
  }, [preview]);

  useEffect(() => {
    if (!message || preview) return;
    msgRef.current?.scrollIntoView({ block: "nearest" });
  }, [message, preview]);

  function startEdu() {
    if (!eduReady || busy) return;
    stopPoll();
    toggle(true);
    setPreview(null);
    setReplacing(false);
    msg("已打开教务窗口：请登录并在页面内打开「我的课表」，再点底部「一键导入」");
    try {
      window.Connect.eduStart();
    } catch (e) {
      toggle(false);
      msg("无法打开教务窗口 · " + e.message);
      return;
    }
    poll.current = setInterval(() => {
      let raw = "",
        err = "";
      try {
        raw = window.Connect.eduResult?.() || "";
        err = window.Connect.eduError?.() || "";
      } catch {
        raw = "";
      }
      if (err) {
        stopPoll();
        toggle(false);
        msg(err);
        return;
      }
      if (raw) applyEduResult(raw);
    }, 1500);
  }

  function cancelEdu() {
    stopPoll();
    toggle(false);
    window.Connect.eduClose?.();
    msg("已取消本次教务导入");
  }

  async function read(e) {
    let file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    if (busy) return;
    toggle(true);
    setPreview(null);
    msg("正在解析 " + file.name + "…");
    try {
      let parsed = await readCourses(file, live.current.term);
      if (parsed.length > 1200 || !parsed.length)
        throw Error("请提供 1 到 1200 条课程");
      setPreview(buildPreview(parsed, ctx.term));
      setReplacing(false);
      msg("");
    } catch (e) {
      msg("未导入 · " + e.message);
    } finally {
      toggle(false);
    }
  }

  function confirmMerge() {
    if (!preview) return;
    ctx.finish(
      { courses: preview.merged },
      "已合并导入 " + preview.addedCount + " 条新排课，自动完成配色",
    );
  }

  function doReplace() {
    if (!preview) return;
    ctx.finish(
      { courses: preview.replace },
      "已替换为 " + preview.replace.length + " 条排课，自动完成配色",
    );
  }

  const existingCount = ctx.data.courses.length;
  const previewItemsCount = preview?.groups.reduce(
    (sum, g) => sum + g.items.length,
    0,
  );

  return (
    <>
      <div className="importLead">
        <span className="importBadge">
          <Sparkles size={13} />
          自动识别 · 自动配色 · 可预览
        </span>
        <h2>把课表带进来</h2>
        <p>教务课表一键读取，也支持 Excel / ICS。导入前先看预览，再决定合并或替换。</p>
      </div>

      {!preview && (
        <>
          {eduReady ? (
            <div className={"importHero" + (busy ? " busy" : "")}>
              <div className="importHeroTop">
                <span className="tile school">
                  <GraduationCap size={21} />
                </span>
                <span className="grow">
                  <b>南信大教务一键导入</b>
                  <small>金智教务 · 自动读取学期、作息与课表</small>
                </span>
                <span className="tag hot">推荐</span>
              </div>
              <ol className="importSteps">
                <li>
                  <i>1</i>
                  <span>打开教务窗口并登录</span>
                </li>
                <li>
                  <i>2</i>
                  <span>在教务页打开「我的课表」</span>
                </li>
                <li>
                  <i>3</i>
                  <span>点底部「一键导入当前课表」</span>
                </li>
              </ol>
              {busy ? (
                <>
                  <div className="importRunning" role="status">
                    <Loader2 className="spin" size={17} />
                    <span>等待教务窗口返回课表…</span>
                  </div>
                  <button className="soft" onClick={cancelEdu}>
                    取消导入
                  </button>
                </>
              ) : (
                <button className="primary" onClick={startEdu}>
                  <FileUp size={17} />
                  打开教务 · 一键导入
                </button>
              )}
            </div>
          ) : (
            <div className="card importNote">
              在安卓 App 内可直接打开教务窗口一键导入；当前浏览器请先用下方文件导入。
            </div>
          )}

          <div className="importMethods">
            <label className={"methodCard" + (busy ? " disabled" : "")}>
              <span className="tile map">
                <FileSpreadsheet size={20} />
              </span>
              <span className="grow">
                <b>从文件导入</b>
                <small>Excel (.xlsx) 或系统日历 (.ics)</small>
              </span>
              <span className="softBtn">选择文件</span>
              <input
                hidden
                type="file"
                accept=".xlsx,.ics"
                disabled={busy}
                onChange={read}
              />
            </label>
            <a
              className="line importTemplate"
              href="/courses.xlsx"
              download="信大校园课表.xlsx"
            >
              <Download size={17} />
              <span className="grow">
                下载 Excel 模板
                <small>第一行保留表头，时间填 08:00，周次如 1-16单</small>
              </span>
              <ChevronRight size={16} />
            </a>
            <button
              className="soft"
              onClick={() => ctx.open("course")}
              disabled={busy}
            >
              手动添加课程
            </button>
          </div>

          <button className="line" onClick={() => ctx.open("term")}>
            <CalendarDays size={19} />
            <span className="grow">
              第一周从 {ctx.term} 开始
              <small>影响周次展开与手动加课</small>
            </span>
            <ChevronRight />
          </button>

          {message && (
            <p ref={msgRef} role="status" className="importMsg">
              {message}
            </p>
          )}
        </>
      )}

      {preview && (
        <div className="card importPreview">
          <div className="previewTop">
            <span className="tile school">
              <Check size={20} />
            </span>
            <span className="grow">
              <b>识别到 {preview.summary.sessions} 条排课</b>
              <small>
                {preview.summary.courses} 门课程 · {preview.summary.colors} 种配色
                · 第 1 周从 {preview.termStart}
              </small>
            </span>
          </div>
          <div className="previewStats">
            <span>
              <b>{preview.addedCount}</b>新增排课
            </span>
            <span>
              <b>{preview.duplicates}</b>已存在
            </span>
            <span>
              <b>{preview.summary.courses}</b>门课程
            </span>
          </div>
          {(() => {
            const conflicts = preview.addedCount
              ? preview.conflicts
              : preview.replaceConflicts;
            return conflicts.length ? (
              <div className="previewConflict" role="alert">
                <b>检测到 {conflicts.length} 处时间重叠</b>
                <small>
                  {conflictSummary(conflicts)}。导入后这些课会在课表中并排分栏显示。
                </small>
              </div>
            ) : null;
          })()}

          <div className="previewHead">
            <b>{preview.addedCount ? "将新增的课程" : "这些课程已存在"}</b>
            <small>同一门课共用一色，可稍后在课程里手动调整</small>
          </div>
          <div className="previewList">
            {preview.groups.map((g) => (
              <div className="previewGroup" key={g.name}>
                <div className="previewCourse">
                  <i className={"previewDot c" + g.color} />
                  <b>{g.name}</b>
                  <small>{g.items.length} 条</small>
                </div>
                <ul>
                  {g.items.slice(0, 4).map((c) => (
                    <li key={c.id}>
                      <span>
                        {c.date || "周" + "一二三四五六日"[c.day] + " " + c.weeks + "周"}
                      </span>
                      <span>
                        {c.start}–{c.end}
                      </span>
                      <span>{shortRoom(c.room) || "地点待定"}</span>
                    </li>
                  ))}
                </ul>
                {g.items.length > 4 && (
                  <small className="previewMore">
                    还有 {g.items.length - 4} 条排课未展示…
                  </small>
                )}
              </div>
            ))}
            {preview.groups.length === 0 && previewItemsCount === 0 && (
              <p className="importMsg">没有可预览的排课</p>
            )}
          </div>

          {preview.addedCount > 0 && (
            <button className="primary" onClick={confirmMerge}>
              <Check size={17} />
              合并导入 · 新增 {preview.addedCount} 条
            </button>
          )}
          {replacing ? (
            <div className="importConfirm">
              <p>
                将清空现有 {existingCount} 条课程及手动调课/停课记录，替换为这份课表。
              </p>
              <div className="row">
                <button
                  className="soft grow"
                  onClick={() => setReplacing(false)}
                >
                  取消
                </button>
                <button className="primary grow" onClick={doReplace}>
                  确认替换
                </button>
              </div>
            </div>
          ) : (
            <button
              className="soft"
              onClick={() =>
                existingCount ? setReplacing(true) : doReplace()
              }
            >
              <RotateCcw size={16} />
              {existingCount
                ? "替换现有课表（" + preview.replace.length + " 条）"
                : "使用这份课表（" + preview.replace.length + " 条）"}
            </button>
          )}
          <button
            className="linkBtn"
            onClick={() => {
              setPreview(null);
              setReplacing(false);
              msg("");
            }}
          >
            重新选择导入方式
          </button>
        </div>
      )}
    </>
  );
}
export function ParcelForm({ ctx, p = {} }) {
  let [entry, set] = useState({ status: "待取件", ...p }),
    [notice, change] = useState("");
  function bind(key) {
    return {
      value: entry[key] || "",
      onChange: (e) => set({ ...entry, [key]: e.target.value }),
    };
  }
  return (
    <>
      <div className="row">
        <textarea
          placeholder="粘贴取件短信，识别后请核对"
          maxLength={1200}
          value={notice}
          onChange={(e) => change(e.target.value)}
        />
        <button
          className="soft"
          disabled={!notice.trim()}
          onClick={() => {
            let v = parseNotice(notice);
            set({
              ...entry,
              ...record(Object.entries(v).filter(([, x]) => x)),
            });
            change("");
            ctx.tip("请核对识别结果，原短信不会保存");
          }}
        >
          <ClipboardPaste />
          识别
        </button>
      </div>
      <Form
        label="保存快递"
        onSave={() => {
          let result = record(
            Object.entries(entry).map(([k, v]) => [
              k,
              typeof v === "string" ? v.trim() : v,
            ]),
          );
          if (!result.num && !result.code)
            throw Error("请至少填写取件码或运单号");
          if (
            result.num &&
            ctx.data.parcels.some(
              (x) =>
                x.num?.toUpperCase() === result.num.toUpperCase() &&
                x.id !== p.id,
            )
          )
            throw Error("已有这个运单号，请直接编辑原包裹");
          if (
            result.remind &&
            result.remind !== p.remind &&
            result.remind <= Date.now()
          )
            throw Error("提醒时间应晚于现在");
          result.id = p.id || id();
          result.carrier = result.carrier || "其他快递";
          if (result.num !== p.num || result.carrier !== p.carrier)
            delete result.trace;
          let log = p.log || [];
          result.log =
            p.status === result.status
              ? log
              : [{ status: result.status, at: Date.now() }, ...log];
          if (result.status !== "待取件") result.remind = 0;
          if (result.remind) permission().catch(() => {});
          ctx.finish(
            {
              parcels: [
                result,
                ...ctx.data.parcels.filter((x) => x.id !== p.id),
              ],
            },
            "快递已保存",
          );
        }}
      >
        <div className="seg">
          {statuses.map((s) => (
            <button
              key={s}
              type="button"
              className={entry.status === s ? "active" : ""}
              onClick={() => set({ ...entry, status: s })}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="row">
          <Field label="快递公司" placeholder="如 中通" {...bind("carrier")} />
          <Field label="取件码" placeholder="如 3-8-205" {...bind("code")} />
        </div>
        <Field
          label="取件地址"
          placeholder="驿站、货架或快递柜"
          {...bind("address")}
        />
        <Field label="运单号" {...bind("num")} />
        <Field label="最新物流 · 手动记录" {...bind("note")} />
        {entry.status === "待取件" && (
          <Field
            label="取件提醒（可选）"
            type="datetime-local"
            value={entry.remind ? stampInput(entry.remind) : ""}
            onChange={(e) =>
              set({ ...entry, remind: +new Date(e.target.value) || 0 })
            }
          />
        )}
      </Form>
    </>
  );
}
export function TaskForm({ ctx, kind }) {
  let laundry = kind === "洗衣";
  return (
    <Form
      label={laundry ? "开始本机计时" : "添加提醒"}
      onSave={(v) => {
        let at = laundry
          ? Date.now() + Number(v.mins) * 60000
          : +new Date(v.at);
        if (!(at > Date.now())) throw Error("请选择未来的时间");
        let task = { kind, at, title: v.title || kind, id: id() };
        permission().catch(() => {});
        ctx.finish({ tasks: [task, ...ctx.data.tasks] }, "已加入提醒中心");
      }}
    >
      <Field
        label={laundry ? "设备备注" : "课程名称"}
        name="title"
        placeholder={laundry ? "如 3 号机" : "如 大学物理"}
      />
      {laundry ? (
        <Field
          type="number"
          name="mins"
          required
          min="1"
          max="300"
          label="剩余分钟"
          defaultValue="35"
        />
      ) : (
        <Field
          type="datetime-local"
          label="提醒时间"
          name="at"
          required
          defaultValue={stampInput(Date.now() + 600000)}
        />
      )}
      <p>
        仅在本机记录。
        {laundry
          ? "计时结束后请以设备显示为准。"
          : "请按学习通要求亲自完成签到。"}
      </p>
    </Form>
  );
}

export function BackupPanel({ ctx }) {
  const { data, finish, tip } = ctx;
  const [pending, setPending] = useState(null);
  const [error, setError] = useState("");
  function exportJson() {
    try {
      const payload = makeBackup(data);
      const mode = saveTextFile(
        backupFileName("backup", "json"),
        "application/json",
        JSON.stringify(payload, null, 2),
      );
      tip(mode === "native" ? "请选择保存位置" : "备份已下载");
    } catch (e) {
      tip("导出失败 · " + e.message);
    }
  }
  function exportIcs() {
    try {
      const text = buildIcs(data.courses);
      const mode = saveTextFile(
        backupFileName("ics", "ics"),
        "text/calendar",
        text,
      );
      tip(mode === "native" ? "请选择保存位置" : "课表已导出");
    } catch (e) {
      tip(e.message);
    }
  }
  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setPending(null);
    try {
      if (file.size > 2_000_000) throw Error("备份文件过大");
      const restored = parseBackup(await file.text());
      setPending(restored);
    } catch (err) {
      setError(err.message || "读取备份失败");
    }
  }
  function restore() {
    if (!pending) return;
    ctx.confirm("恢复备份会覆盖当前课表、快递、提醒和偏好设置，确定继续？", () =>
      finish(pending, "备份已恢复"),
    );
  }
  const stats = pending ? backupSummary(pending) : null;
  return (
    <>
      <p>
        备份文件保存在你选择的位置，不经过网络；文件未加密，请妥善保管。
      </p>
      <div className="card backupCard">
        <button className="line" onClick={exportJson}>
          <Save size={18} />
          <span className="grow">
            导出 JSON 备份
            <small>课表、快递、提醒与外观偏好</small>
          </span>
          <ChevronRight size={16} />
        </button>
        <button className="line" onClick={exportIcs}>
          <CalendarPlus size={18} />
          <span className="grow">
            导出课表 .ics
            <small>导入系统日历或分享给同学</small>
          </span>
          <ChevronRight size={16} />
        </button>
        <label className="line">
          <Upload size={18} />
          <span className="grow">
            导入备份文件
            <small>支持本应用导出的 JSON 备份</small>
          </span>
          <input
            hidden
            type="file"
            accept=".json,application/json"
            onChange={pick}
          />
          <ChevronRight size={16} />
        </label>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {pending && stats && (
        <div className="card backupPreview">
          <div className="previewTop">
            <span className="tile school">
              <ShieldCheck size={20} />
            </span>
            <span className="grow">
              <b>识别到备份文件</b>
              <small>确认后会覆盖当前本地数据</small>
            </span>
          </div>
          <div className="previewStats">
            <span>
              <b>{stats.courses}</b>门课程
            </span>
            <span>
              <b>{stats.parcels}</b>条快递
            </span>
            <span>
              <b>{stats.tasks}</b>个提醒
            </span>
          </div>
          <button className="primary" onClick={restore}>
            <Check size={17} />
            覆盖恢复这份备份
          </button>
          <button className="linkBtn" onClick={() => setPending(null)}>
            取消
          </button>
        </div>
      )}
      <p className="backupNote">
        当前版本 v{APP_VERSION} · 换机或重装前建议先导出备份。
      </p>
    </>
  );
}

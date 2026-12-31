import React, { useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  GraduationCap,
  LogIn,
  CalendarClock,
  Bell,
  Check,
} from "lucide-react";
import {
  eduQuery,
  parseScorePayload,
  parseExamPayload,
  summarizeScores,
  isFailedScore,
  eduLogin,
  onEduLoginClosed,
  termCodeFor,
} from "./edu-data.js";
import { courseTerms, id, stamp, md, wd, diff } from "./campus";
import { when } from "./format.js";

const SCORE_STALE = 10 * 60 * 1000;

function AuthBox({ ctx, onRetry }) {
  return (
    <div className="card eduAuthCard" role="alert">
      <b>需要登录教务</b>
      <p>
        成绩与考试数据来自学校教务系统。请先在 App 内登录教务（不保存账号密码），登录完成后回到这里重新读取。
      </p>
      <div className="row">
        <button
          className="primary grow"
          onClick={() => {
            const ok = eduLogin();
            if (!ok) ctx.tip("当前环境不支持打开教务登录");
          }}
        >
          <LogIn size={15} />
          登录教务
        </button>
        <button className="soft grow" onClick={onRetry}>
          <RefreshCw size={15} />
          重新读取
        </button>
      </div>
    </div>
  );
}

function formatScoreTerm(term) {
  const raw = String(term || "").trim();
  if (!raw) return "未知学期";
  const m = /^(\d{4})-(\d{4})-([12])/.exec(raw);
  return m ? `${m[1]}-${m[2]} 学年第${m[3]}学期` : raw;
}

/** 成绩查询：教务登录后按学期展示成绩、学分与加权绩点，数据仅存本机加密存储。 */
export function ScoresPanel({ ctx }) {
  const cache = ctx.data.eduScores;
  const rows = cache?.rows || [];
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [errorDetail, setErrorDetail] = useState("");
  const [auth, setAuth] = useState(false);
  const [reload, setReload] = useState(0);
  const summary = useMemo(() => summarizeScores(rows), [rows]);

  async function load() {
    setLoading(true);
    setError("");
    setErrorDetail("");
    setAuth(false);
    try {
      const raw = await eduQuery("scores");
      const next = parseScorePayload(raw);
      ctx.update({ eduScores: { at: Date.now(), rows: next } });
    } catch (e) {
      if (e.code === "AUTH") setAuth(true);
      setError(e.message || "成绩查询失败");
      setErrorDetail(e.detail || "");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (reload || !cache || Date.now() - cache.at > SCORE_STALE) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload]);

  useEffect(
    () =>
      onEduLoginClosed((ok) => {
        if (ok) setReload((n) => n + 1);
      }),
    [],
  );

  return (
    <>
      <div className="card eduHero">
        <span className="tile school">
          <GraduationCap size={21} />
        </span>
        <span className="grow">
          <b>教务成绩</b>
          <small>
            {cache?.at ? "更新于 " + when(cache.at) : "首次读取需要先登录教务"}
          </small>
        </span>
        <button
          className="soft eduRefresh"
          onClick={() => setReload((n) => n + 1)}
          disabled={loading}
          aria-label="刷新成绩"
        >
          <RefreshCw size={14} className={loading ? "spin" : ""} />
          刷新
        </button>
      </div>

      {auth && <AuthBox ctx={ctx} onRetry={() => setReload((n) => n + 1)} />}
      {error && !auth && (
        <p className="error" role="alert">
          {error}
          {errorDetail && <small className="errorDetail">诊断：{errorDetail}</small>}
        </p>
      )}
      {loading && !rows.length && (
        <div className="card blank" role="status">
          <RefreshCw size={17} className="spin" />
          正在读取教务成绩…
        </div>
      )}

      {rows.length > 0 && (
        <>
          <div className="card eduStats">
            <div>
              <b>{summary.gpa ?? "—"}</b>
              <small>加权绩点</small>
            </div>
            <div>
              <b>{summary.credits}</b>
              <small>总学分</small>
            </div>
            <div>
              <b>{summary.count}</b>
              <small>课程门数</small>
            </div>
            <div>
              <b className={summary.failed ? "eduFailNum" : ""}>{summary.failed}</b>
              <small>未通过</small>
            </div>
          </div>
          {summary.terms.map((t) => (
            <div className="card eduTermBlock" key={t.term}>
              <div className="eduTermHead">
                <b>{formatScoreTerm(t.term)}</b>
                <small>
                  学分 {t.credits}
                  {t.gpa !== null ? " · 绩点 " + t.gpa : ""}
                </small>
              </div>
              {t.records.map((r, i) => (
                <div className="eduScoreRow" key={r.code + r.name + i}>
                  <span className="grow">
                    <b>{r.name}</b>
                    <small>
                      {[
                        r.credit ? r.credit + " 学分" : "",
                        r.examType,
                        r.retake,
                        r.gradePoint ? "绩点 " + r.gradePoint : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </span>
                  <em className={isFailedScore(r) ? "eduScore fail" : "eduScore"}>
                    {r.score || "—"}
                  </em>
                </div>
              ))}
            </div>
          ))}
        </>
      )}

      {!loading && !error && !rows.length && !auth && (
        <div className="card blank">
          <GraduationCap size={20} />
          <span>
            {cache
              ? "教务返回的成绩记录为空（0 条），可点「刷新」重试"
              : "还没有成绩数据，登录教务后点「刷新」读取"}
          </span>
          <div className="row">
            <button className="primary grow" onClick={() => setReload((n) => n + 1)}>
              {cache ? "刷新成绩" : "读取成绩"}
            </button>
          </div>
        </div>
      )}

      <small className="manageHint">
        成绩以学校教务系统为准；数据只保存在本机加密存储中，不保存统一身份认证账号密码，也不会上传。
      </small>
    </>
  );
}

/** 考试安排：按学期读取已排考务的考试，支持一键加入本机提醒。 */
export function ExamsPanel({ ctx }) {
  const cal = ctx.data.calendar;
  const termOptions = useMemo(() => {
    const starts = new Set();
    for (const t of cal?.terms || []) starts.add(t);
    for (const t of courseTerms(ctx.data.courses)) starts.add(t);
    if (ctx.term) starts.add(ctx.term);
    if (ctx.data.eduExams?.term) {
      const code = ctx.data.eduExams.term;
      const m = /^(\d{4})-(\d{4})-([12])$/.exec(code);
      if (m) starts.add(m[3] === "1" ? m[1] + "-08-31" : m[2] + "-02-22");
    }
    const seen = new Set();
    const list = [];
    for (const start of [...starts].filter(Boolean).sort().reverse()) {
      const code = termCodeFor(start);
      if (!code || seen.has(code)) continue;
      seen.add(code);
      list.push({
        start,
        code,
        label: start.slice(0, 4) + (Number(start.slice(5, 7)) >= 8 ? " 秋" : " 春"),
      });
    }
    return list;
  }, [cal, ctx.data.courses, ctx.term, ctx.data.eduExams?.term]);

  const defaultCode = termCodeFor(ctx.term) || termCodeFor(ctx.today);
  const [termCode, setTermCode] = useState(defaultCode);
  const cache = ctx.data.eduExams;
  const rows = cache?.term === termCode ? cache?.rows || [] : [];
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [errorDetail, setErrorDetail] = useState("");
  const [auth, setAuth] = useState(false);
  const [reload, setReload] = useState(0);

  async function load(code = termCode) {
    setLoading(true);
    setError("");
    setErrorDetail("");
    setAuth(false);
    try {
      const raw = await eduQuery("exams", code);
      const next = parseExamPayload(raw, code);
      ctx.update({ eduExams: { at: Date.now(), term: code, rows: next } });
    } catch (e) {
      if (e.code === "AUTH") setAuth(true);
      setError(e.message || "考试安排查询失败");
      setErrorDetail(e.detail || "");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const hit = ctx.data.eduExams;
    if (reload || !hit || hit.term !== termCode || Date.now() - hit.at > SCORE_STALE)
      load(termCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [termCode, reload]);

  useEffect(
    () =>
      onEduLoginClosed((ok) => {
        if (ok) setReload((n) => n + 1);
      }),
    [],
  );

  function remindFor(list) {
    const tasks = [...(ctx.data.tasks || [])];
    let added = 0;
    for (const exam of list) {
      const at = stamp(exam.date, exam.start) - 45 * 60000;
      if (!(at > Date.now())) continue;
      const title = exam.name + " 考试";
      if (tasks.some((t) => !t.done && t.kind === "考试" && t.title === title && t.at === at))
        continue;
      tasks.unshift({ id: id(), kind: "考试", title, at });
      added++;
    }
    if (!added) {
      ctx.tip("这些考试已加入提醒，或考试时间已过");
      return;
    }
    ctx.update({ tasks });
    ctx.tip("已加入 " + added + " 条考试提醒（提前 45 分钟）");
  }

  return (
    <>
      <div className="card eduHero">
        <span className="tile school">
          <CalendarClock size={21} />
        </span>
        <span className="grow">
          <b>考试安排</b>
          <small>
            {cache?.term === termCode && cache?.at
              ? "更新于 " + when(cache.at)
              : "读取教务已排考务的考试"}
          </small>
        </span>
        <button
          className="soft eduRefresh"
          onClick={() => setReload((n) => n + 1)}
          disabled={loading}
          aria-label="刷新考试安排"
        >
          <RefreshCw size={14} className={loading ? "spin" : ""} />
          刷新
        </button>
      </div>

      {termOptions.length > 1 && (
        <div className="chips eduTermChips" role="tablist" aria-label="选择学期">
          {termOptions.map((t) => (
            <button
              key={t.code}
              role="tab"
              aria-selected={termCode === t.code}
              className={termCode === t.code ? "active" : ""}
              onClick={() => setTermCode(t.code)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {auth && (
        <AuthBox ctx={ctx} onRetry={() => setReload((n) => n + 1)} />
      )}
      {error && !auth && (
        <p className="error" role="alert">
          {error}
          {errorDetail && <small className="errorDetail">诊断：{errorDetail}</small>}
        </p>
      )}
      {loading && !rows.length && (
        <div className="card blank" role="status">
          <RefreshCw size={17} className="spin" />
          正在读取考试安排…
        </div>
      )}

      {rows.length > 0 && (
        <>
          <div className="row eduExamActions">
            <button
              className="primary grow"
              onClick={() => remindFor(rows.filter((e) => diff(e.date, ctx.today) >= 0))}
            >
              <Bell size={15} />
              本学期考试全部设提醒
            </button>
          </div>
          {rows.map((exam) => {
            const days = diff(exam.date, ctx.today);
            const past = days < 0 || stamp(exam.date, exam.end) <= ctx.now;
            return (
              <div className={"card eduExamCard" + (past ? " past" : "")} key={exam.id}>
                <div className="eduExamTop">
                  <span className="eduExamDate">
                    <b>{md(exam.date)}</b>
                    <small>{wd(exam.date)}</small>
                  </span>
                  <span className="grow">
                    <b>{exam.name}</b>
                    <small>
                      {exam.start}–{exam.end}
                      {exam.room || exam.building
                        ? " · " + [exam.building, exam.room].filter(Boolean).join(" ")
                        : ""}
                      {exam.seat ? " · 座位 " + exam.seat : ""}
                    </small>
                  </span>
                  <em className={"eduExamDays" + (days >= 0 && days <= 7 ? " soon" : "")}>
                    {past ? "已结束" : days === 0 ? "今天" : days + " 天后"}
                  </em>
                </div>
                {(exam.campus || exam.batch) && (
                  <small className="eduExamMeta">
                    {[exam.campus, exam.batch].filter(Boolean).join(" · ")}
                  </small>
                )}
                {!past && (
                  <button className="soft eduExamRemindBtn" onClick={() => remindFor([exam])}>
                    <Check size={14} />
                    加入提醒（提前 45 分钟）
                  </button>
                )}
              </div>
            );
          })}
        </>
      )}

      {!loading && !error && !rows.length && !auth && (
        <div className="card blank">
          <CalendarClock size={20} />
          <span>
            {cache?.term === termCode
              ? "该学期（" + (termCode || "未知") + "）暂未查询到已排考试"
              : "该学期暂未查询到已排考试，或尚未登录教务"}
          </span>
          <div className="row">
            <button className="primary grow" onClick={() => setReload((n) => n + 1)}>
              读取考试安排
            </button>
          </div>
        </div>
      )}

      <small className="manageHint">
        考试安排来自学校教务系统（仅显示已排时间与考场的考试）；本机提醒只是辅助，请以教务与学院通知为准。
      </small>
    </>
  );
}

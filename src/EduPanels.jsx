import React, { useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  GraduationCap,
  LogIn,
  CalendarClock,
  Bell,
  Check,
  Search,
  Download,
  Share2,
  AlertTriangle,
  ChevronDown,
} from "lucide-react";
import {
  eduQuery,
  parseScorePayload,
  parseExamPayload,
  summarizeScores,
  isFailedScore,
  isRiskScore,
  buildScoresCsv,
  eduLogin,
  onEduLoginClosed,
  termCodeFor,
} from "./edu-data.js";
import { buildExamsIcs, saveTextFile, backupFileName } from "./backup.js";
import { planTargetGpa, simulateRetake, shortTermLabel } from "./gpa-plan.js";
import { buildAcademicSummary, gpaDeltaText } from "./academic-summary.js";
import { analyzeExamSchedule } from "./exam-insights.js";
import { buildScoreCard, shareCardCanvas } from "./shareCard.js";
import { courseTerms, id, stamp, md, wd, diff } from "./campus";
import { when } from "./format.js";
import { normalizeExamLead } from "./reminder-prefs.js";

const SCORE_STALE = 10 * 60 * 1000;

export function AuthBox({ ctx, onRetry, text }) {
  return (
    <div className="card eduAuthCard" role="alert">
      <b>需要登录教务</b>
      <p>
        {text ||
          "成绩与考试数据来自学校教务系统。请先在 App 内登录教务（不保存账号密码），登录完成后回到这里重新读取。"}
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

function shortTerm(term) {
  return shortTermLabel(term);
}

function scoreMeta(r) {
  return [
    r.credit ? r.credit + " 学分" : "",
    r.examType,
    r.retake,
    r.gradePoint ? "绩点 " + r.gradePoint : "",
    r.usualScore ? "平时 " + r.usualScore : "",
    r.finalScore ? "期末 " + r.finalScore : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** 成绩查询：按学期展示成绩、学分与加权绩点，支持学期筛选、课程搜索与绩点趋势。 */
export function ScoresPanel({ ctx }) {
  const cache = ctx.data.eduScores;
  const rows = cache?.rows || [];
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [errorDetail, setErrorDetail] = useState("");
  const [auth, setAuth] = useState(false);
  const [reload, setReload] = useState(0);
  const [termFilter, setTermFilter] = useState("all");
  const [q, setQ] = useState("");
  const [onlyRisk, setOnlyRisk] = useState(false);
  const [targetGpa, setTargetGpa] = useState("3.8");
  const [plannedCredits, setPlannedCredits] = useState("20");
  const [retakeKey, setRetakeKey] = useState("0");
  const [retakeGp, setRetakeGp] = useState("3.0");
  const [shareDetails, setShareDetails] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const summary = useMemo(() => summarizeScores(rows), [rows]);
  const academic = useMemo(() => buildAcademicSummary(rows), [rows]);

  const kw = q.trim().toLowerCase();
  const filteredTerms = useMemo(
    () =>
      summary.terms
        .filter((t) => termFilter === "all" || t.term === termFilter)
        .map((t) => ({
          ...t,
          records: t.records.filter(
            (r) =>
              (!onlyRisk || isRiskScore(r)) &&
              (!kw || [r.name, r.code, r.examType].join(" ").toLowerCase().includes(kw)),
          ),
        }))
        .filter((t) => t.records.length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [summary, termFilter, kw, onlyRisk],
  );
  const trend = useMemo(
    () =>
      [...summary.terms]
        .filter((t) => t.gpa !== null && t.gpa > 0)
        .reverse(),
    [summary],
  );
  const plan = useMemo(
    () =>
      planTargetGpa({
        currentGpa: summary.gpa,
        earnedCredits: summary.gpCredits,
        targetGpa,
        plannedCredits,
      }),
    [summary, targetGpa, plannedCredits],
  );
  const riskRows = useMemo(
    () => rows.filter((r) => isRiskScore(r) && parseFloat(r.credit) > 0),
    [rows],
  );
  const retakeIndex =
    retakeKey !== "" && riskRows[Number(retakeKey)] ? retakeKey : "0";
  const retakeRecord = riskRows[Number(retakeIndex)] || null;
  const retakePlan = useMemo(
    () =>
      simulateRetake({
        summary,
        record: retakeRecord,
        newGradePoint: retakeGp,
      }),
    [summary, retakeRecord, retakeGp],
  );

  function shareSummary() {
    try {
      const canvas = buildScoreCard(summary, rows, {
        includeDetails: shareDetails,
        dateLabel: "信大校园 · 更新于 " + when(cache?.at || Date.now()),
      });
      const mode = shareCardCanvas(
        canvas,
        "信大校园-成绩摘要.png",
        "信大校园 · 成绩摘要",
      );
      if (mode === "native") ctx.tip("已打开分享面板");
      else if (mode === "download") ctx.tip("成绩摘要图已下载");
      else ctx.tip("生成成绩摘要图失败");
    } catch {
      ctx.tip("生成成绩摘要图失败");
    }
  }

  function exportScoresCsv() {
    try {
      const csv = buildScoresCsv(rows);
      const mode = saveTextFile(
        backupFileName("scores", "csv"),
        "text/csv",
        csv,
      );
      if (mode === "native") ctx.tip("请选择保存位置");
      else ctx.tip("成绩 CSV 已下载");
    } catch (e) {
      ctx.tip(e.message || "导出成绩失败");
    }
  }

  // 成绩刷新后若当前筛选的学期已不存在，自动回到「全部」。
  useEffect(() => {
    if (termFilter !== "all" && !summary.terms.some((t) => t.term === termFilter)) {
      setTermFilter("all");
    }
  }, [summary, termFilter]);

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

          {academic && (
            <div className="card academicCard">
              <div className="academicHead">
                <b>学期学业摘要</b>
                <small>
                  共 {academic.termsCount} 个学期
                  {academic.latestTerm ? " · " + formatScoreTerm(academic.latestTerm.term) : ""}
                </small>
              </div>
              <div className="academicGrid">
                <div>
                  <small>最新学期绩点</small>
                  <b>{academic.latestTerm?.gpa ?? "—"}</b>
                  <em
                    className={
                      academic.delta > 0 ? "up" : academic.delta < 0 ? "down" : ""
                    }
                  >
                    {gpaDeltaText(academic.delta)}
                  </em>
                </div>
                <div>
                  <small>已获学分</small>
                  <b>{academic.credits.passed}</b>
                  <em>
                    共修 {academic.credits.total} 学分
                    {academic.failedCount ? " · 未通过 " + academic.failedCount + " 门" : ""}
                  </em>
                </div>
              </div>
              {(academic.best || academic.worst) && (
                <div className="academicCourses">
                  {academic.best && (
                    <span>
                      <small>最高绩点课程</small>
                      <b>{academic.best.name}</b>
                      <em>
                        绩点 {academic.best.gradePoint}
                        {academic.best.scoreText ? " · " + academic.best.scoreText : ""}
                      </em>
                    </span>
                  )}
                  {academic.worst && (
                    <span>
                      <small>待提升课程</small>
                      <b>{academic.worst.name}</b>
                      <em>
                        绩点 {academic.worst.gradePoint}
                        {academic.worst.scoreText ? " · " + academic.worst.scoreText : ""}
                      </em>
                    </span>
                  )}
                </div>
              )}
              {academic.distribution.length > 0 && (
                <div className="academicDist">
                  <div className="academicDistBar" aria-hidden="true">
                    {academic.distribution.map((b) => (
                      <i
                        key={b.key}
                        className={"dist-" + b.key}
                        style={{ flex: b.count }}
                      />
                    ))}
                  </div>
                  <div className="academicDistLegend">
                    {academic.distribution.map((b) => (
                      <span key={b.key}>
                        <i className={"dist-" + b.key} />
                        {b.label} · {b.count} 门
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {academic.riskCount > 0 && (
                <small className="academicRisk">
                  含重修 / 补考 / 重考记录 {academic.riskCount} 门
                </small>
              )}
            </div>
          )}

          {trend.length >= 2 && (
            <div className="card eduTrendCard">
              <div className="eduTrendHead">
                <b>学期绩点趋势</b>
                <small>
                  {trend[0].gpa} → {trend[trend.length - 1].gpa}
                </small>
              </div>
              <div className="eduTrend" role="img" aria-label="各学期加权绩点趋势">
                {trend.map((t) => (
                  <div className="eduTrendCol" key={t.term}>
                    <em>{t.gpa}</em>
                    <div className="eduTrendBar">
                      <i style={{ height: Math.max(8, Math.round((t.gpa / 5) * 100)) + "%" }} />
                    </div>
                    <small>{shortTerm(t.term)}</small>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            className={"eduToolsToggle" + (toolsOpen ? " open" : "")}
            aria-expanded={toolsOpen}
            onClick={() => setToolsOpen((v) => !v)}
          >
            <span className="grow">
              <b>学业工具</b>
              <small>
                目标绩点规划
                {riskRows.length > 0 ? " · 重修绩点模拟" : ""}
              </small>
            </span>
            <ChevronDown size={16} />
          </button>
          {toolsOpen && (
            <div className="eduToolsBody">
          <div className="card gpaPlanCard">
            <div className="gpaPlanHead">
              <b>目标绩点规划</b>
              <small>
                当前 {summary.gpa ?? "—"} · 已计入绩点学分 {summary.gpCredits ?? 0}
              </small>
            </div>
            <div className="gpaPlanInputs">
              <label>
                目标绩点
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="5"
                  step="0.05"
                  value={targetGpa}
                  onChange={(e) => setTargetGpa(e.target.value)}
                />
              </label>
              <label>
                本学期计划学分
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="1"
                  value={plannedCredits}
                  onChange={(e) => setPlannedCredits(e.target.value)}
                />
              </label>
            </div>
            <p className={"gpaPlanResult" + (plan.ok ? "" : " bad")}>{plan.message}</p>
            <small className="gpaPlanNote">
              规划结果按学分加权估算，仅供参考；实际绩点以教务成绩与学校规则为准。
            </small>
          </div>

          {riskRows.length > 0 && (
            <div className="card gpaPlanCard">
              <div className="gpaPlanHead">
                <b>重修绩点模拟</b>
                <small>选择未通过 / 重修课程，估算重修后的加权绩点</small>
              </div>
              <div className="gpaPlanInputs">
                <label>
                  课程
                  <select
                    value={retakeIndex}
                    onChange={(e) => setRetakeKey(e.target.value)}
                    aria-label="选择重修课程"
                  >
                    {riskRows.map((r, i) => (
                      <option key={(r.code || r.name) + r.term + i} value={String(i)}>
                        {r.name}
                        {r.score ? "（" + r.score + "）" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  预期绩点
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="5"
                    step="0.1"
                    value={retakeGp}
                    onChange={(e) => setRetakeGp(e.target.value)}
                  />
                </label>
              </div>
              <p className={"gpaPlanResult" + (retakePlan.ok ? "" : " bad")}>
                {retakePlan.message}
              </p>
              <small className="gpaPlanNote">
                仅按加权绩点粗略估算，具体重修成绩以教务和学校规定为准。
              </small>
            </div>
          )}
            </div>
          )}
          {!toolsOpen && (
            <p className="manageHint eduToolsHint">
              目标绩点规划与重修绩点模拟已收进「学业工具」，点按展开即可使用。
            </p>
          )}

          <div className="eduShareRow">
            <label className="roomToggle">
              <input
                type="checkbox"
                checked={shareDetails}
                onChange={(e) => setShareDetails(e.target.checked)}
              />
              分享图中包含课程明细
            </label>
            <div className="eduShareBtns">
              <button className="soft eduShareBtn" onClick={shareSummary}>
                <Share2 size={14} />
                分享成绩摘要
              </button>
              <button className="soft eduShareBtn" onClick={exportScoresCsv}>
                <Download size={14} />
                导出 CSV
              </button>
            </div>
          </div>

          <div className="eduScoreTools">
            <label className="search grow">
              <Search size={17} />
              <input
                value={q}
                maxLength={30}
                placeholder="搜索课程名或课程代码"
                aria-label="搜索成绩"
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <label className="roomToggle eduRiskToggle">
              <input
                type="checkbox"
                checked={onlyRisk}
                onChange={(e) => setOnlyRisk(e.target.checked)}
              />
              只看未通过 / 重修
            </label>
            <div className="chips eduTermChips" role="tablist" aria-label="按学期筛选成绩">
              <button
                role="tab"
                aria-selected={termFilter === "all"}
                className={termFilter === "all" ? "active" : ""}
                onClick={() => setTermFilter("all")}
              >
                全部
              </button>
              {summary.terms.map((t) => (
                <button
                  key={t.term}
                  role="tab"
                  aria-selected={termFilter === t.term}
                  className={termFilter === t.term ? "active" : ""}
                  onClick={() => setTermFilter(t.term)}
                >
                  {shortTerm(t.term)}
                </button>
              ))}
            </div>
          </div>

          {filteredTerms.map((t) => (
            <div className="card eduTermBlock" key={t.term}>
              <div className="eduTermHead">
                <b>{formatScoreTerm(t.term)}</b>
                <small>
                  {t.records.length} 门 · 学分 {t.credits}
                  {t.gpa !== null ? " · 绩点 " + t.gpa : ""}
                </small>
              </div>
              {t.records.map((r, i) => (
                <div className="eduScoreRow" key={r.code + r.name + i}>
                  <span className="grow">
                    <b>{r.name}</b>
                    <small>{scoreMeta(r) || "—"}</small>
                  </span>
                  <em className={isFailedScore(r) ? "eduScore fail" : "eduScore"}>
                    {r.score || "—"}
                  </em>
                </div>
              ))}
            </div>
          ))}

          {!filteredTerms.length && (
            <div className="card blank">
              <GraduationCap size={20} />
              <span>
                {onlyRisk
                  ? "没有未通过或重修 / 补考的成绩记录"
                  : `没有匹配「${q.trim() || "该筛选"}」的成绩记录`}
              </span>
            </div>
          )}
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
  const examLead = normalizeExamLead(ctx.data.examLead);
  const rows = cache?.term === termCode ? cache?.rows || [] : [];
  const examPlan = useMemo(
    () => analyzeExamSchedule(rows, ctx.today, ctx.now),
    [rows, ctx.today, ctx.now],
  );
  const [planExpanded, setPlanExpanded] = useState(false);
  const planGroups = examPlan ? examPlan.groups.filter((g) => g.upcoming) : [];
  const shownPlanGroups = planExpanded ? planGroups : planGroups.slice(0, 2);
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
    const tasks = (ctx.data.tasks || []).map((t) => ({ ...t }));
    let added = 0;
    let updated = 0;
    for (const exam of list) {
      const examAt = stamp(exam.date, exam.start);
      const at = examAt - examLead * 60000;
      if (!(at > Date.now())) continue;
      const title = exam.name + " 考试";
      const examRef = exam.date + "|" + exam.start + "|" + exam.name;
      const existing = tasks.find(
        (t) =>
          t &&
          !t.done &&
          t.kind === "考试" &&
          t.title === title &&
          (t.examRef === examRef ||
            (Number.isFinite(Number(t.at)) && Math.abs(Number(t.at) - examAt) <= 4 * 3600000)),
      );
      if (existing) {
        if (Number(existing.at) !== at || existing.examRef !== examRef) {
          existing.at = at;
          existing.examRef = examRef;
          updated++;
        }
        continue;
      }
      tasks.unshift({ id: id(), kind: "考试", title, at, examRef });
      added++;
    }
    if (!added && !updated) {
      ctx.tip("这些考试已加入提醒，或考试时间已过");
      return;
    }
    ctx.update({ tasks });
    const parts = [];
    if (added) parts.push("加入 " + added + " 条");
    if (updated) parts.push("更新 " + updated + " 条");
    ctx.tip("已" + parts.join("、") + "考试提醒（提前 " + examLead + " 分钟）");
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

      {rows.length > 0 && examPlan && (
        <div className="card examPlanCard">
          <div className="examPlanHead">
            <b>考试周视图</b>
            <small>
              {examPlan.next
                ? "最近一场 " +
                  md(examPlan.next.date) +
                  " " +
                  wd(examPlan.next.date) +
                  " · " +
                  (diff(examPlan.next.date, ctx.today) === 0
                    ? "今天"
                    : diff(examPlan.next.date, ctx.today) + " 天后")
                : "暂无后续考试"}
            </small>
          </div>
          {shownPlanGroups.map((g) => (
              <div
                className={"examPlanDay" + (g.date === ctx.today ? " today" : "")}
                key={g.date}
              >
                <span className="examPlanDate">
                  <b>{md(g.date)}</b>
                  <small>{wd(g.date)}</small>
                </span>
                <span className="grow examPlanList">
                  {g.exams.map((e) => (
                    <small key={e.id}>
                      <b>
                        {e.start}–{e.end}
                      </b>{" "}
                      {e.name}
                    </small>
                  ))}
                  {g.warnings.map((w, i) => (
                    <em className="examWarn" key={i}>
                      <AlertTriangle size={12} />
                      {w.text}
                    </em>
                  ))}
                </span>
                <em className={"examCount" + (g.multi ? " multi" : "")}>
                  {g.multi ? g.count + " 场" : "1 场"}
                </em>
              </div>
            ))}
          {planGroups.length > 2 && (
            <button
              type="button"
              className="soft examPlanMoreBtn"
              aria-expanded={planExpanded}
              onClick={() => setPlanExpanded((v) => !v)}
            >
              {planExpanded
                ? "收起考试安排"
                : "展开其余 " + (planGroups.length - 2) + " 天考试"}
            </button>
          )}
          {examPlan.examWeek && (
            <small className="examPlanMeta">
              考试周从 {md(examPlan.examWeek.start)} 开始 ·{" "}
              {examPlan.examWeek.daysLeft <= 0
                ? "本周进行中"
                : examPlan.examWeek.daysLeft + " 天后开始"}{" "}
              · 后续 {examPlan.upcomingCount} 场
              {examPlan.conflictCount
                ? " · " + examPlan.conflictCount + " 处冲突 / 连场提醒"
                : ""}
            </small>
          )}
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
              考试全部设提醒
            </button>
            <button
              className="soft eduExamExport"
              onClick={() => {
                try {
                  const content = buildExamsIcs(rows);
                  const mode = saveTextFile(
                    backupFileName("exams", "ics"),
                    "text/calendar",
                    content,
                  );
                  ctx.tip(
                    mode === "native"
                      ? "已保存考试日历，可在系统日历中导入"
                      : "已导出考试 .ics",
                  );
                } catch (e) {
                  ctx.tip(e.message || "导出失败");
                }
              }}
            >
              <Download size={15} />
              导出 .ics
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
                    加入提醒（提前 {examLead} 分钟）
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

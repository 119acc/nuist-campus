import React, { useMemo } from "react";
import {
  ClipboardCheck,
  Share2,
  CalendarDays,
  GraduationCap,
  CalendarClock,
  BookOpen,
} from "lucide-react";
import { buildTermReport } from "./term-report.js";
import { buildTermReportCard, shareCardCanvas } from "./shareCard.js";
import { when } from "./format.js";

/** 学期报告：汇总本机课表统计、成绩摘要与考试安排，并生成本地竖版分享图。 */
export function TermReportPanel({ ctx }) {
  const report = useMemo(
    () =>
      buildTermReport({
        data: ctx.data,
        term: ctx.term,
        classes: ctx.classes,
        today: ctx.today,
        now: ctx.now,
      }),
    [ctx.data, ctx.term, ctx.classes, ctx.today, ctx.now],
  );
  const { stats } = report;
  const maxDay = Math.max(1, stats.busiest?.count || 1);

  function shareReport() {
    try {
      const canvas = buildTermReportCard(report);
      const mode = shareCardCanvas(
        canvas,
        "信大校园-" + report.termName + "-学期报告.png",
        report.termName + " 学期报告",
      );
      if (mode === "failed") {
        ctx.tip("生成分享图失败，请稍后重试");
        return;
      }
      ctx.tip(mode === "native" ? "已打开分享面板" : "已生成学期报告图片");
    } catch (e) {
      ctx.tip("生成分享图失败：" + (e?.message || "未知错误"));
    }
  }

  return (
    <div className="termReportPanel">
      <div className="card termReportHero">
        <div className="termReportHeroTop">
          <span className="termReportBadge">
            <ClipboardCheck size={14} />
            学期报告
          </span>
          <span className="termReportTerm">{report.termName}</span>
        </div>
        <h2>
          {stats.uniqueCourses} 门课 · {stats.total} 节
        </h2>
        <p>基于本机课表、成绩与考试缓存生成，所有数据只保存在这台设备上。</p>
        <button type="button" className="primary" onClick={shareReport}>
          <Share2 size={16} />
          生成学期报告图片
        </button>
      </div>

      <div className="card termReportSection">
        <div className="termReportSectionHead">
          <span className="termReportIcon">
            <CalendarDays size={17} />
          </span>
          <span className="grow">
            <b>课程节奏</b>
            <small>{report.termName} 课表统计</small>
          </span>
        </div>
        <div className="termReportStats">
          <div>
            <small>课程</small>
            <b>{stats.uniqueCourses}</b>
            <em>门</em>
          </div>
          <div>
            <small>总节数</small>
            <b>{stats.total}</b>
            <em>节</em>
          </div>
          <div>
            <small>本周</small>
            <b>{stats.thisWeek}</b>
            <em>节</em>
          </div>
          <div>
            <small>早八</small>
            <b>{stats.early}</b>
            <em>次</em>
          </div>
        </div>
        <div className="termReportBusiest">
          最忙的一天：
          <b>
            {stats.busiest
              ? stats.busiest.label + " · " + stats.busiest.count + " 节"
              : "暂无课程"}
          </b>
        </div>
        <div className="scheduleStatsBars termReportBars" aria-hidden="true">
          {stats.counts.map((n, i) => (
            <span key={i}>
              <i
                style={{
                  height: Math.max(4, Math.round((n / maxDay) * 100)) + "%",
                }}
              />
              <small>{"一二三四五六日"[i]}</small>
            </span>
          ))}
        </div>
      </div>

      <div className="card termReportSection">
        <div className="termReportSectionHead">
          <span className="termReportIcon">
            <GraduationCap size={17} />
          </span>
          <span className="grow">
            <b>本学期学业成绩</b>
            <small>
              {report.hasGrades
                ? report.courseCount +
                  " 门" +
                  (report.scoresAt ? " · 更新于 " + when(report.scoresAt) : " · 来自本机缓存")
                : report.scoresOtherCache
                  ? "当前学期暂无成绩，本机缓存了其他学期成绩"
                  : "尚未读取当前学期成绩"}
            </small>
          </span>
        </div>
        {report.hasGrades ? (
          <>
            <div className="termReportStats">
              <div>
                <small>加权绩点</small>
                <b>{report.gpa ?? "—"}</b>
                <em>GPA</em>
              </div>
              <div>
                <small>已修学分</small>
                <b>{report.credits ?? "—"}</b>
                <em>学分</em>
              </div>
              <div>
                <small>成绩课程</small>
                <b>{report.courseCount}</b>
                <em>门</em>
              </div>
              <div>
                <small>未通过</small>
                <b className={report.failed > 0 ? "warn" : ""}>{report.failed}</b>
                <em>门</em>
              </div>
            </div>
            {(report.best || report.worst) && (
              <div className="termReportCourseRows">
                {report.best && (
                  <div>
                    <small>最高绩点课程</small>
                    <b>{report.best.name}</b>
                    <em>绩点 {report.best.gradePoint}</em>
                  </div>
                )}
                {report.worst && (
                  <div>
                    <small>待提升课程</small>
                    <b>{report.worst.name}</b>
                    <em>绩点 {report.worst.gradePoint}</em>
                  </div>
                )}
              </div>
            )}
            {report.distribution.length > 0 && (
              <div className="termReportDist">
                {report.distribution.map((d) => (
                  <span key={d.key}>
                    {d.label} <b>{d.count}</b>
                  </span>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="termReportEmpty">
            <BookOpen size={18} />
            <span className="grow">
              登录教务并刷新当前学期成绩后，报告会加入本学期绩点、学分与课程表现。
            </span>
            <button type="button" className="soft" onClick={() => ctx.open("scores")}>
              去成绩页
            </button>
          </div>
        )}
      </div>

      <div className="card termReportSection">
        <div className="termReportSectionHead">
          <span className="termReportIcon">
            <CalendarClock size={17} />
          </span>
          <span className="grow">
            <b>本学期考试安排</b>
            <small>
              {report.hasExams
                ? report.examCacheAt
                  ? "更新于 " + when(report.examCacheAt)
                  : "来自本机缓存"
                : report.examOtherCache
                  ? "本机缓存的是其他学期考试，请去考试页切换当前学期"
                  : "尚未读取当前学期考试"}
            </small>
          </span>
        </div>
        {report.hasExams ? (
          <div className="termReportExamLine">
            <b>{report.examCount} 场考试</b>
            <span>其中待考 {report.upcomingExamCount} 场</span>
          </div>
        ) : (
          <div className="termReportEmpty">
            <CalendarClock size={18} />
            <span className="grow">
              登录教务并刷新当前学期考试后，报告会加入考试场次与考试周信息。
            </span>
            <button type="button" className="soft" onClick={() => ctx.open("exams")}>
              去考试页
            </button>
          </div>
        )}
      </div>

      <button type="button" className="soft termReportShareBottom" onClick={shareReport}>
        <Share2 size={16} />
        保存 / 分享学期报告图片
      </button>
      <p className="manageHint">
        报告由课表、成绩、考试缓存即时汇总；缺少成绩或考试缓存时仍可生成课表报告。
      </p>
    </div>
  );
}

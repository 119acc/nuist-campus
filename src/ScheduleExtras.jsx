import React from "react";
import { CalendarDays } from "lucide-react";
import { add, md, monday, week, courseTerms, termWeeks } from "./campus.js";
import { activeTerm, restName } from "./api-model.js";
import { weekDayPills, weekRhythmSummary } from "./insights.js";

/** 首页一周节奏条：看一周课量分布与休课，点任意一天直达课表对应日期。 */
export function WeekPulse({ ctx }) {
  const { today, now, classes, data, go } = ctx;
  const start = monday(today);
  const pills = weekDayPills(start, classes, data.calendar, today);
  const sum = weekRhythmSummary(classes, start, data.calendar, now);
  const summaryText = sum.total
    ? `本周 ${sum.total} 节 · 剩 ${sum.remaining} 节`
    : sum.restDays
      ? `本周含 ${sum.restDays} 天休课`
      : sum.freeDays === 7
        ? "本周暂无排课"
        : "本周已结课";

  return (
    <section className="card weekPulseCard" aria-label="本周课程节奏">
      <div className="pulseHead">
        <span>
          <CalendarDays size={15} />
          本周节奏
        </span>
        <small>{summaryText}{sum.restDays && sum.total ? ` · ${sum.restDays} 天休课` : ""}</small>
      </div>
      <div className="pulseDays">
        {pills.map((d) => (
          <button
            type="button"
            key={d.date}
            className={"pulseDay" + (d.isToday ? " today" : "") + (d.rest ? " rest" : "")}
            aria-label={`${md(d.date)} ${d.rest ? "校历休课" : d.count ? d.count + " 节课" : "无课"}，打开课表`}
            onClick={() => go(1, d.date)}
          >
            <small>周{d.wd}</small>
            <b>{d.dayNum}</b>
            <span className="pulseDots">
              {d.rest ? (
                <em>休</em>
              ) : d.count ? (
                <>
                  {d.colors.map((c, i) => (
                    <i key={i} className={"c" + c} />
                  ))}
                  {d.count > 3 && <u>{d.count}</u>}
                </>
              ) : (
                <i className="pulseBlank" />
              )}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** 周次快速选择面板：按校历学期展示 1..N 周，点选直接跳课表该周。 */
export function WeekPickerPanel({ ctx }) {
  const cal = ctx.data.calendar;
  const active = activeTerm(ctx.selected, cal);
  const calTerms = cal?.terms?.length
    ? cal.terms.map((start, i) => ({ start, weeks: cal.counts?.[i] || 20, index: i }))
    : [{ start: ctx.term, weeks: 20, index: 0 }];
  // 课表记录中出现过的旧学期（校历只提供当前学年两个学期）
  const legacyTerms = courseTerms(ctx.data.courses)
    .filter((start) => !calTerms.some((t) => t.start === start))
    .sort()
    .reverse()
    .map((start) => ({
      start,
      weeks: termWeeks(ctx.data.courses, start),
      index: -1,
      legacy: true,
    }));
  const terms = [...calTerms, ...legacyTerms];
  const today = ctx.today;

  return (
    <div className="weekPicker">
      <p className="manageHint">点选周次直接跳到对应周一；课表页左右滑动也可连续翻周。</p>
      {terms.map((t) => {
        const currentWeek = week(today, t.start);
        const selectedWeek = week(ctx.selected, t.start);
        return (
          <div className="card weekPickGroup" key={t.start}>
            <div className="weekPickHead">
              <b>
                {t.legacy ? "历史学期" : t.index === 0 ? "秋季学期" : "春季学期"}
              </b>
              <small>
                {md(t.start)} 起 · 共 {t.weeks} 周{t.legacy ? " · 来自课表记录" : ""}
              </small>
            </div>
            <div className="weekPickGrid">
              {Array.from({ length: t.weeks }, (_, i) => {
                const n = i + 1;
                const mon = add(t.start, i * 7);
                const isSelected = selectedWeek === n && active?.start === t.start || (ctx.selected >= mon && ctx.selected <= add(mon, 6));
                const isCurrent = currentWeek === n;
                return (
                  <button
                    type="button"
                    key={n}
                    className={["weekPickCell", isSelected ? "active" : "", isCurrent ? "now" : ""].filter(Boolean).join(" ")}
                    onClick={() => {
                      ctx.select(mon);
                      ctx.dismiss();
                    }}
                  >
                    <b>{n}</b>
                    <small>{mon.slice(5).replace("-", "/")}</small>
                    {isCurrent && <em />}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      {restName(cal, today) && <small className="manageHint">今天校历休课，已同步到课表休课提示。</small>}
    </div>
  );
}

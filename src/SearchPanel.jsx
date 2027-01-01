import React, { useMemo, useState } from "react";
import { Search, ChevronRight, X } from "lucide-react";
import { searchEverything } from "./search.js";
import { allGuideItems } from "./academic-guide.js";
import { CAMPUS_PLACES } from "./campus-info.js";
import { CAMPUS_LINKS } from "./official.js";
import { buildCalendarMilestones } from "./calendar-milestones.js";
import { restRanges } from "./api-model.js";

function collectNotices(data) {
  const map = new Map();
  for (const n of data.savedNotices || []) {
    if (n && n.url && n.title && !map.has(n.url)) map.set(n.url, n);
  }
  for (const cache of Object.values(data.noticeCache || {})) {
    for (const n of Array.isArray(cache?.items) ? cache.items : []) {
      if (n && n.url && n.title && !map.has(n.url)) map.set(n.url, n);
    }
  }
  return [...map.values()];
}

/** 全局快捷搜索：统一检索功能入口、课程、办事指南、常用地点与通知。 */
export function SearchPanel({ ctx }) {
  const [q, setQ] = useState("");
  const data = ctx.data;
  const guides = useMemo(() => allGuideItems(), []);
  const notices = useMemo(
    () => collectNotices(data),
    [data.savedNotices, data.noticeCache],
  );
  const calendarNodes = useMemo(() => {
    const out = [];
    for (const r of restRanges(data.calendar)) {
      out.push({
        id: "rest-" + r.start,
        title: (r.name && r.name !== "休" ? r.name : "休课") + " · 放假安排",
        sub: r.start + (r.end !== r.start ? " 至 " + r.end : "") + (r.days > 1 ? " · 共 " + r.days + " 天" : ""),
        keywords: [r.name, "放假", "假期", "休课", "校历"].filter(Boolean).join(" "),
        panel: "term",
      });
    }
    for (const m of buildCalendarMilestones(
      data.calendar,
      ctx.today,
      data.eduExams?.rows || [],
    )) {
      out.push({
        id: "mile-" + m.kind + "-" + m.date,
        title: m.title,
        sub: m.sub || "",
        keywords: [m.title, m.sub, "校历", "倒计时", "考试周"].filter(Boolean).join(" "),
        panel: "term",
      });
    }
    return out;
  }, [data.calendar, data.eduExams, ctx.today]);
  const groups = useMemo(
    () =>
      searchEverything(q, {
        courses: data.courses || [],
        guides,
        places: CAMPUS_PLACES,
        notices,
        tasks: data.tasks || [],
        parcels: data.parcels || [],
        exams: data.eduExams?.rows || [],
        calendar: calendarNodes,
        links: CAMPUS_LINKS,
      }),
    [q, data.courses, data.tasks, data.parcels, data.eduExams, guides, notices, calendarNodes],
  );

  function run(item) {
    if (!item) return;
    if (item.kind === "feature") {
      if (item.panel) ctx.replace(item.panel);
      else if (item.tab != null) {
        ctx.closePanels();
        ctx.go(item.tab, item.tab === 1 ? ctx.today : undefined);
      } else if (item.url) {
        ctx.closePanels();
        ctx.openOfficial(item.url, item.title, "map");
      }
      return;
    }
    if (item.kind === "course") return ctx.replace("courseGroup", item.x);
    if (item.kind === "guide") return ctx.replace("guideItem", item.x);
    if (item.kind === "place") return ctx.replace("places");
    if (item.kind === "task") return ctx.replace("taskEdit", item.x);
    if (item.kind === "parcel") return ctx.replace("package", item.x);
    if (item.kind === "exam") return ctx.replace("exams");
    if (item.kind === "calendar") return ctx.replace(item.x?.panel || "term");
    if (item.kind === "link") {
      ctx.closePanels();
      return ctx.openCampus(item.x);
    }
    if (item.kind === "notice") {
      ctx.markRead(item.x);
      return ctx.replace("noticeDetail", item.x);
    }
  }

  const total = groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <>
      <div className="searchInputWrap">
        <Search size={18} />
        <input
          autoFocus
          type="search"
          value={q}
          maxLength={60}
          placeholder="搜索课程、通知、提醒、考试、快递或功能"
          aria-label="全局搜索"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && groups[0]?.items?.[0]) run(groups[0].items[0]);
          }}
        />
        {q && (
          <button
            type="button"
            className="searchClear"
            aria-label="清空搜索"
            onClick={() => setQ("")}
          >
            <X size={16} />
          </button>
        )}
      </div>
      {!q && (
        <p className="manageHint">
          输入关键词快速直达：课程、教室、办事指南、常用地点、校园通知、待办提醒、快递、考试与官网入口都可以搜。
        </p>
      )}
      {q && total === 0 && (
        <div className="empty">
          <Search size={28} />
          <b>没有找到相关内容</b>
          <small>试试课程名、老师、教室、办事名称或功能关键词</small>
        </div>
      )}
      {groups.map((g) => (
        <section className="searchGroup" key={g.group} aria-label={g.group}>
          <div className="section">
            <h2>{g.group}</h2>
            <small>{g.items.length}</small>
          </div>
          <div className="card searchList">
            {g.items.map((item, i) => (
              <button
                type="button"
                className="line"
                key={(item.id || item.title || item.x?.url || "") + "-" + i}
                onClick={() => run(item)}
              >
                <span className="grow">
                  <b>{item.title}</b>
                  <small>{item.sub || "点按打开"}</small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

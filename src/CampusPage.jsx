import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  RefreshCw,
  ArrowUpRight,
  Map,
  Search,
  ChevronRight,
  Megaphone,
  Bell,
} from "lucide-react";
import {
  CAMPUS_LINKS,
  NOTICE_CATEGORIES,
  OFFICIAL,
  fetchNotices,
  noticeDeadlineLikely,
  noticeFocus,
} from "./official";
import { Head, LinkIcon } from "./pages";

const STALE = 30 * 60 * 1000;

export default function Campus({ ctx }) {
  const [category, setCategory] = useState("student");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [focusOnly, setFocusOnly] = useState(false);
  const [q, setQ] = useState("");
  const request = useRef(0);
  const cache = ctx.data.noticeCache?.[category];
  const items = cache?.items || [];

  async function load() {
    const id = ++request.current;
    const cat = category;
    setLoading(true);
    setError("");
    try {
      const list = await fetchNotices(cat);
      if (request.current === id)
        ctx.cacheNotices(cat, { at: Date.now(), items: list });
    } catch (e) {
      if (request.current === id) setError(e.message || "读取官网通知失败");
    } finally {
      if (request.current === id) setLoading(false);
    }
  }

  useEffect(() => {
    setExpanded(false);
    setQ("");
    const saved = ctx.data.noticeCache?.[category];
    if (!saved || Date.now() - saved.at > STALE) load();
    const timer = setInterval(
      () => {
        const latest = ctx.data.noticeCache?.[category];
        if (!latest || Date.now() - latest.at > STALE) load();
      },
      5 * 60 * 1000,
    );
    return () => clearInterval(timer);
  }, [category, ctx.data.noticeCache]);

  const matched = useMemo(() => {
    const text = q.trim().toLowerCase();
    if (!text) return items;
    return items.filter((item) =>
      [item.title, item.org, item.category]
        .join(" ")
        .toLowerCase()
        .includes(text),
    );
  }, [items, q]);
  const focusCount = useMemo(
    () => items.filter((item) => noticeFocus(item)).length,
    [items],
  );
  const shown = useMemo(
    () => (focusOnly ? matched.filter((item) => noticeFocus(item)) : matched),
    [matched, focusOnly],
  );
  const visible = shown.slice(0, expanded ? shown.length : 8);
  const mapLink = CAMPUS_LINKS.find((item) => item.id === "map");

  return (
    <>
      <header>
        <div className="pageTitle">
          <small>官方地图与通知公告</small>
          <h1>校园</h1>
        </div>
        <button
          className="chip"
          onClick={() => load()}
          disabled={loading}
          aria-label="刷新官网通知"
        >
          <RefreshCw size={16} className={loading ? "spin" : ""} />
          {loading ? "读取中" : "刷新"}
        </button>
      </header>

      <section className="mapHero card">
        <div className="mapHeroTop">
          <LinkIcon kind="map" tone="map" size={25} />
          <div>
            <small>官方校园地图 · 3D 校园 GIS</small>
            <h2>南信大校园地图</h2>
          </div>
        </div>
        <div className="mapHeroTags">
          <span>教学楼</span>
          <span>食堂</span>
          <span>驿站</span>
          <span>地铁站</span>
        </div>
        <p>教学、住宿、吃饭、取件，一张地图都能找到。</p>
        <button className="primary" onClick={() => ctx.openCampus(mapLink)}>
          <Map size={18} />
          打开校园地图
          <ArrowUpRight size={17} />
        </button>
      </section>

      <Head
        action="官网原文"
        onClick={() => ctx.openOfficial(OFFICIAL.bulletin, "通知公告")}
      >
        南信大通知
      </Head>
      <div className="chips" role="tablist" aria-label="通知栏目">
        {NOTICE_CATEGORIES.map((c) => (
          <button
            key={c.id}
            role="tab"
            aria-selected={category === c.id}
            className={category === c.id ? "active" : ""}
            onClick={() => {
              setCategory(c.id);
              setFocusOnly(false);
            }}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="noticeFocusRow">
        <button
          type="button"
          className={"focusToggle" + (focusOnly ? " active" : "")}
          onClick={() => {
            setFocusOnly(!focusOnly);
            setExpanded(false);
          }}
        >
          <Bell size={14} />
          只看重点
          {focusCount > 0 && <span>{focusCount}</span>}
        </button>
        <small>假期、校历、教学考试及报名 / 评教 / 选课等通知</small>
      </div>
      <label className="search">
        <Search size={18} />
        <input
          placeholder="搜索通知标题、发布单位或栏目"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>

      {error && (
        <div className="card noticeError">
          <p>{error}</p>
          <button className="soft" onClick={() => load()}>
            重新读取
          </button>
        </div>
      )}
      {loading && !items.length && (
        <div className="card blank">
          <RefreshCw size={17} className="spin" />
          正在读取官网通知…
        </div>
      )}
      {!loading && !items.length && !error && (
        <div className="card blank">
          <Megaphone size={18} />
          暂时没有读取到通知
        </div>
      )}
      {!loading && items.length > 0 && !shown.length && (
        <div className="card blank">
          <Megaphone size={18} />
          {focusOnly ? "当前筛选下没有重点通知" : "没有匹配的通知"}
        </div>
      )}
      {visible.length > 0 && (
        <div className="card noticeList">
          {visible.map((item) => {
            const deadline = noticeDeadlineLikely(item.title);
            const canRemind = noticeFocus(item);
            return (
              <div key={item.id} className="noticeItem">
                <button
                  className="noticeMain"
                  onClick={() => {
                    ctx.log({
                      kind: "notice",
                      id: item.id,
                      title: item.title,
                      at: Date.now(),
                    });
                    ctx.openOfficial(item.url, item.title);
                  }}
                >
                  <span className="noticeMeta">
                    <em className={"tag " + (item.tag === "假期" ? "hot" : "")}>
                      {item.tag || item.category || "通知"}
                    </em>
                    {deadline && <em className="tag due">时间节点</em>}
                    <small>
                      {item.date}
                      {item.org ? " · " + item.org : ""}
                    </small>
                  </span>
                  <b>{item.title}</b>
                  <ChevronRight size={16} />
                </button>
                {canRemind && (
                  <button
                    type="button"
                    className="noticeRemindBtn"
                    aria-label={"为通知设置提醒：" + item.title}
                    onClick={() => ctx.open("noticeRemind", item)}
                  >
                    <Bell size={13} />
                    设提醒
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {shown.length > 8 && (
        <button
          className="soft expandBtn"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "收起通知" : `展开全部 ${shown.length} 条`}
        </button>
      )}
      <small className="noticeFoot">
        数据来自南信大信息公告栏，约每 30 分钟自动更新；以学校官网原文为准。重点通知可点「设提醒」添加本机提醒；官方服务与生活入口在「我的」。
      </small>
      <footer>校园地图与通知均来自南信大官方公开页面</footer>
    </>
  );
}

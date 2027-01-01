import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  RefreshCw,
  ArrowUpRight,
  Map,
  Search,
  Megaphone,
  Bell,
  Sparkles,
  Star,
  Tag,
  X,
  Plus,
  CheckCheck,
  ExternalLink,
  DoorOpen,
  MapPin,
  Library,
  Compass,
  ShieldCheck,
  BookOpen,
} from "lucide-react";
import {
  CAMPUS_LINKS,
  NOTICE_CATEGORIES,
  OFFICIAL,
  fetchNotices,
  fetchNoticesWithNext,
  fetchNextNoticePage,
  noticeDeadlineLikely,
  noticeFocus,
  sortNoticeItems,
} from "./official";
import {
  WATCH_PRESETS,
  cleanKeywords,
  isNoticeSaved,
  mergeNoticeLists,
  matchesKeywords,
} from "./notices-local";
import { Head, LinkIcon } from "./pages";

const STALE = 30 * 60 * 1000;
const WATCH_STALE = 10 * 60 * 1000;
const WATCH_SOURCES = ["jxks", "dzsw", "xyhd", "zsjy", "cxcy"];
const CAMPUS_SERVICES = [
  { id: "empty", label: "空教室", sub: "按楼栋与大节查空闲", icon: DoorOpen },
  { id: "places", label: "常用地点", sub: "校医院、教学楼与地图", icon: MapPin },
  { id: "library", label: "图书馆", sub: "开馆状态与借阅入口", icon: Library },
  { id: "transport", label: "校园交通", sub: "通勤车与交通调整", icon: Compass },
  { id: "health", label: "校医院", sub: "门诊、心理与应急电话", icon: ShieldCheck },
  { id: "guide", label: "办事指南", sub: "选课、缓考与成绩单", icon: BookOpen },
];
const TABS = [
  NOTICE_CATEGORIES[0],
  { id: "watch", label: "我的关注" },
  { id: "saved", label: "我的收藏" },
  ...NOTICE_CATEGORIES.slice(1),
];

export default function Campus({ ctx }) {
  const [category, setCategory] = useState("student");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [focusOnly, setFocusOnly] = useState(false);
  const [q, setQ] = useState("");
  const [kwInput, setKwInput] = useState("");
  const request = useRef(0);
  const cacheRef = useRef(ctx.data.noticeCache);
  cacheRef.current = ctx.data.noticeCache;

  const keywords = useMemo(
    () => cleanKeywords(ctx.data.watchKeywords || []),
    [ctx.data.watchKeywords],
  );
  const keywordsKey = keywords.join("|");
  const readSet = useMemo(() => new Set(ctx.data.readNotices || []), [ctx.data.readNotices]);
  const savedList = ctx.data.savedNotices || [];
  const poolItems = ctx.data.noticeCache?.watchPool?.items || [];
  const items = useMemo(() => {
    if (category === "saved") return savedList;
    if (category === "watch")
      return mergeNoticeLists([poolItems]).filter((item) => matchesKeywords(item, keywords));
    return ctx.data.noticeCache?.[category]?.items || [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, poolItems, keywordsKey, savedList, ctx.data.noticeCache]);

  async function load(force = false) {
    if (category === "saved") return;
    if (category === "watch" && !keywords.length) return;
    const id = ++request.current;
    const cat = category;
    setLoading(true);
    setError("");
    try {
      if (cat === "watch") {
        const lists = await Promise.all(
          WATCH_SOURCES.map((source) =>
            fetchNotices(source).catch(() => cacheRef.current?.[source]?.items || []),
          ),
        );
        const pool = mergeNoticeLists(lists);
        if (request.current !== id) return;
        if (!pool.length) throw Error("暂时未能读取关注来源通知，请稍后重试");
        ctx.cacheNotices("watchPool", { at: Date.now(), items: pool });
        return;
      }
      const page = await fetchNoticesWithNext(cat);
      if (request.current === id)
        ctx.cacheNotices(cat, { at: Date.now(), items: page.items, next: page.next || {} });
    } catch (e) {
      if (request.current === id) setError(e.message || "读取官网通知失败");
    } finally {
      if (request.current === id) setLoading(false);
    }
  }

  async function loadMore() {
    if (category === "saved" || category === "watch" || loadingMore) return;
    const entries = Object.entries(cacheRef.current?.[category]?.next || {}).filter(
      ([, url]) => url,
    );
    if (!entries.length) return;
    setLoadingMore(true);
    setError("");
    try {
      const results = await Promise.all(
        entries.map(async ([path, url]) => {
          try {
            return { path, ...(await fetchNextNoticePage(url, path)) };
          } catch {
            return { path, failed: true, items: [], next: null };
          }
        }),
      );
      const fresh = results.flatMap((r) => r.items);
      const latest = cacheRef.current?.[category] || { items: [] };
      const nextMap = { ...(latest.next || {}) };
      let changed = false;
      let allFailed = true;
      for (const r of results) {
        if (r.failed) continue;
        allFailed = false;
        if (r.next) {
          if (nextMap[r.path] !== r.next) {
            nextMap[r.path] = r.next;
            changed = true;
          }
        } else if (nextMap[r.path]) {
          delete nextMap[r.path];
          changed = true;
        }
      }
      if (!fresh.length) {
        // 翻到底时也要保存 next 变化，否则「加载更多」按钮会一直停留并反复请求空页。
        if (changed)
          ctx.cacheNotices(category, {
            at: latest.at || Date.now(),
            items: latest.items || [],
            next: nextMap,
          });
        ctx.tip(allFailed ? "官网暂时无法访问，请稍后再试" : "没有更多通知了");
        return;
      }
      ctx.cacheNotices(category, {
        at: latest.at || Date.now(),
        items: sortNoticeItems([...(latest.items || []), ...fresh]),
        next: nextMap,
      });
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    setExpanded(false);
    setError("");
    const saved = ctx.data.noticeCache?.[category === "watch" ? "watchPool" : category];
    const limit = category === "watch" ? WATCH_STALE : STALE;
    if (category !== "saved" && (!saved || Date.now() - saved.at > limit)) load();
    const timer = setInterval(() => {
      const latest = ctx.data.noticeCache?.[category === "watch" ? "watchPool" : category];
      if (category !== "saved" && (!latest || Date.now() - latest.at > limit)) load();
    }, 5 * 60 * 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, keywordsKey]);

  const matched = useMemo(() => {
    let list = items;
    const text = q.trim().toLowerCase();
    if (text)
      list = list.filter((item) =>
        [item.title, item.org, item.category]
          .join(" ")
          .toLowerCase()
          .includes(text),
      );
    if (focusOnly) list = list.filter((item) => noticeFocus(item));
    return list;
  }, [items, q, focusOnly]);

  const unreadInShown = matched.filter(
    (item) => !readSet.has(item.id || item.url),
  ).length;
  const visible = matched.slice(0, expanded ? matched.length : 8);
  const mapLink = CAMPUS_LINKS.find((item) => item.id === "map");

  function addKeyword(raw) {
    const clean = cleanKeywords([raw])[0];
    if (!clean) return;
    if (keywords.includes(clean)) {
      ctx.tip("这个关键词已经在关注列表中");
      return;
    }
    if (keywords.length >= 8) {
      ctx.tip("最多同时关注 8 个关键词");
      return;
    }
    ctx.update({ watchKeywords: [...keywords, clean] });
    setKwInput("");
  }

  function removeKeyword(word) {
    ctx.update({ watchKeywords: keywords.filter((w) => w !== word) });
  }

  return (
    <>
      <header>
        <div className="pageTitle">
          <small>官方地图与通知公告</small>
          <h1>校园</h1>
        </div>
        <button
          className="chip"
          onClick={() => load(true)}
          disabled={loading || category === "saved"}
          aria-label="刷新官网通知"
        >
          <RefreshCw size={16} className={loading ? "spin" : ""} />
          {category === "saved" ? "本机" : loading ? "读取中" : "刷新"}
        </button>
      </header>

      <section className="mapHero card">
        <div className="mapHeroTop">
          <LinkIcon kind="map" tone="map" size={22} />
          <div className="grow">
            <small>官方校园地图 · 3D 校园 GIS</small>
            <h2>南信大校园地图</h2>
          </div>
          <button className="mapOpenBtn" onClick={() => ctx.openCampus(mapLink)}>
            <Map size={15} />
            打开地图
            <ArrowUpRight size={13} />
          </button>
        </div>
        <p className="mapHeroDesc">教学楼 · 食堂 · 驿站 · 地铁站，一张地图都能找到</p>
      </section>

      <section className="campusServices card">
        <div className="campusQuickHead">
          <b>校园服务</b>
          <small>常用查询与办事入口</small>
        </div>
        <div className="campusQuickGrid">
          {CAMPUS_SERVICES.map((item) => {
            const Icon = item.icon;
            return (
              <button
                type="button"
                key={item.id}
                className="campusQuickItem"
                onClick={() => ctx.open(item.id)}
              >
                <span className="campusQuickIcon">
                  <Icon size={17} />
                </span>
                <span className="grow">
                  <b>{item.label}</b>
                  <small>{item.sub}</small>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="noticeSectionHead">
        <h2>南信大通知</h2>
        <div className="grow" />
        {unreadInShown > 0 && category !== "saved" && (
          <button type="button" className="textAction" onClick={() => ctx.markAllRead(matched.map((i) => i.id || i.url))}>
            <CheckCheck size={14} />
            全部已读
          </button>
        )}
        <button
          type="button"
          className="textAction"
          onClick={() => ctx.openOfficial(OFFICIAL.bulletin, "通知公告")}
        >
          官网原文
          <ExternalLink size={13} />
        </button>
      </div>

      <div className="chips" role="tablist" aria-label="通知栏目">
        {TABS.map((c) => (
          <button
            key={c.id}
            role="tab"
            aria-selected={category === c.id}
            className={category === c.id ? "active" : ""}
            onClick={() => {
              setCategory(c.id);
              setExpanded(false);
            }}
          >
            {c.id === "saved" && <Star size={12} />}
            {c.id === "watch" && <Tag size={12} />}
            {c.label}
            {c.id === "saved" && savedList.length > 0 && <span className="miniCount">{savedList.length}</span>}
          </button>
        ))}
      </div>

      {category === "watch" && (
        <div className="card watchCard">
          <div className="watchHead">
            <span>
              <Tag size={14} />
              关注关键词
            </span>
            <small>{keywords.length}/8 · 命中任一即展示</small>
          </div>
          {keywords.length > 0 ? (
            <div className="watchTags">
              {keywords.map((word) => (
                <span key={word} className="watchTag">
                  {word}
                  <button
                    type="button"
                    aria-label={"移除关注词 " + word}
                    onClick={() => removeKeyword(word)}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="watchEmpty">添加你关心的关键词，自动聚合多个官网栏目中的相关通知。</p>
          )}
          {keywords.length < 8 && (
            <>
              <div className="watchInputRow">
                <input
                  value={kwInput}
                  maxLength={12}
                  placeholder="如 奖学金、选课、推免"
                  aria-label="新增关注关键词"
                  onChange={(e) => setKwInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addKeyword(kwInput);
                    }
                  }}
                />
                <button
                  type="button"
                  className="soft"
                  disabled={!kwInput.trim()}
                  onClick={() => addKeyword(kwInput)}
                >
                  <Plus size={15} />
                  添加
                </button>
              </div>
              <div className="watchPresets">
                {WATCH_PRESETS.filter((w) => !keywords.includes(w))
                  .slice(0, 6)
                  .map((word) => (
                    <button type="button" key={word} onClick={() => addKeyword(word)}>
                      + {word}
                    </button>
                  ))}
              </div>
            </>
          )}
          {typeof window !== "undefined" && window.Connect?.setWatchCheck && (
            <label className="watchCheckRow">
              <input
                type="checkbox"
                role="switch"
                disabled={!keywords.length}
                checked={!!ctx.data.watchCheck && keywords.length > 0}
                onChange={(e) => ctx.update({ watchCheck: e.target.checked })}
              />
              <span className="grow">
                后台定时检查关注词
                <small>
                  {keywords.length
                    ? "约每 3 小时在本机检查一次官网通知，命中后发系统通知（无服务器）"
                    : "先添加至少一个关注词，才能开启后台检查"}
                </small>
              </span>
            </label>
          )}
        </div>
      )}

      <div className="noticeTools">
        <label className="search grow">
          <Search size={18} />
          <input
            placeholder="搜索通知标题或发布单位"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button type="button" className="searchClear" aria-label="清空搜索" onClick={() => setQ("")}>
              <X size={14} />
            </button>
          )}
        </label>
        <button
          type="button"
          className={"focusToggle" + (focusOnly ? " active" : "")}
          aria-pressed={focusOnly}
          onClick={() => {
            setFocusOnly(!focusOnly);
            setExpanded(false);
          }}
        >
          <Sparkles size={13} />
          只看重点
        </button>
      </div>

      {error && (
        <div className="card noticeError" role="alert">
          <p>{error}</p>
          <button className="soft" onClick={() => load(true)}>
            重新读取
          </button>
        </div>
      )}

      {loading && !items.length && (
        <div className="card noticeSkeletonList" role="status" aria-label="正在读取通知">
          {[0, 1, 2, 3].map((n) => (
            <div className="noticeSkeletonRow" key={n}>
              <i className="skMeta" />
              <i className="skTitle" />
            </div>
          ))}
        </div>
      )}

      {!loading && !error && !items.length && (
        <div className="card blank">
          <Megaphone size={20} />
          {category === "watch"
            ? keywords.length
              ? "暂未在聚合通知中找到匹配你关注词的内容，可尝试更换关键词"
              : "先添加至少一个关注关键词"
            : category === "saved"
              ? "还没有收藏通知；点通知右侧的星标即可保存到这里"
              : "暂时没有读取到通知"}
        </div>
      )}

      {!loading && items.length > 0 && !matched.length && (
        <div className="card blank">
          <Megaphone size={18} />
          {focusOnly ? "当前筛选下没有重点通知" : "没有匹配当前搜索条件的通知"}
        </div>
      )}

      {visible.length > 0 && (
        <div className="card noticeList">
          {visible.map((item) => {
            const deadline = noticeDeadlineLikely(item.title);
            const saved = isNoticeSaved(savedList, item);
            const unread = !readSet.has(item.id || item.url);
            return (
              <div key={item.id || item.url} className="noticeItem">
                <button className="noticeMain" onClick={() => ctx.openNotice(item)}>
                  <span className="noticeMeta">
                    {unread && category !== "saved" && <i className="unreadDot" aria-label="未读" />}
                    <em className={"tag " + (item.tag === "假期" ? "hot" : "")}>
                      {item.tag || item.category || "通知"}
                    </em>
                    {deadline && <em className="tag due">时间节点</em>}
                    <small>
                      {item.date}
                      {item.org ? " · " + item.org : ""}
                    </small>
                  </span>
                  <b className={unread && category !== "saved" ? "unreadTitle" : ""}>{item.title}</b>
                </button>
                <div className="noticeQuickActions">
                  <button
                    type="button"
                    className={"noticeIconBtn" + (saved ? " starred" : "")}
                    aria-label={saved ? "取消收藏：" + item.title : "收藏通知：" + item.title}
                    onClick={() => ctx.toggleSaveNotice(item)}
                  >
                    <Star size={15} fill={saved ? "currentColor" : "none"} />
                  </button>
                  <button
                    type="button"
                    className="noticeIconBtn"
                    aria-label={"为通知设置提醒：" + item.title}
                    onClick={() => ctx.open("noticeRemind", item)}
                  >
                    <Bell size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {matched.length > 8 && (
        <button className="soft expandBtn" onClick={() => setExpanded(!expanded)}>
          {expanded ? "收起通知" : `展开全部 ${matched.length} 条`}
        </button>
      )}
      {category !== "saved" &&
        category !== "watch" &&
        Object.values(ctx.data.noticeCache?.[category]?.next || {}).some(Boolean) && (
          <button
            className="soft expandBtn noticeLoadMore"
            onClick={loadMore}
            disabled={loadingMore || loading}
          >
            {loadingMore ? "正在读取下一页…" : "加载更多通知"}
          </button>
        )}
      <small className="noticeFoot">
        来自南信大信息公告栏，点开可看重点摘要、收藏或设提醒；约每 30 分钟自动更新，具体安排以学校官网原文为准。
      </small>
      <footer>校园地图与通知均来自南信大官方公开页面</footer>
    </>
  );
}

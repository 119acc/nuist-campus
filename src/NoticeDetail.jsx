import React, { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Star,
  Bell,
  Share2,
  ExternalLink,
  RefreshCw,
  CalendarDays,
  Building2,
  Tag,
} from "lucide-react";
import { fetchNoticeDetail, noticeDeadlineLikely } from "./official";
import { summarizeNoticeText, isNoticeSaved } from "./notices-local";

/** 通知详情：先看摘要与元数据，再决定设提醒、收藏、分享或打开官网原文。 */
export function NoticeDetailPanel({ ctx, item }) {
  const url = item?.url || "";
  const rawCached = ctx.data.noticeTextCache?.[url];
  const cached = rawCached?.summary && !/^[a-z-]+=["']/i.test(rawCached.summary) ? rawCached : null;
  const [summary, setSummary] = useState(cached?.summary || "");
  const [loading, setLoading] = useState(!cached?.summary);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const saved = isNoticeSaved(ctx.data.savedNotices, item);
  const seq = useRef(0);

  useEffect(() => {
    ctx.markRead(item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  useEffect(() => {
    if (!url) {
      setLoading(false);
      return;
    }
    const rawHit = ctx.data.noticeTextCache?.[url];
    const hit = rawHit?.summary && !/^[a-z-]+=["']/i.test(rawHit.summary) ? rawHit : null;
    if (hit?.summary && reload === 0) {
      setSummary(hit.summary);
      setLoading(false);
      return;
    }
    const id = ++seq.current;
    let alive = true;
    setLoading(true);
    setError("");
    fetchNoticeDetail(url)
      .then((text) => {
        if (!alive || seq.current !== id) return;
        const next = summarizeNoticeText(text, 560);
        setSummary(next || "官网正文暂无可提炼的文字内容，请点击下方「打开官网原文」查看。");
        const rest = { ...(ctx.data.noticeTextCache || {}) };
        delete rest[url];
        const entries = [[url, { at: Date.now(), summary: next }], ...Object.entries(rest)].slice(0, 40);
        ctx.update({ noticeTextCache: Object.fromEntries(entries) });
      })
      .catch(() => {
        if (!alive || seq.current !== id) return;
        setError("暂时未能读取官网正文，可直接打开原文查看完整内容。");
      })
      .finally(() => {
        if (alive && seq.current === id) setLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, reload]);

  const deadline = noticeDeadlineLikely(item?.title);

  return (
    <div className="noticeDetailPanel">
      <div className="card noticeDetailCard">
        <div className="noticeMeta">
          <em className={"tag " + (item?.tag === "假期" ? "hot" : "")}>
            {item?.tag || item?.category || "通知"}
          </em>
          {deadline && <em className="tag due">可能含时间节点</em>}
        </div>
        <h2>{item?.title || "通知"}</h2>
        <div className="noticeFacts">
          {item?.date && (
            <span>
              <CalendarDays size={13} />
              {item.date}
            </span>
          )}
          {item?.org && (
            <span>
              <Building2 size={13} />
              {item.org}
            </span>
          )}
          <span>
            <Tag size={13} />
            信息公告栏
          </span>
        </div>
      </div>

      <div className="card noticeDigest">
        <div className="digestHead">
          <span>
            <Sparkles size={15} />
            重点摘要
          </span>
          {(summary || error) && (
            <button type="button" onClick={() => setReload((n) => n + 1)} disabled={loading}>
              <RefreshCw size={12} className={loading ? "spin" : ""} />
              重新提炼
            </button>
          )}
        </div>
        {loading && !summary ? (
          <div className="skeletonBlock" role="status" aria-label="正在提炼通知摘要">
            <i />
            <i />
            <i />
            <small>正在读取官网正文并提炼重点…</small>
          </div>
        ) : (
          summary && <p>{summary}</p>
        )}
        {error && (
          <div className="digestError" role="status">
            <small>{error}</small>
            <button type="button" className="soft" onClick={() => setReload((n) => n + 1)}>
              重试
            </button>
          </div>
        )}
        <small className="digestNote">摘要由公开正文自动提炼，完整安排、附件与表格请以官网原文为准。</small>
      </div>

      <button
        type="button"
        className="primary noticeOpenPrimary"
        onClick={() => {
          ctx.markRead(item);
          ctx.openOfficial(item.url, item.title);
        }}
      >
        <ExternalLink size={16} />
        打开官网原文
      </button>

      <div className="noticeActionGrid">
        <button
          type="button"
          className={"soft" + (saved ? " activeSave" : "")}
          onClick={() => ctx.toggleSaveNotice(item)}
        >
          <Star size={16} fill={saved ? "currentColor" : "none"} />
          {saved ? "已收藏" : "收藏"}
        </button>
        <button type="button" className="soft" onClick={() => ctx.open("noticeRemind", item)}>
          <Bell size={16} />
          设提醒
        </button>
        <button type="button" className="soft" onClick={() => ctx.shareNotice(item)}>
          <Share2 size={16} />
          分享
        </button>
      </div>
    </div>
  );
}

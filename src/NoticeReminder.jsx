import React, { useEffect, useState } from "react";
import { Bell, Check, RefreshCw } from "lucide-react";
import { add, id } from "./campus";
import { fetchNoticeDetail } from "./official";
import { detectNoticeDeadlines } from "./notice-utils";

/** 通知提醒：按需读取官网原文、识别时间节点，由用户确认后加入本机提醒中心。 */
export function NoticeReminderPanel({ ctx, item }) {
  const [loading, setLoading] = useState(true);
  const [candidates, setCandidates] = useState([]);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    fetchNoticeDetail(item.url)
      .then((text) => {
        if (!alive) return;
        const list = detectNoticeDeadlines(text, {
          sourceDate: item.date || "",
          today: ctx.today,
        });
        setCandidates(list);
        if (list[0]) {
          const first = list[0];
          setSelected(first.date + "T" + (first.time || "09:00"));
        } else {
          setSelected(add(ctx.today, 1) + "T09:00");
        }
      })
      .catch(() => {
        if (alive) {
          setError("暂时未能读取通知原文，请核对原文后手动选择提醒时间。");
          setSelected(add(ctx.today, 1) + "T09:00");
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  function save() {
    if (!selected) {
      setError("请先选择提醒时间");
      return;
    }
    const at = +new Date(selected);
    if (!(at > Date.now())) {
      setError("请选择未来的提醒时间");
      return;
    }
    const reminder = {
      id: id(),
      title: item.title,
      url: item.url,
      sourceDate: item.date || "",
      at,
      createdAt: Date.now(),
    };
    const rest = (ctx.data.noticeReminders || []).filter(
      (r) => !(r.url === reminder.url && r.at === reminder.at),
    );
    ctx.finish({ noticeReminders: [reminder, ...rest] }, "已添加通知提醒");
  }

  return (
    <>
      <div className="card noticeRemindCard">
        <small>通知原文</small>
        <b>{item.title}</b>
        <small>
          {item.date}
          {item.org ? " · " + item.org : ""}
        </small>
      </div>
      {loading && (
        <div className="card blank">
          <RefreshCw size={17} className="spin" />
          正在读取原文并识别时间节点…
        </div>
      )}
      {!loading && candidates.length > 0 && (
        <>
          <div className="sectionMini">
            <b>原文中识别到的时间</b>
            <small>点选一个作为提醒时间</small>
          </div>
          <div className="deadlineList">
            {candidates.map((c) => {
              const value = c.date + "T" + (c.time || "09:00");
              const active = selected === value;
              return (
                <button
                  key={c.date + c.time}
                  type="button"
                  className={"deadlineOption" + (active ? " active" : "")}
                  onClick={() => setSelected(value)}
                >
                  <span className="deadlineTop">
                    <b>
                      {c.date}
                      {c.time ? " " + c.time : ""}
                    </b>
                    <em>{c.reason}</em>
                    {active && <Check size={15} />}
                  </span>
                  {!c.time && (
                    <small className="deadlineWarn">原文未写具体时刻</small>
                  )}
                  <small className="deadlineQuote">“{c.quote}”</small>
                </button>
              );
            })}
          </div>
        </>
      )}
      {!loading && !candidates.length && !error && (
        <p className="manageHint">
          没有在原文中识别到明确的截止或办理时间，可在下方手动选择提醒时间。
        </p>
      )}
      {error && <p className="manageHint">{error}</p>}
      <label className="field">
        提醒时间
        <input
          type="datetime-local"
          value={selected}
          onChange={(e) => {
            setSelected(e.target.value);
            setError("");
          }}
        />
      </label>
      <button
        type="button"
        className="primary"
        onClick={save}
        disabled={!selected}
      >
        <Bell size={16} />
        添加到提醒中心
      </button>
      <button
        type="button"
        className="soft"
        onClick={() => ctx.openOfficial(item.url, item.title)}
      >
        查看官网原文
      </button>
      <small className="manageHint">
        时间节点由程序从官网原文自动识别，仅供参考，请以原文为准；提醒仅保存在本机。
      </small>
    </>
  );
}

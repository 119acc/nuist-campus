import React, { useEffect, useState } from "react";
import {
  Library,
  ChevronRight,
  Search,
  RefreshCw,
  BookOpen,
  MapPin,
  Info,
  ShieldCheck,
} from "lucide-react";
import {
  LIBRARY_INFO,
  ACADEMIC_GUIDE_GROUPS,
  TRANSPORT_ROUTES,
  HEALTH_INFO,
  libraryStatus,
  filterTrafficNotices,
} from "./campus-info";
import { fetchNotices } from "./official";

/** 图书馆助手：开放状态、楼层分布、IC 预约规则与官网入口。 */
export function LibraryPanel({ ctx }) {
  const status = libraryStatus(new Date(ctx.now));
  return (
    <>
      <div className={"card libraryStatus" + (status.open ? " open" : "")}>
        <span className="libraryStatusIcon">
          <Library size={22} />
        </span>
        <span className="grow">
          <small>当前状态 · 按手机时间估算</small>
          <b>{status.label}</b>
          <small>{status.detail}</small>
        </span>
        <em>
          {LIBRARY_INFO.open}–{LIBRARY_INFO.close}
        </em>
      </div>
      <p className="manageHint">
        开放时间：{LIBRARY_INFO.days} {LIBRARY_INFO.open}–{LIBRARY_INFO.close}
        ；节假日、临时闭馆以图书馆最新通知为准。
      </p>

      <div className="sectionMini">
        <b>楼层与馆藏分布</b>
        <small>主馆</small>
      </div>
      <div className="card infoList floorAccordion">
        {LIBRARY_INFO.floors.map((f) => {
          const names = f.items.map((x) => x.split(" · ")[0]);
          return (
            <details className="floorItem" key={f.floor}>
              <summary>
                <span className="infoBadge">{f.floor}</span>
                <span className="grow">
                  <b>{f.floor} 层</b>
                  <small>{names.join(" · ")}</small>
                </span>
                <ChevronRight size={15} className="floorChevron" />
              </summary>
              <div className="floorRooms">
                {f.items.map((x) => {
                  const [name, place] = x.split(" · ");
                  return (
                    <div className="floorRoom" key={x}>
                      <b>{name}</b>
                      {place && <small>{place}</small>}
                    </div>
                  );
                })}
              </div>
            </details>
          );
        })}
      </div>

      <div className="sectionMini">
        <b>座位与空间预约</b>
        <small>官方规则</small>
      </div>
      <div className="card infoList">
        {LIBRARY_INFO.rules.map((r) => (
          <div className="infoRow plain" key={r.title}>
            <span className="grow">
              <b>{r.title}</b>
              <small>{r.text}</small>
            </span>
          </div>
        ))}
      </div>

      <button
        className="primary"
        onClick={() =>
          ctx.openOfficial(LIBRARY_INFO.official, "图书馆官网")
        }
      >
        <Library size={16} />
        打开图书馆官网
      </button>
      <div className="row">
        <button
          className="soft grow"
          onClick={() =>
            ctx.openOfficial(LIBRARY_INFO.rulesSource, "图书馆预约规则")
          }
        >
          预约规则原文
        </button>
        <button
          className="soft grow"
          onClick={() =>
            ctx.openOfficial(LIBRARY_INFO.floorsSource, "图书馆馆藏分布")
          }
        >
          馆藏分布原文
        </button>
      </div>
      <small className="manageHint">
        信息来自图书馆官网公开页面；座位预约与入馆以图书馆官方规则为准，本应用不代预约。
      </small>
    </>
  );
}

/** 学业办事指南：搜索并跳转教务处官方指南与流程。 */
export function AcademicGuidePanel({ ctx }) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const groups = ACADEMIC_GUIDE_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter(
      (i) =>
        !query ||
        (i.title + " " + i.desc).toLowerCase().includes(query),
    ),
  })).filter((g) => g.items.length);
  return (
    <>
      <p className="manageHint">
        整理自南信大教务处官网，点击条目查看官方原文。
      </p>
      <label className="search">
        <Search size={18} />
        <input
          placeholder="搜索：缓考、成绩单、学生证、选课…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      {groups.length ? (
        groups.map((g) => (
          <React.Fragment key={g.id}>
            <div className="sectionMini">
              <b>{g.title}</b>
              <small>{g.items.length} 项</small>
            </div>
            <div className="card guideList">
              {g.items.map((item) => (
                <button
                  className="guideItem"
                  key={item.url}
                  onClick={() => ctx.openOfficial(item.url, item.title)}
                >
                  <span className="grow">
                    <b>{item.title}</b>
                    <small>{item.desc}</small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
          </React.Fragment>
        ))
      ) : (
        <div className="card blank">
          <BookOpen size={18} />
          没有匹配的指南
        </div>
      )}
      <button
        className="soft"
        onClick={() =>
          ctx.openOfficial(
            "https://jwc.nuist.edu.cn/swbllc/jwgl.htm",
            "教务处事务办理流程",
          )
        }
      >
        查看教务处全部流程
      </button>
      <small className="manageHint">
        官方页面可能更新或调整，具体办理要求以教务处最新通知为准。
      </small>
    </>
  );
}

/** 校园交通：通勤路线摘要 + 官网交通调整通知。 */
export function TransportPanel({ ctx }) {
  const [notices, setNotices] = useState(() =>
    filterTrafficNotices(ctx.data.noticeCache?.all?.items || []),
  );
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let alive = true;
    const cached = ctx.data.noticeCache?.all;
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) return;
    setLoading(true);
    fetchNotices("all")
      .then((list) => {
        if (alive) setNotices(filterTrafficNotices(list));
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  return (
    <>
      <p className="manageHint">
        校园通勤与跨校区班车信息来自学校官网通知；班次可能调整，出行前请查看最新通知。
      </p>
      {TRANSPORT_ROUTES.map((route) => (
        <div className="card routeCard" key={route.id}>
          <div className="routeHead">
            <em className="tag hot">{route.tag}</em>
            <small>{route.title}</small>
          </div>
          <b>{route.summary}</b>
          <p>{route.detail}</p>
          {route.times && (
            <details className="routeTimes">
              <summary>查看参考时刻（2024年9月公布）</summary>
              <small>南苑校区发车</small>
              <div className="timeChips">
                {route.times.south.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
              <small>校本部西苑南门发车</small>
              <div className="timeChips">
                {route.times.main.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
            </details>
          )}
          <small className="routeNote">{route.note}</small>
          <button
            className="soft routeSourceBtn"
            onClick={() => ctx.openOfficial(route.source, route.title)}
          >
            查看官方通知原文
          </button>
        </div>
      ))}

      <div className="sectionMini">
        <b>近期交通通知</b>
        <small>{loading ? "读取中…" : "自动筛选官网公告"}</small>
      </div>
      {notices.length ? (
        <div className="card noticeList compact">
          {notices.slice(0, 4).map((n) => (
            <div className="noticeItem" key={n.id}>
              <button
                className="noticeMain"
                onClick={() => ctx.openOfficial(n.url, n.title)}
              >
                <span className="noticeMeta">
                  <em className="tag">{n.tag || "交通"}</em>
                  <small>{n.date}</small>
                </span>
                <b>{n.title}</b>
                <ChevronRight size={16} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="card blank">
          {loading ? (
            <RefreshCw size={17} className="spin" />
          ) : (
            <Info size={18} />
          )}
          {loading
            ? "正在读取官网通知…"
            : "暂未在最新公告中筛选到交通调整通知"}
        </div>
      )}
      <div className="row">
        <button
          className="soft grow"
          onClick={() =>
            ctx.openOfficial("https://bulletin.nuist.edu.cn/", "通知公告")
          }
        >
          打开信息公告栏
        </button>
        <button
          className="soft grow"
          onClick={() =>
            ctx.openOfficial(
              "https://yjs.nuist.edu.cn/info/1017/3922.htm",
              "南苑通勤公交通知",
            )
          }
        >
          南苑公交通知
        </button>
      </div>
      <small className="manageHint">
        官网通知可能随时更新，本页仅做聚合与跳转，不代替学校官方安排。
      </small>
    </>
  );
}

/** 校医院、心理支持、周边医院路线与应急电话。 */
export function HealthPanel({ ctx }) {
  const { clinic, psych, hospitals, emergencies, note, source } = HEALTH_INFO;
  return (
    <>
      <div className="card clinicCard">
        <div className="clinicHead">
          <span className="clinicIcon">
            <Info size={20} />
          </span>
          <span className="grow">
            <small>校内就医</small>
            <b>{clinic.name}</b>
          </span>
        </div>
        <div className="clinicPlace">
          <MapPin size={15} />
          <span>{clinic.place}</span>
        </div>
        <small>{clinic.note}</small>
      </div>

      <div className="card clinicCard psychCard">
        <div className="clinicHead">
          <span className="clinicIcon">
            <ShieldCheck size={20} />
          </span>
          <span className="grow">
            <small>心理支持</small>
            <b>{psych.name}</b>
          </span>
        </div>
        <div className="clinicPlace">
          <MapPin size={15} />
          <span>{psych.place}</span>
        </div>
        {psych.phones.map((p) => (
          <button
            key={p}
            className="phoneRow"
            onClick={() => ctx.copy(p)}
          >
            <span className="grow">{p}</span>
            <small>点按复制</small>
          </button>
        ))}
        <small>{psych.note}</small>
      </div>

      <div className="sectionMini">
        <b>周边医院就医路线</b>
        <small>来自学校官网就医信息</small>
      </div>
      <div className="card hospitalList">
        {hospitals.map((h) => (
          <div className="hospitalRow" key={h.name}>
            <b>{h.name}</b>
            <small>{h.address}</small>
            <p>{h.route}</p>
          </div>
        ))}
      </div>

      <div className="sectionMini">
        <b>应急电话</b>
        <small>点按复制号码</small>
      </div>
      <div className="card emergencyList">
        {emergencies.map((e) => (
          <button
            className="emergencyRow"
            key={e.number}
            onClick={() => ctx.copy(e.number)}
          >
            <span className="grow">{e.label}</span>
            <b>{e.number}</b>
            <small>复制</small>
          </button>
        ))}
      </div>
      <div className="row">
        <button
          className="soft grow"
          onClick={() => ctx.openOfficial(source, "学校就医信息")}
        >
          官网就医信息
        </button>
        <button
          className="soft grow"
          onClick={() => ctx.openOfficial(psych.source, "学生工作处")}
        >
          学工处信息
        </button>
      </div>
      <small className="manageHint">{note}</small>
    </>
  );
}

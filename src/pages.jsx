import React, { useState } from "react";
import {
  Bell,
  Bike,
  GlassWater,
  ClipboardCheck,
  WashingMachine,
  CalendarDays,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Clock3,
  Plus,
  Package,
  ArrowUpRight,
  FileUp,
  History,
  ShieldCheck,
  Sun,
  Moon,
  Monitor,
  Settings2,
  Copy,
  Check,
  Search,
  ArrowRight,
  Timer,
  Map,
  Megaphone,
  Library,
  Mail,
  Compass,
  CalendarRange,
  BriefcaseBusiness,
  Wifi,
  BookOpenText,
  Info,
  GraduationCap,
} from "lucide-react";
import { campus, md, wd, add, monday, week, until, dateKey } from "./campus";
import { NoticeEntry } from "./ParcelTools.jsx";
import { activeTerm } from "./api-model";
import { lifeApps, statuses } from "./adapters";
import { CAMPUS_LINKS } from "./official";
import { permission } from "./reminders";

const linkIcons = {
  map: Map,
  school: GraduationCap,
  portal: Compass,
  calendar: CalendarRange,
  library: Library,
  mail: Mail,
  notice: Megaphone,
  vpn: Wifi,
  jobs: BriefcaseBusiness,
  water: GlassWater,
  wash: WashingMachine,
  learn: ClipboardCheck,
  bike: Bike,
};

export function LinkIcon({ kind, tone, size = 24 }) {
  const Icon = linkIcons[kind] || Compass;
  return (
    <span className={"tile " + (tone || kind)}>
      <Icon size={size} strokeWidth={2} />
    </span>
  );
}

export function Head({ children, action, onClick }) {
  return (
    <div className="section">
      <h2>{children}</h2>
      {action && (
        <button onClick={onClick}>
          {action}
          <ChevronRight size={15} />
        </button>
      )}
    </div>
  );
}

export function Empty({ icon: Icon, title, desc, children }) {
  return (
    <div className="empty">
      <Icon size={34} />
      <b>{title}</b>
      <small>{desc}</small>
      {children}
    </div>
  );
}

export function CourseRow({ ctx, c }) {
  return (
    <button
      className={
        "lesson card " + (c.at <= ctx.now && ctx.now < c.until ? "live" : "")
      }
      onClick={() => ctx.open("event", c)}
    >
      <span className="lessonTime">
        <b>{c.start}</b>
        <small>{c.end}</small>
      </span>
      <span className="grow">
        <b>{c.name}</b>
        <small>
          {[c.room, c.teacher, c.date || c.weeks + "周"]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </span>
      <ChevronRight />
    </button>
  );
}

export function Recent({ ctx, expanded = false }) {
  const list = ctx.data.history.slice(0, expanded ? 80 : 3);
  if (!list.length)
    return (
      <div className="blank">
        <History size={18} />
        打开校园服务后，最近访问会显示在这里
      </div>
    );
  return (
    <div>
      {list.map((h) => {
        const link = CAMPUS_LINKS.find((x) => x.id === h.kind);
        const app = lifeApps[h.kind];
        return (
          <button
            key={h.id}
            className="line"
            onClick={() => {
              if (link) ctx.openCampus(link);
              else if (app) ctx.openLife(h.kind);
              else if (h.url) ctx.openOfficial(h.url, h.title);
            }}
          >
            {link ? (
              <LinkIcon kind={link.icon} tone={link.tone} size={20} />
            ) : app ? (
              <LinkIcon kind={app.icon} tone={h.kind} size={20} />
            ) : (
              <History size={18} />
            )}
            <span className="grow">{h.title}</span>
            <small>{md(dateKey(new Date(h.at)))}</small>
            <ChevronRight />
          </button>
        );
      })}
    </div>
  );
}

function QuickActions({ ctx }) {
  return (
    <>
      {["map", "bulletin", "school", "calendar"].map((id) => {
        const item = CAMPUS_LINKS.find((x) => x.id === id);
        if (!item) return null;
        return (
          <button
            key={id}
            className="quickItem"
            onClick={() =>
              id === "bulletin" ? ctx.go(2) : ctx.openCampus(item)
            }
          >
            <LinkIcon kind={item.icon} tone={item.tone} size={23} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </>
  );
}

export function Home({ ctx }) {
  const { now, today, term, all, data, open, go } = ctx;
  const w = week(today, term);
  const maxW = data.term ? 20 : activeTerm(today, data.calendar)?.weeks || 20;
  const next = all.find((c) => c.at > now);
  const current = all.find((c) => c.at <= now && now < c.until);
  const pending = data.parcels.filter((p) => p.status === "待取件");
  const tasks = data.tasks.filter((t) => !t.done);
  const notices =
    data.noticeCache?.student?.items ||
    data.noticeCache?.all?.items ||
    Object.values(data.noticeCache || {})[0]?.items ||
    [];
  const briefs = notices.slice(0, 2);
  return (
    <>
      <header className="homeHeader">
        <div className="brandMark">
          <img src="/icon192.png" alt="" />
        </div>
        <div className="grow">
          <small>南京信息工程大学</small>
          <h1>信大校园</h1>
        </div>
        <button
          className="circle"
          aria-label="提醒中心"
          onClick={() => open("alerts")}
        >
          <Bell size={21} />
          {(tasks.length > 0 || ctx.due) && <i />}
        </button>
      </header>

      <button className="dateBar" onClick={() => open("term")}>
        <strong>{md(today)}</strong>
        <span>{wd(today)}</span>
        <i />
        <span>{w > 0 && w <= maxW ? "第 " + w + " 周" : "教学周外"}</span>
        <ChevronDown size={15} />
      </button>

      <button
        className="hero"
        onClick={() =>
          next
            ? open("event", next)
            : data.courses.length
              ? go(1)
              : open("import")
        }
      >
        <div className="heroHead">
          <span className="badge">
            <BookOpenText size={15} />
            下一节课
          </span>
          {next && (
            <span className="heroEta">
              {next.at - now < 86400000
                ? until(next.at - now) + "后"
                : Math.floor((next.at - now) / 86400000) + " 天后"}
            </span>
          )}
        </div>
        <strong>
          {next?.name ||
            (data.courses.length ? "接下来没有课" : "导入你的课表")}
        </strong>
        <p className="subtitle">
          {next
            ? [
                next.on === today
                  ? "今天"
                  : next.on === add(today, 1)
                    ? "明天"
                    : md(next.on),
                next.start + "–" + next.end,
                next.room,
              ]
                .filter(Boolean)
                .join(" · ")
            : data.courses.length
              ? "享受一段自由时间"
              : "教务一键导入，或导入 Excel / ICS"}
        </p>
        <span className="cta">
          {next ? (
            <>
              <Clock3 size={15} />
              查看课程
            </>
          ) : (
            <>
              {data.courses.length ? "查看课表" : "导入课表"}
              <ArrowRight size={15} />
            </>
          )}
        </span>
      </button>

      {(tasks.length > 0 || current) && (
        <>
          <Head>进行中</Head>
          <div className="card">
            {current && (
              <button className="line" onClick={() => open("event", current)}>
                <BookOpenText size={18} />
                <span className="grow">
                  {current.name}
                  <small>上课中 · {current.room || current.start}</small>
                </span>
                <ChevronRight />
              </button>
            )}
            {tasks.map((t) => (
              <button
                className="line"
                key={t.id}
                onClick={() => open("alerts")}
              >
                <Timer size={18} />
                <span className="grow">
                  {t.title}
                  <small>
                    {t.at > now ? until(t.at - now) + "后提醒" : "已到提醒时间"}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))}
          </div>
        </>
      )}

      <Head action="全部通知" onClick={() => go(2)}>
        校园快讯
      </Head>
      <div className="card briefList">
        {briefs.length ? (
          briefs.map((item) => (
            <button
              key={item.id}
              className="briefRow"
              onClick={() => ctx.openOfficial(item.url, item.title)}
            >
              <span className={"briefTag " + (item.tag === "假期" ? "hot" : "")}>
                {item.tag || item.category || "通知"}
              </span>
              <span className="grow">
                <b>{item.title}</b>
                <small>
                  {item.date}
                  {item.org ? " · " + item.org : ""}
                </small>
              </span>
            </button>
          ))
        ) : (
          <button className="briefRow emptyBrief" onClick={() => go(2)}>
            <span className="briefTag">公告</span>
            <span className="grow">
              <b>查看南信大通知公告</b>
              <small>放假、教学、考试等官网信息</small>
            </span>
            <ChevronRight />
          </button>
        )}
      </div>

      <Head>校园入口</Head>
      <div className="card quickGrid">
        <QuickActions ctx={ctx} />
      </div>

      <button className="parcelCard card" onClick={() => go(3)}>
        <span className="parcelGlyph">
          <Package size={22} />
        </span>
        <span className="grow">
          <small>快递</small>
          <b>
            {pending.length
              ? "待取 " + pending.length + " 件"
              : data.parcels.some((p) => p.status === "运输中")
                ? "有包裹正在运输中"
                : "暂无待取包裹"}
          </b>
        </span>
        {pending[0]?.code && <em className="codePill">{pending[0].code}</em>}
        <ChevronRight size={18} />
      </button>

      {data.history.length > 0 && (
        <>
          <Head action="更多" onClick={() => open("recent")}>
            最近访问
          </Head>
          <div className="card">
            <Recent ctx={ctx} />
          </div>
        </>
      )}
      <footer>一个入口，畅享南信大校园生活。</footer>
    </>
  );
}

export function Schedule({ ctx }) {
  const { open, selected, select, today, term, all, data } = ctx;
  const mondayKey = monday(selected);
  const w = week(
    selected,
    data.term || activeTerm(selected, data.calendar)?.start || term,
  );
  const maxW = data.term ? 20 : activeTerm(selected, data.calendar)?.weeks || 20;
  const todayList = all.filter((c) => c.on === selected);
  const upcoming = all.find((c) => c.on > selected);
  return (
    <>
      <header>
        <div className="pageTitle">
          <small>
            {selected.slice(0, 4)} 年 {Number(selected.slice(5, 7))} 月
          </small>
          <h1>课表</h1>
        </div>
        <button className="chip" onClick={() => open("import")}>
          <FileUp size={16} />
          导入
        </button>
        <button
          className="circle blue"
          aria-label="添加课程"
          onClick={() => open("course")}
        >
          <Plus size={20} />
        </button>
      </header>

      <div className="card calendar">
        <div className="weekNavRow">
          <button
            className="circle subtle"
            onClick={() => select(add(selected, -7))}
            aria-label="上一周"
          >
            <ChevronLeft size={18} />
          </button>
          <button className="weekTitle" onClick={() => open("term")}>
            <b>{w > 0 && w <= maxW ? "第 " + w + " 周" : "教学周外"}</b>
            <small>{selected === today ? "本周" : "点击查看校历"}</small>
            <ChevronDown size={13} />
          </button>
          <button
            className="circle subtle"
            onClick={() => select(add(selected, 7))}
            aria-label="下一周"
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="days">
          {Array.from("一二三四五六日", (s, i) => {
            const date = add(mondayKey, i);
            return (
              <button
                key={date}
                className={
                  date === selected ? "active" : date === today ? "today" : ""
                }
                onClick={() => select(date)}
              >
                <small>{s}</small>
                <b>{+date.slice(-2)}</b>
                {all.some((c) => c.on === date) && <i />}
              </button>
            );
          })}
        </div>
      </div>

      <Head
        action={selected === today ? "管理课程" : "回到今天"}
        onClick={() => (selected === today ? open("manage") : select(today))}
      >
        {md(selected)} {wd(selected)}
      </Head>
      {todayList.map((c) => (
        <CourseRow ctx={ctx} key={c.id} c={c} />
      ))}
      {!todayList.length && (
        <div className="card">
          <Empty
            icon={CalendarDays}
            title={data.courses.length ? "这天没有课程" : "还没有课程"}
            desc={
              data.courses.length
                ? "可以切换日期查看其他安排"
                : "教务一键导入，或导入 Excel / ICS"
            }
          >
            <button
              className="soft"
              onClick={() =>
                data.courses.length ? open("course") : open("import")
              }
            >
              {data.courses.length ? "添加课程" : "导入课表"}
            </button>
          </Empty>
        </div>
      )}
      {upcoming && !todayList.length && (
        <>
          <Head action="跳至当天" onClick={() => select(upcoming.on)}>
            下次上课 · {md(upcoming.on)}
          </Head>
          <CourseRow c={upcoming} ctx={ctx} />
        </>
      )}
      <button className="line allCourses" onClick={() => open("manage")}>
        <Settings2 size={19} />
        <span className="grow">
          全部课程与调课记录
          <small>{data.courses.length} 条课程记录</small>
        </span>
        <ChevronRight />
      </button>
    </>
  );
}

export function Parcels({ ctx }) {
  const [filter, set] = useState("全部");
  const [q, search] = useState("");
  const counts = Object.fromEntries(
    statuses.map((s) => [
      s,
      ctx.data.parcels.filter((p) => p.status === s).length,
    ]),
  );
  const shown = ctx.data.parcels.filter(
    (p) =>
      (filter === "全部" || filter === p.status) &&
      [p.num, p.carrier, p.address, p.code]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <header>
        <div className="pageTitle">
          <small>取件码与物流</small>
          <h1>快递</h1>
        </div>
        <button className="chip" onClick={() => ctx.open("directory")}>
          查公司
        </button>
        <button
          className="circle blue"
          aria-label="添加快递"
          onClick={() => ctx.open("parcel")}
        >
          <Plus size={20} />
        </button>
      </header>

      <div className="parcelStats">
        {statuses.map((s) => (
          <button
            key={s}
            className={"statTile " + (filter === s ? "active" : "")}
            onClick={() => set(filter === s ? "全部" : s)}
          >
            <b>{counts[s] || 0}</b>
            <small>{s}</small>
          </button>
        ))}
      </div>

      <div className="card">
        <NoticeEntry ctx={ctx} />
      </div>

      {ctx.data.parcels.length > 0 && (
        <label className="search">
          <Search size={18} />
          <input
            placeholder="搜索公司、取件码、地址或运单号"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      )}

      {!ctx.data.parcels.length && (
        <div className="card">
          <Empty
            icon={Package}
            title="还没有快递"
            desc="粘贴取件短信自动识别，或手动添加包裹"
          >
            <button className="soft" onClick={() => ctx.open("parcel")}>
              添加快递
            </button>
          </Empty>
        </div>
      )}
      {ctx.data.parcels.length > 0 && !shown.length && (
        <div className="card">
          <Empty
            icon={Package}
            title={q ? "未找到匹配结果" : "暂无" + filter + "包裹"}
            desc="换个关键词，或切换上方状态筛选"
          />
        </div>
      )}
      {shown.map((p) => (
        <div key={p.id} className="card package">
          <button onClick={() => ctx.open("package", p)}>
            <span className="row packageHead">
              <Package size={18} />
              <b className="grow">{p.carrier || "其他快递"}</b>
              <small className={"statusPill " + p.status}>{p.status}</small>
              <ChevronRight size={16} />
            </span>
            <strong>{p.code || p.num}</strong>
            <small>
              {p.address || p.trace?.items[0]?.text || p.note || "查看包裹详情"}
            </small>
          </button>
          {p.status === "待取件" && (
            <div className="row packageActions">
              {p.code && (
                <button className="soft grow" onClick={() => ctx.copy(p.code)}>
                  <Copy size={16} />
                  复制取件码
                </button>
              )}
              <button className="soft grow" onClick={() => ctx.sign(p)}>
                <Check size={16} />
                已取件
              </button>
            </div>
          )}
        </div>
      ))}
    </>
  );
}

export function Profile({ ctx }) {
  const { data, update, open } = ctx;
  const pending = data.parcels.filter((p) => p.status === "待取件").length;
  return (
    <>
      <header>
        <div className="pageTitle">
          <small>设置与数据</small>
          <h1>我的</h1>
        </div>
      </header>

      <div className="card profileCard">
        <img src="/icon192.png" alt="" />
        <div className="grow">
          <h2>信大校园</h2>
          <small>NUIST Campus · v1.0.0</small>
          <span className="pill">本地优先 · 非官方</span>
        </div>
      </div>

      <div className="statRow">
        <button className="statCard" onClick={() => open("manage")}>
          <b>{data.courses.length}</b>
          <small>课程</small>
        </button>
        <button className="statCard" onClick={() => ctx.go(3)}>
          <b>{pending}</b>
          <small>待取快递</small>
        </button>
        <button className="statCard" onClick={() => open("alerts")}>
          <b>{ctx.alarms.filter((t) => t.at > ctx.now).length}</b>
          <small>待提醒</small>
        </button>
      </div>

      <Head>偏好设置</Head>
      <div className="card settings">
        <b>外观</b>
        <div className="seg">
          {[
            ["auto", "系统", Monitor],
            ["light", "浅色", Sun],
            ["dark", "深色", Moon],
          ].map(([k, n, Icon]) => (
            <button
              key={k}
              className={data.theme === k ? "active" : ""}
              onClick={() => update({ theme: k })}
            >
              <Icon size={16} />
              {n}
            </button>
          ))}
        </div>
        <label className="line">
          <span className="grow">上课提醒</span>
          <select
            value={data.lead}
            onChange={(e) => {
              update({ lead: +e.target.value });
              if (+e.target.value)
                permission().catch((e) => ctx.tip(e.message));
            }}
          >
            {[0, 5, 10, 15, 30].map((v) => (
              <option key={v} value={v}>
                {v ? "提前 " + v + " 分钟" : "关闭"}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Head>更多</Head>
      <div className="card">
        {[
          ["alerts", "提醒中心", Bell],
          ["term", "校历与教学周", CalendarDays],
          ["binding", "取件通知与查物流", Package],
          ["history", "最近访问", History],
          ["privacy", "本地数据与隐私", ShieldCheck],
          ["about", "数据来源与关于", Info],
        ].map(([k, s, Icon]) => (
          <button key={k} className="line" onClick={() => open(k)}>
            <Icon />
            <span className="grow">{s}</span>
            <ChevronRight />
          </button>
        ))}
      </div>
      <footer>一个入口，畅享南信大校园生活。 · v1.0.0</footer>
    </>
  );
}

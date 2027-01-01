import React, { useEffect, useMemo, useState } from "react";
import { DoorOpen, RefreshCw, ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import {
  eduQuery,
  parseClassroomBuildings,
  parseClassroomPayload,
  isNonClassroomType,
  roomIsFree,
  roomFreeInGroup,
  onEduLoginClosed,
} from "./edu-data.js";
import { AuthBox } from "./EduPanels.jsx";
import { add, dateKey, md, wd } from "./campus";

function minutesOf(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function defaultGroup(groups, date, today) {
  if (!groups.length) return null;
  if (date === today) {
    const d = new Date();
    const mins = d.getHours() * 60 + d.getMinutes();
    const cur = groups.find((g) => {
      const end = minutesOf(g.endTime);
      return end === null || mins < end;
    });
    // 当天所有大节都已结束时，默认看最后一个大节而不是早上第一节。
    return cur ? cur.start : groups[groups.length - 1].start;
  }
  return groups[0].start;
}

function typeRank(room) {
  const t = room.type || "";
  return !t || t.includes("教室") || t.includes("自习") ? 0 : 1;
}

/** 空教室查询：按教学楼、日期与大节查找空闲教室（教务 kxjas 只读接口，需登录教务）。 */
export function ClassroomsPanel({ ctx }) {
  const today = ctx.today || dateKey(new Date());
  const [date, setDate] = useState(today);
  const [buildings, setBuildings] = useState([]);
  const [building, setBuilding] = useState("");
  const [bLoading, setBLoading] = useState(true);
  const [bError, setBError] = useState("");
  const [bReload, setBReload] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [errorDetail, setErrorDetail] = useState("");
  const [auth, setAuth] = useState(false);
  const [reload, setReload] = useState(0);
  const [period, setPeriod] = useState(null);
  const [floor, setFloor] = useState("all");
  const [regularOnly, setRegularOnly] = useState(true);

  async function loadBuildings() {
    setBLoading(true);
    setBError("");
    try {
      const raw = await eduQuery("classroomBuildings", "", 30000);
      const list = parseClassroomBuildings(raw);
      setBuildings(list);
      setAuth(false);
      setBuilding((prev) => (list.some((b) => b.code === prev) ? prev : list[0]?.code || ""));
    } catch (e) {
      if (e.code === "AUTH") setAuth(true);
      setBError(e.message || "教学楼列表读取失败");
    } finally {
      setBLoading(false);
    }
  }

  useEffect(() => {
    loadBuildings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bReload]);

  useEffect(
    () =>
      onEduLoginClosed((ok) => {
        if (ok) {
          setBReload((n) => n + 1);
          setReload((n) => n + 1);
        }
      }),
    [],
  );

  useEffect(() => {
    if (!building) return;
    let alive = true;
    setLoading(true);
    setError("");
    setErrorDetail("");
    setResult(null);
    setFloor("all");
    eduQuery("classroomRooms", date + "|" + building, 60000)
      .then((raw) => {
        if (!alive) return;
        const data = parseClassroomPayload(raw);
        setResult(data);
        setAuth(false);
        setPeriod(defaultGroup(data.groups, date, dateKey(new Date())));
      })
      .catch((e) => {
        if (!alive) return;
        if (e.code === "AUTH") setAuth(true);
        setError(e.message || "空教室查询失败");
        setErrorDetail(e.detail || "");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [date, building, reload]);

  const group = useMemo(() => {
    if (!result?.groups?.length) return null;
    return result.groups.find((g) => g.start === period) || result.groups[0];
  }, [result, period]);

  const floorOptions = useMemo(() => {
    const set = new Set((result?.rooms || []).map((r) => r.floor));
    return [...set].sort((a, b) => (a === 0 ? 999 : a) - (b === 0 ? 999 : b));
  }, [result]);

  const visible = useMemo(() => {
    if (!result || !group) return [];
    const total = group.end - group.start + 1;
    return result.rooms
      .filter((r) => !regularOnly || !isNonClassroomType(r.type))
      .filter((r) => floor === "all" || r.floor === floor)
      .map((room) => ({ room, free: roomFreeInGroup(room, group), total }))
      .filter((x) => x.free > 0)
      .sort(
        (a, b) =>
          (b.free === b.total ? 1 : 0) - (a.free === a.total ? 1 : 0) ||
          b.free - a.free ||
          typeRank(a.room) - typeRank(b.room) ||
          (a.room.floor === 0 ? 999 : a.room.floor) - (b.room.floor === 0 ? 999 : b.room.floor) ||
          a.room.name.localeCompare(b.room.name, "zh"),
      );
  }, [result, group, regularOnly, floor]);

  const totalRooms = result?.rooms?.length || 0;
  const buildingName = buildings.find((b) => b.code === building)?.name || "";
  const groupTime = group ? `${group.startTime || "—"}–${group.endTime || "—"}` : "";

  return (
    <>
      <div className="card eduHero">
        <span className="tile school">
          <DoorOpen size={21} />
        </span>
        <span className="grow">
          <b>空教室查询</b>
          <small>
            {loading
              ? "正在读取教室占用…"
              : result
                ? `第 ${result.week} 周 ${wd(date)} · ${md(date)}`
                : "按教学楼、日期与大节查找空闲教室"}
          </small>
        </span>
        <button
          className="soft eduRefresh"
          onClick={() => {
            setReload((n) => n + 1);
            if (!buildings.length) setBReload((n) => n + 1);
          }}
          disabled={loading || bLoading}
          aria-label="刷新空教室"
        >
          <RefreshCw size={14} className={loading ? "spin" : ""} />
          刷新
        </button>
      </div>

      {auth && (
        <AuthBox
          ctx={ctx}
          onRetry={() => {
            setBReload((n) => n + 1);
            setReload((n) => n + 1);
          }}
          text="空教室查询使用教务登录态（只读，不保存账号密码）。请先在 App 内登录教务，登录完成后回到这里重新查询。"
        />
      )}
      {bError && !auth && (
        <p className="error" role="alert">
          教学楼列表读取失败：{bError}
        </p>
      )}
      {bLoading && !buildings.length && !auth && (
        <div className="card blank" role="status">
          <RefreshCw size={17} className="spin" />
          正在读取教学楼列表…
        </div>
      )}
      {!bLoading && !buildings.length && !bError && !auth && (
        <div className="card blank">
          <DoorOpen size={20} />
          <span>教务未返回教学楼列表，可点右上角「刷新」重试</span>
        </div>
      )}

      {buildings.length > 0 && (
        <>
          <div className="card roomTools">
            <div className="roomDateRow">
              <button
                className="soft roomArrow"
                onClick={() => setDate((d) => add(d, -1))}
                aria-label="前一天"
              >
                <ChevronLeft size={16} />
              </button>
              <label className="roomDateInput">
                <CalendarDays size={16} />
                <input
                  type="date"
                  value={date}
                  aria-label="查询日期"
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                />
              </label>
              <button
                className="soft roomArrow"
                onClick={() => setDate((d) => add(d, 1))}
                aria-label="后一天"
              >
                <ChevronRight size={16} />
              </button>
              {date !== today && (
                <button className="soft roomToday" onClick={() => setDate(today)}>
                  今天
                </button>
              )}
            </div>
            <div className="chips eduTermChips" role="tablist" aria-label="选择教学楼">
              {buildings.map((b) => (
                <button
                  key={b.code}
                  role="tab"
                  aria-selected={building === b.code}
                  className={building === b.code ? "active" : ""}
                  onClick={() => setBuilding(b.code)}
                >
                  {b.name}
                </button>
              ))}
            </div>
          </div>

          {error && !auth && (
            <p className="error" role="alert">
              {error}
              {errorDetail && <small className="errorDetail">诊断：{errorDetail}</small>}
            </p>
          )}

          {loading && (
            <div className="card blank" role="status">
              <RefreshCw size={17} className="spin" />
              正在查询 {buildingName || "教学楼"} 的教室占用…
            </div>
          )}

          {!loading && result && (
            <>
              <div className="chips eduTermChips eduPeriodChips" role="tablist" aria-label="选择大节">
                {result.groups.map((g) => (
                  <button
                    key={g.start}
                    role="tab"
                    aria-selected={group?.start === g.start}
                    className={group?.start === g.start ? "active" : ""}
                    onClick={() => setPeriod(g.start)}
                  >
                    {g.start}-{g.end} 节
                    <small>
                      {g.startTime}-{g.endTime}
                    </small>
                  </button>
                ))}
              </div>

              <div className="roomSummary">
                <span className="grow">
                  <b>
                    {buildingName} · {group ? `第 ${group.start}-${group.end} 节` : "—"}
                  </b>
                  <small>
                    {groupTime} · 全部 {totalRooms} 间
                    {visible.length ? ` · 当前时段空闲 ${visible.length} 间` : ""}
                  </small>
                </span>
              </div>

              <div className="roomFilters">
                <div className="chips eduTermChips" role="tablist" aria-label="按楼层筛选">
                  <button
                    role="tab"
                    aria-selected={floor === "all"}
                    className={floor === "all" ? "active" : ""}
                    onClick={() => setFloor("all")}
                  >
                    全部楼层
                  </button>
                  {floorOptions.map((f) => (
                    <button
                      key={f}
                      role="tab"
                      aria-selected={floor === f}
                      className={floor === f ? "active" : ""}
                      onClick={() => setFloor(f)}
                    >
                      {f === 0 ? "其他" : f + " 楼"}
                    </button>
                  ))}
                </div>
                <label className="roomToggle">
                  <input
                    type="checkbox"
                    checked={regularOnly}
                    onChange={(e) => setRegularOnly(e.target.checked)}
                  />
                  隐藏办公室 / 休息室
                </label>
              </div>

              {visible.length > 0 ? (
                visible.map(({ room, free, total }) => {
                  const fully = free === total;
                  const busy = [];
                  for (let p = group.start; p <= group.end; p++)
                    if (!roomIsFree(room, p)) busy.push(p);
                  return (
                    <div className="card roomCard" key={room.name}>
                      <span className="grow">
                        <b>{room.name}</b>
                        <small>
                          {[room.type || "教室", room.seats ? "座位 " + room.seats : "", "楼层 " + (room.floor || "—")]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                        {busy.length > 0 && (
                          <small className="roomBusy">第 {busy.join("、")} 节有课占用</small>
                        )}
                      </span>
                      <em className={"roomBadge" + (fully ? " full" : "")}>
                        {fully ? "该时段全空" : `空闲 ${free}/${total} 节`}
                      </em>
                    </div>
                  );
                })
              ) : (
                <div className="card blank">
                  <DoorOpen size={20} />
                  <span>
                    {totalRooms
                      ? "当前筛选下，该时段没有空闲教室，可换一个楼层或大节试试"
                      : "教务未返回该教学楼在此日期的教室数据，可换教学楼或日期重试"}
                  </span>
                </div>
              )}
            </>
          )}
        </>
      )}

      <small className="manageHint">
        空教室来自教务系统只读查询，仅供自习参考；临时调课、考试或借用可能变动，请以教室现场与教务为准。
      </small>
    </>
  );
}

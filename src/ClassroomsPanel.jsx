import React, { useEffect, useMemo, useRef, useState } from "react";
import { DoorOpen, RefreshCw, ChevronLeft, ChevronRight, CalendarDays, Copy, Star } from "lucide-react";
import {
  eduQuery,
  parseClassroomBuildings,
  parseClassroomPayload,
  onEduLoginClosed,
} from "./edu-data.js";
import { AuthBox } from "./EduPanels.jsx";
import { add, dateKey, md, wd } from "./campus";
import { pickDefaultGroup, filterClassrooms, formatClassroomText } from "./classroom-model.js";
import { classroomCache } from "./classroom-cache.js";
import { toggleFavorite, sortFavoritesFirst } from "./favorites.js";

const PREF_BUILDING = "nuist.classroom.building";
const PREF_REGULAR = "nuist.classroom.regularOnly";

function readPref(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writePref(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {}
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
  const [allDay, setAllDay] = useState(false);
  const [cacheHit, setCacheHit] = useState(false);
  const [regularOnly, setRegularOnly] = useState(() => {
    const saved = readPref(PREF_REGULAR);
    return saved === null ? true : saved === "1";
  });
  const skipCacheRef = useRef(false);

  useEffect(() => {
    writePref(PREF_REGULAR, regularOnly ? "1" : "0");
  }, [regularOnly]);

  useEffect(() => {
    if (building) writePref(PREF_BUILDING, building);
  }, [building]);

  async function loadBuildings() {
    setBLoading(true);
    setBError("");
    if (bReload === 0) {
      const cached = classroomCache.get("__buildings");
      if (cached?.length) {
        setBuildings(cached);
        setAuth(false);
        setBLoading(false);
        const saved = readPref(PREF_BUILDING);
        setBuilding((prev) => {
          if (cached.some((b) => b.code === prev)) return prev;
          if (saved && cached.some((b) => b.code === saved)) return saved;
          return cached[0]?.code || "";
        });
        return;
      }
    }
    try {
      const raw = await eduQuery("classroomBuildings", "", 30000);
      const list = parseClassroomBuildings(raw);
      if (list.length) classroomCache.set("__buildings", list);
      setBuildings(list);
      setAuth(false);
      const saved = readPref(PREF_BUILDING);
      setBuilding((prev) => {
        if (list.some((b) => b.code === prev)) return prev;
        if (saved && list.some((b) => b.code === saved)) return saved;
        return list[0]?.code || "";
      });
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
          skipCacheRef.current = true;
          setBReload((n) => n + 1);
          setReload((n) => n + 1);
        }
      }),
    [],
  );

  useEffect(() => {
    if (!building) return;
    let alive = true;
    const key = date + "|" + building;
    const apply = (data, hit) => {
      setResult(data);
      setCacheHit(hit);
      setError("");
      setErrorDetail("");
      setFloor("all");
      setPeriod(pickDefaultGroup(data.groups, date, dateKey(new Date()), new Date(ctx.now || Date.now())));
    };
    if (!skipCacheRef.current) {
      const cached = classroomCache.get(key);
      if (cached) {
        setLoading(false);
        setAuth(false);
        apply(cached.value, true);
        return () => {
          alive = false;
        };
      }
    }
    skipCacheRef.current = false;
    setLoading(true);
    setError("");
    setErrorDetail("");
    setResult(null);
    setCacheHit(false);
    setFloor("all");
    eduQuery("classroomRooms", key, 60000)
      .then((raw) => {
        if (!alive) return;
        const data = parseClassroomPayload(raw);
        const at = Date.now();
        classroomCache.set(key, { data, at });
        setAuth(false);
        apply(data, false);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, building, reload]);

  const group = useMemo(() => {
    if (!result?.groups?.length) return null;
    return result.groups.find((g) => g.start === period) || result.groups[0];
  }, [result, period]);

  const quickStart = useMemo(
    () =>
      result
        ? pickDefaultGroup(result.groups, date, dateKey(new Date()), new Date(ctx.now || Date.now()))
        : null,
    [result, date, ctx.now],
  );

  const floorOptions = useMemo(() => {
    const set = new Set((result?.rooms || []).map((r) => r.floor));
    return [...set].sort((a, b) => (a === 0 ? 999 : a) - (b === 0 ? 999 : b));
  }, [result]);

  const favBuildings = useMemo(
    () => (Array.isArray(ctx.data.favoriteBuildings) ? ctx.data.favoriteBuildings : []),
    [ctx.data.favoriteBuildings],
  );
  const sortedBuildings = useMemo(
    () => sortFavoritesFirst(buildings, favBuildings, (b) => b.code),
    [buildings, favBuildings],
  );
  function toggleBuildingFav(code) {
    ctx.update({ favoriteBuildings: toggleFavorite(favBuildings, code) });
    ctx.tip(favBuildings.includes(code) ? "已取消收藏教学楼" : "已收藏，下次排在前面");
  }

  const visible = useMemo(
    () =>
      filterClassrooms(result?.rooms || [], {
        group,
        floor,
        regularOnly,
        allDay,
      }),
    [result, group, floor, regularOnly, allDay],
  );

  const totalRooms = result?.rooms?.length || 0;
  const buildingName = buildings.find((b) => b.code === building)?.name || "";
  const groupTime = group ? `${group.startTime || "—"}–${group.endTime || "—"}` : "";

  function refreshRooms() {
    skipCacheRef.current = true;
    setReload((n) => n + 1);
    if (!buildings.length) setBReload((n) => n + 1);
  }

  function copyList() {
    if (!visible.length || !group) {
      ctx.tip("当前没有可复制的空教室");
      return;
    }
    const text = formatClassroomText({
      buildingName,
      dateLabel: md(date) + " " + wd(date),
      groupLabel: `第 ${group.start}-${group.end} 节 ${group.startTime || ""}-${group.endTime || ""}`,
      items: visible,
    });
    try {
      ctx.copy(text);
    } catch {
      ctx.tip("复制失败");
    }
  }

  function emptyHint() {
    if (!totalRooms) return "教务未返回该教学楼在此日期的教室数据，可换教学楼或日期重试";
    if (allDay) return "当天没有全天空闲的教室，可关闭「仅看全天全空」或换一栋教学楼";
    if (floor !== "all")
      return `${floor === 0 ? "其他楼层" : floor + " 楼"}该时段没有空闲教室，可切换楼层或换一个大节`;
    if (regularOnly) return "当前时段没有符合条件的空闲教室，可关闭「隐藏办公室 / 休息室」或换一个大节";
    return "当前筛选下，该时段没有空闲教室，可换一个楼层、大节或教学楼试试";
  }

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
                ? `第 ${result.week} 周 ${wd(date)} · ${md(date)}${cacheHit ? " · 10 分钟内缓存" : ""}`
                : "按教学楼、日期与大节查找空闲教室"}
          </small>
        </span>
        <button
          className="soft eduRefresh"
          onClick={refreshRooms}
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
            skipCacheRef.current = true;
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
            <div className="chips eduTermChips buildingChips" role="tablist" aria-label="选择教学楼">
              {sortedBuildings.map((b) => {
                const fav = favBuildings.includes(b.code);
                return (
                  <span
                    key={b.code}
                    className={"buildingChip" + (building === b.code ? " active" : "")}
                  >
                    <button
                      role="tab"
                      aria-selected={building === b.code}
                      className="buildingName"
                      onClick={() => setBuilding(b.code)}
                    >
                      {b.name}
                    </button>
                    <button
                      className={"buildingStar" + (fav ? " fav" : "")}
                      aria-label={(fav ? "取消收藏教学楼 " : "收藏教学楼 ") + b.name}
                      aria-pressed={fav}
                      onClick={() => toggleBuildingFav(b.code)}
                    >
                      <Star size={12} fill={fav ? "currentColor" : "none"} />
                    </button>
                  </span>
                );
              })}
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
              <div
                className="chips eduTermChips eduPeriodChips"
                role="tablist"
                aria-label="选择大节"
              >
                {date === today && quickStart !== null && (
                  <button
                    role="tab"
                    aria-selected={group?.start === quickStart}
                    className={group?.start === quickStart ? "active" : ""}
                    onClick={() => setPeriod(quickStart)}
                  >
                    现在/下一节
                    <small>自动定位</small>
                  </button>
                )}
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
                    {buildingName} · 第 {group ? `${group.start}-${group.end}` : "—"} 节
                    {allDay ? " · 全天全空" : ""}
                  </b>
                  <small>
                    {groupTime} · 全部 {totalRooms} 间
                    {visible.length ? ` · 符合 ${visible.length} 间` : ""}
                  </small>
                </span>
                <button
                  className="soft roomCopyBtn"
                  onClick={copyList}
                  disabled={!visible.length}
                  aria-label="复制空教室清单"
                >
                  <Copy size={14} />
                  复制
                </button>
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
                <div className="roomToggleRow">
                  <label className="roomToggle">
                    <input
                      type="checkbox"
                      checked={regularOnly}
                      onChange={(e) => setRegularOnly(e.target.checked)}
                    />
                    隐藏办公室 / 休息室
                  </label>
                  <label className="roomToggle">
                    <input
                      type="checkbox"
                      checked={allDay}
                      onChange={(e) => setAllDay(e.target.checked)}
                    />
                    仅看全天全空
                  </label>
                </div>
              </div>

              {visible.length > 0 ? (
                visible.map(({ room, free, total, allDayFree }) => {
                  const fully = free === total;
                  const busy = [];
                  for (let p = group.start; p <= group.end; p++) {
                    if (room.occupancy[p - 1]?.length) busy.push(p);
                  }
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
                        {allDay && allDayFree ? "全天全空" : fully ? "该时段全空" : `空闲 ${free}/${total} 节`}
                      </em>
                    </div>
                  );
                })
              ) : (
                <div className="card blank">
                  <DoorOpen size={20} />
                  <span>{emptyHint()}</span>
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

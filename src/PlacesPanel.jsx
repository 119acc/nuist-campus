import React, { useMemo } from "react";
import { MapPin, ExternalLink, DoorOpen, Star } from "lucide-react";
import { CAMPUS_PLACES } from "./campus-info.js";
import { toggleFavorite, sortFavoritesFirst } from "./favorites.js";

/** 校园常用地点快捷卡：静态官网信息 + 官方校园地图 / 官网入口（不抓取地图瓦片）。 */
export function PlacesPanel({ ctx }) {
  const favPlaces = useMemo(
    () => (Array.isArray(ctx.data.favoritePlaces) ? ctx.data.favoritePlaces : []),
    [ctx.data.favoritePlaces],
  );
  const places = useMemo(
    () => sortFavoritesFirst(CAMPUS_PLACES, favPlaces, (p) => p.id),
    [favPlaces],
  );
  function togglePlace(id, name) {
    ctx.update({ favoritePlaces: toggleFavorite(favPlaces, id) });
    ctx.tip(favPlaces.includes(id) ? "已取消收藏 " + name : "已收藏 " + name + "，已排在前面");
  }

  return (
    <>
      <div className="card eduHero">
        <span className="tile school">
          <MapPin size={21} />
        </span>
        <span className="grow">
          <b>校园常用地点</b>
          <small>点星标收藏置顶；地址与官方地图入口</small>
        </span>
      </div>

      {places.map((p) => {
        const fav = favPlaces.includes(p.id);
        return (
          <div className="card placeCard" key={p.id}>
            <div className="placeHead">
              <span className="placePin">
                <MapPin size={17} />
              </span>
              <span className="grow">
                <b>{p.name}</b>
                <small>{p.tag}</small>
              </span>
              <button
                className={"placeFav" + (fav ? " fav" : "")}
                aria-label={(fav ? "取消收藏地点 " : "收藏地点 ") + p.name}
                aria-pressed={fav}
                onClick={() => togglePlace(p.id, p.name)}
              >
                <Star size={17} fill={fav ? "currentColor" : "none"} />
              </button>
            </div>
            <p className="placeWhere">{p.place}</p>
            <p className="placeDetail">{p.detail}</p>
            <div className="row placeActions">
              {p.links.map((l) => (
                <button
                  key={l.url}
                  className="soft grow"
                  onClick={() => ctx.openWeb(l.url, p.name)}
                >
                  <ExternalLink size={14} />
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        );
      })}

      <div className="card placeMore">
        <span className="tile school">
          <DoorOpen size={19} />
        </span>
        <span className="grow">
          <b>找自习空教室？</b>
          <small>进入「空教室查询」，按教学楼和时段查看空闲教室（需登录教务）。</small>
        </span>
        <button className="soft placeMoreBtn" onClick={() => ctx.open("empty")}>
          去查询
        </button>
      </div>

      <small className="manageHint">
        地点信息整理自学校官网公开内容，具体开放时间与位置可能调整；地图入口直接打开学校官方校园地图，本应用不采集定位。收藏只保存在本机并随 JSON 备份导出。
      </small>
    </>
  );
}

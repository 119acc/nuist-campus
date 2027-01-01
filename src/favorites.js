// 本地收藏工具：空教室教学楼与校园常用地点（纯函数，便于单测）。

export function toggleFavorite(list, value, max = 20) {
  const cur = Array.isArray(list)
    ? [...new Set(list.filter((x) => typeof x === "string" && x))]
    : [];
  if (!value || typeof value !== "string") return cur;
  if (cur.includes(value)) return cur.filter((x) => x !== value);
  return [...cur, value].slice(-Math.max(1, max));
}

/** 收藏项置顶，其余保持原顺序（稳定排序）。 */
export function sortFavoritesFirst(items, favorites, keyOf = (x) => x) {
  const fav = new Set(Array.isArray(favorites) ? favorites : []);
  return [...(Array.isArray(items) ? items : [])].sort(
    (a, b) => Number(fav.has(keyOf(b))) - Number(fav.has(keyOf(a))),
  );
}

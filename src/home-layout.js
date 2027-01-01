// 首页布局偏好（纯函数）：控制首页各模块是否展示、顺序与「更多」区默认展开状态。
export const HOME_LAYOUT_OPTIONS = [
  { key: "courses", label: "今日课程", desc: "首页展示当天课程清单与进度" },
  { key: "tasks", label: "待办提醒", desc: "展示最近 2 条待办与通知提醒" },
  { key: "parcels", label: "快递取件", desc: "有待取或运输中包裹时展示快递卡" },
  { key: "week", label: "本周节奏", desc: "一周课量分布与休课提示（位于更多区）" },
  { key: "calendar", label: "校历解读与节点", desc: "教学周进度、休课与假期 / 开学 / 考试周节点" },
  { key: "countdown", label: "重要倒计时", desc: "最近考试、通知截止与考试任务倒计时" },
];

export const HOME_LAYOUT_CORE = ["courses", "tasks", "parcels"];
export const HOME_LAYOUT_MORE = ["week", "calendar", "countdown"];

export const DEFAULT_HOME_LAYOUT = Object.freeze({
  courses: true,
  tasks: true,
  parcels: true,
  week: true,
  calendar: true,
  countdown: true,
  moreOpen: false,
  order: ["courses", "tasks", "parcels"],
  moreOrder: ["week", "calendar", "countdown"],
});

function normalizeOrder(raw, defaults) {
  const src = Array.isArray(raw) ? raw : [];
  const out = [];
  for (const k of src) {
    if (defaults.includes(k) && !out.includes(k)) out.push(k);
  }
  for (const k of defaults) {
    if (!out.includes(k)) out.push(k);
  }
  return out;
}

export function normalizeHomeLayout(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = { ...DEFAULT_HOME_LAYOUT };
  for (const o of HOME_LAYOUT_OPTIONS) {
    if (typeof src[o.key] === "boolean") out[o.key] = src[o.key];
  }
  if (typeof src.moreOpen === "boolean") out.moreOpen = src.moreOpen;
  out.order = normalizeOrder(src.order, HOME_LAYOUT_CORE);
  out.moreOrder = normalizeOrder(src.moreOrder, HOME_LAYOUT_MORE);
  return out;
}

export function hasMoreModules(layout) {
  const l = normalizeHomeLayout(layout);
  return !!(l.week || l.calendar || l.countdown);
}

/** 在当前分组内上移 / 下移一个模块，返回新的布局对象。 */
export function moveHomeLayoutItem(layout, key, dir) {
  const l = normalizeHomeLayout(layout);
  const listKey = HOME_LAYOUT_CORE.includes(key)
    ? "order"
    : HOME_LAYOUT_MORE.includes(key)
      ? "moreOrder"
      : "";
  if (!listKey) return l;
  const list = l[listKey].slice();
  const idx = list.indexOf(key);
  const swap = idx + dir;
  if (idx < 0 || swap < 0 || swap >= list.length) return l;
  [list[idx], list[swap]] = [list[swap], list[idx]];
  return { ...l, [listKey]: list };
}

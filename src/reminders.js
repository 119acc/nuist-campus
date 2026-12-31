export function reminders(data, all) {
  return [
    ...data.tasks
      .filter((t) => !t.done)
      .map((t) => ({ at: t.at, label: t.kind + "提醒", id: t.id })),
    ...(data.noticeReminders || []).map((r) => ({
      at: r.at,
      label: "通知提醒",
      id: r.id,
    })),
    ...data.parcels
      .filter((p) => p.status === "待取件" && p.remind)
      .map((p) => ({ at: p.remind, label: "取件提醒", id: p.id })),
    ...(data.lead
      ? all.map((c) => ({
          at: c.at - data.lead * 60000,
          label: "上课提醒",
          id: c.id + c.on,
        }))
      : []),
  ].sort((a, b) => a.at - b.at);
}
const CLASS_HORIZON = 35 * 86400000;
const MAX_ALARMS = 160;

/** 原生闹钟排程：自定义/取件提醒全部保留；上课提醒滚动排未来 35 天。 */
export function alarmWindow(list, now = Date.now()) {
  const horizon = now + CLASS_HORIZON;
  const fixed = list.filter((t) => t.at > now && t.label !== "上课提醒");
  const classes = list.filter(
    (t) => t.at > now && t.label === "上课提醒" && t.at <= horizon,
  );
  return [...fixed, ...classes].sort((a, b) => a.at - b.at).slice(0, MAX_ALARMS);
}

export function syncNative(list, now = Date.now()) {
  window.Connect?.schedule(JSON.stringify(alarmWindow(list, now)));
}
export async function permission() {
  if (window.Connect) {
    window.Connect.notifyAccess();
    return;
  }
  if (!("Notification" in window)) throw Error("当前环境仅支持应用内提醒");
  let access = await Notification.requestPermission();
  if (access !== "granted") throw Error("请在系统设置中允许通知");
}
export async function alertNow(title) {
  if (!window.Connect && window.Notification?.permission === "granted") {
    let reg = await navigator.serviceWorker?.getRegistration();
    if (reg)
      await reg.showNotification("信大校园 · " + title, {
        body: "打开信大校园查看详情",
      });
    else new Notification("信大校园 · " + title);
  }
}

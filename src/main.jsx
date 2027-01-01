import React, { useState, useEffect, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import { House, CalendarDays, Compass, UserRound, X, ArrowLeft, Info } from "lucide-react";
import { toggleSavedNotice, isNoticeSaved, markNoticeRead } from "./notices-local.js";
import { mergeParcels } from "./free";
import { activeTerm, calendarStale, skipRestDays } from "./api-model";
import { load, save } from "./store";
import { id, schedule, termFor, dateKey, md, wd, add } from "./campus";
import { buildWidgetTimeline } from "./widget-timeline.js";
import { buildExamWidgetPayload } from "./exam-widget.js";
import { buildWeekWidgetPayload } from "./week-widget.js";
import { maybeAutoBackup } from "./local-backups.js";
import { APP_VERSION } from "./version";
import {
  checkLatestRelease,
  readUpdateAttempt,
  markUpdateAttempt,
  shouldAutoCheck,
  writeUpdateCache,
} from "./update-check.js";
import { reminders, alarmWindow, hasDue, overdueAlarms, permission, alertNow } from "./reminders";
import {
  snoozeTaskList,
  snoozeNoticeReminderList,
  snoozeParcelReminderList,
  snoozeLabel,
} from "./reminder-actions.js";
import { advanceRecurringTask, normalizeRepeat } from "./recurrence.js";
import { when } from "./format.js";
import { lifeApps, launchLifeApp, installedLifePackages } from "./adapters";
import { fetchNotices } from "./official";
import { fetchSchoolCalendar } from "./calendar-sync";
import { Home, Profile } from "./pages";
import { Schedule } from "./SchedulePage.jsx";
import Campus from "./CampusPage.jsx";
import { Panel } from "./panels.jsx";
import "./style.css";

const titles = {
  import: "导入课表",
  term: "校历与教学周",
  course: "添加课程",
  taskEdit: "编辑提醒",
  event: "课程详情",
  move: "单次调课",
  manage: "课程管理",
  courseGroup: "整门课管理",
  groupEdit: "整门课设置",
  backup: "备份与导出",
  settings: "设置",
  security: "隐私与安全",
  dataUpdate: "数据与更新",
  homeLayout: "首页布局",
  termReport: "学期报告",
  library: "图书馆助手",
  guide: "学业办事指南",
  guideItem: "办事指南详情",
  lifeApp: "校园生活服务",
  transport: "校园交通",
  health: "校医院与心理支持",
  noticeRemind: "通知提醒",
  noticeDetail: "通知详情",
  weekPick: "选择周次",
  parcel: "添加快递",
  parcels: "快递",
  package: "包裹详情",
  binding: "取件通知设置",
  history: "最近访问",
  alerts: "提醒中心",
  task: "新建提醒",
  privacy: "隐私与数据",
  about: "数据来源与关于",
  confirm: "确认操作",
  scores: "成绩查询",
  exams: "考试安排",
  empty: "空教室查询",
  places: "校园常用地点",
  privacyData: "隐私与数据",
  search: "全局搜索",
  onboard: "欢迎使用",
};

function App({ seed }) {
  useEffect(() => {
    window.startupReady();
  }, []);
  let [data, set] = useState(seed),
    [now, tick] = useState(Date.now),
    [page, tab] = useState(0),
    [pageDir, setPageDir] = useState(1),
    [stack, push] = useState([]),
    [selected, select] = useState(dateKey(new Date())),
    [themeMode, setThemeMode] = useState("light"),
    [toast, tell] = useState(""),
    [keyboard, setKeyboard] = useState(false),
    [failed, fail] = useState(false);
  const [installedPkgs, setInstalledPkgs] = useState(() => installedLifePackages());
  useEffect(() => {
    if (page === 3) setInstalledPkgs(installedLifePackages());
  }, [page]);
  let timer = useRef(),
    last = useRef(Date.now()),
    lastAlarms = useRef(""),
    lastWidget = useRef(""),
    lastExamWidget = useRef(""),
    lastWeekWidget = useRef(""),
    lastAutoBackup = useRef(0),
    lastShortcut = useRef(""),
    calendarFetch = useRef(null),
    lastBarsMode = useRef(""),
    dataRef = useRef(data),
    sheet = useRef();
  dataRef.current = data;
  useEffect(() => {
    // 一次性剔除旧版本遗留的无用字段（如已淘汰的承运商编码目录），避免继续写入本地加密库。
    set((d) => {
      if (!d.directory && d.adaptive === undefined) return d;
      const { directory, adaptive, ...rest } = d;
      return rest;
    });
    function onFocusIn(e) {
      if (e.target?.matches?.("input, textarea, select")) setKeyboard(true);
    }
    function onFocusOut() {
      setTimeout(() => {
        if (!document.activeElement?.matches?.("input, textarea, select")) setKeyboard(false);
      }, 80);
    }
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);
  function ensureCalendar(force = false) {
    const cal = data.calendar;
    if (!force && !calendarStale(cal, dateKey(new Date()))) return Promise.resolve(cal);
    if (calendarFetch.current) return calendarFetch.current;
    calendarFetch.current = fetchSchoolCalendar()
      .then((c) => {
        if (!c?.terms?.length || !c?.counts?.length)
          throw Error("未能获取有效校历");
        const next = { ...c, synced: c.synced || Date.now() };
        set((d) => ({ ...d, calendar: next }));
        return next;
      })
      .finally(() => {
        calendarFetch.current = null;
      });
    return calendarFetch.current;
  }
  useEffect(() => {
    const saved = data.noticeCache?.student;
    if (saved && Date.now() - saved.at < 30 * 60 * 1000) return;
    let stop = false;
    fetchNotices("student")
      .then((items) => {
        if (stop) return;
        set((d) => ({
          ...d,
          noticeCache: {
            ...(d.noticeCache || {}),
            student: { at: Date.now(), items },
          },
        }));
      })
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, []);
  // 校历只自动读取：没有数据、旧数据缺少节假日信息、超过 7 天或跨学年时后台更新一次。
  useEffect(() => {
    if (!calendarStale(data.calendar, dateKey(new Date()))) return;
    const timer = setTimeout(() => {
      ensureCalendar().catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, []);
  let today = dateKey(new Date(now)),
    term = activeTerm(today, data.calendar)?.start || data.calendar?.terms?.[0] || termFor(today);
  let all = useMemo(() => {
    try {
      return schedule(data.courses);
    } catch (e) {
      console.warn("课表数据异常，已跳过无法解析的课程", e);
      return [];
    }
  }, [data.courses]);
  let classes = useMemo(
    () => skipRestDays(all, data.calendar),
    [all, data.calendar],
  );
  let alarms = useMemo(() => reminders(data, classes), [data, classes, today]);
  let due = hasDue(alarms, now, data.ackAlarmsAt);
  let top = stack[stack.length - 1];
  function tip(s) {
    tell(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => tell(""), 3000);
  }
  const importing = useRef(false);
  useEffect(() => {
    const bridge = window.Connect;
    if (!bridge?.parcelEvents) return;
    function receive() {
      if (document.hidden) return;
      if (bridge.goParcels()) {
        push([{ kind: "parcels" }]);
      }
      if (importing.current) return;
      let incoming = JSON.parse(bridge.parcelEvents());
      if (!incoming.length) return;
      importing.current = true;
      set((d) => ({
        ...d,
        parcels: mergeParcels(d.parcels, incoming),
        pendingAck: incoming.map((t) => t.event),
      }));
    }
    receive();
    const handle = setInterval(receive, 2600);
    document.addEventListener("visibilitychange", receive);
    return () => {
      clearInterval(handle);
      document.removeEventListener("visibilitychange", receive);
    };
  }, []);
  function update(delta) {
    set((d) => ({ ...d, ...delta }));
  }
  function open(kind, x) {
    push((s) => [...s, { kind, x }]);
  }
  function back() {
    push((s) => s.slice(0, -1));
  }
  function finish(delta, message) {
    update(delta);
    push([]);
    if (message) tip(message);
  }
  function go(i, date) {
    if (i !== page) setPageDir(i > page ? 1 : -1);
    if (i === 1) select(date || today);
    tab(i);
    window.scrollTo(0, 0);
  }
  function log(h) {
    set((d) => {
      const same = (x) =>
        h.url && x.url
          ? x.url === h.url
          : x.kind === h.kind && x.title === h.title;
      return {
        ...d,
        history: [h, ...d.history.filter((x) => !same(x))].slice(0, 80),
        uses: h.kind
          ? { ...d.uses, [h.kind]: (d.uses[h.kind] || 0) + 1 }
          : d.uses,
      };
    });
  }
  function openOfficial(url, title, kind = "link") {
    if (typeof url !== "string" || !url) return;
    log({
      kind,
      id: id(),
      title: title || "校园服务",
      url,
      at: Date.now(),
    });
    if (url.startsWith("http://") || url.startsWith("https://")) {
      if (window.Connect?.openSite && window.Connect.openSite(url, title || ""))
        return;
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    if (/^(tel|mailto|sms):/i.test(url)) {
      window.location.href = url;
      return;
    }
    tip("不支持的链接格式");
  }
  function downloadPdf(url, name) {
    if (!url) return;
    try {
      if (window.Connect?.downloadFile?.(url, name || "")) return;
    } catch {}
    openOfficial(url, name || "官方资料", "pdf");
  }
  function openCampus(item) {
    if (!item) return;
    if (item.id === "bulletin") {
      go(2);
      return;
    }
    if (item.id === "library") {
      open("library");
      return;
    }
    if (item.id === "calendar") {
      open("term");
      return;
    }
    openOfficial(item.url, item.label, item.id);
  }
  function openLife(key) {
    const app = lifeApps[key];
    if (!app) return;
    const installed = installedLifePackages();
    setInstalledPkgs(installed);
    if (app.pkg && installed.has(app.pkg) && launchLifeApp(key)) {
      log({
        kind: key,
        id: id(),
        title: app.label + " · " + app.name,
        at: Date.now(),
      });
      if (key === "bike" && window.Connect)
        tip("已打开微信，请在微信内搜索「7MA出行」小程序");
      return;
    }
    open("lifeApp", key);
  }
  function cacheNotices(category, payload) {
    set((d) => ({
      ...d,
      noticeCache: { ...(d.noticeCache || {}), [category]: payload },
    }));
  }
  function sign(p) {
    update({
      parcels: data.parcels.map((x) =>
        x.id === p.id
          ? {
              ...p,
              status: "已签收",
              remind: 0,
              log: [{ at: Date.now(), status: "已签收" }, ...(p.log || [])],
            }
          : x,
      ),
    });
    tip("已签收，可在包裹详情中修改");
  }
  async function copy(value) {
    try {
      if (window.Connect?.copyText?.(String(value ?? ""))) {
        tip("已复制");
        return;
      }
    } catch {}
    try {
      await navigator.clipboard.writeText(value);
      tip("已复制");
    } catch {
      tip("请长按内容复制");
    }
  }
  function markRead(item) {
    const key = item?.id || item?.url;
    if (!key) return;
    set((d) =>
      (d.readNotices || []).includes(key)
        ? d
        : { ...d, readNotices: markNoticeRead(d.readNotices, key) },
    );
  }
  function markAllRead(ids) {
    set((d) => {
      const set = new Set(d.readNotices || []);
      for (const key of ids || []) if (key) set.add(key);
      return { ...d, readNotices: [...set].slice(0, 1000) };
    });
    tip("当前列表已全部标为已读");
  }
  function toggleSaveNotice(item) {
    const was = isNoticeSaved(dataRef.current.savedNotices, item);
    set((d) => ({
      ...d,
      savedNotices: toggleSavedNotice(d.savedNotices, item),
    }));
    tip(was ? "已取消收藏" : "已收藏到「我的收藏」");
  }
  function openNotice(item) {
    if (!item?.url) return;
    markRead(item);
    log({
      kind: "notice",
      id: item.id || item.url,
      title: item.title,
      url: item.url,
      at: Date.now(),
    });
    open("noticeDetail", item);
  }
  async function shareNotice(item) {
    const text = `${item.title || "校园通知"}\n${item.url || ""}`.trim();
    try {
      if (window.Connect?.shareText) {
        window.Connect.shareText(item.title || "校园通知", text);
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: item.title || "校园通知", text });
        return;
      }
    } catch {
      // 用户取消系统分享时无需报错。
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      tip("已复制通知标题与链接，可直接粘贴分享");
    } catch {
      tip("请复制上方原文链接进行分享");
    }
  }
  function completeTask(taskId) {
    const target = (dataRef.current.tasks || []).find((t) => t.id === taskId);
    if (target && normalizeRepeat(target.repeat)) {
      const next = advanceRecurringTask(target, Date.now());
      set((d) => ({
        ...d,
        tasks: (d.tasks || []).map((t) => (t.id === taskId ? next : t)),
      }));
      tip(next.done ? "已完成本次，重复提醒已结束" : "已完成本次，下次 " + when(next.at));
      return;
    }
    set((d) => ({
      ...d,
      tasks: (d.tasks || []).map((t) => (t.id === taskId ? { ...t, done: true } : t)),
    }));
    tip("已完成这条提醒");
  }
  function deleteTask(taskId) {
    set((d) => ({ ...d, tasks: (d.tasks || []).filter((t) => t.id !== taskId) }));
    tip("已删除提醒");
  }
  function clearDoneTasks() {
    set((d) => ({ ...d, tasks: (d.tasks || []).filter((t) => !t.done) }));
    tip("已清理已完成记录");
  }
  function removeNoticeReminder(reminderId) {
    set((d) => ({
      ...d,
      noticeReminders: (d.noticeReminders || []).filter((r) => r.id !== reminderId),
    }));
    tip("已移除通知提醒");
  }
  function cancelParcelReminder(parcelId) {
    set((d) => ({
      ...d,
      parcels: (d.parcels || []).map((p) => (p.id === parcelId ? { ...p, remind: 0 } : p)),
    }));
    tip("已取消该包裹的提醒");
  }
  function snoozeTask(taskId, minutes) {
    const nowMs = Date.now();
    set((d) => ({ ...d, tasks: snoozeTaskList(d.tasks, taskId, nowMs, minutes) }));
    tip("已稍后提醒 · " + snoozeLabel(minutes) + "后");
  }
  function snoozeNoticeReminder(reminderId, minutes) {
    const nowMs = Date.now();
    set((d) => ({
      ...d,
      noticeReminders: snoozeNoticeReminderList(d.noticeReminders, reminderId, nowMs, minutes),
    }));
    tip("已稍后提醒 · " + snoozeLabel(minutes) + "后");
  }
  function snoozeParcelReminder(parcelId, minutes) {
    const nowMs = Date.now();
    set((d) => ({
      ...d,
      parcels: snoozeParcelReminderList(d.parcels, parcelId, nowMs, minutes),
    }));
    tip("已稍后提醒 · " + snoozeLabel(minutes) + "后");
  }
  function addQuickTask(title, kind, offsetMs) {
    permission().catch(() => {});
    set((d) => ({
      ...d,
      tasks: [{ id: id(), kind, title, at: Date.now() + offsetMs }, ...(d.tasks || [])],
    }));
    tip(`已添加「${title}」`);
  }
  function handleRoute(route) {
    if (!route) return;
    if (route.startsWith("tab:")) {
      const idx = { home: 0, schedule: 1, campus: 2, profile: 3 }[route.slice(4)];
      if (idx !== undefined) {
        if (idx !== page) setPageDir(idx > page ? 1 : -1);
        if (idx === 1) select(dateKey(new Date()));
        tab(idx);
        window.scrollTo(0, 0);
      }
      return;
    }
    if (route.startsWith("schedule:")) {
      const date = route.slice(9);
      if (page !== 1) setPageDir(1 >= page ? 1 : -1);
      select(/^\d{4}-\d{2}-\d{2}$/.test(date) ? date : dateKey(new Date()));
      tab(1);
      window.scrollTo(0, 0);
      return;
    }
    if (route.startsWith("panel:")) {
      const kind = route.slice(6);
      if (
        [
          "parcels",
          "alerts",
          "empty",
          "scores",
          "exams",
          "places",
          "backup",
          "settings",
          "security",
          "dataUpdate",
          "search",
          "term",
          "termReport",
          "homeLayout",
        ].includes(kind)
      ) {
        push([{ kind }]);
        return;
      }
    }
    if (route === "link:map") {
      openOfficial("https://map.nuist.edu.cn/", "校园地图", "map");
      return;
    }
    if (route.startsWith("parcel:")) {
      const pid = decodeURIComponent(route.slice(7));
      const parcel = (dataRef.current.parcels || []).find((p) => String(p.id) === pid);
      push(parcel ? [{ kind: "package", x: parcel }] : [{ kind: "parcels" }]);
      return;
    }
    if (route.startsWith("notice:")) {
      const url = decodeURIComponent(route.slice(7));
      const d = dataRef.current;
      const rem = (d.noticeReminders || []).find((r) => r.url === url);
      const cached = Object.values(d.noticeCache || {})
        .flatMap((c) => (Array.isArray(c?.items) ? c.items : []))
        .find((i) => i.url === url);
      const item =
        cached || {
          id: url,
          title: rem?.title || "校园通知",
          url,
          date: rem?.sourceDate || "",
        };
      markRead(item);
      push([{ kind: "noticeDetail", x: item }]);
    }
  }
  useEffect(() => {
    function pollRoute() {
      try {
        const route = window.Connect?.consumeRoute?.();
        if (route) handleRoute(route);
      } catch {}
    }
    pollRoute();
    const timer = setInterval(pollRoute, 1200);
    document.addEventListener("visibilitychange", pollRoute);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", pollRoute);
    };
  }, []);
  let ctx = {
    data,
    now,
    today,
    term,
    selected,
    select,
    all,
    classes,
    ensureCalendar,
    themeMode,
    open,
    go,
    update,
    tip,
    finish,
    back,
    copy,
    log,
    sign,
    openOfficial,
    openWeb: openOfficial,
    downloadPdf,
    openCampus,
    installedPkgs,
    openLife,
    cacheNotices,
    dismiss: () => push([]),
    markRead,
    markAllRead,
    toggleSaveNotice,
    openNotice,
    shareNotice,
    completeTask,
    deleteTask,
    clearDoneTasks,
    removeNoticeReminder,
    cancelParcelReminder,
    snoozeTask,
    snoozeNoticeReminder,
    snoozeParcelReminder,
    addQuickTask,
    due,
    alarms,
    confirm: (message, action) => open("confirm", { message, action }),
    replace: (kind, x) => push([{ kind, x }]),
    closePanels: () => push([]),
  };
  useEffect(() => {
    let i = setInterval(() => tick(Date.now()), 4000);
    return () => clearInterval(i);
  }, []);
  useEffect(() => {
    const { pendingAck, directory, adaptive, ...snapshot } = data;
    save(snapshot)
      .then(() => {
        fail(false);
        if (pendingAck) {
          window.Connect?.parcelAck(JSON.stringify(pendingAck));
          importing.current = false;
          set((d) =>
            d.pendingAck === pendingAck ? { ...d, pendingAck: undefined } : d,
          );
        }
      })
      .catch(() => {
        fail(true);
        importing.current = false;
      });
  }, [data]);
  // 原生闹钟排程：只有排程内容真正变化时才同步，避免切主题/切视图每次重排 160 条闹钟。
  useEffect(() => {
    function pushAlarms() {
      const payload = JSON.stringify(alarmWindow(alarms, Date.now()));
      if (payload === lastAlarms.current) return;
      lastAlarms.current = payload;
      try {
        window.Connect?.schedule(payload);
      } catch {}
    }
    pushAlarms();
    const handle = setInterval(pushAlarms, 10 * 60 * 1000);
    const onVisible = () => {
      if (!document.hidden) pushAlarms();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(handle);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [alarms]);
  // 打开提醒中心即确认"已到期"提醒，停止首页铃铛抖动。
  useEffect(() => {
    if (top?.kind !== "alerts") return;
    set((d) => {
      const latest = overdueAlarms(alarms, Date.now()).reduce(
        (m, t) => Math.max(m, t.at),
        0,
      );
      if (!latest || (Number(d.ackAlarmsAt) || 0) >= latest) return d;
      return { ...d, ackAlarmsAt: latest };
    });
  }, [top?.kind, now]);
  // 桌面小组件：推送未来 7 天的状态时间线，原生按当前时间选取并在切换点自动刷新。
  useEffect(() => {
    const bridge = window.Connect;
    if (!bridge?.updateWidget) return;
    const timeline = buildWidgetTimeline({
      courses: data.courses,
      classes,
      now: Date.now(),
    });
    const payload = JSON.stringify({ timeline });
    if (payload === lastWidget.current) return;
    lastWidget.current = payload;
    try {
      bridge.updateWidget(payload);
    } catch {}
  }, [classes, data.courses, today]);
  // 考试倒计时小组件：推送未来考试摘要，原生按当前日期计算倒计时并在跨天时刷新。
  useEffect(() => {
    const bridge = window.Connect;
    if (!bridge?.updateExamWidget) return;
    const payload = buildExamWidgetPayload(data.eduExams, Date.now());
    if (payload === lastExamWidget.current) return;
    lastExamWidget.current = payload;
    try {
      bridge.updateExamWidget(payload);
    } catch {}
  }, [data.eduExams, today]);
  // 本周课表小组件：推送整周 7 天概览与每天课程，原生按日期选取当天并高亮。
  useEffect(() => {
    const bridge = window.Connect;
    if (!bridge?.updateWeekWidget) return;
    const payload = buildWeekWidgetPayload({
      courses: data.courses,
      classes,
      calendar: data.calendar,
      term,
      now: Date.now(),
    });
    if (payload === lastWeekWidget.current) return;
    lastWeekWidget.current = payload;
    try {
      bridge.updateWeekWidget(payload);
    } catch {}
  }, [classes, data.courses, data.calendar, today, term]);
  // 本地自动滚动备份：数据变动后延迟触发，每天最多一次，仅保留最近 3 份。
  useEffect(() => {
    const timer = setTimeout(() => {
      if (lastAutoBackup.current && Date.now() - lastAutoBackup.current < 60000) return;
      lastAutoBackup.current = Date.now();
      maybeAutoBackup(dataRef.current).catch(() => {});
    }, 6000);
    return () => clearTimeout(timer);
  }, [
    data.courses,
    data.parcels,
    data.tasks,
    data.noticeReminders,
    data.savedNotices,
    data.calendar,
  ]);
  // 启动时自动检查更新：每天最多一次，静默写入缓存，有更新时在「我的 → 设置」提示。
  useEffect(() => {
    if (data.autoUpdateCheck === false) return;
    if (!shouldAutoCheck(readUpdateAttempt(), Date.now())) return;
    markUpdateAttempt();
    let alive = true;
    checkLatestRelease(APP_VERSION)
      .then((info) => {
        if (alive) writeUpdateCache(info);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [data.autoUpdateCheck]);
  // 动态快捷方式：长按图标直接进课表（随当前时间更新标签）。
  useEffect(() => {
    const bridge = window.Connect;
    if (!bridge?.updateShortcut) return;
    const current = classes.find((c) => c.at <= now && now < c.until);
    const next = classes.find((c) => c.at > now);
    const short = current
      ? "正在上课"
      : next
        ? "下一节 " + String(next.name || "").slice(0, 6)
        : "课表";
    if (short !== lastShortcut.current) {
      lastShortcut.current = short;
      try {
        bridge.updateShortcut(short, "tab:schedule");
      } catch {}
    }
  }, [now, classes]);
  // 关注词后台检查：开启后由原生定时抓取公告栏并在命中时本地通知（无关注词时不排程）。
  useEffect(() => {
    const words = Array.isArray(data.watchKeywords) ? data.watchKeywords : [];
    try {
      window.Connect?.setWatchCheck?.(
        !!data.watchCheck && words.length > 0,
        JSON.stringify(words),
      );
    } catch {}
  }, [data.watchCheck, data.watchKeywords]);
  // 首次启动欢迎引导（只弹一次）
  useEffect(() => {
    if (dataRef.current.onboarded) return;
    const handle = setTimeout(() => {
      if (dataRef.current.onboarded) return;
      push((s) => (s.length ? s : [{ kind: "onboard" }]));
    }, 700);
    return () => clearTimeout(handle);
  }, []);
  useEffect(() => {
    for (let t of alarms)
      if (t.at <= now && t.at > last.current) {
        tip((t.title || t.label) + " · 时间到了");
        alertNow(t).catch(() => {});
      }
    last.current = now;
  }, [now]);
  useEffect(() => {
    const dark = matchMedia("(prefers-color-scheme:dark)");
    function systemMode() {
      try {
        const nativeMode = window.Connect?.systemTheme?.();
        if (nativeMode === "dark" || nativeMode === "light") return nativeMode;
      } catch {}
      return dark.matches ? "dark" : "light";
    }
    function apply() {
      const mode = data.theme === "auto" ? systemMode() : data.theme;
      document.documentElement.dataset.mode = mode;
      document.documentElement.style.colorScheme = mode;
      setThemeMode(mode);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", mode === "dark" ? "#0a1424" : "#eef3fa");
      try {
        if (lastBarsMode.current !== mode || lastBarsMode.current === "") {
          window.Connect?.setSystemBars?.(mode === "dark");
          lastBarsMode.current = mode;
        }
      } catch {}
    }
    apply();
    const poll = setInterval(apply, 2000);
    if (dark.addEventListener) dark.addEventListener("change", apply);
    else dark.addListener(apply);
    document.addEventListener("visibilitychange", apply);
    return () => {
      clearInterval(poll);
      if (dark.removeEventListener) dark.removeEventListener("change", apply);
      else dark.removeListener(apply);
      document.removeEventListener("visibilitychange", apply);
    };
  }, [data.theme]);
  useEffect(() => {
    document.body.style.overflow = top ? "hidden" : "";
    window.goBack = () => {
      if (top) {
        back();
        return true;
      }
      if (page) {
        go(0);
        return true;
      }
      return false;
    };
    function key(e) {
      if (e.key === "Escape") window.goBack();
      if (e.key === "Tab" && top && sheet.current) {
        const nodes = Array.from(
          sheet.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (!nodes.length) return;
        const first = nodes[0];
        const lastNode = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          lastNode.focus();
        } else if (!e.shiftKey && document.activeElement === lastNode) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", key);
    if (sheet.current) {
      sheet.current.scrollTop = 0;
      sheet.current
        .querySelector(".bar button")
        ?.focus({ preventScroll: true });
    }
    return () => document.removeEventListener("keydown", key);
  }, [top, page]);
  let Page = [Home, Schedule, Campus, Profile][page];
  return (
    <>
      <main
        key={page}
        className={"pageMain page-in-" + (pageDir > 0 ? "right" : "left")}
        inert={!!top}
      >
        <Page ctx={ctx} />
      </main>
      <nav inert={!!top} className={keyboard ? "kbdHide" : ""}>
        <i className="dockThumb" style={{ transform: `translateX(${page * 100}%)` }} />
        {[House, CalendarDays, Compass, UserRound].map((Icon, i) => (
          <button
            key={i}
            className={i === page ? "active" : ""}
            onClick={() => go(i)}
          >
            <span>
              <Icon size={20} strokeWidth={i === page ? 2.4 : 2} />
            </span>
            {["首页", "课表", "校园", "我的"][i]}
          </button>
        ))}
      </nav>
      {top && (
        <div
          className="scrim"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) push([]);
          }}
        >
          <section
            className="sheet"
            role="dialog"
            aria-modal="true"
            ref={sheet}
          >
            <i className="sheetGrabber" />
            <div className="bar">
              {stack.length > 1 && (
                <button className="circle" aria-label="返回" onClick={back}>
                  <ArrowLeft size={18} />
                </button>
              )}
              <h2>
                {top.x?.id && top.kind === "course"
                  ? "编辑课程"
                  : top.x?.id && top.kind === "parcel"
                    ? "编辑快递"
                    : titles[top.kind]}
              </h2>
              <button
                className="circle"
                aria-label="关闭"
                onClick={() => push([])}
              >
                <X size={18} />
              </button>
            </div>
            <Panel key={stack.length + top.kind} ctx={ctx} {...top} />
          </section>
        </div>
      )}
      {(toast || failed) && (
        <div className="toast" role="status" key={failed ? "__failed" : toast}>
          <Info size={15} />
          <span>{failed ? "本机保存失败，请检查存储空间" : toast}</span>
        </div>
      )}
    </>
  );
}

load()
  .then((seed) =>
    createRoot(document.getElementById("root"), {
      onUncaughtError: (err, info) => {
        try { window.__lastCrash = String(err?.stack || err) + "\n" + String(info?.componentStack || ""); } catch {}
        console.error("信大校园界面异常", err, info?.componentStack);
        window.startupFailed("UI");
      },
    }).render(<App seed={seed} />),
  )
  .catch((e) => {
    console.error(e);
    window.startupFailed("DATA");
  });
if (import.meta.env.PROD && !window.Connect && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(console.error);


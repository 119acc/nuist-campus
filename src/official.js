// 南信大官方入口与公开通知数据源。
// 所有地址均为学校公开发布的网站；应用只做聚合展示与跳转，不代替官方系统。
export const OFFICIAL = {
  map: "https://map.nuist.edu.cn/",
  bulletin: "https://bulletin.nuist.edu.cn/",
  jwxt: "https://jwxt.nuist.edu.cn/",
  portal: "https://i.nuist.edu.cn/",
  calendar:
    "https://i.nuist.edu.cn/qljfwapp/sys/lwSchoolCalendar/schoolYearCalendar.do",
  library: "https://lib.nuist.edu.cn/",
  mail: "https://mail.nuist.edu.cn/",
  vpn: "https://client.vpn.nuist.edu.cn/enlink/sso/login",
  jobs: "https://nuist.91job.org.cn/sub-station/home/10300",
};

export const CAMPUS_LINKS = [
  { id: "map", label: "校园地图", sub: "3D 校园 GIS", url: OFFICIAL.map, icon: "map", tone: "map" },
  { id: "school", label: "教务系统", sub: "选课与成绩", url: OFFICIAL.jwxt, icon: "school", tone: "school" },
  { id: "portal", label: "融合门户", sub: "办事大厅", url: OFFICIAL.portal, icon: "portal", tone: "portal" },
  { id: "calendar", label: "校历", sub: "学期与休课", url: OFFICIAL.calendar, icon: "calendar", tone: "calendar" },
  { id: "library", label: "图书馆", sub: "开放与馆藏", url: OFFICIAL.library, icon: "library", tone: "library" },
  { id: "mail", label: "校园邮箱", sub: "学生邮箱", url: OFFICIAL.mail, icon: "mail", tone: "mail" },
  { id: "bulletin", label: "通知公告", sub: "官网信息", url: OFFICIAL.bulletin, icon: "notice", tone: "notice" },
  { id: "vpn", label: "VPN", sub: "校外访问", url: OFFICIAL.vpn, icon: "vpn", tone: "vpn" },
  { id: "jobs", label: "就业网", sub: "招聘实习", url: OFFICIAL.jobs, icon: "jobs", tone: "jobs" },
  { id: "website", label: "学校官网", sub: "学校主页", url: "https://www.nuist.edu.cn/", icon: "website", tone: "website" },
];

export const NOTICE_CATEGORIES = [
  {
    id: "student",
    label: "学生关注",
    paths: ["jxks.htm", "dzsw.htm", "xyhd.htm", "zsjy.htm"],
  },
  { id: "all", label: "全部", paths: [""] },
  { id: "jxks", label: "教学考试", paths: ["jxks.htm"] },
  { id: "dzsw", label: "党政事务", paths: ["dzsw.htm"] },
  { id: "xyhd", label: "校园活动", paths: ["xyhd.htm"] },
  { id: "cxcy", label: "创新创业", paths: ["cxcy.htm"] },
  { id: "zsjy", label: "招生就业", paths: ["zsjy.htm"] },
  { id: "wjgg", label: "文件公告", paths: ["wjgg.htm"] },
  { id: "hytz2", label: "会议通知", paths: ["hytz2.htm"] },
  { id: "xsbg", label: "学术报告", paths: ["xsbg.htm"] },
  { id: "kyxx", label: "科研信息", paths: ["kyxx.htm"] },
  { id: "xydt", label: "学院动态", paths: ["xydt.htm"] },
  { id: "qt", label: "其他", paths: ["qt.htm"] },
];

const NAMED = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decode(text) {
  return String(text || "").replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const code =
        e[1] === "x" || e[1] === "X"
          ? parseInt(e.slice(2), 16)
          : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

export function cleanText(html) {
  return decode(
    String(html || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

const IMPORTANT_RULES = [
  ["假期", /寒假|暑假|放假|节假日|法定假日|元旦|春节|清明|劳动节|端午|中秋|国庆|调休/],
  ["校历", /校历|开学|报到|注册|教学周/],
  ["教学", /考试|补考|缓考|四六级|英语四|计算机等级|等级考试|期末|期中|评教|选课|退课|教材|转专业|辅修|推免|毕业论文|毕业设计|学业预警/],
  ["就业", /招聘|就业|双选|宣讲|实习|岗位/],
  ["学生", /奖学金|助学金|助学|资助|评优|评奖|医保|体检|心理|宿舍|新生|军训/],
  ["活动", /活动|比赛|竞赛|讲座|志愿|社团|文化节|运动会/],
  ["服务", /停水|停电|维修|校车|班车|通勤车|班次|校园公交|交通管制|食堂|图书馆|闭馆|校园网|网络|一卡通|快递/],
];

export function noticeTag(title, category = "") {
  const text = String(title || "");
  if (/纪律|廉洁|警示/.test(text)) return "通知";
  for (const [tag, pattern] of IMPORTANT_RULES) {
    if (pattern.test(text)) return tag;
  }
  return "";
}

export function noticeImportant(title, category = "") {
  const tag = noticeTag(title, category);
  return ["假期", "校历", "教学"].includes(tag);
}

/** 标题看起来包含报名、评教、选课、考试等可能存在截止/办理时间的事项。 */
export function noticeDeadlineLikely(title = "") {
  const text = String(title || "");
  if (
    /公示|结果|名单|中标|招标|采购|会议|纪要|任免|任职|获奖|表彰|评选结果|学位授予|成立|通报/.test(
      text,
    )
  )
    return false;
  return /截止|报名|评教|选课|退课|缓考|补考|四六级|英语四|计算机等级|等级考试|期末考试|期末考|期中|缴费|领取|打印|核对|登记|注册|试音|专业分流|转专业|辅修|推免|毕业论文|毕业设计|确认时间|提交材料|办理时间|申请流程/.test(
    text,
  );
}

/** 校园通知列表中的「重点」：重要类别或可能含时间节点的教务/服务通知。 */
export function noticeFocus(item) {
  const title = String(item?.title || "");
  if (noticeDeadlineLikely(title)) return true;
  const tag = noticeTag(title, item?.category || "");
  if (tag === "假期" || tag === "校历") return true;
  if (tag === "教学")
    return /考试|补考|缓考|四六级|英语四|计算机等级|评教|选课|退课|转专业|辅修|推免|毕业论文|毕业设计|学业预警|成绩|注册|报到|开学/.test(
      title,
    );
  return false;
}

function categoryFromPath(path = "") {
  // 跳过聚合栏目（student/all），按具体栏目匹配，否则 jxks.htm 会被 student 抢先命中导致分类为空。
  const category = NOTICE_CATEGORIES.find(
    (c) => c.id !== "student" && c.id !== "all" && c.paths.includes(path),
  );
  return category ? category.label : "";
}

/** 解析 bulletin.nuist.edu.cn 的新闻列表 HTML。结构变化时返回空数组，由界面提示用户。 */
export function parseBulletinList(html, base = OFFICIAL.bulletin, path = "") {
  return parseBulletinPage(html, base, path).items;
}

/**
 * 解析一页公告列表，同时返回「下页」链接（相对当前页 URL 解析并限制在公告栏域名内）。
 * 列表项链接（content.jsp?...）依赖当前页路径解析，翻页时必须传当前页 URL 作为 base。
 */
export function parseBulletinPage(html, pageUrl = OFFICIAL.bulletin, path = "") {
  const blocks =
    String(html || "").match(
      /<li\b[^>]*class="[^"]*\bnews\b[^"]*"[^>]*>[\s\S]*?<\/li>/gi,
    ) || [];
  const items = [];
  const seen = new Set();
  for (const block of blocks) {
    const titleBlock =
      /<span[^>]*class="btt"[^>]*>[\s\S]*?<a\b([^>]*)>([\s\S]*?)<\/a>/i.exec(
        block,
      );
    if (!titleBlock) continue;
    const attrs = titleBlock[1];
    const href = /\bhref="([^"]+)"/i.exec(attrs)?.[1];
    if (!href || /^javascript:/i.test(href)) continue;
    const attrTitle = /\btitle="([^"]*)"/i.exec(attrs)?.[1];
    const title = cleanText(attrTitle || titleBlock[2]);
    if (!title) continue;
    let url;
    try {
      url = new URL(href, pageUrl).href;
    } catch {
      continue;
    }
    if (seen.has(url)) continue;
    seen.add(url);
    const category =
      cleanText(
        /<span[^>]*class="wjj"[^>]*>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i.exec(
          block,
        )?.[1],
      ).replace(/^\[|\]$/g, "") || categoryFromPath(path);
    const date =
      /<span[^>]*class="news_date"[^>]*>[\s\S]*?(\d{4}-\d{2}-\d{2})/i.exec(
        block,
      )?.[1] || "";
    const org = cleanText(
      /<span[^>]*class="news_org"[^>]*>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>/i.exec(
        block,
      )?.[1],
    );
    const tag = noticeTag(title, category);
    items.push({
      id: url,
      title,
      url,
      category,
      date,
      org,
      tag,
      important: noticeImportant(title, category),
      deadlineLikely: noticeDeadlineLikely(title),
      source: path || "index.htm",
    });
  }
  let next = null;
  const nextMatch =
    /<span[^>]*class="[^"]*\bp_next\b[^"]*"[^>]*>\s*<a[^>]*\bhref="([^"]+)"/i.exec(
      String(html || ""),
    );
  if (nextMatch && nextMatch[1] && !/^javascript:/i.test(nextMatch[1])) {
    try {
      const cur = new URL(pageUrl);
      const target = new URL(nextMatch[1], pageUrl);
      if (
        (target.protocol === "https:" || target.protocol === "http:") &&
        target.host.toLowerCase() === "bulletin.nuist.edu.cn" &&
        target.href !== cur.href
      )
        next = target.href;
    } catch {
      next = null;
    }
  }
  return { items, next };
}

function nativeBridge() {
  return typeof window !== "undefined" ? window.Connect : null;
}

const pendingFetches = new Map();
let fetchSeq = 0;
if (typeof window !== "undefined") {
  // 原生壳把公告页加载放到后台线程，完成后再回调这里，避免阻塞界面。
  window.__nativeFetch = (token) => {
    const job = pendingFetches.get(token);
    if (!job) return;
    pendingFetches.delete(token);
    clearTimeout(job.timer);
    let text = "";
    try {
      text = window.Connect?.fetchTextResult?.(token) || "";
    } catch {
      text = "";
    }
    if (text) job.resolve(text);
    else job.reject(Error("官网暂无响应"));
  };
}

async function fetchHtml(url) {
  const bridge = nativeBridge();
  if (bridge?.fetchTextAsync) {
    const text = await new Promise((resolve, reject) => {
      const token = "f" + ++fetchSeq + "_" + Date.now();
      const timer = setTimeout(() => {
        if (pendingFetches.delete(token)) reject(Error("官网响应超时"));
      }, 18000);
      pendingFetches.set(token, { resolve, reject, timer });
      try {
        bridge.fetchTextAsync(url, token);
      } catch {
        pendingFetches.delete(token);
        clearTimeout(timer);
        reject(Error("官网请求失败"));
      }
    });
    if (!text) throw Error("官网暂无响应");
    return text;
  }
  if (bridge?.fetchText) {
    // 兼容尚未升级的旧壳：该调用为同步方式。
    const text = bridge.fetchText(url);
    if (!text) throw Error("官网暂无响应");
    return text;
  }
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw Error("HTTP " + response.status);
  return await response.text();
}

const inflight = new Map();

export function sortNoticeItems(items) {
  const seen = new Set();
  return (items || [])
    .filter((item) => item && item.id && !seen.has(item.id) && (seen.add(item.id), true))
    .sort((a, b) => {
      const pa = noticeFocus(a) ? 1 : 0;
      const pb = noticeFocus(b) ? 1 : 0;
      if (pa !== pb) return pb - pa;
      return (b.date || "").localeCompare(a.date || "");
    });
}

/** 读取栏目首页（多路径栏目并发抓取各路径首页），返回去重排序后的列表与各路径的「下页」地址。 */
export function fetchNoticesWithNext(categoryId = "student") {
  const category =
    NOTICE_CATEGORIES.find((c) => c.id === categoryId) || NOTICE_CATEGORIES[0];
  if (inflight.has(category.id)) return inflight.get(category.id);
  const job = (async () => {
    const pages = await Promise.all(
      category.paths.map(async (path) => {
        try {
          const url = new URL(path, OFFICIAL.bulletin).href;
          const html = await fetchHtml(url);
          const page = parseBulletinPage(html, url, path);
          return { path: path || "index", items: page.items, next: page.next };
        } catch {
          return { path: path || "index", items: [], next: null };
        }
      }),
    );
    const merged = sortNoticeItems(pages.flatMap((p) => p.items));
    if (!merged.length) throw Error("未能读取官网通知，请检查网络或稍后再试");
    const next = {};
    for (const p of pages) if (p.next) next[p.path] = p.next;
    return { items: merged, next };
  })().finally(() => inflight.delete(category.id));
  inflight.set(category.id, job);
  return job;
}

/** 兼容旧调用：只取列表数组。 */
export async function fetchNotices(categoryId = "student") {
  return (await fetchNoticesWithNext(categoryId)).items;
}

/** 读取某个栏目路径的下一页（地址必须是公告栏域名），返回该页条目与新的下页地址。 */
export async function fetchNextNoticePage(url, path = "") {
  const target = new URL(url);
  if (
    (target.protocol !== "https:" && target.protocol !== "http:") ||
    target.host.toLowerCase() !== "bulletin.nuist.edu.cn"
  )
    throw Error("翻页地址无效");
  const html = await fetchHtml(target.href);
  return parseBulletinPage(html, target.href, path === "index" ? "" : path);
}

/** 从官网通知详情页 HTML 中提取正文纯文本（去掉导航、脚本与页脚等噪声）。 */
export function extractNoticeText(html) {
  let raw = String(html || "");
  const openTag = /<(?:div|section|article)\b[^>]*\bid=["']vsb_content["'][^>]*>/i.exec(raw);
  if (openTag) {
    raw = raw.slice(openTag.index + openTag[0].length);
    const stop = raw.search(
      /<(?:div|section|footer)\b[^>]+(?:class=["'][^"']*(?:foot|footer|bottom|related|share|print)[^"']*["']|id=["'][^"']*(?:foot|share)[^"']*["'])/i,
    );
    if (stop > 0) raw = raw.slice(0, stop);
  }
  return cleanText(raw);
}

/** 读取通知详情并返回正文文本；网络失败时抛出错误，由界面回退为手动选择提醒时间。 */
export async function fetchNoticeDetail(url) {
  const html = await fetchHtml(url);
  const text = extractNoticeText(html);
  if (!text || text.length < 20) throw Error("未能读取通知原文");
  return text;
}


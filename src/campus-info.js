// 官网公开的校园学习与生活信息（静态速查，来源均为学校官网；页面内均提供原文链接）。
export const LIBRARY_INFO = {
  name: "南京信息工程大学图书馆",
  open: "08:00",
  close: "22:00",
  days: "周一至周日",
  official: "https://lib.nuist.edu.cn/",
  hoursSource: "https://lib.nuist.edu.cn/gy/gybg/kfsj.htm",
  floorsSource: "https://lib.nuist.edu.cn/info/1064/2320.htm",
  rulesSource: "https://lib.nuist.edu.cn/info/1063/4675.htm",
  icSource: "https://lib.nuist.edu.cn/info/1101/3266.htm",
  floors: [
    {
      floor: "1F",
      items: ["总服务台 · 一楼大厅", "电子阅览室 · 101-106", "多媒体阅览室 · 112-113"],
    },
    {
      floor: "2F",
      items: [
        "工科借阅处1 · 206-207",
        "工科借阅处2 · 208-209",
        "工科借阅处3 · 201-202",
      ],
    },
    {
      floor: "3F",
      items: [
        "理科借阅处 · 306-307",
        "气象环境借阅处 · 309-310",
        "文学借阅处 · 311-312",
      ],
    },
    {
      floor: "4F",
      items: [
        "语言文化借阅处 · 403-404",
        "外文过刊阅览室 · 406-407",
        "期刊资料阅览室 · 408-409",
        "报刊阅览室 · 401-402",
      ],
    },
    {
      floor: "5F",
      items: [
        "文科借阅处1 · 503-504",
        "文科借阅处2 · 510",
        "艺术图书借阅处 · 501-502",
      ],
    },
    {
      floor: "6F",
      items: [
        "科图法图书借阅处 · 603-604",
        "自科图书阅览室 · 610-611",
        "外文借阅处 · 601-602",
      ],
    },
    { floor: "7F", items: ["社科图书阅览室1 · 716-717"] },
  ],
  rules: [
    { title: "当日选座", text: "当天 06:30 起可预约当天剩余座位，每个时段结束前 30 分钟停止选座。" },
    { title: "提前预约", text: "当天 06:30 起可提前预约次日座位。" },
    { title: "签到与释放", text: "每个开放时段开始前 30 分钟开始签到，开始后 30 分钟停止签到；未签到将释放座位。" },
    { title: "IC 空间 / 研讨间", text: "通过「南京信息工程大学图书馆」微信公众号 → 常用服务 → IC空间预约；入馆与签到按馆内规则刷校园卡。" },
  ],
};

/** 按手机本地时间判断图书馆是否处于开放时段（不含节假日/临时闭馆）。 */
export function libraryStatus(now = new Date()) {
  const mins = now.getHours() * 60 + now.getMinutes();
  const openMin = 8 * 60;
  const closeMin = 22 * 60;
  if (mins < openMin)
    return { open: false, label: "未开放", detail: "今天 08:00 开馆", now: false };
  if (mins >= closeMin)
    return { open: false, label: "已闭馆", detail: "明天 08:00 开馆", now: false };
  return { open: true, label: "开放中", detail: "今天 22:00 闭馆", now: true };
}

export const ACADEMIC_GUIDE_GROUPS = [
  {
    id: "overview",
    title: "学业总览",
    items: [
      {
        title: "本科生学习指南（2026版）",
        desc: "从入学到毕业的学业政策问答汇总",
        url: "https://jwc.nuist.edu.cn/info/1163/6260.htm",
      },
      {
        title: "常见学业问题速查手册（教务科2026版）",
        desc: "常见学业问题快速查阅",
        url: "https://jwc.nuist.edu.cn/info/1163/6095.htm",
      },
      {
        title: "绩点计算方式（2021-2023级）",
        desc: "学生绩点计算规则说明",
        url: "https://jwc.nuist.edu.cn/info/1163/6115.htm",
      },
    ],
  },
  {
    id: "process",
    title: "常见事务办理",
    items: [
      {
        title: "选课小贴士",
        desc: "选课安排与注意事项",
        url: "https://jwc.nuist.edu.cn/info/1163/6086.htm",
      },
      {
        title: "缓考申请流程",
        desc: "缓考申请条件与办理步骤",
        url: "https://jwc.nuist.edu.cn/info/1163/6056.htm",
      },
      {
        title: "成绩单打印流程",
        desc: "成绩单打印办理说明",
        url: "https://jwc.nuist.edu.cn/info/1163/6061.htm",
      },
      {
        title: "学生证补办流程",
        desc: "学生证遗失补办说明",
        url: "https://jwc.nuist.edu.cn/info/1163/6063.htm",
      },
      {
        title: "课程性质修改流程",
        desc: "课程性质调整办理说明",
        url: "https://jwc.nuist.edu.cn/info/1163/6064.htm",
      },
      {
        title: "课程认定流程",
        desc: "课程认定办理说明",
        url: "https://jwc.nuist.edu.cn/info/1163/6057.htm",
      },
    ],
  },
  {
    id: "systems",
    title: "常用教务入口",
    items: [
      {
        title: "本科生教学管理系统",
        desc: "培养方案 · 成绩 · 教学管理",
        url: "http://jwxt.nuist.edu.cn/",
      },
      {
        title: "学生选课系统",
        desc: "选课入口",
        url: "http://xsxk.nuist.edu.cn/",
      },
      {
        title: "毕业设计（论文）智能管理系统",
        desc: "毕业设计 / 论文管理",
        url: "https://bysj.nuist.edu.cn/zhenghe/",
      },
      {
        title: "南信大教育在线",
        desc: "在线课程与教学平台",
        url: "http://nuist.fanya.chaoxing.com/portal",
      },
      {
        title: "教务处官网",
        desc: "通知公告与教学服务",
        url: "https://jwc.nuist.edu.cn/",
      },
    ],
  },
];

export const TRANSPORT_ROUTES = [
  {
    id: "nanyuan",
    title: "校本部 ↔ 南苑校区（毓园社区）",
    tag: "校内通勤公交",
    summary: "周一至周五按点发车 · 周末停运 · 师生免费 · 单程约 5 分钟",
    detail:
      "南苑乘车点：龙山北路与永锦路交叉口西侧辅道路口；校本部乘车点：西苑南门西侧。",
    note: "以下时刻来自 2024 年 9 月试运行通知，运行安排可能调整，请以最新官方通知为准。",
    source: "https://yjs.nuist.edu.cn/info/1017/3922.htm",
    times: {
      south: ["7:20", "7:30", "7:40", "9:30", "9:40", "9:50", "12:45", "13:10", "13:30", "15:20", "15:40", "18:10", "18:30"],
      main: ["12:30", "13:20", "15:30", "18:20", "21:20"],
    },
  },
  {
    id: "jinniuhu",
    title: "校本部 ↔ 金牛湖产教融合园区",
    tag: "跨校区通勤车",
    summary: "单程约 55 公里 · 约 60 分钟；学期末、假期与工作日班次可能调整",
    detail:
      "具体发车时间与乘车点以学校信息公告栏「通勤车班次调整」等最新通知为准。",
    note: "可在下方「近期交通通知」直接查看官网最新调整。",
    source: "https://bulletin.nuist.edu.cn/",
  },
];

/** 从官网通知列表中筛选交通/通勤车相关公告。 */
export function filterTrafficNotices(list = []) {
  return (list || []).filter((n) =>
    /通勤车|班车|校车|校园公交|交通管制|车班次|乘车|南苑校区|金牛湖.*(?:车|班次)/.test(
      n.title || "",
    ),
  );
}

export const HEALTH_INFO = {
  clinic: {
    name: "校医院（综合门诊部）",
    place: "中院大学生活动中心对面",
    note: "门诊时间、值班安排以学校最新公布为准。",
    source: "https://gjy.nuist.edu.cn/jyxx/main.htm",
  },
  psych: {
    name: "学生心理健康教育中心",
    place: "风云剧场二楼辅楼（N201 / N202）· 大学生活动中心（208 / 209）",
    phones: ["025-58731377", "025-58235877"],
    note: "学习、人际或情绪压力都可以主动求助；可先联系辅导员或直接联系中心，以学工处最新公布为准。",
    source: "https://xgc.nuist.edu.cn/427/listm.psp",
  },
  hospitals: [
    {
      name: "江北人民医院",
      address: "六合区大厂葛关路 552 号",
      route: "学校正大门外「南京信息工程大学」站乘 642 路或 D3 路（大厂方向），江北人民医院站下车。",
    },
    {
      name: "中大医院江北院区",
      address: "六合区健民路 211 号",
      route: "学校正大门外乘 642 路（大厂方向），邮电大楼站下车。",
    },
    {
      name: "鼓楼医院",
      address: "鼓楼区中山路 321 号",
      route: "地铁 S8 到泰冯路转 3 号线，南京站转 1 号线到鼓楼站 1 号口，步行约 200 米；约 21.5 公里、1 小时。",
    },
    {
      name: "盘城街道社区卫生服务中心",
      address: "北门外菜场附近",
      route: "步行出北门至菜场附近。",
    },
  ],
  emergencies: [
    { label: "医疗急救", number: "120" },
    { label: "报警求助", number: "110" },
    { label: "火警", number: "119" },
    { label: "保卫处 24 小时值班", number: "025-58736110" },
    { label: "总务处 24 小时值班", number: "025-58731391" },
  ],
  note: "定位、电话与路线来自学校官网公开信息，可能调整；紧急情况请优先拨打 120 / 110。",
  source: "https://gjy.nuist.edu.cn/jyxx/main.htm",
};

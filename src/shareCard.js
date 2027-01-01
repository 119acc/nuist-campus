// 课表分享卡：用 Canvas 生成 PNG 图片分享（Android 走原生 shareImage，网页版回退为下载图片）。
import { buildScoreCardData } from "./gpa-plan.js";
const P = {
  bg: "#eef3fa",
  card: "#ffffff",
  ink: "#132238",
  muted: "#62738c",
  pine: "#1464d8",
  line: "#dfe8f5",
  soft: "#e2edff",
};
const PALETTE = [
  "#e8856f", "#e89a5c", "#dbb04a", "#9fbc64", "#5fc7a2", "#5bc0c5",
  "#6fade7", "#8a92df", "#b097e0", "#db8baf", "#eb9e93", "#98a3b2",
];
const FONT = "sans-serif";

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(ctx, text, maxWidth) {
  let t = String(text || "");
  if (ctx.measureText(t).width <= maxWidth) return t;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxWidth)
    t = t.slice(0, -1);
  return t + "…";
}

function frame(ctx, W, H) {
  const pad = 36;
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = P.card;
  roundRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 40);
  ctx.fill();
  ctx.strokeStyle = P.line;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textBaseline = "alphabetic";
  return { x0: pad + 44, right: W - pad - 44 };
}

/** 生成「本周课表」竖版卡片。days: [{ wd, date, rest, isToday, items: [{ time, name, room, color }] }] */
export function buildWeekCard({ weekLabel, rangeText, days, footer = "信大校园 · 非官方学生工具" }) {
  const W = 1080;
  const dayHeights = days.map((d) => Math.max(1, d.items.length) * 58 + 40);
  const headerH = 190;
  const H = 36 + 44 + headerH + dayHeights.reduce((a, b) => a + b, 0) + 118;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const { x0, right } = frame(ctx, W, H);
  let y = 36 + 44 + 46;

  ctx.fillStyle = P.pine;
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText("NUIST CAMPUS · 信大校园", x0, y);
  y += 66;
  ctx.fillStyle = P.ink;
  ctx.font = `800 58px ${FONT}`;
  ctx.fillText(String(weekLabel || "本周课表"), x0, y);
  if (rangeText) {
    const titleW = ctx.measureText(String(weekLabel || "")).width;
    ctx.fillStyle = P.muted;
    ctx.font = `600 30px ${FONT}`;
    ctx.fillText(fitText(ctx, rangeText, right - x0 - titleW - 40), x0 + titleW + 34, y - 4);
  }
  y += 34;
  ctx.strokeStyle = P.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(right, y);
  ctx.stroke();
  y += 22;

  days.forEach((d, idx) => {
    const h = dayHeights[idx];
    if (d.isToday) {
      ctx.fillStyle = P.soft;
      roundRect(ctx, x0 - 16, y - 6, right - x0 + 32, h - 4, 18);
      ctx.fill();
    }
    ctx.fillStyle = d.isToday ? P.pine : P.ink;
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(d.wd, x0, y + 40);
    ctx.fillStyle = P.muted;
    ctx.font = `500 26px ${FONT}`;
    ctx.fillText(d.date, x0, y + 76);
    const cx = x0 + 176;
    const cy = y + 40;
    if (d.rest) {
      ctx.fillStyle = P.pine;
      ctx.font = `700 30px ${FONT}`;
      ctx.fillText("休课 · " + d.rest, cx, cy);
    } else if (!d.items.length) {
      ctx.fillStyle = P.muted;
      ctx.font = `500 28px ${FONT}`;
      ctx.fillText("无课", cx, cy);
    } else {
      d.items.forEach((it, i) => {
        const ry = cy + i * 58;
        ctx.fillStyle = PALETTE[Math.max(0, it.color ?? 0) % PALETTE.length];
        ctx.beginPath();
        ctx.arc(cx + 12, ry - 10, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = P.pine;
        ctx.font = `700 27px ${FONT}`;
        ctx.fillText(it.time, cx + 34, ry);
        const roomPart = it.room ? fitText(ctx, it.room, 210) : "";
        const roomW = roomPart ? 230 : 0;
        ctx.fillStyle = P.ink;
        ctx.font = `600 30px ${FONT}`;
        ctx.fillText(fitText(ctx, it.name, right - (cx + 236) - roomW), cx + 236, ry);
        if (roomPart) {
          ctx.fillStyle = P.muted;
          ctx.font = `500 25px ${FONT}`;
          ctx.fillText(roomPart, right - ctx.measureText(roomPart).width, ry);
        }
      });
    }
    y += h;
  });

  ctx.fillStyle = P.muted;
  ctx.font = `500 24px ${FONT}`;
  ctx.fillText(footer, x0, H - 36 - 40);
  return canvas;
}

/** 生成「单门课程」卡片。 */
export function buildCourseCard({
  name,
  time,
  duration,
  dateText,
  room,
  teacher,
  weeksLabel,
  progressText,
  progress = 0,
  footer = "信大校园 · 非官方学生工具",
}) {
  const W = 1080;
  const H = 640;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const { x0, right } = frame(ctx, W, H);

  ctx.fillStyle = P.pine;
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText("NUIST CAMPUS · 信大校园", x0, 118);

  ctx.fillStyle = P.ink;
  ctx.font = `800 54px ${FONT}`;
  ctx.fillText(fitText(ctx, name || "课程", right - x0), x0, 210);
  ctx.fillStyle = P.muted;
  ctx.font = `500 30px ${FONT}`;
  ctx.fillText(fitText(ctx, dateText || "", right - x0), x0, 258);

  ctx.fillStyle = P.soft;
  roundRect(ctx, x0, 296, right - x0, 110, 24);
  ctx.fill();
  ctx.fillStyle = P.ink;
  ctx.font = `800 46px ${FONT}`;
  const timeText = String(time || "");
  ctx.fillText(timeText, x0 + 32, 368);
  const timeW = ctx.measureText(timeText).width;
  if (duration) {
    ctx.fillStyle = P.pine;
    ctx.font = `700 28px ${FONT}`;
    ctx.fillText(duration, x0 + 32 + timeW + 44, 366);
  }

  let y = 462;
  const facts = [
    ["上课地点", room || "教室未填写"],
    ["任课教师", teacher || "未填写"],
    ["上课周次", weeksLabel || "常规排课"],
  ];
  ctx.font = `500 26px ${FONT}`;
  const colW = (right - x0) / 3;
  facts.forEach(([label, value], i) => {
    const fx = x0 + i * colW;
    ctx.fillStyle = P.muted;
    ctx.font = `500 23px ${FONT}`;
    ctx.fillText(label, fx, y);
    ctx.fillStyle = P.ink;
    ctx.font = `700 29px ${FONT}`;
    ctx.fillText(fitText(ctx, value, colW - 24), fx, y + 40);
  });
  y += 86;

  // 进度条
  const barW = right - x0;
  ctx.fillStyle = P.line;
  roundRect(ctx, x0, y, barW, 14, 7);
  ctx.fill();
  const pct = Math.max(0, Math.min(100, Number(progress) || 0));
  if (pct > 0) {
    ctx.fillStyle = P.pine;
    roundRect(ctx, x0, y, Math.max(14, (barW * pct) / 100), 14, 7);
    ctx.fill();
  }
  ctx.fillStyle = P.muted;
  ctx.font = `500 24px ${FONT}`;
  ctx.fillText(progressText || "", x0, y + 50);
  ctx.fillText(footer, x0, H - 36 - 34);
  return canvas;
}

/** 生成「成绩摘要」分享卡；课程明细默认不显示，开启后最多展示前 18 门。 */
export function buildScoreCard(summary, rows, { includeDetails = false, dateLabel = "" } = {}) {
  const data = buildScoreCardData(summary, rows, { includeDetails, maxRows: 18 });
  const hasDetails = data.includeDetails && data.details.length > 0;
  const W = 1080;
  const H = hasDetails
    ? 606 + data.details.length * 62 + (data.truncated ? 36 : 0) + 96
    : 680;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const { x0, right } = frame(ctx, W, H);
  const clay = "#e47b2d";

  ctx.fillStyle = P.pine;
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText("NUIST CAMPUS · 信大校园", x0, 118);
  ctx.fillStyle = P.ink;
  ctx.font = `800 58px ${FONT}`;
  ctx.fillText("成绩摘要", x0, 198);
  if (dateLabel) {
    ctx.fillStyle = P.muted;
    ctx.font = `500 26px ${FONT}`;
    ctx.fillText(fitText(ctx, dateLabel, right - x0), x0, 244);
  }
  ctx.strokeStyle = P.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, 276);
  ctx.lineTo(right, 276);
  ctx.stroke();

  const heroY = 300;
  const heroH = 232;
  ctx.fillStyle = P.soft;
  roundRect(ctx, x0, heroY, right - x0, heroH, 28);
  ctx.fill();
  ctx.fillStyle = P.muted;
  ctx.font = `600 24px ${FONT}`;
  ctx.fillText("加权绩点", x0 + 40, heroY + 58);
  ctx.fillStyle = P.pine;
  ctx.font = `800 104px ${FONT}`;
  ctx.fillText(data.gpa === null ? "—" : String(data.gpa), x0 + 40, heroY + 166);
  ctx.fillStyle = P.muted;
  ctx.font = `500 21px ${FONT}`;
  ctx.fillText("按学分加权 · 仅统计有绩点课程", x0 + 40, heroY + 204);

  const gx = x0 + 510;
  const gw = (right - gx - 10) / 2;
  const stats = [
    ["总学分", data.credits],
    ["课程门数", data.count],
    ["未通过", data.failed],
    ["已通过", data.passed],
  ];
  stats.forEach(([label, value], i) => {
    const cx = gx + (i % 2) * gw;
    const cy = heroY + 48 + Math.floor(i / 2) * 94;
    ctx.fillStyle = P.muted;
    ctx.font = `500 22px ${FONT}`;
    ctx.fillText(label, cx, cy);
    ctx.fillStyle = label === "未通过" && Number(value) > 0 ? clay : P.ink;
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText(String(value ?? "—"), cx, cy + 46);
  });

  if (hasDetails) {
    ctx.fillStyle = P.ink;
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText("课程明细", x0, 588);
    ctx.fillStyle = P.muted;
    ctx.font = `500 22px ${FONT}`;
    ctx.textAlign = "right";
    ctx.fillText(`共 ${data.count} 门 · 展示前 ${data.details.length} 门`, right, 588);
    ctx.textAlign = "left";
    let y = 606;
    data.details.forEach((r) => {
      ctx.fillStyle = P.ink;
      ctx.font = `600 28px ${FONT}`;
      ctx.fillText(fitText(ctx, r.name, 600), x0, y + 26);
      ctx.textAlign = "right";
      ctx.fillStyle = r.failed ? clay : P.pine;
      ctx.font = `800 30px ${FONT}`;
      ctx.fillText(fitText(ctx, r.score, 120), right, y + 26);
      ctx.textAlign = "left";
      const meta = [r.term, r.credit ? r.credit + " 学分" : "", r.gradePoint ? "绩点 " + r.gradePoint : ""]
        .filter(Boolean)
        .join(" · ");
      ctx.fillStyle = P.muted;
      ctx.font = `500 21px ${FONT}`;
      ctx.fillText(fitText(ctx, meta, right - x0 - 140), x0, y + 51);
      ctx.strokeStyle = P.line;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x0, y + 60);
      ctx.lineTo(right, y + 60);
      ctx.stroke();
      y += 62;
    });
    if (data.truncated) {
      ctx.fillStyle = P.muted;
      ctx.font = `500 22px ${FONT}`;
      ctx.fillText("仅展示前 " + data.details.length + " 门课程", x0, y + 22);
    }
  }

  ctx.fillStyle = P.muted;
  ctx.font = `500 24px ${FONT}`;
  ctx.fillText("信大校园 · 非官方学生工具 · 数据仅保存在本机", x0, H - 40);
  return canvas;
}

/** 生成「学期报告」竖版卡片：聚合课表统计、成绩摘要与考试场次。 */
export function buildTermReportCard(report) {
  const W = 1080;
  const hasGrades = !!report?.hasGrades;
  const stats = report?.stats || {};
  const gradesH = hasGrades ? 380 : 136;
  const H = 294 + 146 + 24 + 272 + 24 + gradesH + 24 + 136 + 24 + 74;
  const clay = "#d8614f";
  const softBg = "#f7faff";
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const { x0, right } = frame(ctx, W, H);
  const innerW = right - x0;
  let y = 126;

  ctx.fillStyle = P.pine;
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText("NUIST CAMPUS · 信大校园", x0, y);
  y += 58;
  ctx.fillStyle = P.ink;
  ctx.font = `800 56px ${FONT}`;
  ctx.fillText(fitText(ctx, (report?.termName || "本学期") + " · 学期报告", innerW), x0, y);
  y += 46;
  ctx.fillStyle = P.muted;
  ctx.font = `600 28px ${FONT}`;
  ctx.fillText("学期学习回顾", x0, y);
  ctx.textAlign = "right";
  ctx.fillText("本地生成 · 数据不上传", right, y);
  ctx.textAlign = "left";
  y += 28;
  ctx.strokeStyle = P.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(right, y);
  ctx.stroke();
  y += 22;

  // 核心数字
  ctx.fillStyle = P.soft;
  roundRect(ctx, x0 - 18, y - 18, innerW + 36, 146, 24);
  ctx.fill();
  const statCols = [
    ["课程门数", stats.uniqueCourses ?? 0, "门"],
    ["学期节数", stats.total ?? 0, "节"],
    ["本周节数", stats.thisWeek ?? 0, "节"],
    ["早八次数", stats.early ?? 0, "次"],
  ];
  const colW = (innerW + 36 - 48) / 4;
  statCols.forEach(([label, value, unit], i) => {
    const cx = x0 + i * colW;
    ctx.fillStyle = P.muted;
    ctx.font = `500 22px ${FONT}`;
    ctx.fillText(label, cx, y + 26);
    ctx.fillStyle = P.ink;
    ctx.font = `800 54px ${FONT}`;
    ctx.fillText(String(value), cx, y + 88);
    ctx.fillStyle = P.muted;
    ctx.font = `500 20px ${FONT}`;
    ctx.fillText(unit, cx, y + 114);
    if (i > 0) {
      ctx.strokeStyle = "rgba(20,100,216,0.14)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 22, y - 2);
      ctx.lineTo(cx - 22, y + 112);
      ctx.stroke();
    }
  });
  y += 146 + 24;

  // 一周课量分布
  ctx.fillStyle = softBg;
  roundRect(ctx, x0 - 18, y, innerW + 36, 272, 24);
  ctx.fill();
  ctx.strokeStyle = P.line;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = P.ink;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText("一周课量分布", x0 + 8, y + 48);
  ctx.fillStyle = P.muted;
  ctx.font = `500 23px ${FONT}`;
  ctx.textAlign = "right";
  ctx.fillText(
    stats.busiest ? `最忙 ${stats.busiest.label} · ${stats.busiest.count} 节` : "本周暂无课程",
    right - 8,
    y + 48,
  );
  ctx.textAlign = "left";
  const counts = Array.isArray(stats.counts) && stats.counts.length === 7 ? stats.counts : [0, 0, 0, 0, 0, 0, 0];
  const maxCount = Math.max(1, ...counts, stats.busiest?.count || 1);
  const barW = 52;
  const gap = (innerW - 48 - barW * 7) / 6;
  const baseY = y + 220;
  counts.forEach((n, i) => {
    const h = n ? Math.max(10, Math.round((n / maxCount) * 118)) : 6;
    const bx = x0 + 8 + i * (barW + gap);
    ctx.fillStyle = n === maxCount && n > 0 ? P.pine : "#b9d3f5";
    roundRect(ctx, bx, baseY - h, barW, h, 10);
    ctx.fill();
    ctx.fillStyle = P.muted;
    ctx.font = `600 22px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("一二三四五六日"[i], bx + barW / 2, baseY + 30);
    if (n > 0) {
      ctx.fillStyle = P.ink;
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText(String(n), bx + barW / 2, baseY - h - 10);
    }
    ctx.textAlign = "left";
  });
  y += 272 + 24;

  // 学业成绩
  ctx.fillStyle = softBg;
  roundRect(ctx, x0 - 18, y, innerW + 36, gradesH, 24);
  ctx.fill();
  ctx.strokeStyle = P.line;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = P.ink;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText("本学期学业成绩", x0 + 8, y + 48);
  if (hasGrades) {
    ctx.fillStyle = P.muted;
    ctx.font = `500 23px ${FONT}`;
    ctx.textAlign = "right";
    ctx.fillText("本学期 · " + (report.courseCount ?? 0) + " 门课程", right - 8, y + 48);
    ctx.textAlign = "left";
    const gradeCols = [
      ["加权绩点", report.gpa ?? "—", "GPA", false],
      ["已修学分", report.credits ?? "—", "学分", false],
      ["成绩课程", report.courseCount ?? 0, "门", false],
      ["未通过", report.failed ?? 0, "门", Number(report.failed) > 0],
    ];
    const gColW = (innerW + 36 - 48) / 4;
    gradeCols.forEach(([label, value, unit, warn], i) => {
      const cx = x0 + i * gColW;
      ctx.fillStyle = P.muted;
      ctx.font = `500 22px ${FONT}`;
      ctx.fillText(label, cx, y + 88);
      ctx.fillStyle = warn ? clay : P.ink;
      ctx.font = `800 44px ${FONT}`;
      ctx.fillText(String(value), cx, y + 142);
      ctx.fillStyle = P.muted;
      ctx.font = `500 20px ${FONT}`;
      ctx.fillText(unit, cx, y + 168);
    });
    let gy = y + 222;
    const best = report.best;
    const worst = report.worst;
    if (best) {
      ctx.fillStyle = P.muted;
      ctx.font = `500 23px ${FONT}`;
      ctx.fillText("最高绩点课程", x0 + 8, gy);
      ctx.fillStyle = P.ink;
      ctx.font = `700 26px ${FONT}`;
      ctx.fillText(fitText(ctx, best.name, innerW - 230), x0 + 186, gy);
      ctx.fillStyle = P.pine;
      ctx.font = `700 24px ${FONT}`;
      ctx.textAlign = "right";
      ctx.fillText("绩点 " + best.gradePoint, right - 8, gy);
      ctx.textAlign = "left";
      gy += 42;
    }
    if (worst) {
      ctx.fillStyle = P.muted;
      ctx.font = `500 23px ${FONT}`;
      ctx.fillText("待提升课程", x0 + 8, gy);
      ctx.fillStyle = P.ink;
      ctx.font = `700 26px ${FONT}`;
      ctx.fillText(fitText(ctx, worst.name, innerW - 230), x0 + 186, gy);
      ctx.fillStyle = clay;
      ctx.font = `700 24px ${FONT}`;
      ctx.textAlign = "right";
      ctx.fillText("绩点 " + worst.gradePoint, right - 8, gy);
      ctx.textAlign = "left";
      gy += 42;
    }
    const dist = Array.isArray(report.distribution) ? report.distribution.slice(0, 5) : [];
    if (dist.length) {
      ctx.fillStyle = P.soft;
      const pillText = dist.map((d) => d.label + " " + d.count).join("   ");
      ctx.font = `600 23px ${FONT}`;
      const tw = Math.min(innerW - 16, ctx.measureText(pillText).width + 36);
      roundRect(ctx, x0 + 8, gy - 22, tw, 44, 22);
      ctx.fill();
      ctx.fillStyle = P.pine;
      ctx.fillText(fitText(ctx, pillText, tw - 36), x0 + 26, gy + 7);
    }
  } else {
    ctx.fillStyle = P.muted;
    ctx.font = `500 26px ${FONT}`;
    ctx.fillText("当前学期尚未缓存教务成绩，登录教务后可加入绩点、学分与课程表现。", x0 + 8, y + 98);
  }
  y += gradesH + 24;

  // 考试安排
  ctx.fillStyle = softBg;
  roundRect(ctx, x0 - 18, y, innerW + 36, 136, 24);
  ctx.fill();
  ctx.strokeStyle = P.line;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = P.ink;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText("本学期考试安排", x0 + 8, y + 48);
  if (report.hasExams) {
    ctx.fillStyle = P.ink;
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText("共 " + (report.examCount ?? 0) + " 场考试", x0 + 8, y + 102);
    ctx.fillStyle = P.muted;
    ctx.font = `500 25px ${FONT}`;
    ctx.textAlign = "right";
    ctx.fillText("其中待考 " + (report.upcomingExamCount ?? 0) + " 场", right - 8, y + 100);
    ctx.textAlign = "left";
  } else {
    ctx.fillStyle = P.muted;
    ctx.font = `500 26px ${FONT}`;
    ctx.fillText("当前学期尚未缓存教务考试，登录教务后可加入考试场次与考试周信息。", x0 + 8, y + 98);
  }
  y += 136 + 24;
  void y;

  ctx.fillStyle = P.muted;
  ctx.font = `500 24px ${FONT}`;
  ctx.fillText("信大校园 · 非官方学生工具 · 数据仅本机生成", x0, H - 42);
  return canvas;
}

/** 分享 Canvas 图片：Android 原生分享面板优先，网页版回退为下载 PNG。 */
export function shareCardCanvas(canvas, fileName, text = "") {
  let dataUrl = "";
  try {
    dataUrl = canvas.toDataURL("image/png");
  } catch {
    return "failed";
  }
  const bridge = typeof window !== "undefined" ? window.Connect : null;
  if (bridge?.shareImage) {
    try {
      if (bridge.shareImage(dataUrl, fileName, text)) return "native";
    } catch {}
  }
  try {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return "download";
  } catch {
    return "failed";
  }
}

// 课表分享卡：用 Canvas 生成 PNG 图片分享（Android 走原生 shareImage，网页版回退为下载图片）。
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

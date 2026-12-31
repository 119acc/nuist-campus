/** 统一本应用内的日期时间显示，避免 WebView 语言环境不同出现英文日期。 */
export function when(ts) {
  if (ts == null || ts === "") return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function dayOnly(ts) {
  const text = when(ts);
  return text ? text.slice(0, 10) : "";
}

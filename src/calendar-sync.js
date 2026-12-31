// 读取南信大公开校历：Android 用原生 WebView 读取学校公开页面，网页版走本机服务。
import { parseCalendar } from "./api-model.js";

function nativeCalendar() {
  return new Promise((ok, fail) => {
    if (!window.Connect?.calendar) {
      fail(Error("当前环境不支持读取校历"));
      return;
    }
    const done = (text) => {
      clearTimeout(timer);
      if (window.schoolCalendar === done) delete window.schoolCalendar;
      try {
        ok(parseCalendar(text));
      } catch {
        fail(Error("未能读取校历，请检查网络后再试"));
      }
    };
    const timer = setTimeout(() => done(""), 24000);
    window.schoolCalendar = done;
    try {
      window.Connect.calendar();
    } catch {
      clearTimeout(timer);
      fail(Error("无法启动校历读取"));
    }
  });
}

export async function fetchSchoolCalendar() {
  if (typeof window !== "undefined" && window.Connect?.calendar)
    return nativeCalendar();
  let resp;
  try {
    resp = await fetch("/api/calendar", {
      cache: "no-store",
      signal: window.AbortSignal?.timeout?.(32000),
    });
  } catch {
    throw Error("无法连接服务，请检查网络后重试");
  }
  if (resp.status === 404) throw Error("当前版本未连接本机服务");
  if (!resp.ok)
    throw Error((await resp.json().catch(() => null))?.error || "服务暂不可用");
  return await resp.json();
}

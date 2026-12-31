import React, { useState } from "react";
import { RefreshCw, ChevronRight } from "lucide-react";
import { common } from "./api-model.js";
import { dayOnly } from "./format.js";
async function request(path) {
  let resp;
  try {
    resp = await fetch("/api/" + path, {
      cache: "no-store",
      signal: window.AbortSignal?.timeout?.(32000),
    });
  } catch {
    throw Error("无法连接服务，请检查网络后重试");
  }
  if (resp.status === 404) throw Error("当前版本未连接本机服务");
  if (!resp.ok)
    throw Error((await resp.json().catch(() => null))?.error || "服务暂不可用");
  return resp;
}
export function Directory({ ctx }) {
  let [busy, set] = useState(false),
    [err, msg] = useState(""),
    [q, search] = useState("");
  let entries = ctx.data.directory?.rows || common;
  async function get() {
    set(true);
    msg("");
    try {
      let r = await request("carriers");
      let { default: read } = await import("read-excel-file");
      // The published workbook declares A1 even when it contains thousands of rows.
      const { unzipSync, zipSync, strToU8, strFromU8 } = await import("fflate");
      const files = unzipSync(new Uint8Array(await r.arrayBuffer()));
      const sheet = "xl/worksheets/sheet1.xml";
      files[sheet] = strToU8(
        strFromU8(files[sheet]).replace(/<dimension ref="A1"\s*\/>/, ""),
      );
      let rows = await read(zipSync(files, { level: 0 }).buffer);
      if (rows[1]?.[1] !== "公司编码") throw Error();
      rows = rows
        .slice(2)
        .filter((a) => a[0] && a[1])
        .map((a) => a.slice(0, 3).map((v) => String(v || "").slice(0, 80)));
      if (!rows.length) throw Error();
      ctx.update({
        directory: {
          rows,
          at: Number(r.headers.get("X-Synced-At")) || Date.now(),
        },
      });
      msg("已更新 " + rows.length + " 家承运商");
    } catch {
      msg("更新失败，保留原有名单。请检查网络或稍后再试。");
    } finally {
      set(false);
    }
  }
  let filtered = entries.filter((a) =>
    a.join(" ").toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <p>
        快递 100 ·{" "}
        {ctx.data.directory
          ? entries.length +
            " 家承运商 · " +
            dayOnly(ctx.data.directory.at)
          : "内置常用承运商"}
      </p>
      <button className="soft" onClick={get} disabled={busy}>
        <RefreshCw size={17} />
        {busy ? "更新中…" : "更新承运商目录"}
      </button>
      {err && <small role="status">{err}</small>}
      <input
        aria-label="搜索承运商"
        value={q}
        onChange={(e) => search(e.target.value)}
        placeholder="输入公司名称或编码"
      />
      <small>匹配 {filtered.length} 家 · 点击填入新包裹</small>
      {filtered.slice(0, 60).map(([name, code, type], i) => (
        <button
          key={i}
          className="line"
          onClick={() =>
            ctx.open("parcel", { carrier: name, status: "运输中" })
          }
        >
          <span className="grow">
            {name}
            <small>
              {code} · {type || "常用"}
            </small>
          </span>
          <ChevronRight />
        </button>
      ))}
    </>
  );
}

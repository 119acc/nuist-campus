import { get, set, update, del } from "idb-keyval";
import { initial } from "./campus";
const enc = new TextEncoder(),
  dec = new TextDecoder();
let key;
export async function load() {
  const candidate = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  await update("deviceKey", (k) => k || candidate);
  key = await get("deviceKey");
  let record = await get("campus-v1");
  if (!record) return initial();
  try {
    const json = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: record.iv },
      key,
      record.data,
    );
    return { ...initial(), ...JSON.parse(dec.decode(json)) };
  } catch (e) {
    // 旧版本数据损坏、密钥丢失或格式不兼容时，重置本地缓存，避免应用卡在启动失败页。
    console.warn("本地数据无法读取，已重置", e);
    await del("campus-v1");
    return initial();
  }
}
let queue = Promise.resolve();
export function save(snapshot) {
  queue = queue
    .catch(() => {})
    .then(async () => {
      let iv = crypto.getRandomValues(new Uint8Array(12));
      let data = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        enc.encode(JSON.stringify(snapshot)),
      );
      await set("campus-v1", { iv, data });
    });
  return queue;
}
export async function erase() {
  await queue.catch(() => {});
  await del("campus-v1");
  await del("deviceKey");
  try {
    window.Connect?.clearWebData?.();
    window.Connect?.schedule?.("[]");
  } catch {}
  location.reload();
}

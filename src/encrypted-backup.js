// 加密备份：可选包含成绩 / 考试缓存，使用 PBKDF2-SHA256 派生口令密钥 + AES-GCM 加密。
import { BACKUP_APP, BACKUP_FORMAT, makeBackup, parseBackup } from "./backup.js";
import { APP_VERSION } from "./version.js";

const enc = new TextEncoder();
const dec = new TextDecoder();
export const PBKDF2_ITERATIONS = 210000;
const MIN_ITERATIONS = 10000;
const MAX_ITERATIONS = 1000000;

function toBase64(bytes) {
  let s = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(s);
}

function fromBase64(text) {
  const bin = atob(String(text || ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function validEduCache(value, needTerm) {
  if (!value || typeof value !== "object" || !Array.isArray(value.rows) || !Number.isFinite(Number(value.at))) {
    return null;
  }
  return {
    at: Number(value.at),
    ...(needTerm ? { term: String(value.term || "") } : {}),
    rows: value.rows.filter((r) => r && typeof r === "object").slice(0, 2000),
  };
}

async function deriveKey(passphrase, salt, iterations, cryptoImpl) {
  const subtle = cryptoImpl.subtle;
  const base = await subtle.importKey("raw", enc.encode(String(passphrase || "")), "PBKDF2", false, [
    "deriveKey",
  ]);
  return subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** 生成加密备份 JSON 字符串（包含课表、提醒、收藏、设置以及成绩与考试缓存）。 */
export async function encryptBackup(
  data,
  passphrase,
  { cryptoImpl = globalThis.crypto, now = new Date(), iterations = PBKDF2_ITERATIONS } = {},
) {
  const pass = String(passphrase ?? "");
  if (pass.length < 6) throw Error("备份口令至少 6 位");
  if (!cryptoImpl?.subtle) throw Error("当前环境不支持加密备份");
  const iters = Math.max(MIN_ITERATIONS, Math.min(MAX_ITERATIONS, Number(iterations) || PBKDF2_ITERATIONS));
  const base = makeBackup(data, now);
  const payload = {
    ...base,
    data: {
      ...base.data,
      eduScores: validEduCache(data.eduScores, false),
      eduExams: validEduCache(data.eduExams, true),
    },
  };
  const salt = cryptoImpl.getRandomValues(new Uint8Array(16));
  const iv = cryptoImpl.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt, iters, cryptoImpl);
  const cipher = await cryptoImpl.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    enc.encode(JSON.stringify(payload)),
  );
  return JSON.stringify(
    {
      app: BACKUP_APP,
      format: BACKUP_FORMAT,
      version: APP_VERSION,
      encrypted: true,
      kdf: "PBKDF2-SHA256",
      iterations: iters,
      salt: toBase64(salt),
      iv: toBase64(iv),
      ciphertext: toBase64(new Uint8Array(cipher)),
      exportedAt: now.toISOString(),
    },
    null,
    2,
  );
}

/** 仅判断文件是否为加密备份外壳（不验证口令）。 */
export function isEncryptedBackup(text) {
  try {
    const o = JSON.parse(String(text || ""));
    return !!(
      o &&
      o.app === BACKUP_APP &&
      o.encrypted === true &&
      typeof o.ciphertext === "string" &&
      typeof o.salt === "string" &&
      typeof o.iv === "string"
    );
  } catch {
    return false;
  }
}

/** 解密并校验加密备份；口令错误或密文损坏时抛错。 */
export async function decryptBackup(text, passphrase, { cryptoImpl = globalThis.crypto } = {}) {
  if (!isEncryptedBackup(text)) throw Error("这不是信大校园的加密备份文件");
  if (!cryptoImpl?.subtle) throw Error("当前环境不支持解密备份");
  const o = JSON.parse(String(text || ""));
  const iterations = Math.max(
    MIN_ITERATIONS,
    Math.min(MAX_ITERATIONS, Number(o.iterations) || PBKDF2_ITERATIONS),
  );
  let plain = "";
  try {
    const key = await deriveKey(String(passphrase ?? ""), fromBase64(o.salt), iterations, cryptoImpl);
    const decrypted = await cryptoImpl.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(o.iv) },
      key,
      fromBase64(o.ciphertext),
    );
    plain = dec.decode(decrypted);
  } catch {
    throw Error("口令错误或备份文件已损坏");
  }
  const restored = parseBackup(plain);
  let src = {};
  try {
    src = JSON.parse(plain)?.data || {};
  } catch {}
  restored.eduScores = validEduCache(src.eduScores, false);
  restored.eduExams = validEduCache(src.eduExams, true);
  return restored;
}

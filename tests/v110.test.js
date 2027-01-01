import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { toggleFavorite, sortFavoritesFirst } from "../src/favorites.js";
import { buildScoresCsv } from "../src/edu-data.js";
import { makeBackup, parseBackup } from "../src/backup.js";
import { initial } from "../src/campus.js";
import { normalizeLoaded } from "../src/store.js";
import {
  encryptBackup,
  decryptBackup,
  isEncryptedBackup,
} from "../src/encrypted-backup.js";
import { buildExamWidgetPayload } from "../src/exam-widget.js";

const cryptoImpl = globalThis.crypto?.subtle ? globalThis.crypto : webcrypto;

test("收藏工具：切换、去重、上限与收藏置顶", () => {
  assert.deepEqual(toggleFavorite([], "a"), ["a"]);
  assert.deepEqual(toggleFavorite(["a", "b"], "a"), ["b"]);
  assert.deepEqual(toggleFavorite(["a"], "a"), []);
  assert.deepEqual(toggleFavorite(["a", "b"], "c", 2), ["b", "c"]);
  assert.deepEqual(toggleFavorite(["a", "a", "b"], "c"), ["a", "b", "c"]);
  const items = [{ id: "1" }, { id: "2" }, { id: "3" }];
  assert.deepEqual(
    sortFavoritesFirst(items, ["3", "1"], (x) => x.id).map((x) => x.id),
    ["1", "3", "2"],
  );
  assert.deepEqual(sortFavoritesFirst(items, []).map((x) => x.id), ["1", "2", "3"]);
});

test("收藏数据：进入 JSON 备份并可恢复，非法值被过滤", () => {
  const data = {
    ...initial(),
    courses: [],
    favoriteBuildings: ["1-120", "2-100"],
    favoritePlaces: ["library", "map"],
  };
  const backup = makeBackup(data, new Date("2027-01-01T00:00:00Z"));
  assert.deepEqual(backup.data.favoriteBuildings, ["1-120", "2-100"]);
  const restored = parseBackup(JSON.stringify(backup));
  assert.deepEqual(restored.favoriteBuildings, ["1-120", "2-100"]);
  assert.deepEqual(restored.favoritePlaces, ["library", "map"]);

  const dirty = JSON.parse(JSON.stringify(backup));
  dirty.data.favoriteBuildings = ["ok", "ok", 123, "", "x".repeat(90)];
  dirty.data.favoritePlaces = "bad";
  const cleaned = parseBackup(JSON.stringify(dirty));
  assert.deepEqual(cleaned.favoriteBuildings, ["ok"]);
  assert.deepEqual(cleaned.favoritePlaces, []);

  const loaded = normalizeLoaded({
    favoriteBuildings: ["a", "a", null, "b"],
    favoritePlaces: ["library"],
  });
  assert.deepEqual(loaded.favoriteBuildings, ["a", "b"]);
  assert.deepEqual(loaded.favoritePlaces, ["library"]);
});

test("成绩 CSV：UTF-8 BOM、字段、转义与通过状态", () => {
  const csv = buildScoresCsv([
    {
      term: "2026-2027-1",
      name: '数据结构, "上机"',
      code: "CS101",
      score: "92",
      credit: "4",
      gradePoint: "4.2",
      usualScore: "95",
      finalScore: "90",
      examType: "考试",
      retake: "初修",
      passStatus: "是",
    },
    {
      term: "2026-2027-1",
      name: "大学物理",
      code: "PH101",
      score: "48",
      credit: "3",
      gradePoint: "0",
      usualScore: "",
      finalScore: "48",
      examType: "考试",
      retake: "重修",
      passStatus: "否",
    },
  ]);
  assert.ok(csv.startsWith("\ufeff学期,课程名称,课程代码,成绩,学分,绩点,平时分,期末分,考试类型,修读类型,是否通过\r\n"));
  assert.ok(csv.includes('"数据结构, ""上机"""'));
  assert.ok(csv.includes("CS101,92,4,4.2,95,90,考试,初修,通过"));
  assert.ok(csv.includes("PH101,48,3,0,,48,考试,重修,未通过"));
  assert.throws(() => buildScoresCsv([]), /没有可导出的成绩/);
});

test("加密备份：口令加解密往返，包含成绩与考试缓存", async () => {
  const data = {
    ...initial(),
    courses: [
      {
        id: "c1",
        name: "加密测试课程",
        term: "2026-08-31",
        day: 1,
        start: "08:00",
        end: "09:40",
        weeks: "1-3",
        room: "文德N101",
        color: 1,
      },
    ],
    favoritePlaces: ["library"],
    favoriteBuildings: ["1-120"],
    eduScores: {
      at: 1700000000000,
      rows: [{ name: "高等数学", term: "2026-2027-1", score: "92", credit: "4", gradePoint: "4.2" }],
    },
    eduExams: {
      at: 1700000000000,
      term: "2026-2027-1",
      rows: [{ id: "e1", name: "高等数学", date: "2027-01-05", start: "09:00", end: "11:00" }],
    },
  };
  const wrapped = await encryptBackup(data, "secret12", {
    cryptoImpl,
    iterations: 10000,
    now: new Date("2027-01-01T00:00:00Z"),
  });
  assert.equal(isEncryptedBackup(wrapped), true);
  const shell = JSON.parse(wrapped);
  assert.equal(shell.encrypted, true);
  assert.equal(shell.kdf, "PBKDF2-SHA256");
  assert.ok(!wrapped.includes("加密测试课程"));
  assert.ok(!wrapped.includes("高等数学"));

  const restored = await decryptBackup(wrapped, "secret12", { cryptoImpl });
  assert.equal(restored.courses[0].name, "加密测试课程");
  assert.deepEqual(restored.favoritePlaces, ["library"]);
  assert.deepEqual(restored.favoriteBuildings, ["1-120"]);
  assert.equal(restored.eduScores.rows[0].name, "高等数学");
  assert.equal(restored.eduExams.term, "2026-2027-1");
  assert.equal(restored.eduExams.rows[0].name, "高等数学");

  await assert.rejects(
    () => decryptBackup(wrapped, "wrong-pass", { cryptoImpl }),
    /口令错误或备份文件已损坏/,
  );
  await assert.rejects(
    () => encryptBackup(data, "12345", { cryptoImpl, iterations: 10000 }),
    /至少 6 位/,
  );
  assert.equal(isEncryptedBackup(JSON.stringify(makeBackup(data))), false);
  await assert.rejects(() => decryptBackup("{}", "secret12", { cryptoImpl }), /加密备份/);
});

test("考试小组件数据：过滤已结束、按时间排序、限制条数", () => {
  const now = new Date(2027, 4, 31, 12, 0, 0).getTime();
  const payload = JSON.parse(
    buildExamWidgetPayload(
      {
        rows: [
          {
            name: "已结束考试",
            date: "2027-05-30",
            start: "09:00",
            end: "11:00",
          },
          {
            name: "第二场",
            date: "2027-06-02",
            start: "14:00",
            end: "16:00",
            building: "文德楼",
            room: "文德N101",
            seat: "12",
          },
          {
            name: "第一场",
            date: "2027-06-01",
            start: "09:00",
            end: "11:00",
            building: "明德楼",
            room: "明德S202",
          },
        ],
      },
      now,
    ),
  );
  assert.equal(payload.hasData, true);
  assert.equal(payload.exams.length, 2);
  assert.equal(payload.exams[0].name, "第一场");
  assert.equal(payload.exams[0].room, "明德楼 明德S202");
  assert.equal(payload.exams[0].time, "09:00-11:00");
  assert.ok(payload.exams[0].dateLabel.startsWith("6月1日"));
  assert.equal(payload.exams[1].seat, "12");

  const limited = JSON.parse(
    buildExamWidgetPayload(
      { rows: [{ name: "A", date: "2027-06-01", start: "09:00", end: "10:00" }] },
      now,
      0,
    ),
  );
  assert.equal(limited.exams.length, 0);
  const empty = JSON.parse(buildExamWidgetPayload(null, now));
  assert.equal(empty.hasData, false);
  assert.equal(empty.exams.length, 0);
});

test("应用锁与考试小组件原生文件就绪", () => {
  const base = new URL("../android/src/main/", import.meta.url);
  const lock = readFileSync(new URL("java/life/nuistcampus/app/AppLock.java", base), "utf8");
  assert.ok(lock.includes("BiometricPrompt"));
  assert.ok(lock.includes("关闭应用锁并解锁"));
  const manifest = readFileSync(new URL("AndroidManifest.xml", base), "utf8");
  assert.ok(manifest.includes('android:name=".ExamWidgetProvider"'));
  assert.ok(manifest.includes('android.permission.USE_BIOMETRIC'));
  assert.ok(lock.includes("onActivityResumed"));
  const provider = readFileSync(
    new URL("java/life/nuistcampus/app/ExamWidgetProvider.java", base),
    "utf8",
  );
  assert.ok(provider.includes("考试倒计时"));
  assert.ok(provider.includes("panel:exams"));
});

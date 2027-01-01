import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  describeRelease,
  selectUpdateAsset,
  parseSha256,
  formatBytes,
  shouldAutoCheck,
  checkLatestRelease,
  readUpdateCache,
  readUpdateAttempt,
} from "../src/update-check.js";
import { simulateRetake } from "../src/gpa-plan.js";
import { normalizeLoaded } from "../src/store.js";
import { makeBackup, parseBackup } from "../src/backup.js";
import { initial } from "../src/campus.js";

test("更新资产：解析 GitHub Release 资产并过滤非本仓库链接", () => {
  const info = describeRelease(
    {
      tag_name: "v1.11.0",
      html_url: "https://github.com/119acc/nuist-campus/releases/tag/v1.11.0",
      body: "- 应用内更新\n- 应用锁增强",
      assets: [
        {
          name: "NUIST-Campus.apk",
          size: 1700000,
          digest: "sha256:" + "a".repeat(64),
          browser_download_url:
            "https://github.com/119acc/nuist-campus/releases/download/v1.11.0/NUIST-Campus.apk",
        },
        {
          name: "NUIST-Campus-upgrade-debug.apk",
          size: 1700001,
          digest: "",
          browser_download_url:
            "https://github.com/119acc/nuist-campus/releases/download/v1.11.0/NUIST-Campus-upgrade-debug.apk",
        },
        {
          name: "evil.apk",
          size: 10,
          browser_download_url: "https://evil.example/NUIST-Campus.apk",
        },
      ],
    },
    "1.10.1",
  );
  assert.equal(info.hasUpdate, true);
  assert.equal(info.assets.length, 2);
  const release = selectUpdateAsset(info.assets, "release");
  const debug = selectUpdateAsset(info.assets, "debug");
  assert.equal(release.name, "NUIST-Campus.apk");
  assert.equal(debug.name, "NUIST-Campus-upgrade-debug.apk");
  assert.equal(parseSha256(release.digest), "a".repeat(64));
  assert.equal(parseSha256(debug.digest), "");
  assert.equal(parseSha256("md5:abc"), "");
  // 渠道必须严格匹配，避免签名不一致
  assert.equal(selectUpdateAsset([{ name: "NUIST-Campus.apk", url: release.url }], "debug"), null);
  assert.equal(
    selectUpdateAsset(
      [{ name: "NUIST-Campus.apk", url: "https://evil.example/NUIST-Campus.apk" }],
      "release",
    ),
    null,
  );
  assert.equal(formatBytes(1700000), "1.62 MB");
  assert.equal(formatBytes(2048), "2 KB");
  assert.equal(formatBytes(0), "");
});

test("启动自动检查更新：每天最多一次", () => {
  const now = 1_800_000_000_000;
  assert.equal(shouldAutoCheck(0, now), true);
  assert.equal(shouldAutoCheck(now - 3600 * 1000, now), false);
  assert.equal(shouldAutoCheck(now - 24 * 3600 * 1000, now), true);
  assert.equal(shouldAutoCheck(now - 25 * 3600 * 1000, now), true);
});

test("重修绩点模拟：未计入 GPA 的课程新增学分，已计入课程替换绩点", () => {
  const summary = { gpa: 3.5, gpCredits: 40 };
  const failed = { name: "大学物理", credit: "4", gradePoint: "0" };
  const add = simulateRetake({ summary, record: failed, newGradePoint: "4.0" });
  assert.equal(add.ok, true);
  // (3.5 * 40 + 4.0 * 4) / 44 = 3.545
  assert.equal(add.newGpa, 3.545);
  assert.equal(add.newCredits, 44);
  assert.equal(add.delta, 0.045);
  assert.match(add.message, /3\.545/);

  const counted = { name: "高数", credit: "4", gradePoint: "3.0" };
  const replace = simulateRetake({ summary, record: counted, newGradePoint: "4.0" });
  assert.equal(replace.ok, true);
  // (3.5 * 40 - 3.0 * 4 + 4.0 * 4) / 40 = 3.6
  assert.equal(replace.newGpa, 3.6);
  assert.equal(replace.newCredits, 40);

  assert.equal(simulateRetake({ summary, record: failed, newGradePoint: "6" }).ok, false);
  assert.equal(simulateRetake({ summary, record: { credit: "0" }, newGradePoint: "3" }).ok, false);
  assert.equal(
    simulateRetake({ summary: { gpa: null, gpCredits: 0 }, record: failed, newGradePoint: "3" }).ok,
    false,
  );
  assert.equal(simulateRetake({ summary, record: null, newGradePoint: "3" }).ok, false);
});

test("自动更新偏好：默认开启并随备份保存", () => {
  assert.equal(initial().autoUpdateCheck, true);
  assert.equal(normalizeLoaded({}).autoUpdateCheck, true);
  assert.equal(normalizeLoaded({ autoUpdateCheck: false }).autoUpdateCheck, false);
  const backup = makeBackup({ ...initial(), autoUpdateCheck: false });
  assert.equal(backup.data.autoUpdateCheck, false);
  const restored = parseBackup(JSON.stringify(backup));
  assert.equal(restored.autoUpdateCheck, false);
  const oldBackup = JSON.parse(JSON.stringify(backup));
  delete oldBackup.data.autoUpdateCheck;
  assert.equal(parseBackup(JSON.stringify(oldBackup)).autoUpdateCheck, true);
});

test("checkLatestRelease 解析资产并保留渠道选择", async () => {
  const mock = async () => ({
    ok: true,
    json: async () => ({
      tag_name: "v2.0.0",
      html_url: "https://github.com/119acc/nuist-campus/releases/tag/v2.0.0",
      body: "## 更新\n- 应用内更新",
      assets: [
        {
          name: "NUIST-Campus.apk",
          size: 123,
          digest: "sha256:" + "b".repeat(64),
          browser_download_url:
            "https://github.com/119acc/nuist-campus/releases/download/v2.0.0/NUIST-Campus.apk",
        },
      ],
    }),
  });
  const info = await checkLatestRelease("1.11.0", mock);
  assert.equal(info.latest, "2.0.0");
  assert.equal(info.hasUpdate, true);
  assert.equal(info.assets[0].size, 123);
  assert.equal(selectUpdateAsset(info.assets, "release").name, "NUIST-Campus.apk");
  assert.equal(selectUpdateAsset(info.assets, "debug"), null);
  assert.equal(selectUpdateAsset(null, "release"), null);
});

test("重修模拟与字节格式化边界", () => {
  const down = simulateRetake({
    summary: { gpa: 3.8, gpCredits: 50 },
    record: { name: "程序设计", credit: "2.5", gradePoint: "4.0" },
    newGradePoint: "2.0",
  });
  assert.equal(down.ok, true);
  assert.ok(down.delta < 0);
  assert.equal(down.newCredits, 50);
  assert.equal(formatBytes(1024 * 1024), "1.00 MB");
  assert.equal(formatBytes(1024 * 1024 - 1), "1024 KB");
  assert.equal(formatBytes(-1), "");
});

test("更新链接安全：仅接受本仓库 https 资产", () => {
  const info = describeRelease(
    {
      tag_name: "v1.11.0",
      assets: [
        { name: "NUIST-Campus.apk", size: 1, browser_download_url: "http://github.com/119acc/nuist-campus/releases/download/v1.11.0/NUIST-Campus.apk" },
        { name: "NUIST-Campus.apk", size: 1, browser_download_url: "https://github.com/119acc/other/releases/download/v1.11.0/NUIST-Campus.apk" },
        { name: "NUIST-Campus.apk", size: 1, browser_download_url: "javascript:alert(1)" },
      ],
    },
    "1.10.1",
  );
  assert.equal(info.assets.length, 0);
  assert.equal(selectUpdateAsset(info.assets, "release"), null);
  assert.equal(info.url, "https://github.com/119acc/nuist-campus/releases/latest");
});

test("debug 渠道严格选择 debug 安装包，不会误选正式包", () => {
  const assets = [
    { name: "NUIST-Campus.apk", size: 100, url: "https://github.com/119acc/nuist-campus/releases/download/v1.11.0/NUIST-Campus.apk" },
    { name: "NUIST-Campus-upgrade-debug.apk", size: 101, url: "https://github.com/119acc/nuist-campus/releases/download/v1.11.0/NUIST-Campus-upgrade-debug.apk" },
  ];
  assert.equal(selectUpdateAsset(assets, "debug").size, 101);
  assert.equal(selectUpdateAsset(assets, "release").size, 100);
  assert.equal(selectUpdateAsset(assets.slice(0, 1), "debug"), null);
  assert.equal(selectUpdateAsset(assets.slice(1), "release"), null);
});

test("自动检查更新：非法/空时间戳重新检查，失败不影响缓存接口", () => {
  const now = 1_800_000_000_000;
  assert.equal(shouldAutoCheck(undefined, now), true);
  assert.equal(shouldAutoCheck(null, now), true);
  assert.equal(shouldAutoCheck(-1, now), true);
  assert.equal(shouldAutoCheck(now + 10_000, now), false);
  // Node 环境无 localStorage 时读取缓存与尝试时间应安全返回
  assert.equal(readUpdateCache(), null);
  assert.equal(readUpdateAttempt(), 0);
});

test("重修模拟：学分小数、预期 0 绩点与提示文案", () => {
  const zero = simulateRetake({
    summary: { gpa: 3.2, gpCredits: 30 },
    record: { credit: "1.5", gradePoint: "" },
    newGradePoint: "0",
  });
  assert.equal(zero.ok, true);
  assert.equal(zero.newCredits, 31.5);
  assert.ok(zero.newGpa < 3.2);
  assert.match(zero.message, /重修后加权绩点约/);
  assert.equal(
    simulateRetake({ summary: { gpa: 3.2, gpCredits: 30 }, record: { credit: "abc" }, newGradePoint: "3" }).ok,
    false,
  );
  assert.equal(
    simulateRetake({ summary: { gpa: 3.2, gpCredits: 30 }, record: { credit: "2" }, newGradePoint: "-1" }).ok,
    false,
  );
});

test("设置与原生桥接：应用内更新、应用锁增强入口齐全", () => {
  const root = new URL("../", import.meta.url);
  const pages = readFileSync(new URL("src/pages.jsx", root), "utf8");
  const settingsPanels = readFileSync(new URL("src/SettingsSubPanels.jsx", root), "utf8");
  const settingsText = pages + "\n" + settingsPanels;
  const eduPanels = readFileSync(new URL("src/EduPanels.jsx", root), "utf8");
  const main = readFileSync(
    new URL("android/src/main/java/life/nuistcampus/app/MainActivity.java", root),
    "utf8",
  );
  for (const label of [
    "启动时自动检查更新",
    "下载更新",
    "安装更新",
    "自动锁定",
    "阻止截屏与最近任务预览",
  ]) {
    assert.ok(settingsText.includes(label), "设置面板缺少 " + label);
  }
  assert.ok(eduPanels.includes("重修绩点模拟"));
  for (const method of [
    "appLockDelay",
    "setAppLockDelay",
    "appLockSecureFlag",
    "setAppLockSecureFlag",
    "updateChannel",
    "startUpdateDownload",
    "updateDownloadState",
    "installUpdate",
    "resetUpdateState",
  ]) {
    assert.ok(main.includes(method), "MainActivity 缺少 Bridge 方法 " + method);
  }
});

test("应用内更新与安全模块文件就绪", () => {
  const base = new URL("../android/src/main/", import.meta.url);
  const manifest = readFileSync(new URL("AndroidManifest.xml", base), "utf8");
  assert.ok(manifest.includes("android.permission.REQUEST_INSTALL_PACKAGES"));
  assert.ok(manifest.includes('android:name=".UpdateFileProvider"'));
  assert.ok(manifest.includes('android:authorities="life.nuistcampus.app.update"'));

  const updater = readFileSync(
    new URL("java/life/nuistcampus/app/UpdateManager.java", base),
    "utf8",
  );
  for (const needle of [
    "https://github.com/119acc/nuist-campus/releases/download/",
    "SHA-256",
    "canRequestPackageInstalls",
    "getPackageArchiveInfo",
    "SIGNATURE_MISMATCH",
    "ACTION_MANAGE_UNKNOWN_APP_SOURCES",
    "CN=Android Debug",
    "static void reset(Context",
  ]) {
    assert.ok(updater.includes(needle), "UpdateManager 缺少 " + needle);
  }
  const provider = readFileSync(
    new URL("java/life/nuistcampus/app/UpdateFileProvider.java", base),
    "utf8",
  );
  assert.ok(provider.includes("application/vnd.android.package-archive"));

  const lock = readFileSync(
    new URL("java/life/nuistcampus/app/AppLock.java", base),
    "utf8",
  );
  assert.ok(lock.includes("FLAG_SECURE"));
  assert.ok(lock.includes("relock_ms"));
  assert.ok(lock.includes("300_000"));

  const widget = readFileSync(
    new URL("java/life/nuistcampus/app/ExamWidgetProvider.java", base),
    "utf8",
  );
  assert.ok(widget.includes("exam_widget_next"));
  assert.ok(widget.includes("下一场"));
  const layout = readFileSync(new URL("res/layout/widget_exam_countdown.xml", base), "utf8");
  assert.ok(layout.includes('android:id="@+id/exam_widget_next"'));
});

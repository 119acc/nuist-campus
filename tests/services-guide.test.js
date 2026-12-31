import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { APP_VERSION, APP_BUILD } from "../src/version.js";
import {
  ACADEMIC_SECTIONS,
  OFFICIAL_PDFS,
  allGuideItems,
  getGuideItem,
  filterGuideSections,
} from "../src/academic-guide.js";
import * as adapters from "../src/adapters.js";

test("版本号在版本模块、package.json、Gradle 与打包脚本中保持一致", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const gradle = readFileSync(new URL("../android/build.gradle", import.meta.url), "utf8");
  const ps1 = readFileSync(new URL("../android/build.ps1", import.meta.url), "utf8");
  assert.equal(pkg.version, APP_VERSION);
  assert.ok(gradle.includes(`versionCode ${APP_BUILD}`));
  assert.ok(gradle.includes(`versionName '${APP_VERSION}'`));
  assert.ok(ps1.includes(`$versionCode="${APP_BUILD}"`));
  assert.ok(ps1.includes(`$versionName="${APP_VERSION}"`));
});

test("校园生活 App 包名均在清单 queries 白名单中，且不再保留外部下载网页 launch", () => {
  const manifest = readFileSync(
    new URL("../android/src/main/AndroidManifest.xml", import.meta.url),
    "utf8",
  );
  for (const [key, app] of Object.entries(adapters.lifeApps)) {
    assert.ok(app.pkg, `${key} 缺少 pkg`);
    assert.ok(manifest.includes(`android:name="${app.pkg}"`), `${app.pkg} 未在 AndroidManifest <queries> 声明`);
  }
  assert.equal(adapters.launch, undefined, "旧的 window.open 外部下载跳转函数应已移除");
  assert.equal(typeof adapters.launchLifeApp, "function");
  assert.equal(typeof adapters.openAppMarket, "function");
});

test("学业指南条目离线可读、ID 唯一、PDF 与网页来源链接安全", () => {
  const items = allGuideItems();
  assert.ok(ACADEMIC_SECTIONS.length >= 5);
  assert.ok(items.length >= 25);
  const ids = new Set();
  for (const item of items) {
    assert.ok(!ids.has(item.id), `重复 id: ${item.id}`);
    ids.add(item.id);
    assert.ok(item.title && item.badge && item.desc);
    if (item.kind !== "link") {
      // 非网页类条目必须有步骤或避坑说明，不允许退化成“只能点网页/下载”的空壳
      assert.ok(
        (item.steps && item.steps.length > 0) || (item.tips && item.tips.length > 0),
        `${item.id} 缺少离线可读步骤或要点`,
      );
    } else {
      assert.match(item.url, /^https?:\/\//);
    }
    if (item.pdf?.url) assert.match(item.pdf.url, /^https:\/\/jwc\.nuist\.edu\.cn\/.+\.pdf$/);
    if (item.page) assert.match(item.page, /^https:\/\//);
  }
  for (const pdf of OFFICIAL_PDFS) {
    assert.match(pdf.url, /^https:\/\/jwc\.nuist\.edu\.cn\/.+\.pdf$/);
    assert.ok(pdf.fileName.endsWith(".pdf"));
  }
});

test("学业指南搜索支持中英文、关键词匹配与空结果处理", () => {
  assert.equal(filterGuideSections(ACADEMIC_SECTIONS, "缓考")[0].items.some((i) => i.id === "defer"), true);
  assert.ok(filterGuideSections(ACADEMIC_SECTIONS, "gpa").some((g) => g.items.some((i) => i.id === "gpa")));
  assert.ok(filterGuideSections(ACADEMIC_SECTIONS, "成绩单").some((g) => g.items.some((i) => i.id === "transcript")));
  assert.deepEqual(filterGuideSections(ACADEMIC_SECTIONS, "绝不存在的词条xyz123"), []);
  assert.equal(getGuideItem("studentCard").title, "学生证补办");
  assert.equal(getGuideItem("missing-id"), null);
});

test("内嵌浏览器校园邮箱与统一认证兼容配置不回退", () => {
  const javaSrc = readFileSync(
    new URL("../android/src/main/java/life/nuistcampus/app/MainActivity.java", import.meta.url),
    "utf8",
  );
  assert.ok(javaSrc.includes("AUTH_PAGE_FIX_JS"), "缺少统一认证页首屏适配脚本");
  assert.ok(javaSrc.includes('baseUa.replace("Version/4.0 ","")'), "内嵌浏览器 UA 未去除老旧浏览器标识");
  assert.ok(javaSrc.includes("MIXED_CONTENT_ALWAYS_ALLOW"), "内嵌浏览器未允许兼容邮箱 HTTP 回跳所需混合内容");
  assert.ok(javaSrc.includes("ws.setSupportMultipleWindows(false)"), "内嵌浏览器应保持单窗口接管新窗口");
  const netXml = readFileSync(
    new URL("../android/src/main/res/xml/network.xml", import.meta.url),
    "utf8",
  );
  assert.ok(netXml.includes('<base-config cleartextTrafficPermitted="false"/>'), "必须保持全局禁止 HTTP 明文");
  assert.ok(netXml.includes("exmail.qq.com"), "必须为腾讯企业邮箱 SSO 回跳放行 exmail.qq.com 初始跳转");
  assert.ok(javaSrc.includes('host.endsWith(".exmail.qq.com")'), "内嵌浏览器应将 exmail HTTP 导航本地升级为 HTTPS");
});

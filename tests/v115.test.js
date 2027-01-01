import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

test("页面切换动效：按 Dock 方向滑入并保留原页面待机行为", () => {
  const main = read("src/main.jsx");
  assert.ok(main.includes("[pageDir, setPageDir] = useState(1)"));
  assert.ok(main.includes('className={"pageMain page-in-" + (pageDir > 0 ? "right" : "left")}'));
  assert.ok(main.includes("key={page}"));
  assert.ok(main.includes("if (i !== page) setPageDir(i > page ? 1 : -1);"));
  assert.ok(main.includes("if (idx !== page) setPageDir(idx > page ? 1 : -1);"));
  const css = read("src/style.css");
  assert.ok(css.includes(".pageMain.page-in-right"));
  assert.ok(css.includes(".pageMain.page-in-left"));
  assert.ok(css.includes("@keyframes pageInRight"));
  assert.ok(css.includes("@keyframes pageInLeft"));
  // 动画结束后不保留 transform 图层，避免长列表发虚或破坏内部粘性定位
  assert.ok(css.includes("pageInRight 0.3s cubic-bezier(0.22, 1, 0.36, 1) backwards"));
  assert.ok(css.includes("pageInLeft 0.3s cubic-bezier(0.22, 1, 0.36, 1) backwards"));
});

test("弹层与折叠区动效：上滑展开、折叠落下、按压缩放与焦点态", () => {
  const css = read("src/style.css");
  for (const token of [
    "@keyframes sheetSpring",
    "animation: sheetSpring",
    "backdrop-filter: blur(3px)",
    "@keyframes foldIn",
    ".homeMoreBody, .scheduleShareCard, .eduToolsBody, .alertSnoozeRow",
    ".line:active",
    "button:focus-visible",
    "::selection",
  ]) {
    assert.ok(css.includes(token), "缺少动效/交互样式 " + token);
  }
  // 无障碍：减少动态效果时必须能关闭全部动画
  assert.ok(css.includes("animation: sheetSpring 0.34s cubic-bezier(0.22, 1, 0.36, 1) backwards"));
  assert.ok(!css.includes("sheetSpring 0.34s cubic-bezier(0.22, 1, 0.36, 1) both"));
  const reduceIdx = css.indexOf("@media (prefers-reduced-motion: reduce)");
  const motionIdx = css.indexOf("v1.15.0：UI 与动效适配升级");
  assert.ok(reduceIdx > 0, "缺少 prefers-reduced-motion");
  assert.ok(motionIdx > reduceIdx, "减少动效规则应位于动效层之前同样生效");
  assert.ok(css.slice(reduceIdx, reduceIdx + 120).includes("animation: none !important"));
  assert.ok(existsSync(new URL("tests/v115.test.js", root)));
});

test("动效升级不改变页面结构与既有入口", () => {
  const main = read("src/main.jsx");
  // 底部导航与弹层仍在 main 外层，页面 transform 动画不会影响 fixed 弹层
  assert.ok(main.indexOf("</main>") < main.indexOf("<nav inert={!!top}"));
  assert.ok(main.indexOf("</main>") < main.indexOf("{top && ("));
  const css = read("src/style.css");
  // 页面动画仅作用在 pageMain，不直接作用在所有元素上
  assert.ok(!/^\s*\*\s*\{[^}]*animation:\s*pageIn/m.test(css));
});

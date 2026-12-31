import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COURSE_PALETTE_SIZE,
  autoColorIndex,
  assignCourseColors,
  courseColorIndex,
  isValidColor,
  recolorCourse,
} from "../src/colors.js";
import {
  PERIODS,
  gridSlot,
  layoutWeek,
  shortRoom,
} from "../src/timetable.js";

test("课程自动配色：稳定散列、避开中性色，显式色与同名共色优先", () => {
  assert.equal(autoColorIndex("高等数学"), autoColorIndex("高等数学"));
  assert.ok(autoColorIndex("高等数学") >= 0);
  assert.ok(autoColorIndex("高等数学") < COURSE_PALETTE_SIZE - 1);
  assert.equal(courseColorIndex({ name: "高等数学", color: 4 }), 4);
  assert.equal(courseColorIndex({ name: "高等数学", color: -1 }), autoColorIndex("高等数学"));
  assert.equal(isValidColor(11), true);
  assert.equal(isValidColor(12), false);

  const input = [
    { id: "a", name: "高等数学", color: 2 },
    { id: "b", name: "大学英语" },
    { id: "c", name: "高等数学" },
    { id: "d", name: "大学物理" },
    { id: "e", name: "线性代数" },
    { id: "f", name: "大学英语" },
  ];
  const out = assignCourseColors(input);
  assert.equal(out.find((c) => c.id === "a").color, 2);
  assert.equal(out.find((c) => c.id === "c").color, 2);
  // 同名共用一色
  assert.equal(out.find((c) => c.id === "b").color, out.find((c) => c.id === "f").color);
  // 不同课程用不同颜色，且相邻课不撞色
  const distinct = new Map();
  for (const c of out) {
    if (c.name === "高等数学") continue;
    if (distinct.has(c.name)) {
      assert.equal(distinct.get(c.name), c.color);
    } else {
      distinct.set(c.name, c.color);
    }
  }
  const colors = [...distinct.values()];
  assert.equal(new Set(colors).size, colors.length);
  for (let i = 1; i < out.length; i++) {
    if (out[i].name === out[i - 1].name) continue;
    assert.notEqual(out[i].color, out[i - 1].color);
  }
  for (const c of out) assert.ok(isValidColor(c.color));
  // 再次分配保持稳定，已保存的颜色不被覆盖
  const again = assignCourseColors(out);
  assert.deepEqual(again.map((c) => c.color), out.map((c) => c.color));
});

test("手动调色：同名课程一起换色，非法色忽略", () => {
  const list = [
    { id: "1", name: "编译原理", color: 0 },
    { id: "2", name: "编译原理", color: 0 },
    { id: "3", name: "软件工程", color: 1 },
  ];
  const out = recolorCourse(list, "编译原理", 6);
  assert.deepEqual(out.map((c) => c.color), [6, 6, 1]);
  assert.equal(recolorCourse(list, "编译原理", 99), list);
});

test("课表网格：节次时间换算为起止行与跨节数", () => {
  assert.equal(PERIODS.length, 12);
  assert.deepEqual(gridSlot({ start: "08:00", end: "09:40" }), { start: 1, span: 2 });
  assert.deepEqual(gridSlot({ start: "10:10", end: "11:50" }), { start: 3, span: 2 });
  assert.deepEqual(gridSlot({ start: "13:45", end: "15:25" }), { start: 5, span: 2 });
  assert.deepEqual(gridSlot({ start: "15:55", end: "17:35" }), { start: 7, span: 2 });
  assert.deepEqual(gridSlot({ start: "18:45", end: "20:25" }), { start: 9, span: 2 });
  assert.deepEqual(gridSlot({ start: "21:25", end: "22:00" }), { start: 12, span: 1 });
  assert.deepEqual(gridSlot({ start: "09:35", end: "10:55" }), { start: 2, span: 2 });
});

test("课表网格：重叠课程分栏，不重叠课程独占一列", () => {
  const dayOf = (c) => c.day;
  const one = layoutWeek(
    [
      { id: "a", name: "A", day: 1, start: "08:00", end: "09:40" },
      { id: "c", name: "C", day: 1, start: "13:45", end: "15:25" },
      { id: "d", name: "D", day: 2, start: "08:00", end: "09:40" },
    ],
    dayOf,
  );
  const a = one.find((b) => b.id === "a");
  const c = one.find((b) => b.id === "c");
  const d = one.find((b) => b.id === "d");
  assert.deepEqual({ lanes: a.lanes, lane: a.lane }, { lanes: 1, lane: 0 });
  assert.deepEqual({ lanes: c.lanes, lane: c.lane }, { lanes: 1, lane: 0 });
  assert.deepEqual({ lanes: d.lanes, lane: d.lane }, { lanes: 1, lane: 0 });

  const chained = layoutWeek(
    [
      { id: "a", name: "A", day: 1, start: "08:00", end: "09:40" },
      { id: "b", name: "B", day: 1, start: "08:55", end: "10:55" },
      { id: "c", name: "C", day: 1, start: "10:10", end: "11:50" },
    ],
    dayOf,
  );
  assert.deepEqual(
    chained.map((b) => [b.id, b.lane, b.lanes]).sort(),
    [["a", 0, 3], ["b", 1, 3], ["c", 2, 3]],
  );
});

test("教室简写：去掉校区后缀，保留楼栋教室", () => {
  assert.equal(shortRoom("长望楼N101（江北校区）"), "长望楼N101");
  assert.equal(shortRoom("明德楼A203(西苑校区)"), "明德楼A203");
  assert.equal(shortRoom(" 长望楼 N101 "), "长望楼 N101");
  assert.equal(shortRoom("待定"), "待定");
  assert.equal(shortRoom(""), "");
});

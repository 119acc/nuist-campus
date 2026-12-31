import test from "node:test";
import assert from "node:assert/strict";
import { when, dayOnly } from "../src/format.js";

test("日期时间统一格式：不会出现英文月日或 AM/PM", () => {
  const ts = new Date(2026, 11, 31, 9, 5).getTime();
  assert.equal(when(ts), "2026-12-31 09:05");
  assert.equal(dayOnly(ts), "2026-12-31");
  assert.equal(when(null), "");
  assert.equal(when("not-a-date"), "");
});

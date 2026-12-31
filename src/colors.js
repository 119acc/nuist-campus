// 课程配色：12 色双主题调色板 + 导入自动配色。
// 规则参考 glass-timetable 的「颜色池 + 课程存索引」：
// 同名课程共用一色，已有颜色不覆盖，新课程优先选当前使用最少的颜色并避开上一门课的色。
export const COURSE_PALETTE_SIZE = 12;
export const COURSE_COLOR_NAMES = [
  "珊瑚",
  "蜜橘",
  "琥珀",
  "抹茶",
  "薄荷",
  "湖水",
  "天空",
  "靛蓝",
  "薰衣草",
  "玫瑰",
  "蜜桃",
  "石墨",
];

function hashName(name) {
  const key = String(name || "").trim();
  if (!key) return 0;
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** 按课程名稳定散列：同一门课在任何设备上颜色一致，自动配色避开最后一格中性石墨色。 */
export function autoColorIndex(name) {
  return hashName(name) % (COURSE_PALETTE_SIZE - 1);
}

export function isValidColor(value) {
  return (
    Number.isInteger(value) && value >= 0 && value < COURSE_PALETTE_SIZE
  );
}

/** 取课程实际显示用的颜色索引：优先已保存的 color，其次按课程名稳定散列。 */
export function courseColorIndex(course) {
  if (course && typeof course === "object") {
    if (isValidColor(course.color)) return course.color;
    return autoColorIndex(course.name);
  }
  if (isValidColor(course)) return course;
  return autoColorIndex(course);
}

/**
 * 给整份课表分配颜色并返回新数组：
 * 1. 已带合法 color 的课程保持自己的颜色，同名课程最先出现的颜色作为整门课的颜色；
 * 2. 未指定颜色的课程按出现顺序取「当前用得最少」的色；
 * 3. 用量并列时，优先选离上一门课色相序号最远的色，避免相邻两门撞色。
 */
export function assignCourseColors(courses) {
  const list = Array.isArray(courses) ? courses : [];
  const size = COURSE_PALETTE_SIZE;
  const byName = new Map();
  const counts = new Array(size).fill(0);
  let last = -1;

  for (const c of list) {
    const key = String(c?.name || "").trim();
    if (isValidColor(c?.color) && !byName.has(key)) {
      byName.set(key, c.color);
      counts[c.color]++;
    }
  }

  function pickIndex() {
    const min = Math.min(...counts);
    const candidates = [];
    for (let i = 0; i < size; i++) if (counts[i] === min) candidates.push(i);
    if (last < 0 || candidates.length === 1) return candidates[0];
    let picked = candidates[0];
    let best = -1;
    for (const i of candidates) {
      const gap = (i - last + size) % size;
      const dist = Math.min(gap, size - gap);
      if (dist > best) {
        best = dist;
        picked = i;
      }
    }
    return picked;
  }

  return list.map((c) => {
    const key = String(c?.name || "").trim();
    let idx = byName.get(key);
    if (idx === undefined) {
      idx = pickIndex();
      byName.set(key, idx);
      counts[idx]++;
    }
    last = idx;
    return { ...c, color: idx };
  });
}

/** 给待导入课程配色：参考现有课表的用色分布与已存颜色，保证同名同色且尽量不撞色。 */
export function assignColorsAgainst(existing, incoming) {
  const base = assignCourseColors(existing || []);
  const all = assignCourseColors([...base, ...(incoming || [])]);
  return all.slice(base.length);
}

/** 把一门课（同名全部记录）改成指定颜色；传入 term 时只作用于该学期的同名课程。 */
export function recolorCourse(courses, name, color, term) {
  if (!isValidColor(color)) return courses;
  const key = String(name || "").trim();
  const scope = term === undefined || term === null ? null : String(term);
  return (courses || []).map((c) => {
    if (String(c.name || "").trim() !== key) return c;
    if (scope !== null && String(c.term || "") !== scope) return c;
    return { ...c, color };
  });
}

// 空教室查询的内存短缓存（10 分钟）：避免切换教学楼 / 日期时反复请求教务。
export function createClassroomCache(ttlMs = 10 * 60 * 1000, now = () => Date.now(), maxEntries = 30) {
  const map = new Map();
  return {
    get(key) {
      const hit = map.get(key);
      if (!hit) return null;
      if (now() - hit.at > ttlMs) {
        map.delete(key);
        return null;
      }
      return hit.value;
    },
    set(key, value) {
      if (map.has(key)) map.delete(key);
      map.set(key, { at: now(), value });
      while (map.size > maxEntries) {
        const oldest = map.keys().next().value;
        map.delete(oldest);
      }
    },
    clear() {
      map.clear();
    },
    get size() {
      return map.size;
    },
  };
}

/** 全局单例：仅存活于当前页面会话，不写入本地存储，也不跨天保留。 */
export const classroomCache = createClassroomCache();

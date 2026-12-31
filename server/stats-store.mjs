import { readFile, writeFile, rename } from 'node:fs/promises';

/** 北京时间按天聚合；内存 Set 查重，合并异步原子写入，保留退出时刷新。 */
export async function createStatsStore(file, { flushDelayMs = 1000, now = Date.now } = {}) {
  let stats = { totalPv: 0, totalUv: 0, days: {} };
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (data && typeof data === 'object' && data.days && typeof data.days === 'object') {
      stats.totalPv = Number(data.totalPv) || 0;
      stats.totalUv = Number(data.totalUv) || 0;
      for (const [day, item] of Object.entries(data.days)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !item || typeof item !== 'object') continue;
        stats.days[day] = { pv: Number(item.pv) || 0, uv: Number(item.uv) || 0, ids: new Set(Array.isArray(item.ids) ? item.ids.filter((id) => typeof id === 'string') : []) };
      }
    }
  } catch (error) {
    // 首次启动时创建；文件损坏时保留原件，记录错误后重建内存统计。
    if (error.code !== 'ENOENT') console.error('读取访问统计失败', error.code || error.name);
  }
  let dirty = false, timer = null, writing = null;
  const today = () => new Date(now() + 8 * 3600000).toISOString().slice(0, 10);
  function schedule() {
    if (timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      flush().catch((error) => {
        console.error('保存访问统计失败，将重试', error.code || error.name);
        schedule();
      });
    }, flushDelayMs);
    timer.unref();
  }
  async function flush() {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    if (writing) { await writing; if (dirty) await flush(); return; }
    if (!dirty) return;
    const snapshot = JSON.stringify({ ...stats, days: Object.fromEntries(Object.entries(stats.days).map(([day, value]) => [day, { ...value, ids: [...value.ids] }])) });
    dirty = false;
    writing = (async () => {
      try { await writeFile(file + '.tmp', snapshot, 'utf8'); await rename(file + '.tmp', file); }
      catch (error) { dirty = true; throw error; }
    })();
    try { await writing; }
    finally { writing = null; }
    if (dirty) schedule();
  }
  return {
    recordHit(id) {
      const day = today();
      const entry = stats.days[day] || (stats.days[day] = { pv: 0, uv: 0, ids: new Set() });
      stats.totalPv++; entry.pv++;
      if (!entry.ids.has(id)) { entry.ids.add(id); entry.uv++; stats.totalUv++; }
      // 只保留最近 90 天明细，避免无限增长。
      const days = Object.keys(stats.days).sort();
      while (days.length > 90) delete stats.days[days.shift()];
      dirty = true; schedule();
    },
    summary() {
      const entry = stats.days[today()];
      return { totalPv: stats.totalPv, totalUv: stats.totalUv, todayPv: entry?.pv || 0, todayUv: entry?.uv || 0,
        recent: Object.keys(stats.days).sort().reverse().slice(0, 7).map((day) => ({ day, pv: stats.days[day].pv, uv: stats.days[day].uv })) };
    },
    async flush() { await flush(); if (dirty) await flush(); },
  };
}

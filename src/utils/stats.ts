const UV_KEY = 'ny_uv_id';
let tracked = false;

function getVisitorId(): string {
  const fallback = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  try {
    const existing = window.localStorage.getItem(UV_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : fallback;
    window.localStorage.setItem(UV_KEY, id);
    return id;
  } catch {
    return fallback;
  }
}

/** 每次页面加载上报一次 PV；UV 由服务端按访客 ID 按天去重 */
export function trackPageView(): void {
  if (tracked) return;
  tracked = true;
  try {
    void fetch('/api/stats/hit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: getVisitorId() }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // 统计失败不影响页面
  }
}

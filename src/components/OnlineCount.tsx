import { useEffect, useState } from 'react';

const STORAGE_KEY = 'ny_viewer_id';
const HEARTBEAT_MS = 5000;

function getSessionId(): string {
  try {
    const existing = sessionStorage.getItem(STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    sessionStorage.setItem(STORAGE_KEY, id);
    return id;
  } catch {
    return `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  }
}

/**
 * 右上角实时在线人数：SSE 接收服务端广播 + 每 5s 心跳续期。
 * 服务不可用时自动隐藏，不打扰画面。
 */
export function OnlineCount() {
  const [count, setCount] = useState<number | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const id = getSessionId();
    let disposed = false;

    const heartbeat = () => {
      void fetch('/api/online/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      }).catch(() => {});
    };

    const es = new EventSource('/api/online/stream');
    es.onmessage = (event) => {
      if (disposed) return;
      try {
        const data = JSON.parse(event.data) as { count?: number };
        if (typeof data.count === 'number') {
          setCount(data.count);
          setConnected(true);
        }
      } catch {
        // 忽略心跳注释或非 JSON 帧
      }
    };
    es.onerror = () => {
      if (!disposed) setConnected(false);
    };

    heartbeat();
    const timer = window.setInterval(heartbeat, HEARTBEAT_MS);

    const leave = () => {
      try {
        const blob = new Blob([JSON.stringify({ id })], { type: 'application/json' });
        navigator.sendBeacon?.('/api/online/leave', blob);
      } catch {
        // 忽略关闭时的发送失败，服务端 TTL 会兜底清理
      }
    };
    window.addEventListener('pagehide', leave);

    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener('pagehide', leave);
      es.close();
      // 不在 effect cleanup 发 leave：StrictMode 会先卸载再挂载，
      // 离开信号可能晚于第二次心跳到达；真实关闭由 pagehide 处理，TTL 兜底
    };
  }, []);

  if (!connected || count === null) return null;

  return (
    <div
      className="pointer-events-none fixed right-3 top-3 z-20 flex items-center gap-1.5 rounded-full border border-[#c9dcff]/20 bg-[#0b1428]/50 px-2.5 py-1 text-[10px] font-light tracking-[0.1em] text-[#e6efff]/70 backdrop-blur-md sm:right-8 sm:top-7 sm:gap-2 sm:px-3.5 sm:py-1.5 sm:text-[11px] sm:tracking-[0.14em]"
      aria-live="polite"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[#e8c27a] shadow-[0_0_6px_#e8c27a]" />
      <span>在线 {count} 人</span>
    </div>
  );
}

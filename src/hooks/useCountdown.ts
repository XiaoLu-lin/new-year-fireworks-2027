import { useEffect, useState } from 'react';

export interface CountdownState {
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isCelebrating: boolean;
  /** 最后 N 秒的剩余整秒数，非冲刺阶段为 null */
  finalSeconds: number | null;
}

export function calcCountdown(target: number, finalThreshold: number, now = Date.now()): CountdownState {
  const totalMs = Math.max(0, target - now);
  const totalSeconds = Math.ceil(totalMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const isCelebrating = totalMs <= 0;
  return {
    totalMs,
    days,
    hours,
    minutes,
    seconds,
    isCelebrating,
    finalSeconds: !isCelebrating && totalSeconds <= finalThreshold ? totalSeconds : null,
  };
}

/** 使用绝对时间戳计算，避免 setInterval 递减漂移与后台标签页节流误差 */
export function useCountdown(target: number, finalThreshold: number): CountdownState {
  const [state, setState] = useState<CountdownState>(() => calcCountdown(target, finalThreshold));

  useEffect(() => {
    let timer: number;
    let disposed = false;
    const sync = () => {
      window.clearTimeout(timer);
      if (disposed) return;
      setState((prev) => {
        const next = calcCountdown(target, finalThreshold);
        if (
          Math.ceil(prev.totalMs / 1000) === Math.ceil(next.totalMs / 1000) &&
          prev.finalSeconds === next.finalSeconds &&
          prev.isCelebrating === next.isCelebrating
        ) {
          return prev;
        }
        return next;
      });
      const remaining = Math.max(0, target - Date.now());
      if (remaining > 0) timer = window.setTimeout(sync, Math.max(16, remaining % 1000 || 1000));
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [target, finalThreshold]);

  return state;
}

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

function calc(target: number, finalThreshold: number): CountdownState {
  const totalMs = Math.max(0, target - Date.now());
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
  const [state, setState] = useState<CountdownState>(() => calc(target, finalThreshold));

  useEffect(() => {
    const sync = () => {
      setState((prev) => {
        const next = calc(target, finalThreshold);
        if (
          prev.totalMs === next.totalMs &&
          prev.finalSeconds === next.finalSeconds &&
          prev.isCelebrating === next.isCelebrating
        ) {
          return prev;
        }
        return next;
      });
    };
    sync();
    const timer = window.setInterval(sync, 200);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [target, finalThreshold]);

  return state;
}

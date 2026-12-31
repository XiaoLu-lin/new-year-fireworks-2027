import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { APP_CONFIG, getTargetTimestamp } from './config';
import { loadFireworksEngine, type FireworksAPI } from './engine/fireworks';
import { useCountdown } from './hooks/useCountdown';
import { playMidnightHit } from './utils/sound';
import { trackPageView } from './utils/stats';
import { FireworksHost } from './components/FireworksHost';
import { CountdownStage } from './components/CountdownStage';
import { ControlBar } from './components/ControlBar';
import { OnlineCount } from './components/OnlineCount';
import { createWishHash, loadWishWords, WISH_WORDS_KEY } from './utils/wish-words';
import { shouldHandleShortcut } from './utils/keyboard';

export default function App() {
  const [target, setTarget] = useState(() => getTargetTimestamp());
  const countdown = useCountdown(target, APP_CONFIG.finalCountdownSeconds);

  const apiRef = useRef<FireworksAPI | null>(null);
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [idle, setIdle] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [wishWords, setWishWords] = useState<string[]>(() => loadWishWords());

  const celebratedRef = useRef(false);
  const lastTickRef = useRef<number | null>(null);
  const celebrationTimersRef = useRef<number[]>([]);
  const soundUnlockedRef = useRef(false);
  const soundOnRef = useRef(false);
  const pointerDownRef = useRef(false);
  const lastLaunchRef = useRef(0);
  const lastActivityRef = useRef(Date.now());

  // 页面访问统计（PV / 按天去重的 UV）
  useEffect(() => {
    trackPageView();
  }, []);

  // 加载并初始化底层烟花引擎
  useEffect(() => {
    let alive = true;
    setEngineError(false);
    loadFireworksEngine().then((api) => {
      if (!alive) return;
      apiRef.current = api;
      api.setCountdownMute(true);
      api.setSound(soundOnRef.current);
      api.setPace(2000);
      setEngineReady(true);
    }).catch((error: unknown) => {
      console.error('烟花初始化失败', error);
      if (alive) setEngineError(true);
    });
    return () => {
      alive = false;
      apiRef.current?.destroy();
    };
  }, []);

  // 祝福词顺序同步到底层引擎，并持久化（#m= 兼容分享第一句）
  useEffect(() => {
    if (engineReady) apiRef.current?.setFinaleWords(wishWords);
    try {
      window.localStorage.setItem(WISH_WORDS_KEY, JSON.stringify(wishWords));
      const url = new URL(window.location.href);
      url.hash = createWishHash(wishWords);
      window.history.replaceState(null, '', url.toString());
    } catch {
      // 隐私模式下忽略存储失败
    }
  }, [engineReady, wishWords]);

  // 控制栏静置自动隐藏
  useEffect(() => {
    const mark = () => {
      lastActivityRef.current = Date.now();
      setIdle(false);
    };
    const timer = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current > 4000) setIdle(true);
    }, 1000);
    window.addEventListener('pointermove', mark, { passive: true });
    window.addEventListener('pointerdown', mark, { passive: true });
    window.addEventListener('keydown', mark);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pointermove', mark);
      window.removeEventListener('pointerdown', mark);
      window.removeEventListener('keydown', mark);
    };
  }, []);

  // 编排：最后 10 秒由烟花逐个写出数字；零点齐射并由烟花写出 2027 与祝福
  useEffect(() => {
    if (!engineReady) return;
    const api = apiRef.current;
    if (!api) return;

    if (countdown.isCelebrating) {
      if (!celebratedRef.current) {
        celebratedRef.current = true;
        // 先收掉倒数音轨，留 90ms 静音缝隙，再以长 beep + sub 撞进零点齐射
        api.endCountdownAudio();
        const t0 = window.setTimeout(() => {
          if (soundOnRef.current) playMidnightHit();
          api.beginCelebration();
          api.celebrate(() => {
            api.setWordShell(true);
          });
        }, 90);
        // 等整段祝福和小羊展示完成后启动循环词库，避免固定延时插队。
        // 持续阶段的频率由引擎按零点后的经过时间平滑调整。
        celebrationTimersRef.current = [t0];
      }
      return;
    }

    api.setCountdownMute(true);
  }, [engineReady, countdown.isCelebrating]);

  // 10 → 1 每秒用烟花火花写出数字
  useEffect(() => {
    if (!engineReady || countdown.isCelebrating || countdown.finalSeconds === null) return;
    const n = countdown.finalSeconds;
    if (lastTickRef.current === n) return;
    lastTickRef.current = n;
    apiRef.current?.launchDigit(n);
  }, [engineReady, countdown.isCelebrating, countdown.finalSeconds]);

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const unlockSound = useCallback(() => {
    if (soundUnlockedRef.current) return;
    soundUnlockedRef.current = true;
    soundOnRef.current = true;
    setSoundOn(true);
    apiRef.current?.setSound(true);
  }, []);

  const handleToggleSound = useCallback(() => {
    soundUnlockedRef.current = true;
    const next = !soundOnRef.current;
    soundOnRef.current = next;
    setSoundOn(next);
    apiRef.current?.setSound(next);
  }, []);

  const handleLaunch = useCallback(() => {
    unlockSound();
    apiRef.current?.launch();
  }, [unlockSound]);

  const handleToggleFullscreen = useCallback(() => {
    const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    void request?.catch((error: unknown) => console.warn('当前浏览器未能切换全屏', error));
  }, []);

  const handleWriteText = useCallback(
    (text: string) => {
      unlockSound();
      apiRef.current?.writeText(text);
    },
    [unlockSound],
  );

  const clearCelebrationTimers = useCallback(() => {
    celebrationTimersRef.current.forEach((id) => window.clearTimeout(id));
    celebrationTimersRef.current = [];
  }, []);

  const handleRestartCountdown = useCallback(() => {
    unlockSound();
    clearCelebrationTimers();
    celebratedRef.current = false;
    lastTickRef.current = null;
    apiRef.current?.resetForCountdown();
    setPreviewing(true);
    setTarget(Date.now() + APP_CONFIG.finalCountdownSeconds * 1000);
  }, [unlockSound, clearCelebrationTimers]);

  const handleSkipToMidnight = useCallback(() => {
    unlockSound();
    clearCelebrationTimers();
    celebratedRef.current = false;
    lastTickRef.current = null;
    apiRef.current?.resetForCountdown();
    setPreviewing(true);
    setTarget(Date.now());
  }, [unlockSound, clearCelebrationTimers]);

  const handleReturnToReal = useCallback(() => {
    clearCelebrationTimers();
    celebratedRef.current = false;
    lastTickRef.current = null;
    apiRef.current?.resetForCountdown();
    setPreviewing(false);
    setTarget(getTargetTimestamp());
  }, [clearCelebrationTimers]);

  useEffect(() => clearCelebrationTimers, [clearCelebrationTimers]);

  const emitAt = useCallback((x: number, y: number) => {
    const api = apiRef.current;
    if (!api) return;
    const now = Date.now();
    if (now - lastLaunchRef.current < 220) return;
    lastLaunchRef.current = now;
    api.launch(x, y);
  }, []);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if ((event.target as HTMLElement).closest('button, input, textarea, select, [role=dialog]')) return;
      unlockSound();
      event.currentTarget.setPointerCapture(event.pointerId);
      pointerDownRef.current = true;
      emitAt(event.clientX, event.clientY);
    },
    [unlockSound, emitAt],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (pointerDownRef.current && !(event.target as HTMLElement).closest('button')) {
        emitAt(event.clientX, event.clientY);
      }
    },
    [emitAt],
  );

  const handlePointerUp = useCallback(() => {
    pointerDownRef.current = false;
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!shouldHandleShortcut(event)) return;
      if (event.code === 'Space') {
        event.preventDefault();
        handleLaunch();
      } else if (event.key.toLowerCase() === 'm') {
        handleToggleSound();
      } else if (event.key.toLowerCase() === 'f') {
        handleToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleLaunch, handleToggleSound, handleToggleFullscreen]);

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-midnight touch-manipulation"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <FireworksHost />
      <OnlineCount />
      {engineError && (
        <button
          type="button"
          className="fixed left-1/2 top-16 z-30 -translate-x-1/2 rounded-xl bg-[#0b1428]/90 px-4 py-2 text-xs text-[#ffe4b8]"
          onClick={() => window.location.reload()}
        >
          烟花加载失败，点击重试
        </button>
      )}

      <main className="relative z-10 flex h-full w-full items-center justify-center pb-10 sm:pb-14">
        {!countdown.isCelebrating && <CountdownStage state={countdown} />}
      </main>

      <ControlBar
        soundOn={soundOn}
        isFullscreen={isFullscreen}
        idle={idle}
        isCelebrating={countdown.isCelebrating}
        previewing={previewing}
        wishWords={wishWords}
        onToggleSound={handleToggleSound}
        onLaunch={handleLaunch}
        onToggleFullscreen={handleToggleFullscreen}
        onWishWordsChange={setWishWords}
        onWriteText={handleWriteText}
        onRestartCountdown={handleRestartCountdown}
        onSkipToMidnight={handleSkipToMidnight}
        onReturnToReal={handleReturnToReal}
      />
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { APP_CONFIG, getTargetTimestamp } from './config';
import { loadFireworksEngine, type FireworksAPI } from './engine/fireworks';
import { useCountdown } from './hooks/useCountdown';
import { useViewport } from './hooks/useViewport';
import { playMidnightHit } from './utils/sound';
import { trackPageView } from './utils/stats';
import { FireworksHost } from './components/FireworksHost';
import { CountdownStage } from './components/CountdownStage';
import { ControlBar } from './components/ControlBar';
import { OnlineCount } from './components/OnlineCount';
import { LandscapeHint } from './components/LandscapeHint';

const WISH_WORDS_KEY = 'ny_wish_words_v2';
const MAX_WISH_WORDS = 8;

function loadWishWords(): string[] {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const hashList = hash.get('w');
  const hashWish = hash.get('m')?.trim().slice(0, 16);

  // #w= 完整词序分享（优先级最高），逗号分隔；兼容旧 #m= 单句分享
  if (hashList) {
    const shared = hashList
      .split(',')
      .map((w) => w.trim().slice(0, 16))
      .filter(Boolean)
      .slice(0, MAX_WISH_WORDS);
    if (shared.length) return shared;
  }

  let list: string[] = [];
  try {
    const raw = window.localStorage.getItem(WISH_WORDS_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed
          .filter((w): w is string => typeof w === 'string')
          .map((w) => w.trim().slice(0, 16))
          .filter(Boolean)
          .slice(0, MAX_WISH_WORDS);
      }
    }
  } catch {
    // 隐私模式或旧数据损坏时回退默认
  }
  if (!list.length) list = [...APP_CONFIG.defaultFinaleWords];
  // #m= 沿用历史语义：替换第二项（默认「新年快乐」）
  if (hashWish) {
    if (list.length >= 2) list[1] = hashWish;
    else list.splice(1, 0, hashWish);
  }
  return list;
}

export default function App() {
  const [target, setTarget] = useState(() => getTargetTimestamp());
  const countdown = useCountdown(target, APP_CONFIG.finalCountdownSeconds);

  const apiRef = useRef<FireworksAPI | null>(null);
  const [engineReady, setEngineReady] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [idle, setIdle] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const viewport = useViewport();
  const [landscapeHintOpen, setLandscapeHintOpen] = useState(false);
  const landscapeDismissedRef = useRef(false);
  const [wishWords, setWishWords] = useState<string[]>(loadWishWords);

  const celebratedRef = useRef(false);
  const lastTickRef = useRef<number | null>(null);
  const celebrationTimersRef = useRef<number[]>([]);
  const soundUnlockedRef = useRef(false);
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
    loadFireworksEngine().then((api) => {
      if (!alive) return;
      apiRef.current = api;
      api.setCountdownMute(true);
      api.setSound(false);
      api.setPace(2000);
      setEngineReady(true);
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
      url.hash = `w=${encodeURIComponent(wishWords.join(','))}`;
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
          if (soundUnlockedRef.current) playMidnightHit();
          api.beginCelebration();
          api.celebrate();
        }, 90);
        // 零点祝福序列约 15 秒走完，之后才启动循环词库，避免插队打乱节奏
        const t1 = window.setTimeout(() => api.setWordShell(true), 16000);
        const t2 = window.setTimeout(() => api.setPace(1400), 16000);
        const t3 = window.setTimeout(() => api.setPace(1800), APP_CONFIG.celebrationPeakMs);
        celebrationTimersRef.current = [t0, t1, t2, t3];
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
    setSoundOn(true);
    apiRef.current?.setSound(true);
  }, []);

  const handleToggleSound = useCallback(() => {
    soundUnlockedRef.current = true;
    setSoundOn((prev) => {
      const next = !prev;
      apiRef.current?.setSound(next);
      return next;
    });
  }, []);

  const handleLaunch = useCallback(() => {
    unlockSound();
    apiRef.current?.launch();
  }, [unlockSound]);

  const handleToggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void document.documentElement.requestFullscreen?.();
    }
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

  // 移动端竖屏时推荐横屏预览；横屏后自动收起，用户关闭后本次会话不再自动弹
  useEffect(() => {
    if (viewport.isMobile && viewport.isPortrait && !landscapeDismissedRef.current) {
      setLandscapeHintOpen(true);
    } else {
      setLandscapeHintOpen(false);
    }
  }, [viewport.isMobile, viewport.isPortrait]);

  const handleCloseLandscape = useCallback(() => {
    landscapeDismissedRef.current = true;
    setLandscapeHintOpen(false);
  }, []);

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
      unlockSound();
      if ((event.target as HTMLElement).closest('button')) return;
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

      <main className="relative z-10 flex h-full w-full items-center justify-center pb-10 sm:pb-14">
        {!countdown.isCelebrating && <CountdownStage state={countdown} />}
      </main>

      <ControlBar
        soundOn={soundOn}
        isFullscreen={isFullscreen}
        idle={idle}
        isCelebrating={countdown.isCelebrating}
        previewing={previewing}
        isMobile={viewport.isMobile}
        isPortrait={viewport.isPortrait}
        wishWords={wishWords}
        onToggleSound={handleToggleSound}
        onLaunch={handleLaunch}
        onToggleFullscreen={handleToggleFullscreen}
        onWishWordsChange={setWishWords}
        onWriteText={handleWriteText}
        onRestartCountdown={handleRestartCountdown}
        onSkipToMidnight={handleSkipToMidnight}
        onReturnToReal={handleReturnToReal}
        onRequestLandscape={() => setLandscapeHintOpen(true)}
      />

      <LandscapeHint open={landscapeHintOpen} onClose={handleCloseLandscape} />
    </div>
  );
}

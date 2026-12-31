import { APP_CONFIG } from '../config';
import { playCountdownBeep, startCountdownRiser, stopCountdownRiser } from '../utils/sound';

/**
 * 烟花引擎 adapter。
 * 底层引擎为 Yvsleyen00941/new-year-countdown 的 fireworks.js（MIT），
 * 纯 JS + Canvas 2D：自带雪村/冰湖实时倒影、六边形网格采样烟花写字、五级 bloom 光晕。
 * 音效则接入本项目的 public/audio/*.mp3（public/newyear/sound.js）。
 * React 层只通过本接口编排，不直接触碰 Canvas 算法。
 */

const ENGINE_SCRIPTS = [
  '/fireworks/shell-types.js',
  '/fireworks/Stage.js',
  '/fireworks/MyMath.js',
  '/fireworks/nian-renderer.js',
  '/newyear/sound.js',
  '/newyear/fireworks.js',
].map((src) => `${src}?v=${__ENGINE_VERSION__}`);

/** 零点后第一分钟保持热闹，随后用半分钟平滑降到持续播放频率。 */
export function getCelebrationPace(elapsedMs: number) {
  const progress = clamp((elapsedMs - APP_CONFIG.celebrationPeakMs) / 30000, 0, 1);
  return {
    lively: 1.15 - progress * 0.5,
    wordInterval: 10000 + progress * 8000,
    lambInterval: 18000 + progress * 14000,
    waveInterval: 9000 + progress * 7000,
    waveSize: progress < 0.5 ? 3 : 2,
  };
}

export interface FireworksAPI {
  setAutoLaunch: (on: boolean) => void;
  stopAuto: () => void;
  setPace: (intervalMs: number) => void;
  setFinale: (on: boolean) => void;
  setWordShell: (on: boolean) => void;
  setSound: (on: boolean) => void;
  setPaused: (on: boolean) => void;
  /** 标记进入倒计时阶段（控制引擎爆炸音静音 + 启动 riser） */
  setCountdownMute: (on: boolean) => void;
  /** 零点瞬间先收掉倒计时音轨，留出 90ms 静音缝隙 */
  endCountdownAudio: () => void;
  /** 立即用烟花在夜空写出自定义文字 */
  writeText: (text: string) => void;
  /** 设置固定开场之后的祝福词顺序（零点序列与循环词库共用） */
  setFinaleWords: (words: string[]) => void;
  launch: (x?: number, y?: number) => void;
  /** 每秒用烟花火花在空中写出 10、9、8…… */
  launchDigit: (text: number | string, opts?: { fontSize?: number; life?: number; y?: number; riseMs?: number }) => void;
  beginCelebration: () => void;
  celebrate: (onComplete?: () => void) => void;
  /** 复位到倒计时状态：清掉零点脚本与残留粒子，供底部「10 秒预览」重放 */
  resetForCountdown: () => void;
  destroy: () => void;
}

interface EngineAPI {
  play: (list: object[], end?: () => void) => void;
  write: (text: string, c: number | number[], hold: number, delay?: number, instant?: boolean, tag?: string, yOffset?: number, fontScale?: number, silent?: boolean) => number;
  launch: (x: number, y: number, kind: string, c: number, delay?: number, then?: (x: number, y: number) => void, scale?: number) => void;
  salvo: (n: number) => void;
  writeOpening: () => void;
  lamb?: (x: number, y: number) => void;
  sound: { set: (on: boolean) => void; on: boolean };
  loop: (v: boolean) => void;
  lively: (v: number) => void;
  pause?: (v: boolean) => void;
  clear: (onlyTag?: string) => void;
  resize: () => void;
  colors: Record<string, number>;
  get size(): [number, number, number];
}

let enginePromise: Promise<FireworksAPI> | null = null;

const scriptLoads = new Map<string, Promise<void>>();

function loadScript(src: string, isReady: () => boolean): Promise<void> {
  if (isReady()) return Promise.resolve();
  const existing = scriptLoads.get(src);
  if (existing) return existing;
  const loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    // 请求已由 preload 并行发起；逐阶段执行，失败时不运行依赖它的脚本。
    script.async = false;
    const timer = window.setTimeout(() => fail('下载超时'), 20000);
    function fail(reason: string) {
      window.clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      script.remove();
      scriptLoads.delete(src);
      reject(new Error(`加载烟花引擎失败（${reason}）: ${src}`));
    }
    script.onload = () => {
      window.clearTimeout(timer);
      if (!isReady()) { fail('初始化未完成'); return; }
      resolve();
    };
    script.onerror = () => fail('网络错误');
    document.body.appendChild(script);
  });
  scriptLoads.set(src, loading);
  return loading;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

async function bootstrap(): Promise<FireworksAPI> {
  window.WISH = { lang: 'zh', theme: 'newyear', year: APP_CONFIG.targetYear };

  // Canvas 使用系统字体；首页不必等待 DOM 的装饰字体下载完成。
  const readyChecks = [
    () => Array.isArray(window.FireworkShells?.types),
    () => typeof window.FireworkStage === 'function',
    () => typeof window.FireworkMath?.random === 'function',
    () => typeof window.NianFireworks?.launch === 'function',
    () => typeof window.NewYearSound?.setEnabled === 'function',
    () => typeof window.Fireworks?.writeOpening === 'function',
  ];
  for (const src of ENGINE_SCRIPTS) {
    const preload = document.createElement('link');
    preload.rel = 'preload'; preload.as = 'script'; preload.href = src;
    document.head.appendChild(preload);
  }
  for (let index = 0; index < ENGINE_SCRIPTS.length; index++) {
    await loadScript(ENGINE_SCRIPTS[index], readyChecks[index]);
  }
  await new Promise((r) => window.requestAnimationFrame(() => r(null)));

  const F = window.Fireworks as EngineAPI | undefined;
  if (!F) throw new Error('烟花引擎未初始化');

  F.loop(true);
  F.lively(0.6);

  let soundEnabled = false;
  let countdownMute = false;
  let celebrating = false;
  let celebrationStartedAt = 0;
  const wordTimer: number[] = [];

  // 零点祝福词顺序由 React 层统一传入，引擎只负责按序播放
  let continuousWordIndex = 0;
  let finaleWords: string[] = [...APP_CONFIG.defaultFinaleWords];

  const applySound = () => {
    // mp3 管理器独立开关：用户开音效后倒计时也能播报秒音轨，
    // 而引擎合成音在倒计时阶段仍保持静音，避免大炮声
    window.NewYearSound?.setEnabled(soundEnabled);
    // 背景烟花在倒计时阶段也保留轻量音效；倒计时数字本身通过 write(..., silent=true) 静音，不放炮
    F.sound.set(soundEnabled);
    if (soundEnabled && countdownMute) {
      startCountdownRiser();
    } else {
      stopCountdownRiser();
    }
  };
  applySound();

  const clearWordTimers = () => {
    while (wordTimer.length) window.clearTimeout(wordTimer.pop());
  };

  const launchWord = () => {
    if (!finaleWords.length) return;
    const C = F.colors;
    const word = finaleWords[continuousWordIndex++ % finaleWords.length];
    const palette = [C.GOLD, C.WHITE, C.PINK, C.AMBER, [C.GOLD, C.WHITE]];
    // 持续阶段直接写字，与烟花、小羊并行，不替换开场脚本或暂停发射。
    F.clear('wish');
    F.write(word, palette[Math.floor(Math.random() * palette.length)], 2.6, 0, true, 'wish', -F.size[1] * 0.12, 0.7);
  };

  const startContinuousShow = () => {
    let nextWord = performance.now() + 3000;
    let nextLamb = performance.now() + 10000;
    let nextWave = performance.now() + 6000;
    const tick = () => {
      if (!celebrating) return;
      const now = performance.now();
      const pace = getCelebrationPace(now - celebrationStartedAt);
      F.lively(pace.lively);
      if (document.hidden) {
        // 返回前台后重新错开事件，不补发后台积累的齐射。
        nextWord = now + pace.wordInterval;
        nextLamb = now + pace.lambInterval;
        nextWave = now + pace.waveInterval;
      } else {
        if (now >= nextWord) { launchWord(); nextWord = now + pace.wordInterval; }
        if (now >= nextLamb) {
          F.lamb?.(F.size[0] * (Math.random() < 0.5 ? 0.38 : 0.62), F.size[2] * 0.43);
          nextLamb = now + pace.lambInterval;
        }
        if (now >= nextWave) { F.salvo(pace.waveSize); nextWave = now + pace.waveInterval; }
      }
      wordTimer[0] = window.setTimeout(tick, 1000);
    };
    tick();
  };

  return {
    setAutoLaunch(on) {
      F.lively(on ? 0.8 : 0);
    },
    stopAuto() {
      F.lively(0);
    },
    setPace(intervalMs) {
      // 原引擎 lively 是「每秒平均发射系数」，与间隔近似成反比
      F.lively(clamp(1400 / Math.max(200, intervalMs), 0.25, 3.2));
    },
    setFinale(on) {
      F.lively(on ? 2.6 : 1.6);
    },
    setWordShell(on) {
      clearWordTimers();
      if (on && celebrating) {
        startContinuousShow();
      }
    },
    setSound(on) {
      soundEnabled = on;
      applySound();
    },
    setPaused(on) {
      F.pause?.(on);
    },
    setCountdownMute(on) {
      countdownMute = on;
      applySound();
    },
    endCountdownAudio() {
      countdownMute = false;
      stopCountdownRiser();
    },
    writeText(text) {
      const clean = Array.from(text.trim()).slice(0, 16).join('');
      if (!clean) return;
      // instant=true + 'wish' 标记：立刻成形，偏上显示避开中央倒数数字，且不被 clear('digit') 清掉
      F.write(clean, F.colors.GOLD, 3.4, 0, true, 'wish', -F.size[1] * 0.12, 0.7);
    },
    setFinaleWords(words) {
      const clean = words.map((w) => Array.from(w.trim()).slice(0, 16).join('')).filter(Boolean).slice(0, 8);
      finaleWords = clean;
      continuousWordIndex = 0;
    },
    launch(x, y) {
      const [W, , ground] = F.size;
      const C = F.colors;
      const kinds = window.FireworkShells?.types;
      if (!kinds?.length) return;
      const palette = [C.GOLD, C.WHITE, C.RED, C.BLUE, C.PINK, C.MINT, C.VIOLET];
      F.launch(
        clamp(x ?? W * (0.2 + Math.random() * 0.6), 40, W - 40),
        clamp(y ?? ground * (0.2 + Math.random() * 0.32), 50, ground - 40),
        kinds[Math.floor(Math.random() * kinds.length)],
        palette[Math.floor(Math.random() * palette.length)],
        0,
      );
    },
    launchDigit(text) {
      const C = F.colors;
      const n = Number(text);
      const color = !Number.isNaN(n) ? (n <= 3 ? C.RED : n % 2 ? C.GOLD : C.WHITE) : C.GOLD;
      // 每秒短 beep 报秒（最后 3 秒加低频心跳），零点后仍由引擎播放原有烟花音效
      if (soundEnabled && !Number.isNaN(n)) {
        playCountdownBeep(n);
      }
      F.clear('digit');
      F.lively(0.25);
      // instant=true：直接在天空上方炸开，火花飞向数字笔画点；上移 10% 画面高度、字号 1.5 倍
      F.write(String(text), color, 0.42, 0, true, 'digit', -F.size[1] * 0.1, 1.5, true);
    },
    beginCelebration() {
      celebrating = true;
      celebrationStartedAt = performance.now();
      countdownMute = false;
      applySound();
      F.clear();
      F.lively(3.2);
      F.salvo(9);
    },
    celebrate(onComplete) {
      celebrating = true;
      countdownMute = false;
      applySound();
      const C = F.colors;
      const palette = [C.GOLD, C.WHITE, C.PINK, C.AMBER, C.VIOLET];

      // 全部按用户自定义顺序逐条绽放，统一停留与切换节奏
      const custom = finaleWords;
      const words: Array<{ text: string; hold: number; wait: number; color: number | number[] }> = custom.map(
        (w, i) => ({
          text: w,
          hold: 1.35,
          wait: 1.9,
          color: i === 0 ? C.GOLD : i === 1 ? [C.WHITE, C.GOLD] : palette[i % palette.length],
        }),
      );

      // 用 call + wait 精确控时：instant 直出避开引擎默认 1.95s 升空/收尾，每条同时配混合齐射
      const script: object[] = [];
      {
        script.push({
          call: () => {
            F.clear('wish');
            F.writeOpening();
            F.salvo(9);
          },
          wait: 3.0,
        });
        const [W, , ground] = F.size;
        script.push({ call: () => F.lamb?.(W * 0.5, ground * 0.43), wait: 0.45 });
      }
      const lambSlots = new Set([Math.ceil(words.length / 2) - 1, words.length - 1]);
      words.forEach((w, i) => {
        script.push({
          call: () => {
            F.clear('wish');
            F.write(w.text, w.color, w.hold, 0, true, 'wish', -F.size[1] * 0.12, 0.7);
            F.salvo(i % 2 === 0 ? 9 : 7);
          },
          wait: w.wait,
        });
        // 中段与结尾各加一只；祝福较少时去重，避免连续重复。
        if (lambSlots.has(i)) {
          script.push({
            call: () => F.lamb?.(F.size[0] * 0.5, F.size[2] * 0.43),
            wait: 0.45,
          });
        }
      });
      script.push({ salvo: 9, wait: 2.0 });

      F.loop(false);
      F.play(script, () => {
        F.play([]);
        F.loop(true);
        F.lively(2.0);
        onComplete?.();
      });
    },
    resetForCountdown() {
      celebrating = false;
      clearWordTimers();
      F.play([]);
      F.loop(true);
      F.clear();
      F.lively(0.25);
      countdownMute = true;
      applySound();
    },
    destroy() {
      clearWordTimers();
      stopCountdownRiser();
      F.pause?.(true);
    },
  };
}

export function loadFireworksEngine(): Promise<FireworksAPI> {
  if (!enginePromise) {
    enginePromise = bootstrap().catch((error: unknown) => {
      enginePromise = null;
      throw error;
    });
  }
  return enginePromise;
}

import { APP_CONFIG } from '../config';
import { playCountdownBeep, startCountdownRiser, stopCountdownRiser } from '../utils/sound';

/**
 * 烟花引擎 adapter。
 * 底层引擎为 Yvsleyen00941/new-year-countdown 的 fireworks.js（MIT），
 * 纯 JS + Canvas 2D：自带雪村/冰湖实时倒影、六边形网格采样烟花写字、五级 bloom 光晕。
 * 音效则接入本项目的 public/audio/*.mp3（public/newyear/sound.js）。
 * React 层只通过本接口编排，不直接触碰 Canvas 算法。
 */

const ENGINE_SCRIPTS = ['/newyear/sound.js', '/newyear/fireworks.js'];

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
  /** 设置 2027 之后的祝福词顺序（零点序列与循环词库共用） */
  setFinaleWords: (words: string[]) => void;
  launch: (x?: number, y?: number) => void;
  /** 每秒用烟花火花在空中写出 10、9、8…… */
  launchDigit: (text: number | string, opts?: { fontSize?: number; life?: number; y?: number; riseMs?: number }) => void;
  beginCelebration: () => void;
  celebrate: () => void;
  /** 复位到倒计时状态：清掉零点脚本与残留粒子，供底部「10 秒预览」重放 */
  resetForCountdown: () => void;
  destroy: () => void;
}

interface EngineAPI {
  play: (list: object[], end?: () => void) => void;
  write: (text: string, c: number | number[], hold: number, delay?: number, instant?: boolean, tag?: string, yOffset?: number, fontScale?: number, silent?: boolean) => number;
  launch: (x: number, y: number, kind: string, c: number, delay?: number, then?: (x: number, y: number) => void, scale?: number) => void;
  salvo: (n: number) => void;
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

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = false;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`加载烟花引擎脚本失败: ${src}`));
    document.body.appendChild(script);
  });
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

async function bootstrap(): Promise<FireworksAPI> {
  window.WISH = { lang: 'zh', theme: 'newyear' };

  try {
    await document.fonts.ready;
  } catch {
    // 字体失败时降级系统字体
  }

  for (const src of ENGINE_SCRIPTS) {
    await loadScript(src);
  }
  await new Promise((r) => window.requestAnimationFrame(() => r(null)));

  const F = window.Fireworks as EngineAPI | undefined;
  if (!F) throw new Error('烟花引擎未初始化');

  F.loop(true);
  F.lively(0.6);

  let soundEnabled = false;
  let countdownMute = false;
  let celebrating = false;
  const wordTimer: number[] = [];

  // 零点祝福词顺序由 React 层统一传入，引擎只负责按序播放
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
    const C = F.colors;
    const words = finaleWords.length ? finaleWords : [APP_CONFIG.headline];
    const word = words[Math.floor(Math.random() * words.length)];
    const palette = [C.GOLD, C.WHITE, C.PINK, C.AMBER, [C.GOLD, C.WHITE]];
    const color = palette[Math.floor(Math.random() * palette.length)];
    F.loop(false);
    F.play([
      { words: word, c: color, hold: 3.0, yOffset: -F.size[1] * 0.12, fontScale: 0.7 },
      { salvo: 5, wait: 1.6 },
    ], () => {
      F.play([]);
      F.loop(true);
    });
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
        wordTimer.push(window.setInterval(launchWord, 14000));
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
      const clean = text.trim().slice(0, 16);
      if (!clean) return;
      // instant=true + 'wish' 标记：立刻成形，偏上显示避开中央倒数数字，且不被 clear('digit') 清掉
      F.write(clean, F.colors.GOLD, 3.4, 0, true, 'wish', -F.size[1] * 0.12, 0.7);
    },
    setFinaleWords(words) {
      const clean = words.map((w) => w.trim().slice(0, 16)).filter(Boolean).slice(0, 8);
      finaleWords = clean.length ? clean : [...APP_CONFIG.defaultFinaleWords];
    },
    launch(x, y) {
      const [W, , ground] = F.size;
      const C = F.colors;
      const kinds = ['peony', 'twin', 'willow', 'ring', 'snowflake', 'crackle'];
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
      countdownMute = false;
      applySound();
      F.clear();
      F.lively(3.2);
      F.salvo(9);
    },
    celebrate() {
      celebrating = true;
      countdownMute = false;
      applySound();
      const C = F.colors;
      const palette = [C.GOLD, C.WHITE, C.PINK, C.AMBER, C.VIOLET];

      // 全部按用户自定义顺序逐条绽放；第一项沿用「约 1 秒快速亮起」节奏
      const custom = finaleWords.length ? finaleWords : [...APP_CONFIG.defaultFinaleWords];
      const words: Array<{ text: string; hold: number; wait: number; color: number | number[] }> = custom.map(
        (w, i) => ({
          text: w,
          hold: i === 0 ? 0.7 : i === 1 ? 1.5 : 1.35,
          wait: i === 0 ? 1.3 : i === 1 ? 2.0 : 1.9,
          color: i === 0 ? C.GOLD : i === 1 ? [C.WHITE, C.GOLD] : palette[i % palette.length],
        }),
      );

      // 用 call + wait 精确控时：instant 直出避开引擎默认 1.95s 升空/收尾，每条同时配齐射
      const script: object[] = words.map((w, i) => ({
        call: () => {
          F.clear('wish');
          F.write(w.text, w.color, w.hold, 0, true, 'wish', -F.size[1] * 0.12, 0.7);
          F.salvo(i % 2 === 0 ? 9 : 7);
        },
        wait: w.wait,
      }));
      script.push({ salvo: 9, wait: 2.0 });

      F.loop(false);
      F.play(script, () => {
        F.play([]);
        F.loop(true);
        F.lively(2.0);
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
    enginePromise = bootstrap();
  }
  return enginePromise;
}

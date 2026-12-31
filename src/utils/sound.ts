/**
 * 跨年倒计时音效（纯 Web Audio 合成，无外部音频文件）：
 * ① 10→1 每秒一记干净等音高短 beep（「嘣嘣嘣」，无加速铺垫、无心跳）
 * ② 零点前留 90ms 缝隙，再由 playMidnightHit() 一记长 beep + sub boom 撞进齐射
 */

let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined' || !window.NewYearSound?.enabled) return null;
  // 优先复用 mp3 音效管理器的 AudioContext：已由用户手势解锁，且避免多 Context 在 iOS Safari 受限
  const shared = window.NewYearSound?.ctx;
  if (shared) {
    if (shared.state === 'suspended') void shared.resume().catch((error: unknown) => console.warn('恢复倒计时音效失败', error));
    return shared;
  }
  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch((error: unknown) => console.warn('恢复倒计时音效失败', error));
  }
  return ctx;
}

/** 已停用加速铺垫音：倒计时只保留纯粹的每秒报秒短音 */
export function startCountdownRiser(): void {
  // no-op：保留导出以兼容既有调用
}

/** 已停用加速铺垫音 */
export function stopCountdownRiser(): void {
  // no-op：保留导出以兼容既有调用
}

/** 每秒报秒短音：固定音高、约 0.09s、无尾音，无升调与心跳 */
export function playCountdownBeep(_remaining: number): void {
  const audio = getContext();
  if (!audio || audio.state !== 'running') return;
  const now = audio.currentTime + 0.005;
  const freq = 987.77;
  const peak = 0.16;

  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peak, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(now);
  osc.stop(now + 0.11);

  // 轻微的二次谐波让短音更清晰，像电子计时器的「嘀」而非纯正弦闷响
  const harm = audio.createOscillator();
  const harmGain = audio.createGain();
  harm.type = 'sine';
  harm.frequency.setValueAtTime(freq * 2, now);
  harmGain.gain.setValueAtTime(0.0001, now);
  harmGain.gain.exponentialRampToValueAtTime(peak * 0.18, now + 0.004);
  harmGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
  harm.connect(harmGain);
  harmGain.connect(audio.destination);
  harm.start(now);
  harm.stop(now + 0.07);
}

/** 零点置零冲击：一记长 beep + 30–80Hz 低频 sub，撞进齐射 */
export function playMidnightHit(): void {
  const audio = getContext();
  if (!audio || audio.state !== 'running') return;
  const now = audio.currentTime + 0.005;

  [1046.5, 1567.98].forEach((freq, i) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(i === 0 ? 0.24 : 0.09, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.66);
  });

  const sub = audio.createOscillator();
  const subGain = audio.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(76, now);
  sub.frequency.exponentialRampToValueAtTime(32, now + 0.55);
  subGain.gain.setValueAtTime(0.0001, now);
  subGain.gain.exponentialRampToValueAtTime(0.55, now + 0.018);
  subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
  sub.connect(subGain);
  subGain.connect(audio.destination);
  sub.start(now);
  sub.stop(now + 0.82);
}

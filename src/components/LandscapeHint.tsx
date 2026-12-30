import { useEffect, useState } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
}

type LockState = 'idle' | 'trying' | 'done' | 'unsupported';

/**
 * 移动端竖屏横屏引导：
 * 普通网页无法直接旋转硬件屏幕；Android Chrome 需要先进入全屏才能调用
 * screen.orientation.lock('landscape')，iOS Safari 不支持该 API，需明确提示手动横屏。
 */
export function LandscapeHint({ open, onClose }: Props) {
  const [state, setState] = useState<LockState>('idle');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!open) return;
    setState('idle');
    setMessage('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const tryLock = async () => {
    setState('trying');
    setMessage('');
    const doc = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (type: string) => Promise<void>;
    };

    try {
      // 先进入全屏：Android Chrome 等非全屏场景调用 orientation.lock 会直接拒绝
      if (!document.fullscreenElement) {
        if (typeof doc.requestFullscreen === 'function') {
          await doc.requestFullscreen();
        } else if (typeof doc.webkitRequestFullscreen === 'function') {
          await doc.webkitRequestFullscreen();
        }
      }
      if (typeof orientation?.lock === 'function') {
        await orientation.lock('landscape');
        setState('done');
        onClose();
        // 极少数设备锁定 API 成功但屏幕未转，兜底再同步一次视口
        window.setTimeout(() => window.dispatchEvent(new Event('resize')), 260);
        return;
      }
      setState('unsupported');
      setMessage('当前浏览器不支持自动旋转：请关闭手机「旋转锁定」，再横过来即可');
    } catch {
      setState('unsupported');
      setMessage('浏览器限制了自动旋转：请关闭手机「旋转锁定」，再横过来即可');
    }
  };

  const label =
    state === 'trying' ? '正在切换…' : state === 'done' ? '已切换横屏' : '进入全屏并横屏';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#040814]/80 px-6 backdrop-blur-md"
      onPointerDown={(e) => e.stopPropagation()}
      role="dialog"
      aria-label="横屏预览建议"
    >
      <div className="w-full max-w-xs rounded-3xl border border-[#c9dcff]/20 bg-[#0b1428]/90 p-7 text-center text-[#e6efff] shadow-[0_24px_80px_rgba(0,0,0,0.6)]">
        <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-2xl border border-[#e8c27a]/30 bg-[#e8c27a]/10">
          <svg width="44" height="44" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <rect
              x="14"
              y="6"
              width="20"
              height="36"
              rx="3"
              stroke="#e8c27a"
              strokeWidth="2"
              strokeOpacity="0.85"
            />
            <circle cx="24" cy="38" r="1.5" fill="#e8c27a" fillOpacity="0.8" />
            <path
              d="M8 24a16 16 0 0 1 5-11.5"
              stroke="#e8c27a"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path d="M8 17v-5h5" stroke="#e8c27a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path
              d="M40 24a16 16 0 0 1-5 11.5"
              stroke="#e8c27a"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path d="M40 31v5h-5" stroke="#e8c27a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        <div className="text-sm font-light tracking-[0.22em] text-[#ffe4b8]">横屏预览推荐</div>
        <p className="mt-3 text-xs leading-relaxed text-white/55">
          将手机旋转至横屏，夜空烟花、粒子祝福与湖面倒影会完整呈现
        </p>
        {message && (
          <p className="mt-3 rounded-xl border border-[#e8c27a]/25 bg-[#e8c27a]/10 px-3 py-2 text-[11px] leading-relaxed text-[#ffe4b8]">
            {message}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={state === 'trying'}
            className="rounded-xl border border-[#e8c27a]/60 bg-[#e8c27a]/20 px-4 py-2.5 text-xs tracking-[0.18em] text-[#ffe4b8] transition active:scale-95 disabled:opacity-60"
            onClick={tryLock}
          >
            {label}
          </button>
          <button
            type="button"
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs tracking-[0.18em] text-white/65 transition active:scale-95"
            onClick={onClose}
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
}

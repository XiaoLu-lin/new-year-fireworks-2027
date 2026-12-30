import { APP_CONFIG } from '../config';

/**
 * 零点后中央完全留空，把整个画面交给烟花与文字烟花；
 * 仅在顶部保留一行极淡的年份祝福，不遮挡绽放区域。
 */
export function CelebrationOverlay() {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-6 z-10 flex justify-center px-4 text-center select-none sm:top-8">
      <span className="soft-fade-in text-[10px] sm:text-xs font-light tracking-[0.4em] text-[#ffe4b8]/45">
        {APP_CONFIG.targetYear} · {APP_CONFIG.zodiacName} · {APP_CONFIG.subtitle}
      </span>
    </div>
  );
}

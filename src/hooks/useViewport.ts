import { useEffect, useState } from 'react';

export interface ViewportInfo {
  /** 手机（含小屏触控设备） */
  isMobile: boolean;
  /** iPad / 平板 */
  isTablet: boolean;
  /** 竖屏（高度大于宽度） */
  isPortrait: boolean;
  /** 触控设备 */
  isTouch: boolean;
}

/** 优先用 screen.orientation.type 判定，兼容 iOS Safari 旋转后 innerWidth/innerHeight 更新滞后 */
function portraitNow(w: number, h: number): boolean {
  const type = screen.orientation?.type;
  if (type === 'portrait-primary' || type === 'portrait-secondary') return true;
  if (type === 'landscape-primary' || type === 'landscape-secondary') return false;
  return h > w;
}

function detect(): ViewportInfo {
  if (typeof window === 'undefined') {
    return { isMobile: false, isTablet: false, isPortrait: false, isTouch: false };
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  const ua = navigator.userAgent;
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  // iPadOS 13+ 的 UA 伪装成 Mac，但 maxTouchPoints > 1 是可靠特征
  const isIPad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isTablet = isIPad || (isTouch && Math.min(w, h) >= 720);
  const isMobile = !isTablet && (isTouch || Math.min(w, h) < 640);
  return { isMobile, isTablet, isPortrait: portraitNow(w, h), isTouch };
}

/** 监听窗口尺寸与屏幕旋转，供移动端 / iPad 适配与横屏引导使用 */
export function useViewport(): ViewportInfo {
  const [info, setInfo] = useState<ViewportInfo>(detect);

  useEffect(() => {
    let timer: number | undefined;
    const sync = () => setInfo(detect());
    // iOS Safari 在 orientationchange 时 innerWidth/innerHeight 可能仍是旧值，补一次延迟同步
    const syncDeferred = () => {
      sync();
      window.clearTimeout(timer);
      timer = window.setTimeout(sync, 240);
    };
    window.addEventListener('resize', syncDeferred);
    window.addEventListener('orientationchange', syncDeferred);
    screen.orientation?.addEventListener?.('change', syncDeferred);
    window.visualViewport?.addEventListener?.('resize', syncDeferred);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', syncDeferred);
      window.removeEventListener('orientationchange', syncDeferred);
      screen.orientation?.removeEventListener?.('change', syncDeferred);
      window.visualViewport?.removeEventListener?.('resize', syncDeferred);
    };
  }, []);

  return info;
}

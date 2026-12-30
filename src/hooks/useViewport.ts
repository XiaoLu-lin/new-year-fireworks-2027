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
  return { isMobile, isTablet, isPortrait: h > w, isTouch };
}

/** 监听窗口尺寸与屏幕旋转，供移动端 / iPad 适配与横屏引导使用 */
export function useViewport(): ViewportInfo {
  const [info, setInfo] = useState<ViewportInfo>(detect);

  useEffect(() => {
    const sync = () => setInfo(detect());
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
    };
  }, []);

  return info;
}

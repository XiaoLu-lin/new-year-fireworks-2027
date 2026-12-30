import { memo } from 'react';

/**
 * 底层烟花引擎所需的 DOM 骨架。
 * Yvsleyen00941/new-year-countdown 的 fireworks.js 在加载时同步 querySelector
 * 取得 #scene（静态村庄/湖面）与 #fx（实时烟花/倒影），因此必须预先存在。
 */
function FireworksHostComponent() {
  return (
    <div className="fireworks-engine-host" aria-hidden="true">
      <div className="stage" id="stage">
        <canvas id="scene" aria-hidden="true" />
        <canvas id="fx" aria-hidden="true" />
      </div>
    </div>
  );
}

export const FireworksHost = memo(FireworksHostComponent);

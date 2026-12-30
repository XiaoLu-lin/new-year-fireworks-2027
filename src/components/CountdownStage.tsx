import { APP_CONFIG } from '../config';
import type { CountdownState } from '../hooks/useCountdown';

interface Props {
  state: CountdownState;
}

/**
 * 倒计时阶段：
 * - 平时在画面中央展示「距离元旦」的真实 天/时/分/秒（细体大字，醒目不压抑）
 * - 进入最后 10 秒时淡出，把夜空完全交给烟花写出的 10 → 1
 * - 仅保留最后 3 秒的暗角张力层
 */
export function CountdownStage({ state }: Props) {
  const { days, hours, minutes, seconds, finalSeconds, isCelebrating } = state;
  if (isCelebrating) return null;
  const isTension = finalSeconds !== null && finalSeconds <= 3;
  const showRealClock = finalSeconds === null;

  // 固定 4 组（天/时/分/秒），跨天也不改变布局；每位数字用等宽占位，杜绝宽度抖动
  const units = [
    { value: days, label: '天' },
    { value: hours, label: '时' },
    { value: minutes, label: '分' },
    { value: seconds, label: '秒' },
  ];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      <div
        className={`tension-edge pointer-events-none fixed inset-0 z-[2] transition-opacity duration-700 ${isTension ? 'opacity-100' : 'opacity-0'}`}
      />

      <div
        className={`pointer-events-none absolute inset-0 z-[3] flex flex-col items-center justify-center pb-[28vh] transition-all duration-700 ${
          showRealClock ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
        }`}
      >
        <div className="text-[11px] font-light tracking-[0.34em] text-[#e8c27a]/80 sm:text-sm sm:tracking-[0.4em]">
          距离 {APP_CONFIG.targetYear} 元旦
        </div>

        <div className="mt-4 flex items-end gap-2 sm:mt-5 sm:gap-6">
          {units.map((unit, index) => (
            <div key={unit.label} className="flex items-end gap-2 sm:gap-6">
              <div className="flex flex-col items-center">
                <span className="block w-[1.15em] text-center font-['Oswald','Quicksand',sans-serif] text-[clamp(44px,12vw,68px)] font-extralight leading-none tabular-nums tracking-[0.02em] text-white/92 drop-shadow-[0_0_32px_rgba(232,194,122,0.32)] sm:text-[clamp(64px,9.5vw,132px)]">
                  {String(unit.value).padStart(2, '0')}
                </span>
                <span className="mt-2 w-[1.15em] text-center text-[10px] font-light tracking-[0.22em] text-white/45 sm:mt-2.5 sm:text-sm sm:tracking-[0.28em]">
                  {unit.label}
                </span>
              </div>
              {index < units.length - 1 && (
                <span className="mb-5 inline-block w-[0.4em] text-center font-['Oswald',sans-serif] text-xl font-extralight text-[#e8c27a]/45 sm:mb-10 sm:text-5xl">
                  :
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

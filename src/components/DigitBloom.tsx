import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

interface Props {
  number: number;
}

/**
 * 倒计时数字：在中央从「没有」由浅到深慢慢绽放，停留后柔和淡出至「没有」，
 * 下一秒再换下一个数字；背后由烟花引擎同步绽放一朵烟花。
 */
export function DigitBloom({ number }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const tl = gsap.timeline();
      tl.fromTo(
        '.digit-bloom',
        { opacity: 0, scale: 0.85, filter: 'blur(12px) brightness(0.6)' },
        { opacity: 1, scale: 1, filter: 'blur(0px) brightness(1.15)', duration: 0.45, ease: 'power2.out' },
      )
        .to('.digit-bloom', { filter: 'brightness(1)', duration: 0.15 }, '-=0.1')
        .to(
          '.digit-bloom',
          { opacity: 0, scale: 1.1, filter: 'blur(6px)', duration: 0.3, ease: 'power2.in' },
          '+=0.12',
        );
    },
    { scope: rootRef },
  );

  return (
    <div ref={rootRef} className="pointer-events-none fixed inset-0 z-[12] select-none">
      <div className="absolute left-1/2" style={{ top: '42%', transform: 'translate(-50%, -50%)' }}>
        <div className="digit-bloom digit-neon">{number}</div>
      </div>
    </div>
  );
}

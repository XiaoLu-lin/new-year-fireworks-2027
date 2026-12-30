import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

interface Props {
  onDone: () => void;
}

/**
 * 零点后「2027」主视觉：直接使用用户提供的逐笔绘制动图（3 秒一笔一笔写完），
 * 这里只负责柔和入场、停留与淡出，把中央交还给烟花。
 */
export function YearReveal({ onDone }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const tl = gsap.timeline({ onComplete: onDone });
      tl.fromTo(
        '.year-2027-wrap',
        { opacity: 0, scale: 1.04, filter: 'blur(4px)' },
        { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.6, ease: 'power2.out', delay: 0.3 },
      ).to(
        '.year-2027-wrap',
        { opacity: 0, scale: 1.04, filter: 'blur(5px)', duration: 1.8, ease: 'power2.inOut' },
        '+=6.0',
      );
    },
    { scope: rootRef },
  );

  return (
    <div
      ref={rootRef}
      className="pointer-events-none fixed inset-0 z-[15] flex items-center justify-center px-4 select-none"
      style={{ filter: 'drop-shadow(0 12px 48px rgba(255, 160, 40, 0.3))' }}
      aria-label="2027 新年快乐"
    >
      <div className="year-2027-wrap relative w-[min(88vw,1040px)]">
        <img src="/images/year-2027-draw.webp" alt="2027" className="block h-auto w-full" />
      </div>
    </div>
  );
}

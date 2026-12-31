import { useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../config';

interface Props {
  soundOn: boolean;
  isFullscreen: boolean;
  idle: boolean;
  isCelebrating: boolean;
  previewing: boolean;
  wishWords: string[];
  onToggleSound: () => void;
  onLaunch: () => void;
  onToggleFullscreen: () => void;
  onWishWordsChange: (words: string[]) => void;
  onWriteText: (text: string) => void;
  onRestartCountdown: () => void;
  onSkipToMidnight: () => void;
  onReturnToReal: () => void;
}

const btnClass =
  'pointer-events-auto flex items-center gap-1 rounded-full border border-[#c9dcff]/25 bg-[#0b1428]/55 px-2.5 py-1.5 text-[10px] tracking-[0.06em] text-[#e6efff]/85 backdrop-blur-md transition hover:border-[#c9dcff]/65 hover:bg-[#142240]/75 hover:text-white active:scale-95 sm:gap-2 sm:px-4 sm:py-2 sm:text-xs sm:tracking-[0.14em]';

const MAX_WORDS = 8;

export function ControlBar({
  soundOn,
  isFullscreen,
  idle,
  isCelebrating,
  previewing,
  wishWords,
  onToggleSound,
  onLaunch,
  onToggleFullscreen,
  onWishWordsChange,
  onWriteText,
  onRestartCountdown,
  onSkipToMidnight,
  onReturnToReal,
}: Props) {
  const [wishOpen, setWishOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const copyTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);
  useEffect(() => {
    if (!wishOpen) return;
    const viewport = window.visualViewport;
    const update = () => {
      const height = viewport?.height ?? window.innerHeight;
      document.documentElement.style.setProperty('--visual-height', `${height}px`);
      setKeyboardInset(Math.max(0, window.innerHeight - height - (viewport?.offsetTop ?? 0)));
    };
    update();
    inputRef.current?.focus({ preventScroll: true });
    inputRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    return () => {
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
      document.documentElement.style.removeProperty('--visual-height');
      toggleRef.current?.focus({ preventScroll: true });
    };
  }, [wishOpen]);

  const copyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setCopyError(false);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1800);
    } catch (error) {
      // 非安全上下文或权限被拒时，用户仍可直接复制地址栏。
      console.warn('复制祝福链接失败', error);
      setCopyError(true);
    }
  };

  const move = (index: number, delta: number) => {
    const next = index + delta;
    if (next < 0 || next >= wishWords.length) return;
    const list = [...wishWords];
    [list[index], list[next]] = [list[next], list[index]];
    onWishWordsChange(list);
  };

  const remove = (index: number) => {
    onWishWordsChange(wishWords.filter((_, i) => i !== index));
  };

  const add = () => {
    const clean = draft.trim().slice(0, 16);
    if (!clean || wishWords.length >= MAX_WORDS) return;
    onWishWordsChange([...wishWords, clean]);
    setDraft('');
    onWriteText(clean);
  };

  const isDefault = wishWords.join('|') === APP_CONFIG.defaultFinaleWords.join('|');

  return (
    <>
      <div
        className="control-bar pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-end justify-end gap-2 px-3 pb-3 sm:justify-between sm:gap-3 sm:px-8 sm:pb-7"
        data-idle={idle && !wishOpen ? 'true' : 'false'}
        style={wishOpen ? { bottom: keyboardInset } : undefined}
      >
        <div className="hidden text-[10px] font-light tracking-[0.16em] text-white/35 sm:block">
          {previewing ? (
            <span className="text-[#ffe4b8]/70">预览模式 · 可随时返回真实倒计时</span>
          ) : isCelebrating ? (
            <span>烟花持续绽放 · 点击或拖动夜空可追加</span>
          ) : (
            <span>距离元旦 · 最后 10 秒烟花倒数</span>
          )}
        </div>

        <div className="relative flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          {previewing && (
            <button
              type="button"
              className={`${btnClass} border-[#e8c27a]/70 bg-[#e8c27a]/20 text-[#ffe4b8]`}
              onClick={onReturnToReal}
              title="返回真实的元旦倒计时"
            >
              <span className="text-xs leading-none sm:text-sm">↩</span>
              <span>真实倒计时</span>
            </button>
          )}
          <button
            type="button"
            className={`${btnClass} border-[#e8c27a]/45 text-[#ffe4b8]/90`}
            onClick={onRestartCountdown}
            title="重放 10 秒倒计时"
          >
            <span className="text-xs leading-none sm:text-sm">↺</span>
            <span>10 秒预览</span>
          </button>
          <button
            type="button"
            className={`${btnClass} border-[#e8c27a]/30`}
            onClick={onSkipToMidnight}
            title="直接查看零点烟花与祝福"
          >
            <span className="text-xs leading-none sm:text-sm">⏭</span>
            <span>零点预览</span>
          </button>

          {wishOpen && (
            <div
              className="wish-panel pointer-events-auto absolute bottom-full right-0 mb-3 w-[min(360px,calc(100vw-24px))] rounded-2xl border border-[#c9dcff]/25 bg-[#0b1428]/90 p-4 text-[#e6efff] shadow-[0_20px_60px_rgba(0,0,0,0.5)] backdrop-blur-xl"
              ref={panelRef}
              role="dialog"
              aria-modal="false"
              aria-label="编辑祝福词"
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === 'Escape') { event.preventDefault(); setWishOpen(false); }
                if (event.key === 'Tab') {
                  const focusable = panelRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)');
                  const first = focusable?.[0], last = focusable?.[focusable.length - 1];
                  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
                  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
                }
              }}
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs tracking-[0.18em] text-[#ffe4b8]/90">祝福词顺序</span>
                <button
                  type="button"
                  className="text-xs text-white/40 transition hover:text-white"
                  onClick={() => setWishOpen(false)}
                  aria-label="关闭"
                >
                  ✕
                </button>
              </div>

              <div className="mb-3 rounded-xl border border-[#e8c27a]/25 bg-[#e8c27a]/10 px-3 py-2 text-center text-sm text-[#ffe4b8]">
                <div>{APP_CONFIG.targetYear}</div>
                <div>新年快乐</div>
                <div className="mt-1 text-[10px] text-white/40">固定开场 · 同时绽放</div>
              </div>
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                {wishWords.length === 0 && (
                  <div className="py-3 text-center text-xs text-white/35">还没有祝福词，下面添加一个</div>
                )}
                {wishWords.map((word, i) => (
                  <div
                    key={`${i}-${word}`}
                    className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5"
                  >
                    <span className="w-4 shrink-0 text-[10px] tabular-nums text-[#e8c27a]/60">{i + 1}</span>
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate text-left text-sm text-white/85 transition hover:text-[#ffe4b8]"
                      onClick={() => onWriteText(word)}
                      title="点一下立即放上天预览"
                    >
                      {word}
                    </button>
                    <button
                      type="button"
                      className="shrink-0 px-1 text-xs text-white/40 transition hover:text-white disabled:opacity-20"
                      onClick={() => move(i, -1)}
                      disabled={i === 0}
                      title="上移"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="shrink-0 px-1 text-xs text-white/40 transition hover:text-white disabled:opacity-20"
                      onClick={() => move(i, 1)}
                      disabled={i === wishWords.length - 1}
                      title="下移"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="shrink-0 px-1 text-xs text-white/35 transition hover:text-[#ff9a9a]"
                      onClick={() => remove(i)}
                      title="删除"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  ref={inputRef}
                  aria-label="新祝福词"
                  value={draft}
                  maxLength={16}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); add(); }
                    if (e.key === 'Escape') setWishOpen(false);
                  }}
                  placeholder="输入新祝福词"
                  className="min-w-0 flex-1 rounded-xl border border-[#c9dcff]/25 bg-[#050b1a]/70 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#e8c27a]/70"
                />
                <button
                  type="button"
                  className="shrink-0 rounded-xl border border-[#e8c27a]/50 bg-[#e8c27a]/20 px-3 py-2 text-xs tracking-[0.1em] text-[#ffe4b8] transition hover:bg-[#e8c27a]/35 disabled:opacity-35"
                  onClick={add}
                  disabled={!draft.trim() || wishWords.length >= MAX_WORDS}
                >
                  添加
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <p className="text-[10px] leading-relaxed text-white/35">
                  固定开场后，按以下顺序逐条绽放；点词可预览
                </p>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    className="text-[10px] text-[#e8c27a]/80 transition hover:text-[#ffe4b8]"
                    onClick={() => void copyShareLink()}
                  >
                    {copied ? '已复制 ✓' : copyError ? '复制失败，请复制地址栏' : '复制分享链接'}
                  </button>
                  {!isDefault && (
                    <button
                      type="button"
                      className="text-[10px] text-white/35 transition hover:text-[#ffe4b8]"
                      onClick={() => onWishWordsChange([...APP_CONFIG.defaultFinaleWords])}
                    >
                      恢复默认
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            className={`${btnClass} ${isDefault ? '' : 'border-[#e8c27a]/55 text-[#ffe4b8]'}`}
            onClick={() => setWishOpen((v) => !v)}
            ref={toggleRef}
            aria-expanded={wishOpen}
            title="自定义祝福词与顺序"
          >
            <span className="text-xs leading-none sm:text-sm">✎</span>
            <span>写祝福</span>
          </button>
          <button type="button" className={btnClass} onClick={onToggleSound} aria-pressed={soundOn} title="快捷键 M">
            <span className="text-xs leading-none sm:text-sm">{soundOn ? '♪' : '×'}</span>
            <span>{soundOn ? '音效开' : '音效关'}</span>
          </button>
          <button type="button" className={btnClass} onClick={onLaunch} title="快捷键 空格">
            <span className="text-xs leading-none sm:text-sm">✦</span>
            <span>放一发</span>
          </button>
          <button type="button" className={btnClass} onClick={onToggleFullscreen} title="快捷键 F">
            <span className="text-xs leading-none sm:text-sm">{isFullscreen ? '⤡' : '⤢'}</span>
            <span>{isFullscreen ? '退出全屏' : '全屏'}</span>
          </button>
        </div>
      </div>

      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex justify-center pt-5 sm:pt-7">
        <div className="h-px w-24 hairline" />
      </div>
    </>
  );
}

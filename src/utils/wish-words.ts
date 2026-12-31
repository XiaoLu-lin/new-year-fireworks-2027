import { APP_CONFIG } from '../config';

export const WISH_WORDS_KEY = 'ny_wish_words_v3';
export const MAX_WISH_WORDS = 8;

export function normalizeWishWords(input: unknown, migrateOpening = false): string[] | null {
  if (!Array.isArray(input)) return null;
  const words = input.filter((word): word is string => typeof word === 'string')
    .map((word) => Array.from(word.trim()).slice(0, 16).join('')).filter(Boolean);
  // 先迁移旧版开场，再限制自定义条数，保留旧链接中的八条祝福。
  if (migrateOpening && words[0] === String(APP_CONFIG.targetYear) && words[1] === APP_CONFIG.headline) words.splice(0, 2);
  return words.slice(0, MAX_WISH_WORDS);
}

export function loadWishWords(hashText = window.location.hash, storage?: Pick<Storage, 'getItem'>): string[] {
  const hash = new URLSearchParams(hashText.replace(/^#/, ''));
  let words: string[] | null = null;
  if (hash.has('w')) {
    const shared = hash.get('w') || '';
    if (hash.get('v') === '3') {
      try { words = normalizeWishWords(JSON.parse(shared)); }
      catch (error) { console.warn('祝福分享链接格式无效，读取本地设置', error); }
    } else {
      words = normalizeWishWords(shared ? shared.split(',') : [], true);
    }
  }
  if (words === null) {
    try {
      const savedStorage = storage ?? window.localStorage;
      const current = savedStorage.getItem(WISH_WORDS_KEY);
      const raw = current ?? savedStorage.getItem('ny_wish_words_v2');
      if (raw !== null) words = normalizeWishWords(JSON.parse(raw), current === null);
    } catch (error) {
      // 隐私模式或旧数据损坏时回退默认，不影响倒计时。
      console.warn('读取祝福设置失败，使用默认祝福', error);
    }
  }
  words ??= [...APP_CONFIG.defaultFinaleWords];
  // #m= 沿用历史单句分享，作为固定开场之后的第一条。
  const single = hash.get('m')?.trim();
  if (!hash.has('w') && single) words[0] = Array.from(single).slice(0, 16).join('');
  return words;
}

export function createWishHash(words: string[]): string {
  // JSON 保留祝福中的逗号和空列表；v=3 区分旧的逗号分隔链接。
  return `v=3&w=${encodeURIComponent(JSON.stringify(words))}`;
}

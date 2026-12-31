/**
 * 全局可配置项：改这里即可复用到下一年
 */
export const APP_CONFIG = {
  /** 固定的 2027 元旦活动；沿用访客本地时区的零点，不在刷新后跳到下一年。 */
  targetYear: 2027,
  /** 生肖主题（2027 丁未羊年） */
  zodiacName: '丁未羊年',
  zodiacChar: '羊',
  /** 零点主标题与祝福副标题 */
  headline: '新年快乐',
  subtitle: '三羊开泰 · 吉羊如意 · 喜气洋洋',
  /** 固定开场之后的默认祝福词，可在「写祝福」面板修改/调序 */
  defaultFinaleWords: [ '三羊开泰', '羊眉吐气', '吉羊如意', '喜气洋洋'] as readonly string[],
  /** 烟花点阵所用字体，需与 public/fonts 中的 @font-face 对应 */
  wordFont: 'Gabriola,华文琥珀',
  wordFontSize: '90px',
  /** 从 N 开始逐秒倒数（10 → 9 → ... → 1 → 0） */
  finalCountdownSeconds: 10,
  /** 零点庆祝高潮持续时间（毫秒） */
  celebrationPeakMs: 60000,
} as const;

/** 获取下一个元旦零点时间戳（毫秒）：固定年份，按访客本地时区展示真实倒计时；测试请用页面底部预览按钮 */
export function getTargetTimestamp(): number {
  return new Date(APP_CONFIG.targetYear, 0, 1, 0, 0, 0, 0).getTime();
}

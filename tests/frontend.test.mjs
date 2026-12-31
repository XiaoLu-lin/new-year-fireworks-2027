import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const transpile = (file) => ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const configContext = { exports: {} };
vm.runInNewContext(transpile('src/config.ts'), configContext);
const config = configContext.exports;
function wishes() {
  const warnings = [];
  const context = { exports: {}, URLSearchParams, require: () => config, window: {}, console: { warn: (...args) => warnings.push(args) } };
  vm.runInNewContext(transpile('src/utils/wish-words.ts'), context);
  return { ...context.exports, warnings, context };
}

test('an explicitly empty saved wish list stays empty after reload', () => {
  const { loadWishWords } = wishes();
  assert.equal(loadWishWords('', { getItem: () => '[]' }).length, 0);
  assert.equal(loadWishWords('#w=', { getItem: () => null }).length, 0);
});

test('legacy links keep all eight custom wishes after the fixed opening is migrated', () => {
  const { loadWishWords } = wishes();
  const custom = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛'];
  assert.deepEqual(Array.from(loadWishWords('#w=' + encodeURIComponent(['2027', '新年快乐', ...custom].join(',')), { getItem: () => null })), custom);
});

test('JSON share links preserve commas, emoji, empty lists and editable opening-like text', () => {
  const { loadWishWords, createWishHash } = wishes();
  for (const input of [[], ['你好,世界', '🐑新年快乐'], ['2027', '新年快乐', '自定义']]) {
    assert.deepEqual(Array.from(loadWishWords('#' + createWishHash(input), { getItem: () => null })), input);
  }
});

test('blocked storage and malformed links fall back without breaking the clock', () => {
  const { loadWishWords, context, warnings } = wishes();
  Object.defineProperty(context.window, 'localStorage', { get() { throw new Error('Storage disabled'); } });
  assert.deepEqual(Array.from(loadWishWords('#v=3&w=invalid')), Array.from(config.APP_CONFIG.defaultFinaleWords));
  assert(warnings.length > 0);
});

test('shortcut guard skips editors, IME, modifiers and repeated keydown', () => {
  class HTMLElement { constructor(editable) { this.editable = editable; } closest() { return this.editable ? this : null; } }
  const context = { exports: {}, HTMLElement };
  vm.runInNewContext(transpile('src/utils/keyboard.ts'), context);
  const guard = context.exports.shouldHandleShortcut;
  assert.equal(guard({ target: new HTMLElement(true) }), false);
  assert.equal(guard({ target: new HTMLElement(false) }), true);
  for (const key of ['isComposing', 'ctrlKey', 'metaKey', 'altKey', 'repeat', 'defaultPrevented']) assert.equal(guard({ [key]: true }), false);
});

test('fixed activity timestamp remains 2027 instead of rolling over after midnight', () => {
  assert.equal(config.APP_CONFIG.targetYear, 2027);
  assert.equal(config.getTargetTimestamp(), new Date(2027, 0, 1).getTime());
});

test('clock uses absolute time and renders once per visible second, including foreground resync', () => {
  let now = 0, state, effect, visibility, updates = 0, timerId = 0;
  const timers = new Map();
  class ClockDate extends Date { static now() { return now; } }
  const context = { exports: {}, Date: ClockDate,
    require: () => ({ useState(initial) { state = initial(); return [state, (change) => { const next = change(state); if (next !== state) updates++; state = next; }]; }, useEffect(callback) { effect = callback; } }),
    window: { setTimeout(callback, delay) { timers.set(++timerId, { callback, at: now + delay }); return timerId; }, clearTimeout(id) { timers.delete(id); } },
    document: { addEventListener(name, callback) { visibility = callback; }, removeEventListener() {} },
  };
  vm.runInNewContext(transpile('src/hooks/useCountdown.ts'), context);
  context.exports.useCountdown(60000, 10);
  const cleanup = effect();
  while (true) {
    const item = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (!item || item[1].at > 4500) break;
    now = item[1].at; timers.delete(item[0]); item[1].callback();
  }
  assert.equal(updates, 4);
  now = 61000; visibility();
  assert.equal(state.isCelebrating, true);
  assert.equal(state.totalMs, 0);
  cleanup(); assert.equal(timers.size, 0);
});

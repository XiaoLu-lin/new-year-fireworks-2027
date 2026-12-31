import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { gunzipSync, brotliDecompressSync } from 'node:zlib';
import { selectStaticVariant } from '../server/static-variant.mjs';

const compile = (file) => ts.transpileModule(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const config = { targetYear: 2027, headline: '新年快乐', defaultFinaleWords: ['祝福'], celebrationPeakMs: 60000 };
function engineHarness() {
  const scripts = [], preloads = [], shows = [], lambs = [], words = [], waves = [];
  const timers = new Map();
  let now = 0, timerId = 0;
  const soundExports = {};
  vm.runInNewContext(compile('src/utils/sound.ts'), { exports: soundExports });
  const fireworks = { loop() {}, lively() {}, sound: { set() {} }, colors: { GOLD: 0, WHITE: 1 }, size: [1000, 1000, 788], clear() {}, writeOpening() {}, write(text) { words.push(text); }, salvo(count) { waves.push(count); }, lamb(x, y) { lambs.push([x, y]); }, play(script, end) { shows.push({ script, end }); } };
  const context = {
    exports: {}, __ENGINE_VERSION__: 'test-version', performance: { now: () => now },
    require: (name) => name.includes('config') ? { APP_CONFIG: config } : soundExports,
    window: {
      setTimeout(callback, delay) { const id = ++timerId; timers.set(id, { callback, at: now + delay }); return id; },
      clearTimeout(id) { timers.delete(id); }, requestAnimationFrame: (callback) => callback(),
    },
    document: {
      hidden: false,
      get fonts() { throw new Error('Engine must not wait for fonts'); },
      createElement: () => ({ remove() {} }),
      head: { appendChild: (link) => preloads.push(link) },
      body: { appendChild: (script) => scripts.push(script) },
    },
  };
  vm.runInNewContext(compile('src/engine/fireworks.ts'), context);
  async function complete(script = scripts.at(-1), valid = true) {
    if (valid) {
      if (script.src.includes('shell-types.js')) { const sandbox = { window: {} }; vm.runInNewContext(readFileSync('public/fireworks/shell-types.js', 'utf8'), sandbox); context.window.FireworkShells = sandbox.window.FireworkShells; }
      else if (script.src.includes('Stage.js')) context.window.FireworkStage = function () {};
      else if (script.src.includes('MyMath.js')) context.window.FireworkMath = { random() {} };
      else if (script.src.includes('nian-renderer.js')) context.window.NianFireworks = { launch() {} };
      else if (script.src.includes('sound.js')) context.window.NewYearSound = { setEnabled() {} };
      else context.window.Fireworks = fireworks;
    }
    script.onload();
    await new Promise((resolve) => setImmediate(resolve));
  }
  async function start() {
    const ready = context.exports.loadFireworksEngine();
    for (let index = 0; index < 6; index++) await complete(scripts[index]);
    return ready;
  }
  function advance(milliseconds) {
    const end = now + milliseconds;
    while (true) {
      const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      now = next[1].at; timers.delete(next[0]); next[1].callback();
    }
    now = end;
  }
  return { scripts, preloads, shows, lambs, words, waves, advance, complete, start, context, getPace: context.exports.getCelebrationPace, load: context.exports.loadFireworksEngine };
}

test('six downloads are preloaded together, dependencies execute in order without waiting for fonts', async () => {
  const fixture = engineHarness();
  const ready = fixture.load();
  assert.equal(fixture.preloads.length, 6);
  assert.equal(fixture.scripts.length, 1);
  for (let index = 0; index < 6; index++) {
    assert.equal(fixture.scripts.length, index + 1);
    assert.equal(fixture.scripts[index].async, false);
    await fixture.complete(fixture.scripts[index]);
  }
  assert.equal(typeof (await ready).launchDigit, 'function');
});

test('failed dependency stops downstream execution; retry reuses successful dependencies', async () => {
  const fixture = engineHarness();
  const first = fixture.load();
  for (let index = 0; index < 3; index++) await fixture.complete(fixture.scripts[index]);
  fixture.scripts[3].onerror();
  await assert.rejects(first, /nian-renderer/);
  assert.equal(fixture.scripts.length, 4);
  const retry = fixture.load();
  await new Promise((resolve) => setImmediate(resolve));
  for (let index = 4; index < 7; index++) await fixture.complete(fixture.scripts[index]);
  await retry;
  assert.equal(fixture.scripts.filter((script) => script.src.includes('Stage.js')).length, 1);
  assert.equal(fixture.scripts.filter((script) => script.src.includes('newyear/fireworks.js')).length, 1);
});

test('downloaded script without expected initialized capability fails and does not launch its dependents', async () => {
  const fixture = engineHarness();
  const rejected = assert.rejects(fixture.load(), /初始化未完成/);
  await fixture.complete(fixture.scripts[0], false);
  await rejected;
  assert.equal(fixture.scripts.length, 1);
});

test('stalled script request reports a timeout', async () => {
  const fixture = engineHarness();
  const rejected = assert.rejects(fixture.load(), /下载超时/);
  fixture.advance(20000);
  await rejected;
});

test('eight wishes all play with three lambs and completion occurs after the full sequence', async () => {
  const fixture = engineHarness();
  const api = await fixture.start();
  const wishes = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛'];
  api.setFinaleWords(wishes);
  let completed = false;
  api.celebrate(() => { completed = true; });
  const show = fixture.shows[0];
  for (const step of show.script) step.call?.();
  assert.deepEqual(fixture.words, wishes);
  assert.equal(fixture.lambs.length, 3);
  assert.equal(completed, false);
  show.end(); assert.equal(completed, true);
});

test('continuous show lasts beyond the first minute, repeats safely, stops on reset and does not catch up hidden events', async () => {
  const fixture = engineHarness();
  const api = await fixture.start();
  api.beginCelebration(); api.setWordShell(true); api.setWordShell(true);
  fixture.advance(120000);
  assert(fixture.words.length >= 6 && fixture.words.length < 15);
  assert(fixture.lambs.length >= 4);
  assert(fixture.waves.slice(1).every((count) => count <= 3));
  const words = fixture.words.length;
  fixture.context.document.hidden = true; fixture.advance(60000);
  assert.equal(fixture.words.length, words);
  fixture.context.document.hidden = false; fixture.advance(1000);
  assert.equal(fixture.words.length, words);
  fixture.advance(60000); assert(fixture.words.length > words);
  api.resetForCountdown();
  const stopped = [fixture.words.length, fixture.lambs.length, fixture.waves.length];
  fixture.advance(60000);
  assert.deepEqual([fixture.words.length, fixture.lambs.length, fixture.waves.length], stopped);
});

test('pace holds for sixty seconds then gradually settles by ninety seconds', () => {
  const { getPace } = engineHarness();
  const hot = getPace(0), minute = getPace(60000), middle = getPace(75000), settled = getPace(90000);
  assert.equal(hot.lively, minute.lively);
  assert(hot.lively > middle.lively && middle.lively > settled.lively);
  assert(hot.wordInterval < middle.wordInterval && middle.wordInterval < settled.wordInterval);
  assert.equal(settled.lively, getPace(600000).lively);
});

test('native shell registry exposes all eleven effects without old shape aliases', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync('public/fireworks/shell-types.js', 'utf8'), sandbox);
  const { types, ambient, finale } = sandbox.window.FireworkShells;
  assert.equal(new Set(types).size, 11);
  assert.deepEqual(ambient, types); assert.deepEqual(finale, types);
  assert(types.includes('Falling Leaves') && types.includes('Horse Tail') && types.includes('Strobe'));
});

test('silent first visit downloads no audio; enabling sound starts nine effects only once', () => {
  const requests = [];
  const context = { window: {}, fetch: (url) => { requests.push(url); return Promise.resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }); } };
  vm.runInNewContext(readFileSync('public/newyear/sound.js', 'utf8'), context);
  assert.equal(requests.length, 0);
  context.window.NewYearSound.setEnabled(true); context.window.NewYearSound.setEnabled(true);
  assert.equal(requests.length, 9);
});

test('sound variants arriving in separate network responses each decode exactly once', async () => {
  const pending = new Map(), decoded = [];
  class AudioContext {
    constructor() { this.state = 'suspended'; }
    resume() { return new Promise(() => {}); }
    decodeAudioData(raw, success) { decoded.push(new Uint8Array(raw)[0]); success({}); }
  }
  const context = { window: { AudioContext }, fetch: (url) => new Promise((resolve) => pending.set(url, resolve)) };
  vm.runInNewContext(readFileSync('public/newyear/sound.js', 'utf8'), context);
  context.window.NewYearSound.setEnabled(true);
  for (const [name, id] of [['lift1.mp3', 1], ['lift2.mp3', 2], ['lift3.mp3', 3]]) {
    pending.get('/audio/' + name)({ ok: true, arrayBuffer: async () => new Uint8Array([id]).buffer });
    await new Promise((resolve) => setImmediate(resolve));
  }
  context.window.NewYearSound.preload();
  assert.deepEqual(decoded, [1, 2, 3]);
});

test('muted countdown and midnight effects do not resume an audio context', () => {
  let resumes = 0;
  const context = { exports: {}, window: { NewYearSound: { enabled: false, ctx: { state: 'suspended', resume() { resumes++; } } } } };
  vm.runInNewContext(compile('src/utils/sound.ts'), context);
  context.exports.playCountdownBeep(1); context.exports.playMidnightHit();
  assert.equal(resumes, 0);
});

const index = new URL('../dist/index.html', import.meta.url).pathname;
test('compression negotiation honors exclusions and compressed data exactly matches HTML', () => {
  assert.equal(selectStaticVariant(index, 'gzip, br').encoding, 'br');
  assert.equal(selectStaticVariant(index, 'br;q=0, gzip').encoding, 'gzip');
  assert.equal(selectStaticVariant(index, 'br;q=0.2, gzip;q=0.8').encoding, 'gzip');
  assert.equal(selectStaticVariant(index, '').encoding, null);
  assert.equal(selectStaticVariant(index, '*;q=0'), null);
  assert.equal(selectStaticVariant(index, 'gzip;q=0, br;q=0, identity;q=1').encoding, null);
  const original = readFileSync(index);
  assert(existsSync(index + '.br'));
  assert.deepEqual(brotliDecompressSync(readFileSync(index + '.br')), original);
  assert.deepEqual(gunzipSync(readFileSync(index + '.gz')), original);
});

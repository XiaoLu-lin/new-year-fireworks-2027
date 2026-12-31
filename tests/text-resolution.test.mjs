import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('sustained slow frames reduce ordinary fireworks quality without reducing text canvas pixels', () => {
  const frames = [], qualityLevels = [];
  function canvas() {
    const element = { width: 300, height: 150, style: {}, addEventListener() {}, parentNode: { getBoundingClientRect: () => ({ width: 390, height: 844 }) } };
    const context = new Proxy({}, { get(target, key) {
      if (key in target) return target[key];
      if (key === 'getImageData') return () => ({ data: new Uint8ClampedArray(element.width * element.height * 4) });
      if (String(key).startsWith('create')) return () => ({ addColorStop() {} });
      if (key === 'measureText') return (text) => ({ width: text.length * 60 });
      return () => {};
    } });
    element.getContext = () => context;
    return element;
  }
  const scene = canvas(), effects = canvas();
  const motion = { matches: false, addEventListener() {} };
  const sandbox = {
    URLSearchParams, location: { search: '?overlay' }, Image: class {}, performance: { now: () => 0 },
    requestAnimationFrame: (callback) => frames.push(callback), matchMedia: () => motion,
    document: { documentElement: { classList: { contains: () => false } }, createElement: canvas, getElementById: (id) => id === 'scene' ? scene : id === 'fx' ? effects : null },
    window: { devicePixelRatio: 2, matchMedia: () => motion,
      FireworkShells: { ambient: ['Crysanthemum'], center: ['Crackle'], types: ['Crysanthemum'] },
      NianFireworks: { setQuality: (scale) => qualityLevels.push(scale), draw() {}, launch() {} },
    },
  };
  vm.runInNewContext(fs.readFileSync('public/newyear/fireworks.js', 'utf8'), sandbox);
  assert.equal(effects.width, 780);
  for (let index = 1; index <= 250; index++) frames.shift()(index * 50);
  assert(qualityLevels.some((scale) => scale < 0.8));
  assert.equal(effects.width, 780);
  assert.equal(effects.height, 1688);
  assert.equal(scene.width, 780);
});

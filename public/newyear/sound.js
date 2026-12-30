/**
 * 本项目原有的 9 个烟花音效（public/audio/*.mp3）适配器。
 * 供 public/newyear/fireworks.js 的 sound 对象调用，替换其默认 Web Audio 合成音。
 * 来源：zzhougy/NewYearFireworks (Apache-2.0) 的 soundManager 配置。
 */
(function () {
  'use strict';

  var BASE = '/audio/';
  var SOURCES = {
    lift: { volume: 0.5, rate: [0.85, 0.95], files: ['lift1.mp3', 'lift2.mp3', 'lift3.mp3'], minGap: 60 },
    burst: { volume: 0.55, rate: [0.8, 0.9], files: ['burst1.mp3', 'burst2.mp3'], minGap: 90 },
    burstSmall: { volume: 0.15, rate: [0.8, 1], files: ['burst-sm-1.mp3', 'burst-sm-2.mp3'], minGap: 70 },
    crackle: { volume: 0.12, rate: [1, 1], files: ['crackle1.mp3'], minGap: 160 },
    crackleSmall: { volume: 0.18, rate: [1, 1], files: ['crackle-sm-1.mp3'], minGap: 140 },
  };

  var ctx = null;
  var enabled = false;
  var buffers = {};
  var rawFiles = {};
  var lastPlayed = {};
  var preloaded = false;

  function ensureContext() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    decodeAll();
    return ctx;
  }

  function decodeAll() {
    if (!ctx) return;
    Object.keys(SOURCES).forEach(function (type) {
      var list = buffers[type] || (buffers[type] = []);
      if (list.length) return;
      var files = SOURCES[type].files;
      files.forEach(function (name, i) {
        var raw = rawFiles[name];
        if (!raw) return;
        ctx.decodeAudioData(raw.slice(0), function (buf) {
          list[i] = buf;
        }, function () {});
      });
    });
  }

  function preload() {
    if (preloaded) return;
    preloaded = true;
    Object.keys(SOURCES).forEach(function (type) {
      SOURCES[type].files.forEach(function (name) {
        fetch(BASE + name)
          .then(function (r) { if (!r.ok) throw new Error(name); return r.arrayBuffer(); })
          .then(function (buf) { rawFiles[name] = buf; if (ctx) decodeAll(); })
          .catch(function () {});
      });
    });
  }

  var api = {
    preload: preload,
    get ctx() { return ctx; },
    get enabled() { return enabled; },
    setEnabled: function (v) {
      enabled = !!v;
      if (enabled) {
        preload();
        var c = ensureContext();
        if (c) {
          var ready = c.state === 'suspended' ? c.resume() : Promise.resolve();
          ready.then(function () { api.playSound('lift', 0); }).catch(function () {});
        }
      } else if (ctx && ctx.state === 'running') {
        ctx.suspend();
      }
    },
    unlock: function () { api.setEnabled(true); },
    playSound: function (type, scale) {
      if (!enabled || !ctx) return;
      // scale === 0 仅用于首次静音解锁 AudioContext
      if (ctx.state !== 'running' && scale !== 0) return;
      var src = SOURCES[type];
      if (!src) return;
      var now = performance.now();
      if (now - (lastPlayed[type] || 0) < src.minGap) return;
      lastPlayed[type] = now;

      var list = (buffers[type] || []).filter(Boolean);
      if (!list.length) return;
      var buffer = list[Math.floor(Math.random() * list.length)];
      var node = ctx.createBufferSource();
      node.buffer = buffer;
      var rate = src.rate[0] + Math.random() * (src.rate[1] - src.rate[0]);
      node.playbackRate.value = rate;
      var gain = ctx.createGain();
      gain.gain.value = src.volume * (scale === undefined ? 1 : scale);
      node.connect(gain);
      gain.connect(ctx.destination);
      node.start();
    },
  };

  window.NewYearSound = api;
  preload();
})();

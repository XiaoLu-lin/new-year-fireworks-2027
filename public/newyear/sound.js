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
  var files = {};
  var lastPlayed = {};

  function fileState(name) {
    return files[name] || (files[name] = { raw: null, buffer: null, loading: false, decoding: false, attempts: 0 });
  }

  function decodeFile(name) {
    var file = fileState(name);
    if (!ctx || !file.raw || file.buffer || file.decoding) return;
    file.decoding = true;
    ctx.decodeAudioData(file.raw.slice(0), function (buffer) {
      file.buffer = buffer; file.raw = null; file.decoding = false;
    }, function (error) {
      file.decoding = false;
      console.warn('烟花音效解码失败，可重新开启声音重试：' + name, error);
    });
  }

  function ensureContext() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); }
    catch (error) { console.warn('创建烟花音效上下文失败', error); return null; }
    Object.keys(files).forEach(decodeFile);
    return ctx;
  }

  function loadFile(name) {
    var file = fileState(name);
    if (file.buffer || file.loading) return;
    if (file.raw) { decodeFile(name); return; }
    file.loading = true;
    file.attempts++;
    fetch(BASE + name)
      .then(function (response) { if (!response.ok) throw new Error('HTTP ' + response.status); return response.arrayBuffer(); })
      .then(function (raw) { file.loading = false; file.raw = raw; decodeFile(name); })
      .catch(function (error) {
        file.loading = false;
        console.warn('下载烟花音效失败：' + name, error);
        if (file.attempts < 3) setTimeout(function () { if (enabled) loadFile(name); }, file.attempts * 500);
      });
  }

  function preload() {
    Object.keys(SOURCES).forEach(function (type) {
      SOURCES[type].files.forEach(function (name) {
        var file = fileState(name);
        if (!file.loading && !file.raw && !file.buffer) file.attempts = 0;
        loadFile(name);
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
          ready.then(function () { if (enabled) api.playSound('lift', 0); }).catch(function (error) { console.warn('开启烟花音效失败', error); });
        }
      } else if (ctx && ctx.state === 'running') {
        ctx.suspend().catch(function (error) { console.warn('暂停烟花音效失败', error); });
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

      var list = src.files.map(function (name) { return fileState(name).buffer; }).filter(Boolean);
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
  // 音效文件仅在用户开启声音时加载，不与首屏资源争用带宽。
})();

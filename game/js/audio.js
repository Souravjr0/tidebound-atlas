/* Tidebound Atlas — synthesized sound. No audio files: waves and rain are
   filtered noise, the shore pad is slow oscillators, and every chime, step,
   splash and fanfare is composed at runtime with WebAudio. */
(function () {
  'use strict';
  var TA = window.TA = window.TA || {};

  var ctx = null, master = null, musicGain = null, ambGain = null;
  var enabled = true, volume = 0.7, started = false;
  var rainNode = null, rainGain = null, padTimer = 0, chordIdx = 0;

  /* A gentle progression in D: D major, B minor, G major, A suspended. */
  var CHORDS = [
    [146.83, 220.0, 293.66, 369.99],
    [123.47, 185.0, 246.94, 293.66],
    [98.0, 196.0, 246.94, 293.66],
    [110.0, 220.0, 277.18, 329.63]
  ];

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? volume : 0;
    var comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.5; musicGain.connect(master);
    ambGain = ctx.createGain(); ambGain.gain.value = 0.8; ambGain.connect(master);
    startWaves();
    started = true;
    return true;
  }

  function noiseBuffer(seconds) {
    var len = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    var last = 0;
    for (var i = 0; i < len; i++) {
      var white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;      /* pinkish, for surf */
      data[i] = last * 3.2;
    }
    return buf;
  }

  function startWaves() {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer(4); src.loop = true;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 520; filter.Q.value = 0.4;
    var gain = ctx.createGain(); gain.gain.value = 0.10;
    /* Slow swell: an LFO breathing on the gain, like surf on shingle. */
    var lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
    var lfoGain = ctx.createGain(); lfoGain.gain.value = 0.045;
    lfo.connect(lfoGain); lfoGain.connect(gain.gain);
    src.connect(filter); filter.connect(gain); gain.connect(ambGain);
    src.start(); lfo.start();
  }

  function setRain(on) {
    if (!ctx) return;
    if (on && !rainNode) {
      rainNode = ctx.createBufferSource();
      rainNode.buffer = noiseBuffer(2); rainNode.loop = true;
      var filter = ctx.createBiquadFilter();
      filter.type = 'bandpass'; filter.frequency.value = 2400; filter.Q.value = 0.35;
      rainGain = ctx.createGain(); rainGain.gain.value = 0;
      rainGain.gain.linearRampToValueAtTime(0.055, ctx.currentTime + 2.5);
      rainNode.connect(filter); filter.connect(rainGain); rainGain.connect(ambGain);
      rainNode.start();
    } else if (!on && rainNode) {
      var node = rainNode, gain = rainGain;
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 2);
      setTimeout(function () { try { node.stop(); } catch (e) { /* already stopped */ } }, 2200);
      rainNode = null; rainGain = null;
    }
  }

  function tone(freq, dur, type, gainValue, when, slideTo) {
    if (!ctx || !enabled) return;
    var t0 = ctx.currentTime + (when || 0);
    var osc = ctx.createOscillator(); osc.type = type || 'sine'; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(gainValue, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, freq, gainValue, type) {
    if (!ctx || !enabled) return;
    var src = ctx.createBufferSource(); src.buffer = noiseBuffer(Math.max(0.1, dur));
    var filter = ctx.createBiquadFilter();
    filter.type = type || 'lowpass'; filter.frequency.value = freq;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(); src.stop(ctx.currentTime + dur + 0.05);
  }

  /* The pad: one chord every nine seconds, voices fading in and out so the
     harmony never quite repeats its entrance. Night lowers the gain. */
  function update(dt, isNight) {
    if (!ctx || !enabled) return;
    padTimer -= dt;
    if (padTimer <= 0) {
      padTimer = 9;
      var chord = CHORDS[chordIdx % CHORDS.length]; chordIdx++;
      var level = isNight ? 0.020 : 0.032;
      chord.forEach(function (freq, i) {
        var t0 = ctx.currentTime + i * 0.7;
        var osc = ctx.createOscillator(); osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.value = freq;
        var gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t0);
        gain.gain.linearRampToValueAtTime(level, t0 + 3.2);
        gain.gain.linearRampToValueAtTime(0, t0 + 10.5);
        osc.connect(gain); gain.connect(musicGain);
        osc.start(t0); osc.stop(t0 + 10.8);
      });
      /* A sparse plucked melody note from the chord, sometimes. */
      if (Math.random() < 0.75) {
        var note = chord[1 + Math.floor(Math.random() * 3)] * 2;
        tone(note, 2.4, 'sine', 0.045, 1.5 + Math.random() * 3);
      }
    }
  }

  var Sfx = {
    click: function () { tone(660, 0.09, 'triangle', 0.05); },
    step: function (onSand) { noiseBurst(0.07, onSand ? 900 : 480, 0.028); },
    splash: function () { noiseBurst(0.35, 1400, 0.06, 'bandpass'); },
    sailFlap: function () { noiseBurst(0.22, 700, 0.04, 'bandpass'); },
    pickup: function () { tone(880, 0.5, 'sine', 0.07); tone(1318.5, 0.7, 'sine', 0.05, 0.09); },
    shell: function () { tone(1046.5, 0.4, 'triangle', 0.055); tone(1568, 0.55, 'sine', 0.04, 0.08); },
    discover: function () { [587.3, 739.99, 880].forEach(function (f, i) { tone(f, 1.1, 'triangle', 0.055, i * 0.14); }); },
    quest: function () { [440, 554.37, 659.25, 880].forEach(function (f, i) { tone(f, 1.3, 'triangle', 0.065, i * 0.16); }); },
    beacon: function () { tone(196, 2.2, 'sine', 0.11); tone(392, 2.0, 'triangle', 0.06, 0.1); tone(587.3, 1.8, 'sine', 0.045, 0.25); },
    buoy: function () { tone(739.99, 0.45, 'sine', 0.07); tone(1108.7, 0.6, 'sine', 0.05, 0.1); },
    talk: function () { tone(520 + Math.random() * 140, 0.08, 'triangle', 0.028); },
    bell: function () { tone(659.25, 2.6, 'sine', 0.09); tone(987.77, 1.8, 'sine', 0.035, 0.02); tone(1318.5, 1.1, 'sine', 0.02, 0.04); },
    fanfare: function () {
      [293.66, 369.99, 440, 587.33, 739.99, 880].forEach(function (f, i) { tone(f, 1.6, 'triangle', 0.07, i * 0.17); });
      [146.83, 220].forEach(function (f) { tone(f, 3.2, 'sine', 0.07, 0.9); });
    },
    thunder: function () { noiseBurst(1.6, 140, 0.12); },
    bird: function () {
      var base = 2400 + Math.random() * 900;
      tone(base, 0.14, 'sine', 0.022, 0, base * 1.25);
      tone(base * 1.1, 0.18, 'sine', 0.018, 0.18, base * 0.9);
    },
    deny: function () { tone(220, 0.22, 'triangle', 0.05, 0, 185); }
  };

  TA.Audio = {
    ensure: ensure,
    update: update,
    setRain: setRain,
    sfx: Sfx,
    setEnabled: function (on) {
      enabled = on;
      if (master) master.gain.linearRampToValueAtTime(on ? volume : 0, ctx.currentTime + 0.25);
    },
    setVolume: function (v) {
      volume = v;
      if (master && enabled) master.gain.linearRampToValueAtTime(v, ctx.currentTime + 0.15);
    },
    isStarted: function () { return started; }
  };
})();

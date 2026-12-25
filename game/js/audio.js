/* Tidebound Atlas — synthesized sound: surf, wind, a slow shore pad,
   birdsong, bells, footsteps and fanfares. No audio files, no requests;
   everything is oscillators and filtered noise, started on first input. */
(function () {
  'use strict';
  var TA = window.TA = window.TA || {};
  var ctx = null, master = null, noiseBuffer = null;
  var enabled = true, volume = 0.7, ambience = null;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? volume * 0.9 : 0;
    master.connect(ctx.destination);
    var len = ctx.sampleRate * 2;
    noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = noiseBuffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    startAmbience();
    return true;
  }
  function noiseSource() {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer; src.loop = true;
    return src;
  }
  function startAmbience() {
    /* Surf: looped noise through a slowly breathing low-pass. */
    var surf = noiseSource();
    var surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'lowpass'; surfFilter.frequency.value = 520;
    var surfGain = ctx.createGain(); surfGain.gain.value = 0.075;
    var lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
    var lfoGain = ctx.createGain(); lfoGain.gain.value = 0.038;
    lfo.connect(lfoGain); lfoGain.connect(surfGain.gain);
    surf.connect(surfFilter); surfFilter.connect(surfGain); surfGain.connect(master);
    surf.start(); lfo.start();
    /* Shore pad: two detuned triangles on a warm fifth, very quiet. */
    var padGain = ctx.createGain(); padGain.gain.value = 0.016;
    [196, 294, 392].forEach(function (freq, i) {
      var osc = ctx.createOscillator();
      osc.type = 'triangle'; osc.frequency.value = freq;
      osc.detune.value = i * 4 - 4;
      osc.connect(padGain); osc.start();
    });
    var padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass'; padFilter.frequency.value = 900;
    padGain.connect(padFilter); padFilter.connect(master);
    /* Rain layer, faded in only when the weather asks. */
    var rain = noiseSource();
    var rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass'; rainFilter.frequency.value = 1900;
    var rainGain = ctx.createGain(); rainGain.gain.value = 0;
    rain.connect(rainFilter); rainFilter.connect(rainGain); rainGain.connect(master);
    rain.start();
    ambience = { rainGain: rainGain, surfGain: surfGain };
  }
  function tone(freq, dur, type, gain, when, slideTo) {
    if (!ensure()) return;
    var t = ctx.currentTime + (when || 0);
    var osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'sine'; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain || 0.12, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  function thump(dur, gain, freq) {
    if (!ensure()) return;
    var src = noiseSource();
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = freq || 240;
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain || 0.1, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(filter); filter.connect(g); g.connect(master);
    src.start(); src.stop(ctx.currentTime + dur + 0.05);
  }

  var Audio = {
    unlock: function () { ensure(); },
    setEnabled: function (on) {
      enabled = on;
      if (master) master.gain.value = on ? volume * 0.9 : 0;
    },
    setVolume: function (v) {
      volume = v;
      if (master && enabled) master.gain.value = v * 0.9;
    },
    setWeather: function (weather, nearSea) {
      if (!ctx || !ambience) return;
      var t = ctx.currentTime;
      ambience.rainGain.gain.linearRampToValueAtTime(weather === 'rain' ? 0.05 : 0, t + 1.2);
      ambience.surfGain.gain.linearRampToValueAtTime(nearSea ? 0.11 : 0.05, t + 1.2);
    },
    step: function (running) { thump(0.09, running ? 0.055 : 0.04, 300); },
    jump: function () { tone(280, 0.22, 'sine', 0.07, 0, 520); },
    splash: function () { thump(0.4, 0.12, 900); },
    pickup: function () { tone(880, 0.16, 'sine', 0.1); tone(1318, 0.24, 'sine', 0.09, 0.07); },
    shell: function () { tone(1046, 0.2, 'triangle', 0.09); tone(1568, 0.3, 'triangle', 0.07, 0.08); },
    talk: function () { tone(523, 0.12, 'triangle', 0.06); },
    beacon: function () {
      [392, 523, 659, 784].forEach(function (f, i) { tone(f, 0.7, 'triangle', 0.1, i * 0.13); });
      thump(0.8, 0.08, 160);
    },
    buoy: function () { tone(740, 0.18, 'sine', 0.1); tone(1108, 0.26, 'sine', 0.09, 0.08); },
    discover: function () {
      [659, 880].forEach(function (f, i) { tone(f, 0.55, 'triangle', 0.09, i * 0.16); });
    },
    questDone: function () {
      [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.6, 'triangle', 0.1, i * 0.14); });
    },
    fanfare: function () {
      [392, 523, 659, 784, 1046, 784, 1046].forEach(function (f, i) {
        tone(f, 0.85, 'triangle', 0.11, i * 0.19);
      });
      [0, 0.5, 1.05].forEach(function (w) { thump(0.5, 0.14, 120); tone(1568, 0.4, 'sine', 0.05, w + 0.08); });
    },
    bell: function () { tone(1175, 1.4, 'sine', 0.045); tone(1760, 0.9, 'sine', 0.025, 0.02); },
    bird: function () {
      var base = 2200 + Math.random() * 900;
      tone(base, 0.12, 'sine', 0.028, 0, base * 1.35);
      tone(base * 1.1, 0.1, 'sine', 0.024, 0.16, base * 0.9);
    },
    creak: function () { tone(140 + Math.random() * 60, 0.3, 'sawtooth', 0.018, 0, 110); }
  };
  TA.Audio = Audio;
})();

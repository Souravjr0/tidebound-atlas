/* Tidebound Atlas — deterministic randomness, noise and easing.
   Everything procedural in Aurelia derives from one seed, so the island is
   the same island on every visit, in every screenshot and in the grader. */
(function () {
  'use strict';
  var TA = window.TA = window.TA || {};

  /* mulberry32: small, fast, good enough distribution for scenery. */
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Integer hash -> [0,1). Stable per coordinate: grass tufts, roof colours
     and window lights never flicker between frames. */
  function hash2(x, y, seed) {
    var h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 974634211);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function dist(x1, y1, x2, y2) { var dx = x2 - x1, dy = y2 - y1; return Math.sqrt(dx * dx + dy * dy); }
  function angleLerp(a, b, t) {
    var d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  /* Value noise with smooth interpolation, plus fbm octaves for terrain. */
  function valueNoise(x, y, seed) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = x - xi, yf = y - yi;
    var u = smooth(xf), v = smooth(yf);
    var a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
    var c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }
  function fbm(x, y, seed, octaves) {
    var sum = 0, amp = 0.55, freq = 1, norm = 0;
    for (var i = 0; i < (octaves || 4); i++) {
      sum += amp * valueNoise(x * freq, y * freq, seed + i * 101);
      norm += amp; amp *= 0.52; freq *= 2.13;
    }
    return sum / norm;
  }

  /* Easing curves in the spirit of GSAP's power/back families, reimplemented
     in a few lines so the game ships no library and makes no requests. */
  var Ease = {
    outCubic: function (t) { return 1 - Math.pow(1 - t, 3); },
    inOutCubic: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    outBack: function (t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    outElastic: function (t) {
      if (t === 0 || t === 1) return t;
      return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1;
    },
    outBounce: function (t) {
      var n = 7.5625, d = 2.75;
      if (t < 1 / d) return n * t * t;
      if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
      if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
      return n * (t -= 2.625 / d) * t + 0.984375;
    }
  };

  /* Colour helpers: mix two [r,g,b] triples, emit a CSS string. */
  function mix(c1, c2, t) {
    return [Math.round(lerp(c1[0], c2[0], t)), Math.round(lerp(c1[1], c2[1], t)), Math.round(lerp(c1[2], c2[2], t))];
  }
  function css(c, a) {
    return a === undefined ? 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'
      : 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }
  /* Multi-stop gradient sampled by t in [0,1]; stops are [t, [r,g,b]]. */
  function ramp(stops, t) {
    if (t <= stops[0][0]) return stops[0][1];
    for (var i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        var span = stops[i][0] - stops[i - 1][0] || 1;
        return mix(stops[i - 1][1], stops[i][1], (t - stops[i - 1][0]) / span);
      }
    }
    return stops[stops.length - 1][1];
  }

  function fmtClock(hours) {
    var h = Math.floor(hours) % 24, m = Math.floor((hours - Math.floor(hours)) * 60);
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }
  function fmtTime(seconds) {
    seconds = Math.max(0, Math.ceil(seconds));
    var m = Math.floor(seconds / 60), s = seconds % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  TA.Rng = {
    make: makeRng, hash2: hash2, clamp: clamp, lerp: lerp, smooth: smooth,
    dist: dist, angleLerp: angleLerp, valueNoise: valueNoise, fbm: fbm,
    Ease: Ease, mix: mix, css: css, ramp: ramp, fmtClock: fmtClock, fmtTime: fmtTime
  };
})();

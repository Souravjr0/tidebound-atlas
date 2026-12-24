/* Tidebound Atlas — renderer.
   A painted top-down island: terrain is pre-rendered once from the seed,
   then each frame layers animated water, depth-sorted objects and people,
   weather, and a time-of-day light grade over it. Canvas 2D only, culled to
   the camera, quality-scaled so a modest laptop still holds 60 fps. */
(function () {
  'use strict';
  var TA = window.TA = window.TA || {};
  var R = TA.Rng;

  var TILE_COLOURS = {};
  function initColours(T) {
    TILE_COLOURS[T.DEEP] = [23, 74, 104];
    TILE_COLOURS[T.SHALLOW] = [52, 138, 158];
    TILE_COLOURS[T.SAND] = [232, 205, 150];
    TILE_COLOURS[T.GRASS] = [104, 168, 92];
    TILE_COLOURS[T.MEADOW] = [142, 186, 96];
    TILE_COLOURS[T.FOREST] = [62, 128, 76];
    TILE_COLOURS[T.ROCK] = [138, 132, 124];
    TILE_COLOURS[T.SNOW] = [238, 244, 248];
    TILE_COLOURS[T.PATH] = [205, 178, 128];
    TILE_COLOURS[T.PLAZA] = [196, 168, 132];
    TILE_COLOURS[T.FIELD] = [196, 164, 82];
    TILE_COLOURS[T.MARSH] = [96, 150, 104];
  }

  function create(canvas, world) {
    initColours(world.T);
    var ctx = canvas.getContext('2d');
    var view = { w: 1280, h: 720, dpr: 1 };

    /* ---- pre-rendered terrain (half scale, drawn scaled up) ---- */
    var TS = 0.5;
    var terrain = document.createElement('canvas');
    terrain.width = world.W * TS; terrain.height = world.H * TS;
    (function paintTerrain() {
      var g = terrain.getContext('2d');
      g.scale(TS, TS);
      var T = world.T;
      for (var ty = 0; ty < world.ROWS; ty++) {
        for (var tx = 0; tx < world.COLS; tx++) {
          var kind = world.tiles[ty * world.COLS + tx];
          var e = world.elev[ty * world.COLS + tx];
          var base = TILE_COLOURS[kind] || TILE_COLOURS[T.GRASS];
          var vary = (R.hash2(tx, ty, 41) - 0.5) * 9 + e * 18 +
            (R.fbm(tx / 7, ty / 7, 515, 2) - 0.5) * 20;
          var col = [
            R.clamp(base[0] + vary, 0, 255),
            R.clamp(base[1] + vary * 0.9, 0, 255),
            R.clamp(base[2] + vary * 0.7, 0, 255)
          ];
          /* Water deepens with depth; shallows glow turquoise at the shore. */
          if (kind === T.DEEP) col = R.mix([38, 104, 138], [13, 52, 86], R.clamp(-e * 1.6, 0, 1));
          if (kind === T.SHALLOW) col = R.mix([96, 196, 190], [52, 138, 158], R.clamp(-e * 4, 0, 1));
          g.fillStyle = R.css(col);
          g.fillRect(tx * world.TILE - 1, ty * world.TILE - 1, world.TILE + 2, world.TILE + 2);
        }
      }
      /* Soft mottling breaks the tile grid into painted ground. */
      var mottle = R.make(777);
      for (var mi = 0; mi < 1100; mi++) {
        var mx = mottle() * world.W, my = mottle() * world.H;
        var mk = world.tileAt(mx, my);
        var watery = mk === T.DEEP || mk === T.SHALLOW;
        g.fillStyle = watery ? 'rgba(160,220,230,.055)'
          : (mottle() < 0.5 ? 'rgba(255,246,200,.05)' : 'rgba(30,80,40,.055)');
        g.beginPath();
        g.ellipse(mx, my, 46 + mottle() * 130, 26 + mottle() * 64, mottle() * 3.14, 0, Math.PI * 2);
        g.fill();
      }
      /* Fields: crop stripes in each field's own palette. */
      var cropColours = { wheat: ['#d9b45c', '#c69f42'], pumpkin: ['#7fae56', '#e08a3c'], sunflower: ['#6f9e4e', '#f2c53d'], lavender: ['#9788bd', '#7d6cab'] };
      world.fields.forEach(function (f) {
        var cols = cropColours[f.crop];
        for (var sx = f.x; sx < f.x + f.w; sx += 17) {
          g.fillStyle = cols[Math.floor((sx - f.x) / 17) % 2];
          g.globalAlpha = 0.62;
          g.fillRect(sx, f.y, 17, f.h);
        }
        g.globalAlpha = 1;
        g.strokeStyle = 'rgba(90,64,32,.55)'; g.lineWidth = 5;
        g.strokeRect(f.x, f.y, f.w, f.h);
      });
      /* Roads as smooth ribbons over the tile paths. */
      world.roads.forEach(function (line) {
        [['rgba(146,116,72,.9)', 34], ['#d8bc88', 25], ['rgba(240,220,170,.55)', 7]].forEach(function (pass) {
          g.strokeStyle = pass[0]; g.lineWidth = pass[1];
          g.lineJoin = 'round'; g.lineCap = 'round';
          g.beginPath();
          line.forEach(function (p, i) { if (i === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); });
          g.stroke();
        });
      });
      /* The quay and piers of Port Saffron. */
      g.fillStyle = '#b99a68';
      g.fillRect(760, 2285, 440, 46);
      g.fillStyle = '#a1814f';
      [845, 980, 1115].forEach(function (px) { g.fillRect(px - 17, 2320, 34, 210); });
      g.strokeStyle = 'rgba(80,58,30,.6)'; g.lineWidth = 3;
      [845, 980, 1115].forEach(function (px) {
        for (var py = 2330; py < 2520; py += 26) { g.beginPath(); g.moveTo(px - 17, py); g.lineTo(px + 17, py); g.stroke(); }
      });
      /* Bridge where the farm road crosses the stream. */
      g.fillStyle = '#9a7a4c'; g.fillRect(1905, 1872, 150, 56);
      g.strokeStyle = 'rgba(70,48,24,.7)'; g.lineWidth = 4; g.strokeRect(1905, 1872, 150, 56);
      /* Soft shore foam baked at the waterline; animated foam rides on top. */
      g.fillStyle = 'rgba(255,255,255,.35)';
      for (var y2 = 0; y2 < world.ROWS; y2++) for (var x2 = 0; x2 < world.COLS; x2++) {
        var k = world.tiles[y2 * world.COLS + x2];
        if (k !== T.SHALLOW) continue;
        var near = world.tiles[y2 * world.COLS + Math.min(world.COLS - 1, x2 + 1)] > T.SHALLOW ||
          world.tiles[Math.min(world.ROWS - 1, y2 + 1) * world.COLS + x2] > T.SHALLOW ||
          world.tiles[y2 * world.COLS + Math.max(0, x2 - 1)] > T.SHALLOW ||
          world.tiles[Math.max(0, y2 - 1) * world.COLS + x2] > T.SHALLOW;
        if (near) g.fillRect(x2 * world.TILE, y2 * world.TILE, world.TILE, world.TILE);
      }
    })();

    function resize() {
      view.dpr = Math.min(window.devicePixelRatio || 1, 2);
      view.w = window.innerWidth; view.h = window.innerHeight;
      canvas.width = Math.floor(view.w * view.dpr);
      canvas.height = Math.floor(view.h * view.dpr);
    }
    window.addEventListener('resize', resize);
    resize();

    /* Daylight model: returns tint colour/alpha, sun warmth, darkness 0..1. */
    function daylight(hours) {
      var stops = [
        [0, [10, 18, 48], 0.46], [4.5, [12, 22, 54], 0.44], [6, [70, 60, 92], 0.34],
        [7.5, [255, 176, 102], 0.16], [9.5, [255, 240, 210], 0.0], [15.5, [255, 238, 205], 0.0],
        [17.5, [255, 170, 84], 0.20], [18.8, [238, 112, 78], 0.30], [19.8, [64, 52, 96], 0.42],
        [21, [12, 22, 54], 0.44], [24, [10, 18, 48], 0.46]
      ];
      for (var i = 1; i < stops.length; i++) {
        if (hours <= stops[i][0]) {
          var t = (hours - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
          return { tint: R.mix(stops[i - 1][1], stops[i][1], t), alpha: R.lerp(stops[i - 1][2], stops[i][2], t) };
        }
      }
      return { tint: stops[0][1], alpha: stops[0][2] };
    }
    function darkness(hours) {
      if (hours > 19.6 || hours < 5.6) return 1;
      if (hours > 18.2) return (hours - 18.2) / 1.4;
      if (hours < 7.2) return 1 - (hours - 5.6) / 1.6;
      return 0;
    }

    /* ---- small painters ---- */
    function shadow(x, y, rx, ry, alpha) {
      ctx.fillStyle = 'rgba(8,24,20,' + alpha + ')';
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    }
    function circle(x, y, r, fill) {
      ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    function glow(x, y, r, colour, alpha) {
      var grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, colour.replace('A', String(alpha)));
      grad.addColorStop(1, colour.replace('A', '0'));
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }

    function drawTree(tr, t, wind) {
      var sway = Math.sin(t * 1.3 + tr.sway) * wind * 3.2;
      shadow(tr.x + 7, tr.y + 5, 20 * tr.s, 7 * tr.s, 0.20);
      ctx.strokeStyle = '#5d4230'; ctx.lineWidth = 5 * tr.s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tr.x, tr.y); ctx.lineTo(tr.x + sway * 0.4, tr.y - 20 * tr.s); ctx.stroke();
      var cx = tr.x + sway, cy = tr.y - 34 * tr.s;
      if (tr.kind === 'pine') {
        var greens = ['#24513a', '#2d6547', '#397a54'];
        for (var i = 0; i < 3; i++) {
          var w = (30 - i * 7) * tr.s, yy = tr.y - (16 + i * 20) * tr.s;
          ctx.fillStyle = greens[i];
          ctx.beginPath();
          ctx.moveTo(cx - w, yy); ctx.lineTo(cx + w, yy); ctx.lineTo(cx, yy - 34 * tr.s);
          ctx.closePath(); ctx.fill();
        }
      } else if (tr.kind === 'palm') {
        ctx.strokeStyle = '#7a5c3e'; ctx.lineWidth = 6 * tr.s;
        ctx.beginPath(); ctx.moveTo(tr.x, tr.y);
        ctx.quadraticCurveTo(tr.x + 10 * tr.s, tr.y - 30 * tr.s, cx + 12 * tr.s, cy - 8 * tr.s); ctx.stroke();
        ctx.strokeStyle = '#3f9e5f'; ctx.lineWidth = 4.5 * tr.s;
        for (var f = 0; f < 7; f++) {
          var a = (f / 7) * Math.PI * 2 + tr.sway;
          ctx.beginPath();
          ctx.moveTo(cx + 12 * tr.s, cy - 8 * tr.s);
          ctx.quadraticCurveTo(cx + 12 * tr.s + Math.cos(a) * 30 * tr.s, cy - 8 * tr.s + Math.sin(a) * 12 * tr.s - 12 * tr.s,
            cx + 12 * tr.s + Math.cos(a) * 44 * tr.s, cy - 8 * tr.s + Math.sin(a) * 22 * tr.s + 8 * tr.s);
          ctx.stroke();
        }
        circle(cx + 8 * tr.s, cy - 2 * tr.s, 4.5 * tr.s, '#8a6a42');
        circle(cx + 17 * tr.s, cy - 1 * tr.s, 4 * tr.s, '#77572f');
      } else {
        var palette = tr.kind === 'ember'
          ? ['#c6532e', '#e07b35', '#eda83e', '#b83f2a']
          : ['#3c7d47', '#4c9955', '#67b364', '#2f6b3e'];
        for (var b = 0; b < 6; b++) {
          var ba = R.hash2(Math.floor(tr.seed), b, 7) * Math.PI * 2;
          var br = (10 + R.hash2(b, Math.floor(tr.seed), 9) * 16) * tr.s;
          circle(cx + Math.cos(ba) * br * 0.75, cy + Math.sin(ba) * br * 0.5,
            (17 + R.hash2(b, 3, Math.floor(tr.seed)) * 10) * tr.s, palette[b % palette.length]);
        }
        circle(cx - 7 * tr.s, cy - 10 * tr.s, 13 * tr.s, palette[2]);
        if (tr.kind === 'ember') {
          ctx.fillStyle = 'rgba(255,190,90,.8)';
          for (var s2 = 0; s2 < 4; s2++) {
            var sa = t * 0.7 + tr.sway + s2 * 1.7;
            ctx.fillRect(cx + Math.cos(sa) * 26 * tr.s, cy + 14 * tr.s + Math.sin(sa * 2) * 7, 3, 3);
          }
        }
      }
    }

    function drawBuilding(B, t, dark) {
      var x = B.x - B.w / 2, y = B.y - B.h / 2;
      shadow(B.x + 10, B.y + B.h / 2 + 4, B.w * 0.58, 12, 0.24);
      /* Walls with a lit south face. */
      var wallLight = Math.round(238 * B.wall), wallDark = Math.round(196 * B.wall);
      ctx.fillStyle = 'rgb(' + wallLight + ',' + Math.round(wallLight * 0.92) + ',' + Math.round(wallLight * 0.76) + ')';
      ctx.fillRect(x, y + B.h * 0.32, B.w, B.h * 0.68);
      ctx.fillStyle = 'rgb(' + wallDark + ',' + Math.round(wallDark * 0.88) + ',' + Math.round(wallDark * 0.68) + ')';
      ctx.fillRect(x, y + B.h * 0.32, B.w * 0.16, B.h * 0.68);
      /* Roof: two slopes meeting at a ridge, hue per house. */
      var roof = 'hsl(' + B.roof + ',52%,' + (B.kind === 'barn' ? 34 : 42) + '%)';
      var roofHi = 'hsl(' + B.roof + ',58%,54%)';
      ctx.fillStyle = roof;
      ctx.beginPath();
      ctx.moveTo(x - 7, y + B.h * 0.38); ctx.lineTo(B.x, y - B.h * 0.34); ctx.lineTo(x + B.w + 7, y + B.h * 0.38);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = roofHi;
      ctx.beginPath();
      ctx.moveTo(B.x, y - B.h * 0.34); ctx.lineTo(x + B.w + 7, y + B.h * 0.38); ctx.lineTo(B.x + B.w * 0.18, y + B.h * 0.38);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(60,36,20,.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 7, y + B.h * 0.38); ctx.lineTo(x + B.w + 7, y + B.h * 0.38); ctx.stroke();
      /* Door, windows (warm at night), chimney smoke. */
      ctx.fillStyle = '#5d4230';
      ctx.fillRect(B.x - 8, y + B.h - 30, 16, 30);
      circle(B.x + 4, y + B.h - 15, 2, '#e8b64c');
      var winCol = dark > 0.35 ? '#ffd98a' : '#9fc6d4';
      [-0.3, 0.3].forEach(function (off) {
        ctx.fillStyle = winCol;
        ctx.fillRect(B.x + off * B.w - 7, y + B.h * 0.52, 14, 16);
        ctx.strokeStyle = 'rgba(80,58,36,.8)'; ctx.lineWidth = 2;
        ctx.strokeRect(B.x + off * B.w - 7, y + B.h * 0.52, 14, 16);
        ctx.beginPath();
        ctx.moveTo(B.x + off * B.w, y + B.h * 0.52); ctx.lineTo(B.x + off * B.w, y + B.h * 0.52 + 16);
        ctx.stroke();
      });
      if (B.kind === 'hall') {
        circle(B.x, y + B.h * 0.16, 13, '#f4e8cf');
        ctx.strokeStyle = '#5d4230'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(B.x, y + B.h * 0.16, 13, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(B.x, y + B.h * 0.16);
        ctx.lineTo(B.x + Math.cos(t * 0.05) * 8, y + B.h * 0.16 + Math.sin(t * 0.05) * 8); ctx.stroke();
      }
      if (B.kind !== 'barn') {
        ctx.fillStyle = '#8a7a68';
        ctx.fillRect(x + B.w * 0.68, y - B.h * 0.30, 11, 20);
        for (var p = 0; p < 3; p++) {
          var ph = ((t * 0.16 + B.seed * 0.01 + p / 3) % 1);
          ctx.fillStyle = 'rgba(245,245,250,' + (0.30 * (1 - ph)) + ')';
          ctx.beginPath();
          ctx.arc(x + B.w * 0.68 + 6 + ph * 26, y - B.h * 0.30 - ph * 44, 5 + ph * 11, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function drawPerson(p, t, opts) {
      opts = opts || {};
      var bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3.2 : Math.sin(t * 2 + (p.seed || 0)) * 0.7;
      var s = p.small ? 0.72 : 1;
      shadow(p.x, p.y + 3, 13 * s, 5 * s, 0.28);
      var dir = Math.cos(p.angle) >= 0 ? 1 : -1;
      var legSwing = p.moving ? Math.sin(p.walkPhase) * 7 : 0;
      ctx.strokeStyle = '#3c4656'; ctx.lineWidth = 5.5 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y - 14 * s - bob);
      ctx.lineTo(p.x + legSwing * dir, p.y - 1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p.x, p.y - 14 * s - bob);
      ctx.lineTo(p.x - legSwing * dir, p.y - 1); ctx.stroke();
      /* Coat */
      var coat = opts.coat || ('hsl(' + p.hue + ',48%,42%)');
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.moveTo(p.x - 10 * s, p.y - 13 * s - bob);
      ctx.quadraticCurveTo(p.x - 11 * s, p.y - 34 * s - bob, p.x, p.y - 36 * s - bob);
      ctx.quadraticCurveTo(p.x + 11 * s, p.y - 34 * s - bob, p.x + 10 * s, p.y - 13 * s - bob);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.20)';
      ctx.fillRect(p.x - 2 * s, p.y - 35 * s - bob, 4 * s, 20 * s);
      /* Arms swing opposite the legs. */
      ctx.strokeStyle = coat; ctx.lineWidth = 5 * s;
      ctx.beginPath(); ctx.moveTo(p.x - 8 * s, p.y - 31 * s - bob);
      ctx.lineTo(p.x - 12 * s - legSwing * 0.6 * dir, p.y - 16 * s - bob); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p.x + 8 * s, p.y - 31 * s - bob);
      ctx.lineTo(p.x + 12 * s + legSwing * 0.6 * dir, p.y - 16 * s - bob); ctx.stroke();
      /* Head, hair, hat. */
      var skins = ['#f2c9a0', '#e0aa7e', '#b97f56', '#8a5a3b'];
      circle(p.x, p.y - 44 * s - bob, 9.5 * s, skins[p.skin || 0]);
      ctx.fillStyle = opts.hair || '#4a3220';
      ctx.beginPath(); ctx.arc(p.x, p.y - 47 * s - bob, 9.5 * s, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
      if (opts.hat) {
        ctx.fillStyle = opts.hat;
        ctx.beginPath(); ctx.ellipse(p.x, p.y - 50 * s - bob, 15 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(p.x - 8 * s, p.y - 60 * s - bob, 16 * s, 11 * s);
      }
      /* Scarf flutter for the player. */
      if (opts.scarf) {
        ctx.strokeStyle = '#ef7d5a'; ctx.lineWidth = 5 * s;
        ctx.beginPath(); ctx.moveTo(p.x - 4 * s, p.y - 37 * s - bob);
        ctx.quadraticCurveTo(p.x - 18 * s * dir, p.y - 34 * s - bob + Math.sin(t * 6) * 3,
          p.x - 27 * s * dir, p.y - 27 * s - bob + Math.sin(t * 6 + 1) * 4);
        ctx.stroke();
      }
      if (opts.lantern) {
        var lx = p.x + 17 * s * dir, ly = p.y - 18 * s - bob;
        glow(lx, ly, 185, 'rgba(255,196,92,A)', 0.85);
        ctx.fillStyle = '#3a2c18'; ctx.fillRect(lx - 5, ly - 7, 10, 14);
        ctx.fillStyle = '#ffd98a'; ctx.fillRect(lx - 3, ly - 4, 6, 8);
      }
      if (opts.marker) {
        var my = p.y - 74 * s - bob + Math.sin(t * 3.2) * 4;
        ctx.fillStyle = '#ef7d5a';
        ctx.beginPath(); ctx.moveTo(p.x, my + 12); ctx.lineTo(p.x - 8, my); ctx.lineTo(p.x + 8, my);
        ctx.closePath(); ctx.fill();
        circle(p.x, my - 5, 8, '#ef7d5a');
        ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center'; ctx.fillText('!', p.x, my - 1);
      }
    }

    function drawBoat(boat, t, isPlayer) {
      var bobY = Math.sin(t * 1.6 + boat.x * 0.01) * 2.4;
      var roll = Math.sin(t * 1.3 + boat.y * 0.01) * 0.045;
      ctx.save();
      ctx.translate(boat.x, boat.y + bobY);
      ctx.rotate(boat.angle + Math.PI / 2 + roll);
      shadow(0, 8, 20, 46, 0.22);
      /* Hull */
      ctx.fillStyle = isPlayer ? '#8a5a34' : '#6e5138';
      ctx.beginPath();
      ctx.moveTo(0, -52);
      ctx.quadraticCurveTo(24, -26, 20, 26);
      ctx.quadraticCurveTo(14, 48, 0, 48);
      ctx.quadraticCurveTo(-14, 48, -20, 26);
      ctx.quadraticCurveTo(-24, -26, 0, -52);
      ctx.fill();
      ctx.fillStyle = '#c9a05e';
      ctx.beginPath();
      ctx.moveTo(0, -44);
      ctx.quadraticCurveTo(17, -22, 14, 24);
      ctx.quadraticCurveTo(9, 40, 0, 40);
      ctx.quadraticCurveTo(-9, 40, -14, 24);
      ctx.quadraticCurveTo(-17, -22, 0, -44);
      ctx.fill();
      ctx.fillStyle = '#7a5c3e';
      ctx.fillRect(-14, 12, 28, 7); ctx.fillRect(-13, -18, 26, 7);
      /* Mast and billowing sail */
      ctx.strokeStyle = '#5d4230'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, -62); ctx.stroke();
      var billow = 16 + Math.sin(t * 2.1) * 4 + (boat.speed || 0) * 0.05;
      ctx.fillStyle = isPlayer ? '#fdf6e0' : '#e8e2d2';
      ctx.beginPath();
      ctx.moveTo(2, -60);
      ctx.quadraticCurveTo(billow + 22, -30, 3, 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(224,168,62,.85)';
      ctx.beginPath();
      ctx.moveTo(2, -60);
      ctx.quadraticCurveTo(billow + 22, -30, 3, 2);
      ctx.lineTo(3, -12);
      ctx.quadraticCurveTo(billow + 12, -32, 2, -48);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f0e6cc';
      ctx.beginPath();
      ctx.moveTo(-2, -56);
      ctx.quadraticCurveTo(-billow - 14, -28, -3, -2);
      ctx.closePath(); ctx.fill();
      /* Pennant */
      ctx.fillStyle = '#ef7d5a';
      ctx.beginPath();
      ctx.moveTo(0, -62);
      ctx.quadraticCurveTo(14, -64 + Math.sin(t * 7) * 3, 24, -59 + Math.sin(t * 7 + 1) * 4);
      ctx.lineTo(0, -55); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    function drawLighthouse(x, y, t, dark, lit) {
      shadow(x + 14, y + 6, 44, 13, 0.25);
      for (var i = 0; i < 5; i++) {
        var w = 46 - i * 5, yy = y - i * 34;
        ctx.fillStyle = i % 2 ? '#c94f3d' : '#f2ead8';
        ctx.beginPath();
        ctx.moveTo(x - w / 2, yy); ctx.lineTo(x + w / 2, yy);
        ctx.lineTo(x + (w - 5) / 2, yy - 34); ctx.lineTo(x - (w - 5) / 2, yy - 34);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#33414f'; ctx.fillRect(x - 20, y - 186, 40, 14);
      var lampOn = dark > 0.18 || lit;
      ctx.fillStyle = lampOn ? '#ffe9a8' : '#9fc6d4';
      ctx.fillRect(x - 13, y - 212, 26, 26);
      ctx.strokeStyle = '#33414f'; ctx.lineWidth = 3; ctx.strokeRect(x - 13, y - 212, 26, 26);
      ctx.fillStyle = '#c94f3d';
      ctx.beginPath(); ctx.moveTo(x - 20, y - 212); ctx.lineTo(x, y - 240); ctx.lineTo(x + 20, y - 212);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5d4230'; ctx.fillRect(x - 8, y - 32, 16, 32);
      if (lampOn) {
        var a = t * 0.45;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        [a, a + Math.PI].forEach(function (ang) {
          var grad = ctx.createRadialGradient(x, y - 199, 10, x + Math.cos(ang) * 430, y - 199 + Math.sin(ang) * 150, 430);
          grad.addColorStop(0, 'rgba(255,232,160,.34)');
          grad.addColorStop(1, 'rgba(255,232,160,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(x, y - 199);
          ctx.lineTo(x + Math.cos(ang - 0.13) * 460, y - 199 + Math.sin(ang - 0.13) * 180);
          ctx.lineTo(x + Math.cos(ang + 0.13) * 460, y - 199 + Math.sin(ang + 0.13) * 180);
          ctx.closePath(); ctx.fill();
        });
        ctx.restore();
        glow(x, y - 199, 90, 'rgba(255,224,140,A)', 0.5);
      }
    }

    function drawWindmill(x, y, t, wind) {
      shadow(x + 16, y + 6, 52, 14, 0.25);
      ctx.fillStyle = '#e8dcc0';
      ctx.beginPath();
      ctx.moveTo(x - 38, y); ctx.lineTo(x + 38, y); ctx.lineTo(x + 22, y - 132); ctx.lineTo(x - 22, y - 132);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(120,90,50,.35)';
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + 38, y); ctx.lineTo(x + 22, y - 132); ctx.lineTo(x, y - 132);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a5a34';
      ctx.beginPath(); ctx.moveTo(x - 30, y - 132); ctx.lineTo(x, y - 172); ctx.lineTo(x + 30, y - 132);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5d4230'; ctx.fillRect(x - 9, y - 36, 18, 36);
      ctx.fillStyle = '#ffd98a'; ctx.fillRect(x - 7, y - 96, 14, 18);
      /* Four lattice sails with bells, turning with the wind. */
      var rot = t * (0.35 + wind * 0.55);
      ctx.save(); ctx.translate(x, y - 138); ctx.rotate(rot);
      for (var i = 0; i < 4; i++) {
        ctx.save(); ctx.rotate(i * Math.PI / 2);
        ctx.strokeStyle = '#6e5138'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -104); ctx.stroke();
        ctx.fillStyle = 'rgba(253,246,224,.92)';
        ctx.fillRect(4, -102, 30, 74);
        ctx.strokeStyle = 'rgba(110,81,56,.7)'; ctx.lineWidth = 2;
        for (var s = 0; s < 4; s++) { ctx.beginPath(); ctx.moveTo(4, -102 + s * 19); ctx.lineTo(34, -102 + s * 19); ctx.stroke(); }
        circle(19, -104, 5, '#e8b64c');
        ctx.restore();
      }
      ctx.restore();
      circle(x, y - 138, 9, '#5d4230');
    }

    function drawObservatory(x, y, t, dark) {
      shadow(x + 16, y + 8, 62, 15, 0.25);
      ctx.fillStyle = '#d9d2c2'; ctx.fillRect(x - 52, y - 58, 104, 58);
      ctx.fillStyle = '#b8ae96'; ctx.fillRect(x - 52, y - 58, 20, 58);
      var grad = ctx.createLinearGradient(x - 52, y - 130, x + 52, y - 58);
      grad.addColorStop(0, '#7d94a8'); grad.addColorStop(0.5, '#aebfd0'); grad.addColorStop(1, '#5d7488');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(x, y - 58, 54, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#33414f';
      ctx.save(); ctx.translate(x, y - 92); ctx.rotate(-0.6);
      ctx.fillRect(-7, -58, 14, 62); ctx.restore();
      ctx.fillStyle = dark > 0.35 ? '#ffd98a' : '#9fc6d4';
      [-32, 0, 32].forEach(function (off) { ctx.fillRect(x + off - 7, y - 40, 14, 20); });
      ctx.fillStyle = '#5d4230'; ctx.fillRect(x - 9, y - 34, 18, 34);
      if (dark > 0.4) {
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        for (var i = 0; i < 8; i++) {
          var sx = x - 90 + R.hash2(i, 4, 2) * 180, sy = y - 170 + R.hash2(i, 9, 2) * 60;
          ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i * 2.1));
          ctx.fillRect(sx, sy, 2.4, 2.4);
        }
        ctx.globalAlpha = 1;
      }
    }

    function drawBeacon(b, t, lit, dark) {
      shadow(b.x + 8, b.y + 4, 30, 9, 0.25);
      ctx.fillStyle = '#7d7468';
      ctx.beginPath();
      ctx.moveTo(b.x - 24, b.y); ctx.lineTo(b.x + 24, b.y);
      ctx.lineTo(b.x + 13, b.y - 62); ctx.lineTo(b.x - 13, b.y - 62);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5d564c'; ctx.fillRect(b.x - 18, b.y - 72, 36, 12);
      if (lit) {
        var flick = Math.sin(t * 11 + b.x) * 3;
        glow(b.x, b.y - 88, 150, 'rgba(255,170,70,A)', 0.42 + dark * 0.25);
        var grad = ctx.createRadialGradient(b.x, b.y - 92, 2, b.x, b.y - 92, 34);
        grad.addColorStop(0, '#fff3c4'); grad.addColorStop(0.45, '#ffb347'); grad.addColorStop(1, 'rgba(239,90,40,.0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(b.x - 15, b.y - 72);
        ctx.quadraticCurveTo(b.x - 6, b.y - 104 + flick, b.x + flick * 0.6, b.y - 122 + flick);
        ctx.quadraticCurveTo(b.x + 9, b.y - 102, b.x + 15, b.y - 72);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,220,150,.85)';
        for (var i = 0; i < 5; i++) {
          var ph = (t * 0.7 + i / 5 + b.x * 0.001) % 1;
          ctx.globalAlpha = 1 - ph;
          ctx.fillRect(b.x + Math.sin(ph * 9 + i) * 12, b.y - 84 - ph * 64, 3, 3);
        }
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#4a3a28';
        ctx.beginPath(); ctx.moveTo(b.x - 13, b.y - 72); ctx.lineTo(b.x, b.y - 96); ctx.lineTo(b.x + 13, b.y - 72);
        ctx.closePath(); ctx.fill();
      }
    }

    /* ---- main draw ---- */
    function draw(state) {
      var cam = state.cam, t = state.t;
      var zoom = cam.zoom;
      var dark = darkness(state.hours);
      var wind = state.weather === 'rain' ? 1 : (state.weather === 'cloud' ? 0.65 : 0.4);
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      /* Sea beyond the chart edges, with distant islets. */
      var seaGrad = ctx.createLinearGradient(0, 0, 0, view.h);
      seaGrad.addColorStop(0, '#1d5a7c'); seaGrad.addColorStop(1, '#123f5c');
      ctx.fillStyle = seaGrad; ctx.fillRect(0, 0, view.w, view.h);

      ctx.save();
      ctx.translate(view.w / 2, view.h / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-cam.x, -cam.y);
      var left = cam.x - view.w / 2 / zoom - 80, right = cam.x + view.w / 2 / zoom + 80;
      var top = cam.y - view.h / 2 / zoom - 120, bottom = cam.y + view.h / 2 / zoom + 80;
      function visible(x, y, m) { return x > left - (m || 60) && x < right + (m || 60) && y > top - (m || 60) && y < bottom + (m || 60); }

      ctx.drawImage(terrain, 0, 0, world.W, world.H);

      /* Animated water: drifting wavelets and pulsing shore foam. */
      ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      var tx0 = Math.max(0, Math.floor(left / world.TILE)), tx1 = Math.min(world.COLS - 1, Math.ceil(right / world.TILE));
      var ty0 = Math.max(0, Math.floor(top / world.TILE)), ty1 = Math.min(world.ROWS - 1, Math.ceil(bottom / world.TILE));
      for (var ty = ty0; ty <= ty1; ty++) {
        for (var tx = tx0; tx <= tx1; tx++) {
          var kind = world.tiles[ty * world.COLS + tx];
          var wx = tx * world.TILE, wy = ty * world.TILE;
          var h = R.hash2(tx, ty, 123);
          if (kind === world.T.DEEP || kind === world.T.SHALLOW) {
            if (h < 0.42) {
              var ph = (t * 0.35 + h * 4) % 1;
              ctx.strokeStyle = 'rgba(210,240,245,' + (0.30 * Math.sin(ph * Math.PI)) + ')';
              var ox = wx + 8 + h * 26, oy = wy + 12 + ((h * 37) % 24);
              ctx.beginPath();
              ctx.arc(ox, oy, 7 + ph * 7, Math.PI * 1.12, Math.PI * 1.88);
              ctx.stroke();
            }
            if (kind === world.T.SHALLOW && h > 0.55) {
              var foam = 0.16 + 0.15 * Math.sin(t * 1.8 + h * 12);
              ctx.strokeStyle = 'rgba(255,255,255,' + foam + ')';
              ctx.beginPath();
              ctx.moveTo(wx + 4, wy + world.TILE - 6);
              ctx.quadraticCurveTo(wx + world.TILE / 2, wy + world.TILE - 13 - Math.sin(t * 2 + h * 9) * 3, wx + world.TILE - 4, wy + world.TILE - 6);
              ctx.stroke();
            }
          } else if (state.quality !== 'low' && (kind === world.T.GRASS || kind === world.T.MEADOW || kind === world.T.FOREST)) {
            /* Grass tufts and wildflowers, hash-placed so they never swim. */
            if (h < 0.5) {
              var gx = wx + 8 + h * 60 % 34, gy = wy + 30 + (h * 91) % 14;
              ctx.strokeStyle = 'rgba(46,110,52,.65)'; ctx.lineWidth = 2;
              for (var blade = -1; blade <= 1; blade++) {
                ctx.beginPath(); ctx.moveTo(gx + blade * 4, gy);
                ctx.quadraticCurveTo(gx + blade * 5 + Math.sin(t * 2 + h * 20) * wind * 2, gy - 7, gx + blade * 7, gy - 12);
                ctx.stroke();
              }
            }
            if (kind === world.T.MEADOW && h > 0.72) {
              var fx = wx + 10 + (h * 53) % 30, fy = wy + 14 + (h * 71) % 26;
              var petals = ['#f6e27a', '#f2a7c3', '#ffffff', '#c39bd8'][Math.floor(h * 40) % 4];
              circle(fx, fy, 3.4, petals); circle(fx, fy, 1.5, '#e8a33d');
            }
          }
        }
      }

      /* Quest route: a dotted cartographer's line. */
      if (state.route && state.route.length > 1) {
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(58,42,20,.55)'; ctx.lineWidth = 7;
        ctx.setLineDash([1, 17]); ctx.lineDashOffset = -t * 42;
        ctx.beginPath();
        state.route.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,248,225,.98)'; ctx.lineWidth = 4.6;
        ctx.beginPath();
        state.route.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
        ctx.stroke(); ctx.setLineDash([]);
        var end = state.route[state.route.length - 1];
        var pulse = 14 + Math.sin(t * 3.4) * 4;
        ctx.strokeStyle = 'rgba(239,125,90,.95)'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(end.x, end.y, pulse, 0, Math.PI * 2); ctx.stroke();
        circle(end.x, end.y, 5, '#ef7d5a');
      }

      /* Collectibles glow above the ground. */
      world.shards.forEach(function (s) {
        if (state.shardsTaken[s.id] || !visible(s.x, s.y)) return;
        var bobY = Math.sin(t * 2.4 + s.id * 1.7) * 5;
        glow(s.x, s.y - 16 + bobY, 52, 'rgba(94,231,216,A)', 0.4);
        ctx.save(); ctx.translate(s.x, s.y - 16 + bobY); ctx.rotate(Math.sin(t * 1.8 + s.id) * 0.35);
        ctx.fillStyle = '#8ff2e4';
        ctx.beginPath();
        ctx.moveTo(0, -17); ctx.lineTo(10, 0); ctx.lineTo(0, 17); ctx.lineTo(-10, 0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(10, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
        shadow(s.x, s.y + 6, 11, 4, 0.2);
      });
      world.shells.forEach(function (s) {
        if (state.shellsTaken[s.id] || !visible(s.x, s.y)) return;
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.id * 0.9);
        ctx.fillStyle = '#f6d9c8';
        ctx.beginPath(); ctx.arc(0, 0, 10, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#d89a7e'; ctx.lineWidth = 2;
        for (var i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(i * 4.4, -9); ctx.stroke(); }
        ctx.restore();
      });
      /* Race buoys */
      world.buoys.forEach(function (b, i) {
        if (!visible(b[0], b[1])) return;
        var active = state.questIndex === 4 && state.buoyIndex === i;
        var bobY = Math.sin(t * 2 + i * 2) * 3;
        shadow(b[0], b[1] + 8, 17, 6, 0.22);
        ctx.fillStyle = active ? '#ffd23e' : '#e4572e';
        ctx.beginPath();
        ctx.moveTo(b[0] - 13, b[1] + bobY); ctx.lineTo(b[0] + 13, b[1] + bobY);
        ctx.lineTo(b[0] + 6, b[1] - 26 + bobY); ctx.lineTo(b[0] - 6, b[1] - 26 + bobY);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(b[0] - 10, b[1] - 13 + bobY, 20, 6);
        ctx.fillStyle = '#33414f'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(String(i + 1), b[0], b[1] + 13 + bobY);
        if (active) {
          glow(b[0], b[1] - 14 + bobY, 66, 'rgba(255,210,62,A)', 0.45);
          ctx.strokeStyle = 'rgba(255,210,62,.9)'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(b[0], b[1], 30 + Math.sin(t * 4) * 5, 0, Math.PI * 2); ctx.stroke();
        }
      });

      /* Depth-sorted world objects. */
      var drawables = [];
      world.trees.forEach(function (tr) { if (visible(tr.x, tr.y, 90)) drawables.push({ y: tr.y, fn: function () { drawTree(tr, t, wind); } }); });
      world.bushes.forEach(function (b) {
        if (!visible(b.x, b.y)) return;
        drawables.push({ y: b.y, fn: function () {
          shadow(b.x + 4, b.y + 3, 15 * b.s, 5 * b.s, 0.18);
          circle(b.x - 9 * b.s, b.y - 8 * b.s, 11 * b.s, '#3f7d47');
          circle(b.x + 8 * b.s, b.y - 10 * b.s, 12 * b.s, '#4c9955');
          circle(b.x, b.y - 16 * b.s, 12 * b.s, '#5cab60');
          if (b.berry) { circle(b.x - 6 * b.s, b.y - 14 * b.s, 2.6, '#e4572e'); circle(b.x + 7 * b.s, b.y - 10 * b.s, 2.6, '#e4572e'); }
        } });
      });
      world.rocks.forEach(function (r) {
        if (!visible(r.x, r.y)) return;
        drawables.push({ y: r.y, fn: function () {
          shadow(r.x + 5, r.y + 4, 17 * r.s, 6 * r.s, 0.2);
          ctx.fillStyle = '#8b9299';
          ctx.beginPath();
          ctx.moveTo(r.x - 17 * r.s, r.y); ctx.lineTo(r.x - 8 * r.s, r.y - 17 * r.s);
          ctx.lineTo(r.x + 7 * r.s, r.y - 21 * r.s); ctx.lineTo(r.x + 17 * r.s, r.y - 5 * r.s);
          ctx.lineTo(r.x + 13 * r.s, r.y); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.28)';
          ctx.beginPath();
          ctx.moveTo(r.x - 8 * r.s, r.y - 17 * r.s); ctx.lineTo(r.x + 7 * r.s, r.y - 21 * r.s);
          ctx.lineTo(r.x + 3 * r.s, r.y - 8 * r.s); ctx.closePath(); ctx.fill();
        } });
      });
      world.buildings.forEach(function (B) { if (visible(B.x, B.y, 130)) drawables.push({ y: B.y + B.h / 2, fn: function () { drawBuilding(B, t, dark); } }); });
      world.stalls.forEach(function (s) {
        if (!visible(s.x, s.y)) return;
        drawables.push({ y: s.y + 14, fn: function () {
          shadow(s.x + 5, s.y + 16, 26, 7, 0.22);
          ctx.fillStyle = '#8a6a42'; ctx.fillRect(s.x - 22, s.y, 44, 16);
          ctx.fillStyle = '#e8b64c';
          for (var i = 0; i < 5; i++) circle(s.x - 15 + i * 8, s.y + 4, 4.4, ['#f2a03d', '#e4572e', '#a8c256', '#f6e27a', '#c94f3d'][i]);
          for (var stripe = 0; stripe < 6; stripe++) {
            ctx.fillStyle = stripe % 2 ? '#fdf6e0' : ('hsl(' + s.hue + ',62%,48%)');
            ctx.beginPath();
            ctx.moveTo(s.x - 27 + stripe * 9, s.y - 6);
            ctx.lineTo(s.x - 18 + stripe * 9, s.y - 6);
            ctx.lineTo(s.x - 13 + stripe * 9, s.y - 30);
            ctx.lineTo(s.x - 22 + stripe * 9, s.y - 30);
            ctx.closePath(); ctx.fill();
          }
          ctx.strokeStyle = '#6e5138'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(s.x - 24, s.y + 14); ctx.lineTo(s.x - 20, s.y - 28);
          ctx.moveTo(s.x + 24, s.y + 14); ctx.lineTo(s.x + 20, s.y - 28); ctx.stroke();
        } });
      });
      world.crates.forEach(function (c) {
        if (!visible(c.x, c.y)) return;
        drawables.push({ y: c.y, fn: function () {
          ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
          ctx.fillStyle = '#a1814f'; ctx.fillRect(-c.s / 2, -c.s / 2, c.s, c.s);
          ctx.strokeStyle = 'rgba(80,58,30,.8)'; ctx.lineWidth = 2; ctx.strokeRect(-c.s / 2, -c.s / 2, c.s, c.s);
          ctx.beginPath(); ctx.moveTo(-c.s / 2, -c.s / 2); ctx.lineTo(c.s / 2, c.s / 2);
          ctx.moveTo(c.s / 2, -c.s / 2); ctx.lineTo(-c.s / 2, c.s / 2); ctx.stroke();
          ctx.restore();
        } });
      });
      world.stones.forEach(function (s) {
        drawables.push({ y: s.y, fn: function () {
          shadow(s.x + 6, s.y + 3, 17, 6, 0.22);
          ctx.fillStyle = '#8d97a3';
          ctx.beginPath();
          ctx.moveTo(s.x - 13, s.y); ctx.lineTo(s.x - 9, s.y - s.h);
          ctx.lineTo(s.x + 8, s.y - s.h - 8); ctx.lineTo(s.x + 13, s.y);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.25)';
          ctx.beginPath();
          ctx.moveTo(s.x - 9, s.y - s.h); ctx.lineTo(s.x + 8, s.y - s.h - 8);
          ctx.lineTo(s.x + 4, s.y - s.h * 0.4); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(94,231,216,' + (0.25 + 0.2 * Math.sin(t * 1.6 + s.a * 3)) + ')';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(s.x - 4, s.y - 12); ctx.lineTo(s.x + 3, s.y - s.h * 0.62); ctx.stroke();
        } });
      });
      world.lamps.forEach(function (l) {
        if (!visible(l.x, l.y)) return;
        drawables.push({ y: l.y, fn: function () {
          ctx.strokeStyle = '#33414f'; ctx.lineWidth = 4; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(l.x, l.y - 44); ctx.stroke();
          var on = dark > 0.22;
          if (on) glow(l.x, l.y - 50, 175, 'rgba(255,196,92,A)', 0.85);
          ctx.fillStyle = '#33414f'; ctx.fillRect(l.x - 7, l.y - 60, 14, 17);
          ctx.fillStyle = on ? '#ffd98a' : '#cfe3ea'; ctx.fillRect(l.x - 4.5, l.y - 57, 9, 11);
        } });
      });
      /* Landmark structures */
      drawables.push({ y: 2470, fn: function () { drawLighthouse(620, 2470, t, dark, state.beaconsLit[0]); } });
      drawables.push({ y: 1780, fn: function () { drawWindmill(1620, 1780, t, wind); } });
      drawables.push({ y: 720, fn: function () { drawObservatory(2980, 720, t, dark); } });
      world.beacons.forEach(function (b, i) {
        if (i === 0) return; /* Gullwatch beacon stands by the lighthouse, drawn below */
        drawables.push({ y: b.y, fn: function () { drawBeacon(b, t, state.beaconsLit[i], dark); } });
      });
      drawables.push({ y: 2520, fn: function () { drawBeacon(world.beacons[0], t, state.beaconsLit[0], dark); } });
      /* Emberwood shrine arch, summit cairn, ninth bell frame */
      drawables.push({ y: 880, fn: function () {
        ctx.fillStyle = '#a83f2a';
        ctx.fillRect(838, 800, 13, 92); ctx.fillRect(909, 800, 13, 92);
        ctx.fillRect(822, 786, 116, 15); ctx.fillRect(836, 820, 88, 10);
        for (var i = 0; i < 6; i++) {
          ctx.strokeStyle = ['#f2c96b', '#ef7d5a', '#2fa8a0'][i % 3]; ctx.lineWidth = 3;
          var rx = 848 + i * 13;
          ctx.beginPath(); ctx.moveTo(rx, 830);
          ctx.quadraticCurveTo(rx + Math.sin(t * 3 + i) * 6, 852, rx + Math.sin(t * 3 + i + 1) * 8, 872);
          ctx.stroke();
        }
      } });
      drawables.push({ y: 545, fn: function () {
        ctx.fillStyle = '#8d97a3';
        [[0, 0, 34], [-6, -20, 26], [4, -38, 19], [0, -53, 13]].forEach(function (s) {
          ctx.beginPath(); ctx.ellipse(2080 + s[0], 545 + s[1], s[2], s[2] * 0.55, 0, 0, Math.PI * 2); ctx.fill();
        });
        ctx.strokeStyle = '#5d4230'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(2080, 500); ctx.lineTo(2080, 442); ctx.stroke();
        ctx.fillStyle = '#2fa8a0';
        ctx.beginPath(); ctx.moveTo(2080, 442);
        ctx.quadraticCurveTo(2108, 436 + Math.sin(t * 5) * 4, 2132, 448 + Math.sin(t * 5 + 1) * 5);
        ctx.lineTo(2080, 462); ctx.closePath(); ctx.fill();
      } });
      drawables.push({ y: 2385, fn: function () {
        ctx.strokeStyle = '#6e5138'; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(3346, 2385); ctx.lineTo(3358, 2296);
        ctx.moveTo(3414, 2385); ctx.lineTo(3402, 2296);
        ctx.moveTo(3346, 2302); ctx.lineTo(3414, 2302);
        ctx.stroke();
        var swing = Math.sin(t * 1.1) * 0.16;
        ctx.save(); ctx.translate(3380, 2302); ctx.rotate(swing);
        ctx.fillStyle = '#e8b64c';
        ctx.beginPath();
        ctx.moveTo(-16, 34); ctx.quadraticCurveTo(-14, 6, 0, 2);
        ctx.quadraticCurveTo(14, 6, 16, 34); ctx.closePath(); ctx.fill();
        circle(0, 38, 5, '#b97a24');
        ctx.restore();
      } });
      /* Ambient sailboats and people */
      state.sailboats.forEach(function (b) {
        if (visible(b.x, b.y, 120)) drawables.push({ y: b.y, fn: function () { drawBoat(b, t, false); } });
      });
      state.npcs.forEach(function (n) {
        if (!visible(n.x, n.y)) return;
        var isTarget = state.questNpcId === n.id;
        drawables.push({ y: n.y, fn: function () {
          drawPerson(n, t, { marker: isTarget });
          if (R.dist(n.x, n.y, state.player.x, state.player.y) < 260) {
            ctx.font = '600 13px sans-serif'; ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(8,20,31,.55)';
            var w = ctx.measureText(n.name).width + 16;
            ctx.beginPath(); ctx.roundRect(n.x - w / 2, n.y - 82, w, 20, 10); ctx.fill();
            ctx.fillStyle = '#f4e8cf'; ctx.fillText(n.name, n.x, n.y - 68);
          }
        } });
      });
      /* The player's boat, and the player */
      drawables.push({ y: state.boat.y, fn: function () { drawBoat(state.boat, t, true); } });
      if (state.player.mode === 'foot') {
        drawables.push({ y: state.player.y, fn: function () {
          drawPerson(state.player, t, {
            coat: '#1f6f78', hair: '#2e2018', hat: '#e8b64c', scarf: true,
            lantern: state.player.lantern
          });
        } });
      } else {
        drawables.push({ y: state.boat.y + 1, fn: function () {
          var p = { x: state.boat.x, y: state.boat.y + 16, angle: state.boat.angle, moving: false, walkPhase: 0, seed: 3 };
          drawPerson(p, t, { coat: '#1f6f78', hair: '#2e2018', hat: '#e8b64c', scarf: true, lantern: state.player.lantern });
        } });
      }
      /* Festival bunting over the quay */
      if (state.festival) {
        drawables.push({ y: 2290, fn: function () {
          for (var strand = 0; strand < 3; strand++) {
            var y0 = 2180 + strand * 52;
            ctx.strokeStyle = 'rgba(244,232,207,.8)'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(760, y0);
            ctx.quadraticCurveTo(980, y0 + 46, 1200, y0); ctx.stroke();
            for (var i = 0; i < 15; i++) {
              var u = i / 14;
              var bx = R.lerp(760, 1200, u);
              var by = y0 + Math.sin(u * Math.PI) * 42 + Math.sin(t * 4 + i) * 2;
              ctx.fillStyle = ['#ef7d5a', '#f2c96b', '#2fa8a0', '#f2a7c3'][i % 4];
              ctx.beginPath(); ctx.moveTo(bx - 9, by); ctx.lineTo(bx + 9, by); ctx.lineTo(bx, by + 20);
              ctx.closePath(); ctx.fill();
            }
          }
        } });
      }
      drawables.sort(function (a, b) { return a.y - b.y; });
      drawables.forEach(function (d) { d.fn(); });

      /* Particles */
      state.particles.forEach(function (p) {
        var a = R.clamp(p.life / p.maxLife, 0, 1);
        if (p.kind === 'wake') {
          ctx.strokeStyle = 'rgba(230,248,250,' + (a * 0.5) + ')'; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - a), 0, Math.PI * 2); ctx.stroke();
        } else if (p.kind === 'firefly') {
          glow(p.x, p.y, 16, 'rgba(255,230,140,A)', a * 0.7);
          circle(p.x, p.y, 2, 'rgba(255,240,180,' + a + ')');
        } else {
          ctx.globalAlpha = a;
          ctx.fillStyle = p.color;
          if (p.kind === 'confetti') {
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.life * 7);
            ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
            ctx.restore();
          } else {
            circle(p.x, p.y, p.size * a + 0.6, p.color);
          }
          ctx.globalAlpha = 1;
        }
      });

      /* Birds: flapping silhouettes with soft shadows on the ground. */
      state.birds.forEach(function (b) {
        var flap = Math.sin(t * 9 + b.phase) * 7;
        ctx.strokeStyle = 'rgba(20,34,44,.28)'; ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(b.x - 13, b.y + 46 + flap * 0.4);
        ctx.quadraticCurveTo(b.x, b.y + 40, b.x + 13, b.y + 46 + flap * 0.4);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(24,38,50,.92)'; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(b.x - 15, b.y - flap);
        ctx.quadraticCurveTo(b.x - 5, b.y + 3, b.x, b.y);
        ctx.quadraticCurveTo(b.x + 5, b.y + 3, b.x + 15, b.y - flap);
        ctx.stroke();
      });

      /* Drifting cloud shadows */
      if (state.weather !== 'rain') {
        ctx.fillStyle = 'rgba(16,38,52,' + (state.weather === 'cloud' ? 0.16 : 0.09) + ')';
        for (var c = 0; c < 7; c++) {
          var cx = ((c * 733 + t * (14 + wind * 22)) % (world.W + 900)) - 450;
          var cy = (c * 521) % world.H;
          if (!visible(cx, cy, 420)) continue;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 300, 105, 0.25, 0, Math.PI * 2);
          ctx.ellipse(cx + 180, cy + 36, 210, 82, 0.25, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      /* ---- screen-space light grade, weather, vignette ---- */
      var light = daylight(state.hours);
      if (light.alpha > 0.003) {
        ctx.fillStyle = R.css(light.tint, light.alpha);
        ctx.fillRect(0, 0, view.w, view.h);
      }
      /* Golden-hour sun wash from the west / dawn from the east. */
      var sunWarm = Math.max(0, 1 - Math.abs(state.hours - 17.9) / 1.5) +
        Math.max(0, 1 - Math.abs(state.hours - 7.1) / 1.2);
      if (sunWarm > 0.02) {
        var fromEast = state.hours < 12;
        var sg = ctx.createRadialGradient(fromEast ? view.w : 0, view.h * 0.28, 60,
          fromEast ? view.w : 0, view.h * 0.28, view.w * 0.95);
        sg.addColorStop(0, 'rgba(255,176,92,' + (0.30 * sunWarm) + ')');
        sg.addColorStop(1, 'rgba(255,176,92,0)');
        ctx.fillStyle = sg; ctx.fillRect(0, 0, view.w, view.h);
      }
      if (state.weather === 'rain') {
        ctx.fillStyle = 'rgba(38,58,78,.13)'; ctx.fillRect(0, 0, view.w, view.h);
        ctx.strokeStyle = 'rgba(205,232,245,.55)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
        var drops = state.quality === 'low' ? 90 : 210;
        ctx.beginPath();
        for (var d2 = 0; d2 < drops; d2++) {
          var rx = (R.hash2(d2, 5, 8) * (view.w + 200) + t * 260) % (view.w + 200) - 100;
          var ry = (R.hash2(d2, 9, 8) * view.h + t * 980) % view.h;
          ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 24);
        }
        ctx.stroke();
      }
      if (state.weather === 'fog') {
        for (var f2 = 0; f2 < 6; f2++) {
          var fy = ((f2 * 173 + t * 12) % (view.h + 220)) - 110;
          var fg = ctx.createLinearGradient(0, fy - 70, 0, fy + 70);
          fg.addColorStop(0, 'rgba(225,238,242,0)');
          fg.addColorStop(0.5, 'rgba(225,238,242,.30)');
          fg.addColorStop(1, 'rgba(225,238,242,0)');
          ctx.fillStyle = fg; ctx.fillRect(0, fy - 70, view.w, 140);
        }
        ctx.fillStyle = 'rgba(215,232,238,.13)'; ctx.fillRect(0, 0, view.w, view.h);
      }
      if (state.weather === 'cloud') {
        ctx.fillStyle = 'rgba(70,88,104,.13)'; ctx.fillRect(0, 0, view.w, view.h);
      }
      var vg = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.42,
        view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.78);
      vg.addColorStop(0, 'rgba(4,12,20,0)');
      vg.addColorStop(1, 'rgba(4,12,20,.38)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, view.w, view.h);
    }

    /* ---- charts ---- */
    function drawChartBase(g, w, h, parchment) {
      var sea = g.createLinearGradient(0, 0, 0, h);
      if (parchment) { sea.addColorStop(0, '#b8d2d8'); sea.addColorStop(1, '#8fb8c4'); }
      else { sea.addColorStop(0, '#1d5a7c'); sea.addColorStop(1, '#123f5c'); }
      g.fillStyle = sea; g.fillRect(0, 0, w, h);
      g.drawImage(terrain, 0, 0, w, h);
      if (parchment) {
        g.fillStyle = 'rgba(244,232,207,.14)'; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(90,64,32,.25)'; g.lineWidth = 1;
        for (var i = 1; i < 8; i++) {
          g.beginPath(); g.moveTo((w / 8) * i, 0); g.lineTo((w / 8) * i, h); g.stroke();
          g.beginPath(); g.moveTo(0, (h / 6) * i); g.lineTo(w, (h / 6) * i); g.stroke();
        }
      }
    }
    function drawMinimap(mini, state) {
      var g = mini.getContext('2d');
      var w = mini.width, h = mini.height;
      var sx = w / world.W, sy = h / world.H;
      drawChartBase(g, w, h, false);
      if (state.route) {
        g.strokeStyle = 'rgba(255,248,225,.95)'; g.lineWidth = 1.8; g.setLineDash([2, 4]);
        g.beginPath();
        state.route.forEach(function (p, i) { if (i === 0) g.moveTo(p.x * sx, p.y * sy); else g.lineTo(p.x * sx, p.y * sy); });
        g.stroke(); g.setLineDash([]);
      }
      world.landmarks.forEach(function (lm) {
        if (!state.discovered[lm.id]) return;
        g.fillStyle = '#f2c96b';
        g.beginPath(); g.arc(lm.x * sx, lm.y * sy, 3, 0, Math.PI * 2); g.fill();
      });
      if (state.questTarget) {
        var pulse = 4.5 + Math.sin(state.t * 4) * 1.6;
        g.strokeStyle = '#ef7d5a'; g.lineWidth = 2;
        g.beginPath(); g.arc(state.questTarget.x * sx, state.questTarget.y * sy, pulse + 3, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#ef7d5a';
        g.beginPath(); g.arc(state.questTarget.x * sx, state.questTarget.y * sy, 3.4, 0, Math.PI * 2); g.fill();
      }
      /* Boat and player arrow */
      g.fillStyle = '#c9a05e';
      g.beginPath(); g.arc(state.boat.x * sx, state.boat.y * sy, 3, 0, Math.PI * 2); g.fill();
      var px = state.player.x * sx, py = state.player.y * sy;
      g.save(); g.translate(px, py); g.rotate(state.player.angle + Math.PI / 2);
      g.fillStyle = '#ffffff'; g.strokeStyle = '#12303f'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6);
      g.closePath(); g.fill(); g.stroke();
      g.restore();
      g.strokeStyle = 'rgba(224,168,62,.65)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    }

    function drawBigMap(big, state) {
      var g = big.getContext('2d');
      var w = big.width, h = big.height;
      var sx = w / world.W, sy = h / world.H;
      drawChartBase(g, w, h, true);
      /* Sea names in a cartographer's hand */
      g.fillStyle = 'rgba(28,66,88,.75)';
      g.font = 'italic 600 21px Georgia, serif'; g.textAlign = 'center';
      g.fillText('the Saffron Sea', w * 0.30, h * 0.93);
      g.fillText('Gullwater', w * 0.08, h * 0.30);
      g.fillText('the Bell Deep', w * 0.90, h * 0.62);
      g.font = 'italic 600 17px Georgia, serif';
      g.fillText('Mirror Lake', 1980 * sx, 1360 * sy + 6);
      /* Roads faintly, route boldly */
      g.strokeStyle = 'rgba(120,90,50,.5)'; g.lineWidth = 2.4; g.lineJoin = 'round';
      world.roads.forEach(function (line) {
        g.beginPath();
        line.forEach(function (p, i) { if (i === 0) g.moveTo(p[0] * sx, p[1] * sy); else g.lineTo(p[0] * sx, p[1] * sy); });
        g.stroke();
      });
      if (state.route) {
        g.strokeStyle = '#c94f3d'; g.lineWidth = 3.4; g.setLineDash([3, 9]); g.lineCap = 'round';
        g.beginPath();
        state.route.forEach(function (p, i) { if (i === 0) g.moveTo(p.x * sx, p.y * sy); else g.lineTo(p.x * sx, p.y * sy); });
        g.stroke(); g.setLineDash([]);
      }
      /* Undiscovered shards hinted only near the player; found places named */
      world.shards.forEach(function (s) {
        if (state.shardsTaken[s.id]) return;
        if (R.dist(s.x, s.y, state.player.x, state.player.y) > 900 && !state.chartAll) return;
        g.fillStyle = '#1f8a80';
        g.save(); g.translate(s.x * sx, s.y * sy); g.rotate(Math.PI / 4);
        g.fillRect(-4, -4, 8, 8); g.restore();
      });
      world.landmarks.forEach(function (lm) {
        var x = lm.x * sx, y = lm.y * sy;
        if (state.discovered[lm.id]) {
          g.fillStyle = '#8a5a1d';
          g.beginPath(); g.arc(x, y, 6.5, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#f2c96b';
          g.beginPath(); g.arc(x, y, 4.2, 0, Math.PI * 2); g.fill();
          g.font = '700 15.5px Georgia, serif'; g.textAlign = 'left';
          var label = lm.icon + ' ' + lm.name;
          var tw = g.measureText(label).width;
          var lx = x + 11; if (lx + tw > w - 8) lx = x - tw - 11;
          g.fillStyle = 'rgba(244,232,207,.88)';
          g.beginPath(); g.roundRect(lx - 5, y - 12, tw + 10, 22, 6); g.fill();
          g.fillStyle = '#3a2a14'; g.fillText(label, lx, y + 4);
        } else {
          g.fillStyle = 'rgba(58,42,20,.55)';
          g.font = '700 16px Georgia, serif'; g.textAlign = 'center';
          g.fillText('?', x, y + 5);
        }
      });
      if (state.questTarget) {
        var qx = state.questTarget.x * sx, qy = state.questTarget.y * sy;
        g.strokeStyle = '#c94f3d'; g.lineWidth = 3;
        g.beginPath(); g.arc(qx, qy, 13 + Math.sin(state.t * 4) * 3, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#c94f3d';
        g.beginPath(); g.arc(qx, qy, 5, 0, Math.PI * 2); g.fill();
      }
      var px = state.player.x * sx, py = state.player.y * sy;
      g.save(); g.translate(px, py); g.rotate(state.player.angle + Math.PI / 2);
      g.fillStyle = '#12303f'; g.strokeStyle = '#f4e8cf'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 10); g.lineTo(0, 5); g.lineTo(-8, 10);
      g.closePath(); g.fill(); g.stroke();
      g.restore();
      /* Compass rose and scale bar */
      var cx = w - 66, cy = 66;
      g.save(); g.translate(cx, cy);
      for (var i = 0; i < 8; i++) {
        g.save(); g.rotate(i * Math.PI / 4);
        g.fillStyle = i % 2 ? 'rgba(58,42,20,.55)' : '#8a5a1d';
        g.beginPath(); g.moveTo(0, i % 2 ? -26 : -40); g.lineTo(6, 0); g.lineTo(-6, 0);
        g.closePath(); g.fill(); g.restore();
      }
      g.fillStyle = '#3a2a14'; g.font = '700 19px Georgia, serif'; g.textAlign = 'center';
      g.fillText('N', 0, -48);
      g.restore();
      g.fillStyle = '#3a2a14'; g.fillRect(26, h - 34, 112, 6);
      g.fillStyle = '#f4e8cf'; g.fillRect(26, h - 34, 56, 6);
      g.strokeStyle = '#3a2a14'; g.lineWidth = 1.6; g.strokeRect(26, h - 34, 112, 6);
      g.fillStyle = '#3a2a14'; g.font = '600 13px Georgia, serif'; g.textAlign = 'left';
      g.fillText('0        250 m        500 m', 26, h - 42);
      g.strokeStyle = 'rgba(90,64,32,.8)'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
    }

    return {
      draw: draw, drawMinimap: drawMinimap, drawBigMap: drawBigMap,
      view: view, darkness: darkness
    };
  }

  TA.Render = { create: create };
})();

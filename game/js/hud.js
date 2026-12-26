/* Tidebound Atlas — the chart: minimap and full named map, painted from
   the same heightfield the player walks, so the map matches the world.
   Gold route, teal shards, landmark flags and the player's arrow. */
(function () {
  'use strict';
  var TA = window.TA = window.TA || {};
  var T = TA.Terrain, R = TA.Rng;
  var EXTENT = 560;              /* chart covers x,z in [-560, 560] */

  /* Pre-paint the island once at chart resolution. */
  var chartImage = null;
  function paintChart() {
    var size = 420;
    var canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    var ctx = canvas.getContext('2d');
    var img = ctx.createImageData(size, size);
    for (var py = 0; py < size; py++) {
      for (var px = 0; px < size; px++) {
        var x = (px / size - 0.5) * EXTENT * 2;
        var z = (py / size - 0.5) * EXTENT * 2;
        var h = T.heightAt(x, z);
        var c;
        if (h < 0) {
          var depth = R.clamp(-h / 9, 0, 1);
          c = R.mix([86, 168, 160], [18, 74, 102], depth);
        } else {
          var col = T.colourAt(x, z, h, T.slopeAt(x, z));
          c = [col[0] * 255, col[1] * 255, col[2] * 255];
          if (h < 1.6) c = R.mix(c, [238, 214, 160], 0.55);
        }
        var i = (py * size + px) * 4;
        img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    /* Soft vignette so the chart reads as parchment, not a screenshot. */
    var grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.32, size / 2, size / 2, size * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(6,24,36,0.38)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    chartImage = canvas;
    return canvas;
  }
  function worldToChart(x, z, w, h) {
    return [(x / (EXTENT * 2) + 0.5) * w, (z / (EXTENT * 2) + 0.5) * h];
  }
  function chartToWorld(px, py, w, h) {
    return [(px / w - 0.5) * EXTENT * 2, (py / h - 0.5) * EXTENT * 2];
  }

  function drawMarkers(ctx, state, w, h, detailed) {
    var i, p;
    /* Tide shards still waiting. */
    ctx.fillStyle = '#57e6c9';
    for (i = 0; i < T.SHARDS.length; i++) {
      if (state.shardsTaken[i]) continue;
      p = worldToChart(T.SHARDS[i][0], T.SHARDS[i][1], w, h);
      ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(Math.PI / 4);
      var s = detailed ? 5 : 3.4;
      ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.restore();
    }
    /* Landmarks: named flags once discovered, faint dots before. */
    ctx.font = detailed ? '600 15px Georgia, serif' : '600 9px Georgia, serif';
    ctx.textAlign = 'left';
    T.LANDMARKS.forEach(function (lm) {
      p = worldToChart(lm.x, lm.z, w, h);
      var known = state.discovered[lm.id] || state.chartAll;
      ctx.fillStyle = known ? '#e8c578' : 'rgba(244,236,217,0.45)';
      ctx.beginPath(); ctx.arc(p[0], p[1], detailed ? 4.5 : 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(7,22,34,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
      if (detailed && known) {
        ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 5;
        ctx.fillStyle = '#f7ead7';
        ctx.fillText(lm.name, p[0] + 9, p[1] + 5);
        ctx.shadowBlur = 0;
      }
    });
    /* The boat, when the player is ashore. */
    if (state.mode !== 'boat') {
      p = worldToChart(state.boat.x, state.boat.z, w, h);
      ctx.fillStyle = '#f4a259';
      ctx.beginPath(); ctx.arc(p[0], p[1], detailed ? 5 : 3.2, 0, Math.PI * 2); ctx.fill();
      if (detailed) { ctx.fillStyle = '#f7ead7'; ctx.fillText('Paper Moon', p[0] + 9, p[1] + 5); }
    }
    /* Gold route to the current task. */
    if (state.route && state.route.length > 1) {
      ctx.strokeStyle = '#f0cd7e';
      ctx.lineWidth = detailed ? 3.4 : 2.4;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      state.route.forEach(function (pt, idx) {
        p = worldToChart(pt[0], pt[1], w, h);
        if (idx === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    /* Objective star. */
    if (state.questTarget) {
      p = worldToChart(state.questTarget.x, state.questTarget.z, w, h);
      var pulse = 1 + Math.sin(state.t * 4) * 0.18;
      ctx.fillStyle = '#ffd76a';
      ctx.save(); ctx.translate(p[0], p[1]); ctx.scale(pulse, pulse);
      ctx.beginPath();
      for (i = 0; i < 10; i++) {
        var a = i * Math.PI / 5 - Math.PI / 2, rad = i % 2 ? 4.4 : 10;
        var sx = Math.cos(a) * rad, sy = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(90,58,8,.9)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.restore();
    }
    /* Player arrow, turned to facing. */
    var me = state.mode === 'boat' ? state.boat : state.player;
    p = worldToChart(me.x, me.z, w, h);
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(Math.atan2(Math.sin(me.angle), -Math.cos(me.angle)) + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, detailed ? -11 : -8);
    ctx.lineTo(detailed ? 7 : 5, detailed ? 8 : 6);
    ctx.lineTo(0, detailed ? 3.4 : 2.4);
    ctx.lineTo(detailed ? -7 : -5, detailed ? 8 : 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#0a2233'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();
  }

  function drawMinimap(canvas, state) {
    if (!chartImage) paintChart();
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    /* Minimap window follows the player across the island. */
    var me = state.mode === 'boat' ? state.boat : state.player;
    var view = 660;                       /* metres across the minimap */
    var scale = chartImage.width / (EXTENT * 2);
    var cx = (me.x + EXTENT) * scale, cy = (me.z + EXTENT) * scale;
    var half = view / 2 * scale;
    ctx.fillStyle = '#14586e';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(chartImage, cx - half, cy - half, half * 2, half * 2, 0, 0, w, h);
    /* Markers in minimap space: reuse the detailed painter with a transform. */
    ctx.save();
    var k = w / view;
    ctx.translate(w / 2 - me.x * k, h / 2 - me.z * k);
    ctx.scale(k, k);
    /* Temporarily draw in world units by scaling marker sizes down. */
    ctx.restore();
    drawMinimapMarkers(ctx, state, w, h, view);
  }
  function drawMinimapMarkers(ctx, state, w, h, view) {
    var me = state.mode === 'boat' ? state.boat : state.player;
    function toMap(x, z) {
      return [w / 2 + (x - me.x) / view * w, h / 2 + (z - me.z) / view * h];
    }
    var i, p;
    ctx.fillStyle = '#57e6c9';
    for (i = 0; i < T.SHARDS.length; i++) {
      if (state.shardsTaken[i]) continue;
      p = toMap(T.SHARDS[i][0], T.SHARDS[i][1]);
      if (p[0] < -6 || p[1] < -6 || p[0] > w + 6 || p[1] > h + 6) continue;
      ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(Math.PI / 4);
      ctx.fillRect(-2.4, -2.4, 4.8, 4.8); ctx.restore();
    }
    T.LANDMARKS.forEach(function (lm) {
      p = toMap(lm.x, lm.z);
      if (p[0] < -8 || p[1] < -8 || p[0] > w + 8 || p[1] > h + 8) return;
      ctx.fillStyle = state.discovered[lm.id] ? '#e8c578' : 'rgba(244,236,217,0.5)';
      ctx.beginPath(); ctx.arc(p[0], p[1], 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(7,22,34,0.85)'; ctx.lineWidth = 1.2; ctx.stroke();
    });
    if (state.route && state.route.length > 1) {
      ctx.strokeStyle = '#f0cd7e'; ctx.lineWidth = 2.6; ctx.setLineDash([6, 5]);
      ctx.beginPath();
      state.route.forEach(function (pt, idx) {
        p = toMap(pt[0], pt[1]);
        if (idx === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      });
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (state.questTarget) {
      p = toMap(state.questTarget.x, state.questTarget.z);
      var ex = Math.max(13, Math.min(w - 13, p[0]));
      var ey = Math.max(13, Math.min(h - 13, p[1]));
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath(); ctx.arc(ex, ey, 6.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5a3a08'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#5a3a08';
      ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('★', ex, ey + 3.4);
    }
    /* Player arrow at centre. */
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(me.angle + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#0a2233'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();
  }

  function drawBigMap(canvas, state) {
    if (!chartImage) paintChart();
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#0d3a52';
    ctx.fillRect(0, 0, w, h);
    var side = Math.min(w, h);
    ctx.drawImage(chartImage, (w - side) / 2, (h - side) / 2, side, side);
    ctx.save();
    ctx.translate((w - side) / 2, (h - side) / 2);
    drawMarkers(ctx, state, side, side, true);
    ctx.restore();
    /* Compass rose and scale note, chart furniture. */
    ctx.fillStyle = '#f7ead7';
    ctx.font = '600 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', w - 44, 40);
    ctx.beginPath();
    ctx.moveTo(w - 44, 48); ctx.lineTo(w - 37, 76); ctx.lineTo(w - 44, 68); ctx.lineTo(w - 51, 76);
    ctx.closePath(); ctx.fill();
    ctx.font = '13px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('Aurelia · surveyed on foot and under sail', 22, h - 20);
  }

  TA.Hud = {
    paintChart: paintChart, drawMinimap: drawMinimap, drawBigMap: drawBigMap,
    chartToWorld: chartToWorld, EXTENT: EXTENT
  };
})();

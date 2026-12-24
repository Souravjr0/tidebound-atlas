/* Tidebound Atlas — game logic.
   One island, six chapters: talk, gather, deliver, light, race, celebrate.
   Movement is physics-feel rather than grid-locked, routes are real A*
   paths over the terrain grid, and Aurelia keeps its own time and weather
   whether or not the player is watching. Progress persists locally. */
(function () {
  'use strict';
  var TA = window.TA;
  var R = TA.Rng;
  var world = TA.World.build();
  var canvas = document.getElementById('world');
  var renderer = TA.Render.create(canvas, world);
  var audio = TA.Audio;

  function $(id) { return document.getElementById(id); }
  var ui = {
    hud: $('hud'), title: $('title-screen'), map: $('map-screen'),
    journal: $('journal-screen'), pause: $('pause-screen'), help: $('help-screen'),
    settings: $('settings-screen'), complete: $('complete-screen'),
    questChapter: $('quest-chapter'), questCount: $('quest-count'),
    questTitle: $('quest-title'), questText: $('quest-text'),
    questDistance: $('quest-distance'), questTimer: $('quest-timer'),
    questProgress: $('quest-progress'), clockIcon: $('clock-icon'),
    clockTime: $('clock-time'), clockDay: $('clock-day'),
    weatherName: $('weather-name'), placeName: $('place-name'),
    score: $('score'), shards: $('shards'), places: $('places'),
    completion: $('completion'), modeLabel: $('mode-label'),
    speedLabel: $('speed-label'), stamina: $('stamina-fill'),
    minimap: $('minimap'), compass: $('compass-strip'),
    prompt: $('prompt'), toast: $('toast'), banner: $('banner'),
    bannerSmall: $('banner-small'), bannerBig: $('banner-big'),
    dialogue: $('dialogue'), dialogueFace: $('dialogue-face'),
    dialogueName: $('dialogue-name'), dialogueRole: $('dialogue-role'),
    dialogueText: $('dialogue-text'), sr: $('sr-status'),
    bigmap: $('bigmap')
  };

  var SAVE_KEY = 'tidebound-atlas-v1';
  var SETTINGS_KEY = 'tidebound-atlas-settings-v1';
  var params = new URLSearchParams(window.location.search);
  var shot = params.get('shot');
  var isTest = params.get('test') === '1';

  var settings = { sound: true, volume: 70, quality: 'auto', reducedMotion: false, route: true, largeText: false };
  try {
    var savedSettings = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || 'null');
    if (savedSettings) Object.assign(settings, savedSettings);
  } catch (e) { /* private mode: play without persistence */ }
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    settings.reducedMotion = true;
  }

  /* ---------------- state ---------------- */
  var state;
  function freshState() {
    return {
      screen: 'title', returnTo: 'title', t: 0,
      hours: 16.65, day: 1, weather: 'clear', weatherTimer: 80,
      cam: { x: 980, y: 2180, zoom: 1 },
      player: {
        x: world.start.x, y: world.start.y, vx: 0, vy: 0, angle: -Math.PI / 2,
        mode: 'foot', moving: false, walkPhase: 0, stamina: 1, dashCd: 0,
        lantern: false, seed: 3, hue: 190, skin: 1, speed: 0
      },
      boat: { x: world.boatStart.x, y: world.boatStart.y, vx: 0, vy: 0, angle: Math.PI / 2, speed: 0 },
      npcs: world.people.map(function (p, i) {
        return Object.assign({}, p, {
          wp: 1, wait: i * 0.7, moving: false, walkPhase: i * 1.3,
          angle: 0, seed: i * 2.7, speed: 52 + (i % 4) * 9, lineIdx: 0
        });
      }),
      sailboats: [
        { cx: 1500, cy: 2580, r: 330, a: 0.4, speed: 0.045, x: 0, y: 0, angle: 0 },
        { cx: 3050, cy: 2620, r: 300, a: 2.4, speed: -0.038, x: 0, y: 0, angle: 0 },
        { cx: 360, cy: 1900, r: 260, a: 1.2, speed: 0.05, x: 0, y: 0, angle: 0 },
        { cx: 3300, cy: 620, r: 280, a: 4.0, speed: 0.042, x: 0, y: 0, angle: 0 }
      ],
      birds: [], birdTimer: 6, particles: [],
      questIndex: 0, parcelStage: 0, parcelTimer: 0, buoyIndex: 0, raceTimer: 0, raceStarted: false,
      shardsTaken: {}, shellsTaken: {}, beaconsLit: [false, false, false],
      discovered: {}, achievements: {}, score: 0, festival: false,
      route: null, routeTargetKey: '', routeTimer: 0, waypoint: null, autoWalk: false,
      questTarget: null, questNpcId: null, dialogue: null,
      quality: settings.quality === 'low' ? 'low' : 'high',
      chartAll: false, stepTimer: 0, splashTimer: 0, saveTimer: 0,
      fpsFrames: 0, fpsTime: 0
    };
  }
  state = freshState();

  function countTaken(map) { return Object.keys(map).filter(function (k) { return map[k]; }).length; }
  function discoveredCount() { return countTaken(state.discovered); }
  function completionPct() {
    var pct = Math.min(state.questIndex, 6) / 6 * 40
      + discoveredCount() / 12 * 25
      + countTaken(state.shardsTaken) / 18 * 15
      + countTaken(state.shellsTaken) / 12 * 8
      + countTaken(state.achievements) / 12 * 12;
    return Math.round(Math.min(100, pct));
  }

  /* ---------------- persistence ---------------- */
  function save() {
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify({
        questIndex: state.questIndex, parcelStage: state.parcelStage,
        buoyIndex: state.buoyIndex, shardsTaken: state.shardsTaken,
        shellsTaken: state.shellsTaken, beaconsLit: state.beaconsLit,
        discovered: state.discovered, achievements: state.achievements,
        score: state.score, festival: state.festival, day: state.day, hours: state.hours,
        player: { x: state.player.x, y: state.player.y, mode: state.player.mode },
        boat: { x: state.boat.x, y: state.boat.y, angle: state.boat.angle }
      }));
    } catch (e) { /* storage unavailable */ }
  }
  function loadSave() {
    try { return JSON.parse(window.localStorage.getItem(SAVE_KEY) || 'null'); }
    catch (e) { return null; }
  }
  function applySave(s) {
    if (!s) return;
    state.questIndex = s.questIndex || 0;
    state.parcelStage = s.parcelStage || 0;
    state.buoyIndex = s.buoyIndex || 0;
    state.shardsTaken = s.shardsTaken || {};
    state.shellsTaken = s.shellsTaken || {};
    state.beaconsLit = s.beaconsLit || [false, false, false];
    state.discovered = s.discovered || {};
    state.achievements = s.achievements || {};
    state.score = s.score || 0;
    state.festival = !!s.festival;
    state.day = s.day || 1;
    state.hours = typeof s.hours === 'number' ? s.hours : 16.65;
    if (s.player) {
      state.player.x = s.player.x; state.player.y = s.player.y;
      state.player.mode = s.player.mode === 'boat' ? 'boat' : 'foot';
    }
    if (s.boat) { state.boat.x = s.boat.x; state.boat.y = s.boat.y; state.boat.angle = s.boat.angle || 0; }
    if (state.player.mode === 'boat') { state.player.x = state.boat.x; state.player.y = state.boat.y; }
  }
  function saveSettings() {
    try { window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
  }

  /* ---------------- feedback ---------------- */
  var toastTimer = null;
  function toast(html, ms) {
    ui.toast.innerHTML = html;
    ui.toast.classList.remove('hidden');
    ui.sr.textContent = ui.toast.textContent;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { ui.toast.classList.add('hidden'); }, ms || 4200);
  }
  function banner(small, big) {
    ui.bannerSmall.textContent = small;
    ui.bannerBig.textContent = big;
    ui.banner.classList.remove('hidden');
    ui.banner.style.animation = 'none';
    void ui.banner.offsetWidth;
    ui.banner.style.animation = '';
    setTimeout(function () { ui.banner.classList.add('hidden'); }, 3650);
  }
  function burst(x, y, colour, n, speed, kind) {
    if (settings.reducedMotion) n = Math.ceil(n / 3);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 0.7) * speed;
      state.particles.push({
        x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35,
        life: 0.9 + Math.random() * 0.7, maxLife: 1.4, size: 3 + Math.random() * 3.5,
        color: colour, kind: kind || 'spark'
      });
    }
  }
  function unlock(id) {
    if (state.achievements[id]) return;
    state.achievements[id] = true;
    state.score += 200;
    var a = world.achievements.filter(function (x) { return x.id === id; })[0];
    if (a) toast('🏅 Achievement — <b>' + a.name + '</b><br><small>' + a.desc + ' · +200</small>');
    audio.sfx.discover();
    save();
  }

  /* ---------------- dialogue ---------------- */
  function speak(npc, lines, onDone) {
    state.dialogue = { npc: npc, lines: lines.slice(), idx: 0, onDone: onDone || null, chars: 0 };
    ui.dialogueFace.textContent = npc.name.charAt(0);
    ui.dialogueName.textContent = npc.name;
    ui.dialogueRole.textContent = npc.role;
    ui.dialogue.classList.remove('hidden');
    showLine();
    $('dialogue-next').focus();
  }
  function showLine() {
    var d = state.dialogue;
    if (!d) return;
    d.chars = settings.reducedMotion || shot ? d.lines[d.idx].length : 0;
    ui.dialogueText.textContent = d.lines[d.idx].slice(0, Math.floor(d.chars));
    audio.sfx.talk();
  }
  function advanceDialogue() {
    var d = state.dialogue;
    if (!d) return;
    if (d.chars < d.lines[d.idx].length) {
      d.chars = d.lines[d.idx].length;
      ui.dialogueText.textContent = d.lines[d.idx];
      return;
    }
    d.idx++;
    if (d.idx >= d.lines.length) {
      var done = d.onDone;
      state.dialogue = null;
      ui.dialogue.classList.add('hidden');
      if (done) done();
    } else showLine();
  }
  $('dialogue-next').addEventListener('click', function () { audio.ensure(); advanceDialogue(); });

  /* ---------------- quests ---------------- */
  function npcById(id) { return state.npcs.filter(function (n) { return n.id === id; })[0]; }
  function questTarget() {
    switch (state.questIndex) {
      case 0: { var m = npcById('mara'); return { x: m.x, y: m.y, npc: 'mara' }; }
      case 1: {
        var best = null, bd = Infinity;
        world.shards.forEach(function (s) {
          if (state.shardsTaken[s.id]) return;
          var d = R.dist(s.x, s.y, state.player.x, state.player.y);
          if (d < bd) { bd = d; best = s; }
        });
        return best ? { x: best.x, y: best.y } : null;
      }
      case 2: {
        var n = npcById(state.parcelStage === 0 ? 'nico' : 'june');
        return { x: n.x, y: n.y, npc: n.id };
      }
      case 3: {
        var bb = null, bbd = Infinity;
        world.beacons.forEach(function (b, i) {
          if (state.beaconsLit[i]) return;
          var d = R.dist(b.x, b.y, state.player.x, state.player.y);
          if (d < bbd) { bbd = d; bb = b; }
        });
        return bb ? { x: bb.x, y: bb.y } : null;
      }
      case 4: {
        var buoy = world.buoys[Math.min(state.buoyIndex, 5)];
        return { x: buoy[0], y: buoy[1] };
      }
      case 5: { var m2 = npcById('mara'); return { x: m2.x, y: m2.y, npc: 'mara' }; }
      default: return null;
    }
  }
  function questProgress() {
    switch (state.questIndex) {
      case 1: return Math.min(1, countTaken(state.shardsTaken) / 5);
      case 2: return state.parcelStage === 0 ? 0.15 : 0.6;
      case 3: return state.beaconsLit.filter(Boolean).length / 3;
      case 4: return state.buoyIndex / 6;
      case 5: return 0.85;
      case 6: return 1;
      default: return 0;
    }
  }
  function completeQuest(bonus) {
    var q = world.quests[state.questIndex];
    state.score += 500 + (bonus || 0);
    audio.sfx.quest();
    state.questIndex++;
    state.routeTargetKey = '';
    if (state.questIndex < 6) {
      banner(world.quests[state.questIndex].chapter, world.quests[state.questIndex].title);
      toast('✓ <b>' + q.title + '</b> complete · +' + (500 + (bonus || 0)) +
        '<br><small>Next: ' + world.quests[state.questIndex].text + '</small>', 5600);
    }
    checkQuestAutoComplete();
    save();
  }
  function checkQuestAutoComplete() {
    if (state.questIndex === 1 && countTaken(state.shardsTaken) >= 5) completeQuest(0);
    else if (state.questIndex === 3 && state.beaconsLit.every(Boolean)) completeQuest(0);
  }

  function talkTo(npc) {
    var qi = state.questIndex;
    if (npc.id === 'mara' && qi === 0) {
      speak(npc, [
        'There you are, cartographer. Aurelia has been waiting to be drawn properly.',
        'Six chapters, one island. Gather the shore-lights, run a parcel, light the beacons, race the buoys — then we ring the festival in.',
        'Your sloop Paper Moon is tied at the east pier. Press E beside her to board. The chart is yours now; make it honest.'
      ], function () { completeQuest(0); unlock('first-steps'); });
      return;
    }
    if (npc.id === 'mara' && qi === 5) {
      speak(npc, [
        'Beacons lit, buoys rounded, parcel delivered, shards shining. Look at them all, cartographer — the whole port turned out.',
        'Ring it with me. For the returning tides, and everyone they bring home.'
      ], festivalFinale);
      return;
    }
    if (npc.id === 'nico' && qi === 2 && state.parcelStage === 0) {
      speak(npc, [
        'June’s parcel: festival cloth, three jars of honey, and a note that says "do not shake". I shook it a little. For luck.',
        'Sunspill Farm, east across the island. The road by the windmill is kindest. Mind the clock — honey waits for no one.'
      ], function () {
        state.parcelStage = 1;
        state.parcelTimer = 200;
        state.routeTargetKey = '';
        toast('📦 Parcel taken — deliver to <b>June at Sunspill Farm</b> in ' + R.fmtTime(state.parcelTimer));
        save();
      });
      return;
    }
    if (npc.id === 'june' && qi === 2 && state.parcelStage === 1) {
      var bonus = Math.round(Math.max(0, state.parcelTimer) * 2);
      speak(npc, [
        'Festival cloth and honey, and still warm from the road. You run like the tide, cartographer.',
        'Mayor the goat sends his regards. He ate the regards. Take this instead: the farm’s thanks, and a tailwind home.'
      ], function () {
        state.parcelStage = 2;
        completeQuest(bonus);
      });
      return;
    }
    if (npc.id === 'mara' && qi === 4 && !state.raceStarted) {
      speak(npc, [
        'Buoy race rules: six buoys, in number order, starting south of the quay. Paper Moon knows the way; you provide the nerve.',
        'Cross the first buoy to start the clock. Fair wind!'
      ]);
      return;
    }
    var hint = '';
    if (qi < 6) hint = ' ' + world.quests[qi].text;
    var line = npc.lines[npc.lineIdx % npc.lines.length];
    npc.lineIdx++;
    speak(npc, [line + hint]);
  }

  function festivalFinale() {
    state.festival = true;
    state.questIndex = 6;
    state.score += 1000;
    unlock('festival');
    audio.sfx.fanfare();
    setTimeout(function () { audio.sfx.bell(); }, 500);
    setTimeout(function () { audio.sfx.bell(); }, 1600);
    state.hours = 18.35;
    var colours = ['#ef7d5a', '#f2c96b', '#2fa8a0', '#f2a7c3', '#8ff2e4'];
    for (var i = 0; i < 5; i++) {
      (function (idx) {
        setTimeout(function () {
          burst(820 + idx * 90, 2140, colours[idx], 46, 260, 'confetti');
        }, idx * 420);
      })(i);
    }
    banner('The Festival of Returning Tides', 'Aurelia, charted');
    save();
    setTimeout(showComplete, 3400);
  }
  function showComplete() {
    var pct = completionPct();
    var stars = pct >= 90 ? '★★★' : (pct >= 65 ? '★★☆' : '★☆☆');
    $('complete-stats').innerHTML =
      'Score <b>' + state.score.toLocaleString() + '</b> · charted <b>' + pct + '%</b><br>' +
      'Landmarks ' + discoveredCount() + '/12 · tide shards ' + countTaken(state.shardsTaken) + '/18 · shells ' +
      countTaken(state.shellsTaken) + '/12<br>Achievements ' + countTaken(state.achievements) + '/12 · finished on day ' + state.day;
    $('complete-stars').textContent = stars;
    showScreen('complete');
  }

  /* ---------------- routing (A*) ---------------- */
  function passable(tx, ty, mode) {
    if (tx < 0 || ty < 0 || tx >= world.COLS || ty >= world.ROWS) return false;
    var kind = world.tiles[ty * world.COLS + tx];
    var water = kind === world.T.DEEP || kind === world.T.SHALLOW;
    if (mode === 'boat') return water;
    if (water) {
      var wx = tx * world.TILE + 24, wy = ty * world.TILE + 24;
      return onPier(wx, wy);
    }
    return kind !== world.T.SNOW;
  }
  function onPier(x, y) {
    if (x > 750 && x < 1210 && y > 2275 && y < 2340) return true;
    var piers = [845, 980, 1115];
    for (var i = 0; i < piers.length; i++) {
      if (Math.abs(x - piers[i]) < 26 && y > 2310 && y < 2545) return true;
    }
    if (x > 1895 && x < 2065 && y > 1860 && y < 1940) return true; /* bridge */
    return false;
  }
  function findRoute(sx, sy, tx, ty, mode) {
    var startX = R.clamp(Math.floor(sx / world.TILE), 0, world.COLS - 1);
    var startY = R.clamp(Math.floor(sy / world.TILE), 0, world.ROWS - 1);
    var goalX = R.clamp(Math.floor(tx / world.TILE), 0, world.COLS - 1);
    var goalY = R.clamp(Math.floor(ty / world.TILE), 0, world.ROWS - 1);
    /* If the goal tile is impassable (an NPC indoors, a buoy), search nearby. */
    if (!passable(goalX, goalY, mode)) {
      var found = null;
      outer: for (var r = 1; r <= 4; r++) {
        for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
          if (passable(goalX + dx, goalY + dy, mode)) { found = [goalX + dx, goalY + dy]; break outer; }
        }
      }
      if (!found) return null;
      goalX = found[0]; goalY = found[1];
    }
    var key = function (x, y) { return y * world.COLS + x; };
    var open = [{ x: startX, y: startY, g: 0, f: 0 }];
    var came = {}, gScore = {};
    gScore[key(startX, startY)] = 0;
    var dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    var guard = 0;
    while (open.length && guard++ < 9000) {
      var bi = 0;
      for (var i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
      var cur = open.splice(bi, 1)[0];
      if (cur.x === goalX && cur.y === goalY) {
        var path = [{ x: tx, y: ty }];
        var node = cur;
        while (node) {
          path.push({ x: node.x * world.TILE + 24, y: node.y * world.TILE + 24 });
          node = came[key(node.x, node.y)];
        }
        path.push({ x: sx, y: sy });
        path.reverse();
        return smoothRoute(path, mode);
      }
      for (var d = 0; d < dirs.length; d++) {
        var nx = cur.x + dirs[d][0], ny = cur.y + dirs[d][1];
        if (!passable(nx, ny, mode)) continue;
        var kind = world.tiles[ny * world.COLS + nx];
        var cost = dirs[d][2] * (kind === world.T.PATH || kind === world.T.PLAZA ? 0.55
          : kind === world.T.FOREST ? 1.7 : kind === world.T.ROCK ? 2.4 : 1);
        var ng = cur.g + cost;
        if (gScore[key(nx, ny)] === undefined || ng < gScore[key(nx, ny)]) {
          gScore[key(nx, ny)] = ng;
          came[key(nx, ny)] = cur;
          var h = Math.hypot(goalX - nx, goalY - ny);
          open.push({ x: nx, y: ny, g: ng, f: ng + h });
        }
      }
    }
    return null;
  }
  function lineClear(a, b, mode) {
    var steps = Math.ceil(R.dist(a.x, a.y, b.x, b.y) / 26);
    for (var i = 1; i < steps; i++) {
      var x = R.lerp(a.x, b.x, i / steps), y = R.lerp(a.y, b.y, i / steps);
      if (!passable(Math.floor(x / world.TILE), Math.floor(y / world.TILE), mode)) return false;
      if (mode === 'foot' && world.blocked(x, y)) return false;
    }
    return true;
  }
  function smoothRoute(path, mode) {
    if (!path || path.length < 3) return path;
    var out = [path[0]], anchor = 0;
    for (var i = 2; i < path.length; i++) {
      if (!lineClear(path[anchor], path[i], mode)) {
        out.push(path[i - 1]);
        anchor = i - 1;
      }
    }
    out.push(path[path.length - 1]);
    return out;
  }
  function refreshRoute(force) {
    var target = state.waypoint || (settings.route ? state.questTarget : null);
    if (!target) { state.route = null; return; }
    var keyName = Math.round(target.x / 40) + ',' + Math.round(target.y / 40) + ',' + state.player.mode +
      ',' + Math.round(state.player.x / 260) + ',' + Math.round(state.player.y / 260);
    state.routeTimer -= 1;
    if (!force && keyName === state.routeTargetKey && state.route) return;
    state.routeTargetKey = keyName;
    state.route = findRoute(state.player.x, state.player.y, target.x, target.y, state.player.mode) ||
      [{ x: state.player.x, y: state.player.y }, { x: target.x, y: target.y }];
  }

  /* ---------------- interaction ---------------- */
  function nearestInteractable() {
    var p = state.player;
    var best = null, bd = 108;
    if (p.mode === 'foot') {
      var bdBoat = R.dist(p.x, p.y, state.boat.x, state.boat.y);
      if (bdBoat < 150) { best = { kind: 'boat', label: '<kbd>E</kbd> Board <em>Paper Moon</em>' }; bd = bdBoat; }
      state.npcs.forEach(function (n) {
        var d = R.dist(p.x, p.y, n.x, n.y);
        if (d < bd) { bd = d; best = { kind: 'npc', npc: n, label: '<kbd>E</kbd> Talk to ' + n.name }; }
      });
      world.beacons.forEach(function (b, i) {
        var d = R.dist(p.x, p.y, b.x, b.y);
        if (d < bd) {
          bd = d;
          best = { kind: 'beacon', beacon: b, index: i,
            label: state.beaconsLit[i] ? b.name + ' — lit ✦' : '<kbd>E</kbd> Light ' + b.name };
        }
      });
    } else {
      best = { kind: 'disembark', label: '<kbd>E</kbd> Step ashore' };
    }
    return best;
  }
  function interact() {
    if (state.dialogue) { advanceDialogue(); return; }
    var it = nearestInteractable();
    if (!it) return;
    var p = state.player;
    if (it.kind === 'npc') talkTo(it.npc);
    else if (it.kind === 'beacon') {
      if (state.beaconsLit[it.index]) { toast('✦ ' + it.beacon.name + ' is already burning bright.'); return; }
      state.beaconsLit[it.index] = true;
      state.score += 250;
      audio.sfx.beacon();
      burst(it.beacon.x, it.beacon.y - 90, '#ffb347', 42, 190);
      banner('Beacon lit', it.beacon.name);
      if (state.beaconsLit.every(Boolean)) unlock('beacon-keeper');
      checkQuestAutoComplete();
      save();
    } else if (it.kind === 'boat') {
      p.mode = 'boat';
      p.x = state.boat.x; p.y = state.boat.y;
      state.routeTargetKey = '';
      audio.sfx.splash();
      unlock('first-sail');
      if (state.weather === 'rain') unlock('storm-rider');
      toast('⛵ Aboard <em>Paper Moon</em>. <b>W</b> sails, <b>A</b>/<b>D</b> steer, <b>E</b> steps ashore.');
    } else if (it.kind === 'disembark') {
      var spot = findLanding();
      if (!spot) {
        toast('🌊 No shore within reach — sail closer to land or a pier.');
        audio.sfx.deny();
        return;
      }
      p.mode = 'foot';
      p.x = spot.x; p.y = spot.y;
      p.vx = 0; p.vy = 0;
      state.routeTargetKey = '';
      audio.sfx.splash();
    }
  }
  function findLanding() {
    var b = state.boat;
    for (var r = 40; r <= 170; r += 26) {
      for (var a = 0; a < Math.PI * 2; a += Math.PI / 10) {
        var x = b.x + Math.cos(a) * r, y = b.y + Math.sin(a) * r;
        if (!world.isWater(x, y) && !world.blocked(x, y)) return { x: x, y: y };
        if (onPier(x, y)) return { x: x, y: y };
      }
    }
    return null;
  }

  /* ---------------- input ---------------- */
  var keys = {};
  window.addEventListener('keydown', function (ev) {
    var k = ev.key.toLowerCase();
    keys[k] = true;
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) ev.preventDefault();
    audio.ensure();
    if (state.screen === 'title') {
      if (k === 'enter') startGame(false);
      return;
    }
    if (k === 'enter' && state.dialogue) { advanceDialogue(); return; }
    if (k === 'e' && state.screen === 'play') interact();
    else if (k === 'm') toggleScreen('map');
    else if (k === 'j') toggleScreen('journal');
    else if (k === 'h') toggleScreen('help');
    else if (k === 'p' || k === 'escape') {
      if (state.screen === 'play') showScreen('pause');
      else if (state.screen === 'pause') showScreen('play');
      else showScreen(state.returnTo === 'title' ? 'title' : 'play');
    } else if (k === 'f' && state.screen === 'play') {
      state.player.lantern = !state.player.lantern;
      audio.sfx.click();
      toast(state.player.lantern ? '🏮 Lantern raised.' : '🏮 Lantern lowered.');
    } else if (k === 'r' && state.screen === 'play') {
      settings.route = !settings.route;
      syncSettingsForm(); saveSettings();
      state.routeTargetKey = '';
      toast(settings.route ? '🧭 Quest route shown.' : '🧭 Quest route hidden.');
    } else if (k === ' ' && state.screen === 'play') dash();
  });
  window.addEventListener('keyup', function (ev) { keys[ev.key.toLowerCase()] = false; });

  function dash() {
    var p = state.player;
    if (p.dashCd > 0 || state.dialogue) return;
    p.dashCd = 0.85;
    var boost = p.mode === 'boat' ? 210 : 330;
    p.vx += Math.cos(p.angle) * boost;
    p.vy += Math.sin(p.angle) * boost;
    if (p.mode === 'boat') { state.boat.vx += Math.cos(state.boat.angle) * 150; state.boat.vy += Math.sin(state.boat.angle) * 150; }
    audio.sfx.sailFlap();
    burst(p.x, p.y - 6, 'rgba(255,248,225,.9)', 10, 90);
  }

  canvas.addEventListener('pointerdown', function (ev) {
    audio.ensure();
    if (state.screen !== 'play' || state.dialogue) return;
    var wx = state.cam.x + (ev.clientX - window.innerWidth / 2) / state.cam.zoom;
    var wy = state.cam.y + (ev.clientY - window.innerHeight / 2) / state.cam.zoom;
    /* Clicking a person or the boat interacts when close, else routes there. */
    var it = nearestInteractable();
    if (it && R.dist(wx, wy, state.player.x, state.player.y) < 170) { interact(); return; }
    state.waypoint = { x: R.clamp(wx, 30, world.W - 30), y: R.clamp(wy, 30, world.H - 30) };
    state.autoWalk = true;
    state.routeTargetKey = '';
    refreshRoute(true);
    audio.sfx.click();
    toast('🧭 Route set — following the dotted line. Any movement key takes back control.', 2600);
  });
  canvas.addEventListener('wheel', function (ev) {
    ev.preventDefault();
    state.cam.zoom = R.clamp(state.cam.zoom * (ev.deltaY < 0 ? 1.09 : 0.92), 0.62, 1.55);
  }, { passive: false });
  ui.bigmap.addEventListener('pointerdown', function (ev) {
    var rect = ui.bigmap.getBoundingClientRect();
    var wx = (ev.clientX - rect.left) / rect.width * world.W;
    var wy = (ev.clientY - rect.top) / rect.height * world.H;
    state.waypoint = { x: wx, y: wy };
    state.autoWalk = true;
    state.routeTargetKey = '';
    showScreen('play');
    refreshRoute(true);
    toast('🧭 Route set from the chart.');
  });

  /* ---------------- screens & menus ---------------- */
  function showScreen(name) {
    if (name !== 'play' && name !== 'title') state.returnTo = state.screen === 'title' ? 'title' : 'play';
    state.screen = name;
    ui.title.classList.toggle('hidden', name !== 'title');
    ui.map.classList.toggle('hidden', name !== 'map');
    ui.journal.classList.toggle('hidden', name !== 'journal');
    ui.pause.classList.toggle('hidden', name !== 'pause');
    ui.help.classList.toggle('hidden', name !== 'help');
    ui.settings.classList.toggle('hidden', name !== 'settings');
    ui.complete.classList.toggle('hidden', name !== 'complete');
    ui.hud.classList.toggle('hidden', name !== 'play');
    if (name === 'map') fillMapSide();
    if (name === 'journal') fillJournal();
    var first = document.querySelector('#' + name + '-screen button:not(.hidden)');
    if (first && name !== 'play') first.focus();
  }
  function toggleScreen(name) {
    if (state.screen === name) showScreen(state.returnTo === 'title' ? 'title' : 'play');
    else if (state.screen === 'play' || state.screen === 'title') showScreen(name);
  }
  function fillMapSide() {
    $('map-stats').innerHTML =
      'Completion <b>' + completionPct() + '%</b> · score <b>' + state.score.toLocaleString() + '</b><br>' +
      'Landmarks ' + discoveredCount() + '/12 · shards ' + countTaken(state.shardsTaken) + '/18 · shells ' +
      countTaken(state.shellsTaken) + '/12';
    $('map-places').innerHTML = world.landmarks.map(function (lm) {
      return state.discovered[lm.id]
        ? '<li>' + lm.icon + ' ' + lm.name + '</li>'
        : '<li class="undiscovered">— undiscovered —</li>';
    }).join('');
  }
  function fillJournal() {
    $('journal-quests').innerHTML = world.quests.map(function (q, i) {
      var cls = i < state.questIndex ? 'done' : (i === state.questIndex ? 'current' : '');
      var mark = i < state.questIndex ? '✓ ' : (i === state.questIndex ? '➤ ' : '· ');
      return '<li class="' + cls + '">' + mark + '<b>' + q.title + '</b><br><small>' + q.text + '</small></li>';
    }).join('');
    $('journal-achievements').innerHTML = world.achievements.map(function (a) {
      var got = state.achievements[a.id];
      return '<li class="' + (got ? 'got' : '') + '">' + (got ? '🏅' : '○') + ' <b>' + a.name + '</b> — ' + a.desc + '</li>';
    }).join('');
    var lore = world.landmarks.filter(function (lm) { return state.discovered[lm.id]; });
    $('journal-lore').innerHTML = lore.length
      ? lore.map(function (lm) {
          return '<article><h4>' + lm.icon + ' ' + lm.name + '</h4><p>' + lm.lore + '</p></article>';
        }).join('')
      : '<p>No places discovered yet. Walk toward the names on the wind.</p>';
  }

  function startGame(continueSave) {
    audio.ensure();
    audio.sfx.click();
    if (continueSave) applySave(loadSave());
    else {
      var keepScreen = state.screen;
      state = freshState();
      state.screen = keepScreen;
      try { window.localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
    }
    state.routeTargetKey = '';
    showScreen('play');
    unlock('first-steps');
    if (!continueSave) {
      banner('Chapter I', 'A Chart for the Keeper');
      toast('⚓ Welcome to <b>Port Saffron</b>. Mara waits at the quay — follow the dotted route. <b>WASD</b> to walk, <b>E</b> to talk.', 6500);
    } else {
      toast('🧭 Chart reopened. Aurelia kept your place.');
    }
    discoverNearby(true);
  }
  $('btn-new').addEventListener('click', function () { startGame(false); });
  $('btn-continue').addEventListener('click', function () { startGame(true); });
  $('btn-how').addEventListener('click', function () { audio.ensure(); showScreen('help'); });
  $('btn-settings-title').addEventListener('click', function () { audio.ensure(); showScreen('settings'); });
  $('btn-resume').addEventListener('click', function () { showScreen('play'); });
  $('btn-map-pause').addEventListener('click', function () { showScreen('map'); });
  $('btn-journal-pause').addEventListener('click', function () { showScreen('journal'); });
  $('btn-settings-pause').addEventListener('click', function () { showScreen('settings'); });
  $('btn-restart').addEventListener('click', function () { startGame(false); });
  $('btn-freeroam').addEventListener('click', function () { showScreen('play'); toast('🌅 Free roam — the island is yours. Finish the chart at your own tide.'); });
  $('btn-new-after').addEventListener('click', function () { startGame(false); });
  document.querySelectorAll('[data-close]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      showScreen(state.returnTo === 'title' && state.screen !== 'map' ? 'title' : (state.screen === 'settings' && state.returnTo === 'title' ? 'title' : 'play'));
      if (state.returnTo === 'title' && !ui.hud.classList.contains('hidden') === false) showScreen('title');
    });
  });
  if (loadSave()) $('btn-continue').classList.remove('hidden');

  /* Settings */
  function syncSettingsForm() {
    $('set-sound').checked = settings.sound;
    $('set-volume').value = settings.volume;
    $('set-quality').value = settings.quality;
    $('set-motion').checked = settings.reducedMotion;
    $('set-route').checked = settings.route;
    $('set-text').checked = settings.largeText;
    document.body.classList.toggle('reduced-motion', settings.reducedMotion);
    document.body.classList.toggle('large-text', settings.largeText);
    state.quality = settings.quality === 'low' ? 'low' : 'high';
  }
  $('settings-form').addEventListener('change', function () {
    settings.sound = $('set-sound').checked;
    settings.volume = Number($('set-volume').value);
    settings.quality = $('set-quality').value;
    settings.reducedMotion = $('set-motion').checked;
    settings.route = $('set-route').checked;
    settings.largeText = $('set-text').checked;
    audio.ensure();
    audio.setEnabled(settings.sound);
    audio.setVolume(settings.volume / 100);
    state.routeTargetKey = '';
    syncSettingsForm();
    saveSettings();
  });
  syncSettingsForm();
  audio.setVolume(settings.volume / 100);
  if (!settings.sound) audio.setEnabled(false);

  /* ---------------- simulation ---------------- */
  function discoverNearby(silent) {
    world.landmarks.forEach(function (lm) {
      if (state.discovered[lm.id]) return;
      if (R.dist(state.player.x, state.player.y, lm.x, lm.y) < 210) {
        state.discovered[lm.id] = true;
        state.score += 150;
        if (!silent) {
          banner('Landmark discovered', lm.name);
          toast(lm.icon + ' <b>' + lm.name + '</b> — ' + lm.lore, 7200);
          audio.sfx.discover();
          burst(state.player.x, state.player.y - 30, '#f2c96b', 26, 150);
        }
        if (discoveredCount() >= 6) unlock('cartographer');
        if (discoveredCount() >= 12) unlock('whole-chart');
        if (lm.id === 'summit') unlock('summit');
        save();
      }
    });
  }
  function nearestPlaceName() {
    var best = null, bd = Infinity;
    world.landmarks.forEach(function (lm) {
      var d = R.dist(state.player.x, state.player.y, lm.x, lm.y);
      if (d < bd) { bd = d; best = lm; }
    });
    if (bd < 420) return best.name;
    if (world.isWater(state.player.x, state.player.y)) return 'the Saffron Sea';
    var kind = world.tileAt(state.player.x, state.player.y);
    if (kind === world.T.FOREST) return 'the greenwood';
    if (kind === world.T.SNOW || kind === world.T.ROCK) return 'the high slopes';
    if (kind === world.T.SAND) return 'the shore';
    if (kind === world.T.FIELD) return 'Sunspill fields';
    return 'Aurelia';
  }

  function updatePlayer(dt) {
    var p = state.player;
    p.dashCd = Math.max(0, p.dashCd - dt);
    var ix = 0, iy = 0;
    if (keys.w || keys.arrowup) iy -= 1;
    if (keys.s || keys.arrowdown) iy += 1;
    if (keys.a || keys.arrowleft) ix -= 1;
    if (keys.d || keys.arrowright) ix += 1;
    var manual = ix !== 0 || iy !== 0;
    if (manual) { state.autoWalk = false; state.waypoint = null; state.routeTargetKey = ''; }

    if (p.mode === 'foot') {
      if (!manual && state.autoWalk && state.route && state.route.length > 1) {
        var next = state.route[1];
        var d = R.dist(p.x, p.y, next.x, next.y);
        if (d < 26) {
          state.route.shift();
          if (state.route.length <= 1) { state.autoWalk = false; state.waypoint = null; state.routeTargetKey = ''; }
        } else {
          ix = (next.x - p.x) / d; iy = (next.y - p.y) / d;
          manual = true;
        }
      }
      var sprint = (keys.shift) && p.stamina > 0.02 && manual;
      var speed = sprint ? 368 : 238;
      if (sprint) p.stamina = Math.max(0, p.stamina - dt * 0.30);
      else p.stamina = Math.min(1, p.stamina + dt * 0.22);
      var len = Math.hypot(ix, iy) || 1;
      var tx = manual ? (ix / len) * speed : 0;
      var ty = manual ? (iy / len) * speed : 0;
      var accel = 1 - Math.pow(0.0001, dt);
      p.vx = R.lerp(p.vx, tx, accel);
      p.vy = R.lerp(p.vy, ty, accel);
      if (manual && !state.dialogue) p.angle = R.angleLerp(p.angle, Math.atan2(iy, ix), Math.min(1, dt * 14));
      if (!state.dialogue) {
        var nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
        if (walkable(nx, p.y)) p.x = nx; else p.vx *= 0.2;
        if (walkable(p.x, ny)) p.y = ny; else p.vy *= 0.2;
        p.x = R.clamp(p.x, 24, world.W - 24);
        p.y = R.clamp(p.y, 24, world.H - 24);
      }
      p.speed = Math.hypot(p.vx, p.vy);
      p.moving = p.speed > 24;
      if (p.moving) {
        p.walkPhase += dt * (sprint ? 13 : 9.5);
        state.stepTimer -= dt;
        if (state.stepTimer <= 0) {
          state.stepTimer = sprint ? 0.27 : 0.38;
          audio.sfx.step(world.tileAt(p.x, p.y) === world.T.SAND);
          if (state.quality === 'high' && !settings.reducedMotion) {
            state.particles.push({
              x: p.x, y: p.y - 2, vx: -p.vx * 0.08, vy: -14,
              life: 0.5, maxLife: 0.5, size: 3.4, color: 'rgba(240,226,190,.8)', kind: 'dust'
            });
          }
        }
      }
    } else {
      /* Sailing: momentum, steering that bites with speed, gentle drag. */
      var b = state.boat;
      var thrust = 0;
      if (keys.w || keys.arrowup) thrust = 1;
      if (keys.s || keys.arrowdown) thrust = -0.45;
      if (!manual && state.autoWalk && state.route && state.route.length > 1) {
        var nxt = state.route[1];
        var want = Math.atan2(nxt.y - b.y, nxt.x - b.x);
        var diff = ((want - b.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        b.angle += R.clamp(diff, -dt * 1.5, dt * 1.5);
        thrust = Math.abs(diff) > 1.9 ? 0.25 : 1;
        if (R.dist(b.x, b.y, nxt.x, nxt.y) < 46) {
          state.route.shift();
          if (state.route.length <= 1) { state.autoWalk = false; state.waypoint = null; state.routeTargetKey = ''; }
        }
      }
      var steer = 0;
      if (keys.a || keys.arrowleft) steer -= 1;
      if (keys.d || keys.arrowright) steer += 1;
      var speedNow = Math.hypot(b.vx, b.vy);
      b.angle += steer * dt * (0.85 + Math.min(1, speedNow / 260) * 0.85) * (thrust < 0 ? -1 : 1);
      var windBoost = state.weather === 'rain' ? 1.18 : 1;
      b.vx += Math.cos(b.angle) * thrust * 235 * windBoost * dt;
      b.vy += Math.sin(b.angle) * thrust * 235 * windBoost * dt;
      var drag = Math.pow(0.42, dt);
      b.vx *= drag; b.vy *= drag;
      var cap = 342 * windBoost;
      var sp = Math.hypot(b.vx, b.vy);
      if (sp > cap) { b.vx *= cap / sp; b.vy *= cap / sp; }
      if (!state.dialogue) {
        var bx = b.x + b.vx * dt, by = b.y + b.vy * dt;
        if (sailable(bx, b.y)) b.x = bx; else { b.vx *= -0.22; audio.sfx.splash(); }
        if (sailable(b.x, by)) b.y = by; else { b.vy *= -0.22; audio.sfx.splash(); }
        b.x = R.clamp(b.x, 30, world.W - 30);
        b.y = R.clamp(b.y, 30, world.H - 30);
      }
      b.speed = Math.hypot(b.vx, b.vy);
      p.x = b.x; p.y = b.y; p.angle = b.angle; p.speed = b.speed;
      p.moving = b.speed > 24;
      p.stamina = Math.min(1, p.stamina + dt * 0.3);
      state.splashTimer -= dt;
      if (b.speed > 60 && state.splashTimer <= 0) {
        state.splashTimer = 0.14;
        state.particles.push({
          x: b.x - Math.cos(b.angle) * 40, y: b.y - Math.sin(b.angle) * 40 + 8,
          vx: 0, vy: 0, life: 1.15, maxLife: 1.15, size: 17 + b.speed * 0.05,
          color: '#fff', kind: 'wake'
        });
        if (b.speed > 240 && Math.random() < 0.4) audio.sfx.splash();
      }
      if (state.weather === 'rain' && b.speed > 40) unlock('storm-rider');
    }
  }
  function walkable(x, y) {
    if (world.blocked(x, y)) return false;
    if (!world.isWater(x, y)) return true;
    return onPier(x, y);
  }
  function sailable(x, y) {
    if (world.isWater(x, y)) return true;
    /* The boat may nose up to a pier but not beach on it. */
    return false;
  }

  function updateNpcs(dt) {
    state.npcs.forEach(function (n) {
      if (state.dialogue && state.dialogue.npc === n) { n.moving = false; return; }
      if (n.wait > 0) { n.wait -= dt; n.moving = false; return; }
      var target = n.route[n.wp % n.route.length];
      var d = R.dist(n.x, n.y, target[0], target[1]);
      if (d < 14) {
        n.wp++;
        n.wait = 1.6 + ((n.seed * 7) % 3);
        n.moving = false;
        return;
      }
      var nightSlow = renderer.darkness(state.hours) > 0.6 ? 0.62 : 1;
      var vx = (target[0] - n.x) / d * n.speed * nightSlow;
      var vy = (target[1] - n.y) / d * n.speed * nightSlow;
      n.x += vx * dt; n.y += vy * dt;
      n.angle = R.angleLerp(n.angle, Math.atan2(vy, vx), Math.min(1, dt * 8));
      n.moving = true;
      n.walkPhase += dt * 8;
    });
  }

  function updateAmbient(dt) {
    state.sailboats.forEach(function (b) {
      b.a += b.speed * dt;
      b.x = b.cx + Math.cos(b.a) * b.r;
      b.y = b.cy + Math.sin(b.a) * b.r * 0.62;
      var nx = b.cx + Math.cos(b.a + 0.05 * Math.sign(b.speed)) * b.r;
      var ny = b.cy + Math.sin(b.a + 0.05 * Math.sign(b.speed)) * b.r * 0.62;
      b.angle = Math.atan2(ny - b.y, nx - b.x);
      b.speed = 90;
    });
    state.birdTimer -= dt;
    if (state.birdTimer <= 0 && state.birds.length < 14) {
      state.birdTimer = 14 + Math.random() * 18;
      var fromWest = Math.random() < 0.5;
      var baseY = state.cam.y - 320 + Math.random() * 420;
      var n = 5 + Math.floor(Math.random() * 5);
      for (var i = 0; i < n; i++) {
        state.birds.push({
          x: state.cam.x + (fromWest ? -900 : 900) - i * 44 * (fromWest ? 1 : -1),
          y: baseY + Math.abs(i - n / 2) * 26,
          vx: (fromWest ? 1 : -1) * (118 + Math.random() * 30),
          vy: (Math.random() - 0.5) * 14,
          phase: Math.random() * 6.28
        });
      }
      if (state.hours > 6 && state.hours < 19) audio.sfx.bird();
    }
    state.birds = state.birds.filter(function (b) {
      b.x += b.vx * dt; b.y += b.vy * dt + Math.sin(state.t * 2 + b.phase) * 9 * dt;
      return Math.abs(b.x - state.cam.x) < 1500;
    });
    /* Fireflies after dark, leaves in the Emberwood. */
    var dark = renderer.darkness(state.hours);
    if (dark > 0.55 && state.quality === 'high' && Math.random() < dt * 7) {
      state.particles.push({
        x: state.player.x + (Math.random() - 0.5) * 760,
        y: state.player.y + (Math.random() - 0.5) * 520,
        vx: (Math.random() - 0.5) * 26, vy: (Math.random() - 0.5) * 18 - 6,
        life: 2.6, maxLife: 2.6, size: 2.2, color: '#ffe68c', kind: 'firefly'
      });
    }
    if (R.dist(state.player.x, state.player.y, 880, 880) < 520 && Math.random() < dt * 5) {
      state.particles.push({
        x: state.player.x + (Math.random() - 0.5) * 700,
        y: state.player.y - 260 + Math.random() * 160,
        vx: 24 + Math.random() * 30, vy: 34 + Math.random() * 26,
        life: 3.4, maxLife: 3.4, size: 4.4, color: '#e07b35', kind: 'leaf'
      });
    }
    state.particles = state.particles.filter(function (p) {
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'spark' || p.kind === 'confetti') p.vy += 190 * dt;
      if (p.kind === 'leaf') p.x += Math.sin(state.t * 3 + p.y * 0.05) * 34 * dt;
      return p.life > 0;
    });
    if (state.particles.length > 520) state.particles.splice(0, state.particles.length - 520);
  }

  function updateWeather(dt) {
    state.weatherTimer -= dt;
    if (state.weatherTimer > 0) return;
    state.weatherTimer = 62 + Math.random() * 46;
    var roll = Math.random();
    var next = roll < 0.46 ? 'clear' : roll < 0.68 ? 'cloud' : roll < 0.86 ? 'rain' : 'fog';
    if (next === state.weather) return;
    state.weather = next;
    audio.setRain(next === 'rain');
    if (next === 'rain' && Math.random() < 0.5) setTimeout(function () { audio.sfx.thunder(); }, 900);
    var names = { clear: '☀ The sky clears over Aurelia.', cloud: '☁ Cloud drifts in from the Bell Deep.', rain: '🌧 Rain sweeps the island — sails fill faster.', fog: '🌫 Sea fog. The beacons earn their keep.' };
    if (state.screen === 'play') toast(names[next], 3400);
  }

  function updatePickupsAndQuests(dt) {
    var p = state.player;
    world.shards.forEach(function (s) {
      if (state.shardsTaken[s.id]) return;
      if (R.dist(p.x, p.y, s.x, s.y) < (p.mode === 'boat' ? 74 : 52)) {
        state.shardsTaken[s.id] = true;
        state.score += 100;
        audio.sfx.pickup();
        burst(s.x, s.y - 16, '#8ff2e4', 30, 180);
        toast('◈ Tide shard gathered — <b>' + countTaken(state.shardsTaken) + ' of 18</b> · +100');
        if (countTaken(state.shardsTaken) >= 10) unlock('shard-hunter');
        checkQuestAutoComplete();
        save();
      }
    });
    world.shells.forEach(function (s) {
      if (state.shellsTaken[s.id]) return;
      if (R.dist(p.x, p.y, s.x, s.y) < 48) {
        state.shellsTaken[s.id] = true;
        state.score += 60;
        audio.sfx.shell();
        burst(s.x, s.y - 8, '#f6d9c8', 16, 110);
        toast('🐚 Shell found — <b>' + countTaken(state.shellsTaken) + ' of 12</b> · +60');
        if (countTaken(state.shellsTaken) >= 8) unlock('shell-collector');
        save();
      }
    });
    if (state.questIndex === 2 && state.parcelStage === 1) {
      state.parcelTimer -= dt;
      if (state.parcelTimer <= 0) {
        state.parcelStage = 0;
        state.routeTargetKey = '';
        toast('🍯 The honey has gone cold and June has gone home. Collect a fresh parcel from Nico and run it again.', 5600);
        audio.sfx.deny();
        save();
      }
    }
    if (state.questIndex === 4 && p.mode === 'boat') {
      var buoy = world.buoys[state.buoyIndex];
      if (buoy && R.dist(p.x, p.y, buoy[0], buoy[1]) < 86) {
        if (!state.raceStarted) {
          state.raceStarted = true;
          state.raceTimer = 0;
          toast('⛵ The clock starts! Buoy 1 rounded — chase the gold ring.');
        } else {
          toast('⛵ Buoy ' + (state.buoyIndex + 1) + ' rounded · ' + R.fmtTime(state.raceTimer));
        }
        audio.sfx.buoy();
        burst(buoy[0], buoy[1] - 14, '#ffd23e', 26, 160);
        state.buoyIndex++;
        state.routeTargetKey = '';
        if (state.buoyIndex >= 6) {
          var bonus = Math.max(0, Math.round((210 - state.raceTimer) * 3));
          unlock('buoy-racer');
          state.raceStarted = false;
          completeQuest(bonus);
        }
        save();
      }
      if (state.raceStarted) state.raceTimer += dt;
    }
    if (state.hours >= 22 || state.hours < 4) unlock('night-owl');
    discoverNearby(false);
  }

  /* ---------------- HUD ---------------- */
  var WEATHER_NAMES = { clear: 'Clear skies', cloud: 'Drifting cloud', rain: 'Rain', fog: 'Sea fog' };
  function updateHud() {
    var q = world.quests[Math.min(state.questIndex, 5)];
    if (state.questIndex >= 6) {
      ui.questChapter.textContent = 'Free roam';
      ui.questCount.textContent = 'Chart ' + completionPct() + '%';
      ui.questTitle.textContent = 'Aurelia, yours to wander';
      ui.questText.textContent = 'Find the remaining shards, shells and landmarks, or begin a new chart from pause.';
    } else {
      ui.questChapter.textContent = q.chapter;
      ui.questCount.textContent = 'Quest ' + (state.questIndex + 1) + ' of 6';
      ui.questTitle.textContent = q.title;
      ui.questText.textContent = q.text;
    }
    state.questTarget = questTarget();
    state.questNpcId = state.questTarget ? state.questTarget.npc || null : null;
    if (state.questTarget) {
      var d = R.dist(state.player.x, state.player.y, state.questTarget.x, state.questTarget.y);
      ui.questDistance.textContent = '➤ ' + Math.round(d / 2.4) + ' m';
    } else ui.questDistance.textContent = '—';
    var timerText = '';
    if (state.questIndex === 2 && state.parcelStage === 1) timerText = '⏳ ' + R.fmtTime(state.parcelTimer);
    if (state.questIndex === 4 && state.raceStarted) timerText = '⏱ ' + R.fmtTime(state.raceTimer);
    ui.questTimer.textContent = timerText;
    ui.questTimer.classList.toggle('hidden', !timerText);
    ui.questProgress.style.width = Math.round(questProgress() * 100) + '%';
    ui.clockTime.textContent = R.fmtClock(state.hours);
    ui.clockDay.textContent = 'Day ' + state.day;
    ui.clockIcon.textContent = state.hours > 6.2 && state.hours < 18.6 ? '☀' : '☾';
    ui.weatherName.textContent = WEATHER_NAMES[state.weather];
    ui.placeName.textContent = nearestPlaceName();
    ui.score.textContent = state.score.toLocaleString();
    ui.shards.textContent = countTaken(state.shardsTaken);
    ui.places.textContent = discoveredCount();
    ui.completion.textContent = completionPct() + '%';
    ui.modeLabel.textContent = state.player.mode === 'boat' ? '⛵ Paper Moon' : 'On foot';
    ui.speedLabel.textContent = state.player.speed > 20
      ? Math.round(state.player.speed / 24) + (state.player.mode === 'boat' ? ' kn' : ' km/h') : '';
    ui.stamina.style.width = Math.round(state.player.stamina * 100) + '%';
    var heading = ((state.player.angle * 180 / Math.PI) + 90 + 360) % 360;
    ui.compass.style.transform = 'translateX(' + (-heading * 0.55) + 'px)';
    var it = state.screen === 'play' && !state.dialogue ? nearestInteractable() : null;
    if (it) {
      ui.prompt.innerHTML = it.label;
      ui.prompt.classList.remove('hidden');
    } else ui.prompt.classList.add('hidden');
  }

  /* ---------------- main loop ---------------- */
  var last = performance.now();
  var frame = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frame++;
    if (state.screen !== 'pause') {
      state.t += dt;
      /* Time: a full day in five minutes. Screenshot staging holds its hour. */
      if (!shot && (state.screen === 'play' || state.screen === 'map' || state.screen === 'journal')) {
        state.hours += dt * 24 / 300;
        if (state.hours >= 24) { state.hours -= 24; state.day++; toast('🌅 Day ' + state.day + ' on Aurelia.'); }
        updateWeather(dt);
      }
      if (state.screen === 'title') {
        var pan = settings.reducedMotion || shot ? 0 : Math.sin(state.t * 0.07) * 260;
        if (!shot) {
          state.cam.x = 980 + pan;
          state.cam.y = 2180 + Math.cos(state.t * 0.05) * 90;
          state.cam.zoom = 0.9;
        }
        state.hours = 17.55;
        updateNpcs(dt);
        updateAmbient(dt);
      } else if (state.screen === 'play') {
        if (state.dialogue && state.dialogue.chars < state.dialogue.lines[state.dialogue.idx].length) {
          state.dialogue.chars += dt * 46;
          ui.dialogueText.textContent = state.dialogue.lines[state.dialogue.idx].slice(0, Math.floor(state.dialogue.chars));
        }
        updatePlayer(dt);
        updateNpcs(dt);
        updateAmbient(dt);
        updatePickupsAndQuests(dt);
        refreshRoute(false);
        /* Camera follow with velocity lookahead (held still for screenshots). */
        if (!shot) {
          var lookX = state.player.vx ? state.player.vx * 0.55 : Math.cos(state.player.angle) * 40;
          var lookY = state.player.vy ? state.player.vy * 0.55 : Math.sin(state.player.angle) * 40;
          if (state.player.mode === 'boat') { lookX = state.boat.vx * 0.6; lookY = state.boat.vy * 0.6; }
          var ease = settings.reducedMotion ? 1 : Math.min(1, dt * 4.2);
          state.cam.x = R.lerp(state.cam.x, state.player.x + lookX, ease);
          state.cam.y = R.lerp(state.cam.y, state.player.y + lookY, ease);
        }
        state.saveTimer += dt;
        if (state.saveTimer > 12) { state.saveTimer = 0; save(); }
      } else {
        updateNpcs(dt);
        updateAmbient(dt);
      }
      audio.update(dt, renderer.darkness(state.hours) > 0.5);
    }
    /* Auto quality: drop particle detail if the frame rate sags. */
    if (settings.quality === 'auto') {
      state.fpsFrames++; state.fpsTime += dt;
      if (state.fpsTime >= 3) {
        var fps = state.fpsFrames / state.fpsTime;
        state.quality = fps < 42 ? 'low' : 'high';
        state.fpsFrames = 0; state.fpsTime = 0;
      }
    }
    renderer.draw(state);
    if (state.screen !== 'title') {
      updateHud();
      if (frame % 2 === 0) renderer.drawMinimap(ui.minimap, state);
      if (state.screen === 'map') renderer.drawBigMap(ui.bigmap, state);
    }
    if (shot && frame === 24) window.__shotReady = true;
  }

  /* ---------------- screenshot staging & self-test ---------------- */
  function stageShot(name) {
    document.body.classList.add('reduced-motion');
    /* Deterministic, honest staging: real game state, posed for the camera
       the way a player would meet it. Used for the entry screenshots. */
    state = freshState();
    state.screen = 'play';
    ui.title.classList.add('hidden');
    ui.hud.classList.remove('hidden');
    if (name === 'world') {
      state.hours = 17.62; state.weather = 'clear';
      state.questIndex = 1;
      state.shardsTaken = { 0: true, 4: true };
      state.discovered = { port: true, lighthouse: true, cove: true, windmill: true };
      state.score = 1450;
      state.player.x = 1048; state.player.y = 2278; state.player.angle = -0.5;
      state.player.lantern = false;
      state.boat.x = 1215; state.boat.y = 2415; state.boat.angle = 1.15;
      state.cam = { x: 1035, y: 2125, zoom: 0.84 };
    } else if (name === 'map') {
      state.hours = 11.2; state.weather = 'clear';
      state.questIndex = 3;
      state.shardsTaken = { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true, 7: true, 11: true };
      state.shellsTaken = { 0: true, 1: true, 4: true, 8: true };
      state.beaconsLit = [true, true, false];
      state.discovered = { port: true, lighthouse: true, windmill: true, emberwood: true, lake: true, choir: true, farm: true, cove: true };
      state.score = 3900;
      state.player.x = 2400; state.player.y = 1080;
      state.cam = { x: 2400, y: 1080, zoom: 1 };
      state.chartAll = true;
      showScreen('map');
    } else if (name === 'night') {
      state.hours = 21.65; state.weather = 'rain';
      state.questIndex = 3;
      state.beaconsLit = [true, false, false];
      state.shardsTaken = { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true };
      state.discovered = { port: true, lighthouse: true, windmill: true, lake: true, farm: true };
      state.score = 3100;
      state.player.x = 918; state.player.y = 2248; state.player.angle = 0.4;
      state.player.lantern = true;
      state.cam = { x: 1005, y: 2135, zoom: 0.96 };
      var mara = npcById('mara');
      mara.x = 1012; mara.y = 2218;
      speak(mara, ['Rain on the quay, beacons half-lit, and you still smiling. Choir Hill next, cartographer — mind the wet stones.']);
    } else if (name === 'title') {
      state.screen = 'title';
      ui.title.classList.remove('hidden');
      ui.hud.classList.add('hidden');
      state.hours = 17.55;
      state.cam = { x: 1120, y: 2145, zoom: 0.88 };
    } else if (name === 'complete') {
      state.hours = 18.35; state.weather = 'clear';
      state.questIndex = 6; state.festival = true;
      state.shardsTaken = {}; for (var i = 0; i < 14; i++) state.shardsTaken[i] = true;
      state.shellsTaken = {}; for (var j = 0; j < 9; j++) state.shellsTaken[j] = true;
      world.landmarks.forEach(function (lm) { state.discovered[lm.id] = true; });
      world.achievements.forEach(function (a) { state.achievements[a.id] = true; });
      state.score = 9840;
      state.player.x = 980; state.player.y = 2225;
      state.cam = { x: 980, y: 2140, zoom: 1 };
      showComplete();
    }
    state.questTarget = questTarget();
    refreshRoute(true);
    updateHud();
    renderer.drawMinimap(ui.minimap, state);
    if (state.screen === 'map') renderer.drawBigMap(ui.bigmap, state);
  }

  function selfTest() {
    var results = [];
    function check(name, ok) { results.push(name + ': ' + (ok ? 'PASS' : 'FAIL')); }
    check('world builds', world.tiles.length === 4800 && world.trees.length > 600);
    check('town is land', !world.isWater(980, 2080));
    check('harbour is water', world.isWater(1095, 2475));
    check('lake is water', world.isWater(1980, 1360));
    check('islet is land', !world.isWater(3380, 2380));
    var route = findRoute(980, 2235, 2820, 2010, 'foot');
    check('A* foot route port->farm', !!route && route.length > 2);
    var sea = findRoute(1095, 2475, 3380, 2520, 'boat');
    check('A* boat route port->islet', !!sea && sea.length > 2);
    check('six quests', world.quests.length === 6);
    check('twelve landmarks', world.landmarks.length === 12);
    check('completion math', completionPct() >= 0 && completionPct() <= 100);
    window.__testResults = results;
    document.title = 'Tidebound Atlas — ' + results.join(' · ');
    if (window.console) console.log(results.join('\n'));
  }

  if (shot) stageShot(shot);
  else showScreen('title');
  if (isTest) selfTest();
  window.__game = { state: function () { return state; }, world: world, startGame: startGame };
  requestAnimationFrame(loop);
})();

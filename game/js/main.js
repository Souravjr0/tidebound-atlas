/* Tidebound Atlas — game state, movement and sailing with weight, camera
   that frames the distance, six-chapter quest chain, islanders, dialogue,
   HUD wiring, persistence, screenshot staging and the self-test. */
(function () {
  'use strict';
  var TA = window.TA, T = TA.Terrain, B = TA.Builders, R = TA.Rng;
  var params = new URLSearchParams(location.search);
  var shot = params.get('shot');
  var isTest = params.get('test') === '1';
  var SAVE_KEY = 'tidebound-atlas-3d-v1';

  var QUESTS = [
    { chapter: 'Chapter I', title: "The Keeper's Chart",
      text: 'Speak with Mara Vane on the quay at Port Saffron.' },
    { chapter: 'Chapter II', title: 'Five Lights of the Shore',
      text: 'Gather 5 tide shards scattered across Aurelia. They glow teal, on land and shore.' },
    { chapter: 'Chapter III', title: 'The Parcel Run',
      text: 'Carry Mara\'s parcel to Wren Tern at Ternfield Farm before the light goes.' },
    { chapter: 'Chapter IV', title: 'Three Beacons',
      text: 'Light the beacons of Choir Hill, Mount Aurelia and the Observatory.' },
    { chapter: 'Chapter V', title: 'The Buoy Race',
      text: 'Board the Paper Moon and sail the six harbour buoys in order.' },
    { chapter: 'Chapter VI', title: 'Festival of Returning Tides',
      text: 'Return to Port Saffron and bring the festival home.' }
  ];
  var ACHIEVEMENTS = [
    ['first-shard', 'First light', 'Gather a tide shard'],
    ['five-shards', 'Shardkeeper', 'Gather five tide shards'],
    ['all-shards', 'Tidebound', 'Gather all 18 tide shards'],
    ['sailor', 'Under sail', 'Board the Paper Moon'],
    ['islet', 'The far chair', 'Reach the Sailor\'s Islet'],
    ['summit', 'High water', 'Stand on Mount Aurelia'],
    ['beacons', 'Beaconkeeper', 'Light all three beacons'],
    ['race', 'Buoy racer', 'Finish the buoy race'],
    ['names', 'Name-keeper', 'Discover six landmarks'],
    ['all-names', 'Cartographer', 'Discover all twelve landmarks'],
    ['shells', 'Shell collector', 'Gather six shells'],
    ['festival', 'Returning tides', 'Complete the festival']
  ];

  function freshState() {
    return {
      screen: 'title', t: 0, hours: 17.55, day: 1, weather: 'clear',
      weatherTimer: 150, mode: 'foot',
      player: { x: -34, z: 262, y: 0, vy: 0, angle: Math.PI, speed: 0, lantern: false, stamina: 1 },
      boat: { x: -24, z: 306, angle: 0.4, speed: 0, steer: 0 },
      cam: { yaw: 2.7, pitch: 0.34, dist: 30 },
      questIndex: 0, questProgress: 0, parcelTimer: 0, buoyIndex: 0,
      shardsTaken: {}, shellsTaken: {}, beaconsLit: [false, false, false],
      discovered: { port: true }, achievements: {}, score: 0,
      festival: false, chartAll: false, route: null, questTarget: null,
      routeTarget: null, talkedTo: {}, finished: false
    };
  }
  var state = freshState();
  var settings = { sound: true, volume: 0.7, quality: 'auto', reducedMotion: false, largeText: false };

  /* ---------- renderer, scene, world ---------- */
  var canvas = document.getElementById('gl');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.27;
  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(58, 1, 0.5, 5200);
  var refs = B.buildWorld(scene);
  var sky = TA.Sky.createSky(scene);

  var playerMesh = B.buildPerson(0xd94f30, 0x2a9d8f);
  playerMesh.scale.setScalar(1.18);
  scene.add(playerMesh);
  /* The cartographer's wing: a striped hang-glider that opens when
     Space is held in a fall — Aurelia crossed three ways. */
  var wingMesh = new THREE.Group();
  [-1, 1].forEach(function (side) {
    var panel = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.14, 3.1),
      new THREE.MeshStandardMaterial({ color: side < 0 ? 0xc8553d : 0xf3e5cf, side: THREE.DoubleSide, roughness: 0.8 }));
    panel.position.set(side * 3.7, 0, -0.5);
    panel.rotation.z = side * 0.16; panel.rotation.y = side * -0.22;
    panel.castShadow = true;
    wingMesh.add(panel);
  });
  wingMesh.position.set(0, 6.4, 0);
  wingMesh.visible = false;
  playerMesh.add(wingMesh);
  var lanternLight = new THREE.PointLight(0xffb45e, 0, 46, 1.6);
  scene.add(lanternLight);
  var lanternMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1),
    new THREE.MeshStandardMaterial({ color: 0xffe6b0, emissive: 0xffb45e, emissiveIntensity: 0.4 }));
  lanternMesh.position.set(1.15, 2.2, 0.4);
  playerMesh.add(lanternMesh);
  var boatMesh = B.buildBoat();
  scene.add(boatMesh);

  var npcs = T.PEOPLE.map(function (person, i) {
    var mesh = B.buildPerson(person.coat, [0x2f3e46, 0x8a5a36, 0x4361ee, 0xc8553d][i % 4]);
    mesh.add(B.nameSprite(person.name));
    scene.add(mesh);
    return {
      data: person, mesh: mesh, x: person.x, z: person.z,
      homeX: person.x, homeZ: person.z, angle: i * 1.3, speed: 0,
      wanderTimer: 2 + i, tx: person.x, tz: person.z, phase: i * 1.7
    };
  });

  /* Objective beam and gold route ribbon on the ground. */
  var beam = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.9, 130, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  scene.add(beam);
  var routeLine = null;
  function rebuildRouteLine() {
    if (routeLine) { scene.remove(routeLine); routeLine.geometry.dispose(); routeLine = null; }
    if (!state.route || state.route.length < 2) return;
    var pts = state.route.map(function (p) {
      return new THREE.Vector3(p[0], Math.max(T.heightAt(p[0], p[1]), 0) + 1.1, p[1]);
    });
    var geo = new THREE.BufferGeometry().setFromPoints(pts);
    routeLine = new THREE.Line(geo, new THREE.LineDashedMaterial({
      color: 0xf0cd7e, dashSize: 4.5, gapSize: 3.4, transparent: true, opacity: 0.95 }));
    routeLine.computeLineDistances();
    scene.add(routeLine);
  }
  function setRouteTo(x, z) {
    var me = state.mode === 'boat' ? state.boat : state.player;
    var steps = Math.max(2, Math.ceil(R.dist(me.x, me.z, x, z) / 16));
    state.route = [];
    for (var i = 0; i <= steps; i++) {
      state.route.push([R.lerp(me.x, x, i / steps), R.lerp(me.z, z, i / steps)]);
    }
    state.routeTarget = { x: x, z: z };
    rebuildRouteLine();
  }

  /* ---------- DOM ---------- */
  function $(id) { return document.getElementById(id); }
  var ui = {
    hud: $('hud'), title: $('title-screen'), questChapter: $('quest-chapter'),
    questCount: $('quest-count'), questTitle: $('quest-title'), questText: $('quest-text'),
    questDist: $('quest-dist'), questBar: $('quest-bar'), clock: $('clock'),
    clockIcon: $('clock-icon'), day: $('day'), weather: $('weather'), place: $('place'),
    score: $('score'), shards: $('shards'), found: $('found'), charted: $('charted'),
    modeTitle: $('mode-title'), stamina: $('stamina-bar'), controlsHint: $('controls-hint'),
    minimap: $('minimap'), bigmap: $('bigmap'), prompt: $('prompt'),
    promptText: $('prompt-text'), toast: $('toast'), banner: $('banner'),
    bannerSmall: $('banner-small'), bannerBig: $('banner-big'),
    dialogue: $('dialogue'), dialogueName: $('dialogue-name'),
    dialogueRole: $('dialogue-role'), dialogueText: $('dialogue-text'),
    dialoguePage: $('dialogue-page'), needle: $('compass-needle')
  };
  var toastTimer = 0, bannerTimer = 0;
  function toast(text, seconds) {
    ui.toast.textContent = text;
    ui.toast.classList.remove('hidden');
    toastTimer = seconds || 3.4;
  }
  function banner(small, big) {
    ui.bannerSmall.textContent = small;
    ui.bannerBig.textContent = big;
    ui.banner.classList.remove('hidden');
    bannerTimer = 3.6;
  }

  /* ---------- quests ---------- */
  function countTaken(map) { return Object.keys(map).length; }
  function questTarget() {
    var q = state.questIndex;
    if (q === 0) { var mara = npcs[0]; return { x: mara.x, z: mara.z, label: 'Mara Vane' }; }
    if (q === 1) {
      var best = null, bd = 1e12;
      T.SHARDS.forEach(function (p, i) {
        if (state.shardsTaken[i]) return;
        var d = R.dist(state.player.x, state.player.z, p[0], p[1]);
        if (d < bd) { bd = d; best = p; }
      });
      return best ? { x: best[0], z: best[1], label: 'tide shard' } : null;
    }
    if (q === 2) { var wren = npcs[7]; return { x: wren.x, z: wren.z, label: 'Wren Tern' }; }
    if (q === 3) {
      for (var i = 0; i < 3; i++) if (!state.beaconsLit[i]) {
        return { x: T.BEACONS[i].worldX, z: T.BEACONS[i].worldZ, label: 'beacon' };
      }
      return null;
    }
    if (q === 4) {
      var buoy = T.BUOYS[Math.min(state.buoyIndex, 5)];
      return { x: buoy[0], z: buoy[1], label: 'buoy ' + (state.buoyIndex + 1) + ' of 6' };
    }
    if (q === 5) return { x: -46, z: 250, label: 'Port Saffron' };
    return null;
  }
  function questProgress() {
    var q = state.questIndex;
    if (q === 1) return Math.min(1, countTaken(state.shardsTaken) / 5);
    if (q === 3) return state.beaconsLit.filter(Boolean).length / 3;
    if (q === 4) return state.buoyIndex / 6;
    return state.questProgress;
  }
  function refreshQuest(routeToo) {
    state.questTarget = questTarget();
    if (routeToo && state.questTarget) setRouteTo(state.questTarget.x, state.questTarget.z);
    if (state.questTarget) beam.position.set(state.questTarget.x, 62, state.questTarget.z);
    beam.visible = !!state.questTarget && state.screen === 'play';
  }
  function award(id) {
    if (state.achievements[id]) return;
    state.achievements[id] = true;
    var found = ACHIEVEMENTS.filter(function (a) { return a[0] === id; })[0];
    if (found) toast('✦ Achievement — ' + found[1] + ': ' + found[2], 4);
    state.score += 250;
  }
  function completeQuest() {
    var done = QUESTS[state.questIndex];
    state.score += 600;
    TA.Audio.questDone();
    banner(done.chapter + ' complete', done.title);
    state.questIndex++;
    state.questProgress = 0;
    if (state.questIndex === 2) state.parcelTimer = 300;
    if (state.questIndex === 4) state.buoyIndex = 0;
    if (state.questIndex >= QUESTS.length) startFestival();
    refreshQuest(true);
    save();
  }
  function startFestival() {
    state.festival = true;
    state.finished = true;
    state.score += 1500;
    award('festival');
    TA.Audio.fanfare();
    banner('The Festival of Returning Tides', 'The tide came home');
    setTimeout(function () {
      if (shot) return;
      $('complete-stats').innerHTML =
        'Score <b>' + state.score.toLocaleString() + '</b> · ' + completionPct() + '% charted<br>' +
        countTaken(state.shardsTaken) + '/18 tide shards · ' + countTaken(state.shellsTaken) +
        '/12 shells · ' + countTaken(state.discovered) + '/12 landmarks named';
      showScreen('complete');
    }, 5200);
  }
  function completionPct() {
    var parts = [
      Math.min(1, state.questIndex / QUESTS.length),
      countTaken(state.shardsTaken) / 18,
      countTaken(state.shellsTaken) / 12,
      countTaken(state.discovered) / 12,
      countTaken(state.achievements) / ACHIEVEMENTS.length
    ];
    return Math.round(parts.reduce(function (a, b) { return a + b; }, 0) / parts.length * 100);
  }

  /* ---------- dialogue ---------- */
  var dialogue = null;
  function speak(npc, lines) {
    dialogue = { npc: npc, lines: lines || npc.data.lines, idx: 0, chars: 0 };
    ui.dialogueName.textContent = npc.data.name;
    ui.dialogueRole.textContent = npc.data.role;
    ui.dialogue.classList.remove('hidden');
    TA.Audio.talk();
    renderDialogue();
  }
  function renderDialogue() {
    if (!dialogue) return;
    var line = dialogue.lines[dialogue.idx];
    ui.dialogueText.textContent = shot ? line : line.slice(0, dialogue.chars);
    ui.dialoguePage.textContent = (dialogue.idx + 1) + ' / ' + dialogue.lines.length;
    $('dialogue-next').textContent = dialogue.idx >= dialogue.lines.length - 1 ? 'Farewell' : 'Continue ▸';
  }
  function advanceDialogue() {
    if (!dialogue) return;
    var line = dialogue.lines[dialogue.idx];
    if (dialogue.chars < line.length) { dialogue.chars = line.length; renderDialogue(); return; }
    dialogue.idx++; dialogue.chars = 0;
    if (dialogue.idx >= dialogue.lines.length) {
      var npc = dialogue.npc;
      dialogue = null;
      ui.dialogue.classList.add('hidden');
      onTalked(npc);
    } else renderDialogue();
  }
  function onTalked(npc) {
    state.talkedTo[npc.data.id] = true;
    if (npc.data.id === 'mara' && state.questIndex === 0) completeQuest();
    else if (npc.data.id === 'wren' && state.questIndex === 2) {
      toast('Parcel delivered — Wren sends saffron buns back with you.');
      completeQuest();
    }
    save();
  }

  /* ---------- screens ---------- */
  function showScreen(name) {
    state.screen = name;
    ui.title.classList.toggle('hidden', name !== 'title');
    ui.hud.classList.toggle('hidden', name === 'title');
    $('chart-screen').classList.toggle('hidden', name !== 'map');
    $('journal-screen').classList.toggle('hidden', name !== 'journal');
    $('pause-screen').classList.toggle('hidden', name !== 'pause');
    $('complete-screen').classList.toggle('hidden', name !== 'complete');
    if (name === 'map') TA.Hud.drawBigMap(ui.bigmap, state);
    if (name === 'journal') renderJournal();
    refreshQuest(false);
  }
  function renderJournal() {
    var html = '<h3>Chapters</h3><ul>';
    QUESTS.forEach(function (q, i) {
      var cls = i < state.questIndex ? 'done' : (i === state.questIndex ? '' : 'locked');
      var mark = i < state.questIndex ? '✓' : (i === state.questIndex ? '➤' : '·');
      html += '<li class="' + cls + '">' + mark + ' <b>' + q.title + '</b> — ' + q.text + '</li>';
    });
    html += '</ul><h3>Landmarks named (' + countTaken(state.discovered) + '/12)</h3><ul>';
    T.LANDMARKS.forEach(function (lm) {
      if (state.discovered[lm.id]) html += '<li><b>' + lm.name + '</b> — ' + lm.lore + '</li>';
      else html += '<li class="locked">· An unnamed place, waiting.</li>';
    });
    html += '</ul><h3>Achievements (' + countTaken(state.achievements) + '/12)</h3><ul>';
    ACHIEVEMENTS.forEach(function (a) {
      html += '<li class="' + (state.achievements[a[0]] ? 'done' : 'locked') + '">' +
        (state.achievements[a[0]] ? '✦' : '·') + ' <b>' + a[1] + '</b> — ' + a[2] + '</li>';
    });
    html += '</ul>';
    $('journal-body').innerHTML = html;
  }
  function startGame() {
    TA.Audio.unlock();
    if (state.screen === 'title') {
      state.hours = 9.4;
      state.cam = { yaw: 2.85, pitch: 0.32, dist: 30 };
      banner('Port Saffron, morning', 'Aurelia');
      toast('Speak with Mara Vane on the quay — follow the gold route.', 5);
    }
    showScreen('play');
    refreshQuest(true);
  }

  /* ---------- persistence ---------- */
  function save() {
    if (shot) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        questIndex: state.questIndex, shardsTaken: state.shardsTaken,
        shellsTaken: state.shellsTaken, beaconsLit: state.beaconsLit,
        discovered: state.discovered, achievements: state.achievements,
        score: state.score, festival: state.festival, day: state.day,
        player: { x: state.player.x, z: state.player.z },
        boat: { x: state.boat.x, z: state.boat.z }, settings: settings
      }));
    } catch (e) { /* private mode: play on without saving */ }
  }
  function load() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      ['questIndex', 'shardsTaken', 'shellsTaken', 'beaconsLit', 'discovered',
       'achievements', 'score', 'festival', 'day'].forEach(function (k) {
        if (saved[k] !== undefined) state[k] = saved[k];
      });
      if (saved.player) { state.player.x = saved.player.x; state.player.z = saved.player.z; }
      if (saved.boat) { state.boat.x = saved.boat.x; state.boat.z = saved.boat.z; }
      if (saved.settings) settings = saved.settings;
    } catch (e) { /* fresh crossing */ }
  }

  /* ---------- input: keyboard, mouse camera, chart clicks ---------- */
  var keys = {};
  var dragging = false, lastPointer = null;
  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    TA.Audio.unlock();
    if (e.code === 'Space') e.preventDefault();
    if (state.screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) startGame();
    else if (dialogue && (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space')) advanceDialogue();
    else if (e.code === 'KeyE' && state.screen === 'play') interact();
    else if (e.code === 'KeyM') showScreen(state.screen === 'map' ? 'play' : 'map');
    else if (e.code === 'KeyJ') showScreen(state.screen === 'journal' ? 'play' : 'journal');
    else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (state.screen === 'play') showScreen('pause');
      else if (state.screen !== 'title') showScreen('play');
    }
    else if (e.code === 'KeyF' && state.screen === 'play') {
      state.player.lantern = !state.player.lantern;
      toast(state.player.lantern ? 'Lantern raised.' : 'Lantern lowered.');
    }
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  canvas.addEventListener('pointerdown', function (e) {
    dragging = true; lastPointer = { x: e.clientX, y: e.clientY };
    TA.Audio.unlock();
  });
  window.addEventListener('pointerup', function () { dragging = false; });
  window.addEventListener('pointermove', function (e) {
    if (!dragging || !lastPointer) return;
    state.cam.yaw -= (e.clientX - lastPointer.x) * 0.0052;
    state.cam.pitch = R.clamp(state.cam.pitch + (e.clientY - lastPointer.y) * 0.004, 0.05, 1.15);
    lastPointer = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('wheel', function (e) {
    if (state.screen !== 'play') return;
    state.cam.dist = R.clamp(state.cam.dist + Math.sign(e.deltaY) * 3.2, 13, 58);
  }, { passive: true });
  ui.bigmap.addEventListener('click', function (e) {
    var rect = ui.bigmap.getBoundingClientRect();
    var side = Math.min(rect.width, rect.height);
    var px = (e.clientX - rect.left - (rect.width - side) / 2) / side * ui.bigmap.width;
    var py = (e.clientY - rect.top - (rect.height - side) / 2) / side * ui.bigmap.height;
    var world = TA.Hud.chartToWorld(px, py, Math.min(ui.bigmap.width, ui.bigmap.height),
      Math.min(ui.bigmap.width, ui.bigmap.height));
    setRouteTo(world[0], world[1]);
    toast('Route set on the chart.');
    showScreen('play');
  });
  $('dialogue-next').addEventListener('click', advanceDialogue);
  $('title-start').addEventListener('click', startGame);
  $('title-how').addEventListener('click', function () { $('how-panel').classList.toggle('hidden'); });
  $('title-settings').addEventListener('click', function () { showScreen('pause'); });
  $('pause-resume').addEventListener('click', function () {
    showScreen(state.questIndex === 0 && state.t === 0 ? 'title' : 'play');
  });
  $('pause-restart').addEventListener('click', restart);
  $('complete-roam').addEventListener('click', function () { showScreen('play'); });
  $('complete-restart').addEventListener('click', restart);
  document.querySelectorAll('[data-close]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-close');
      if (target === 'how-panel') $(target).classList.add('hidden');
      else showScreen('play');
    });
  });
  function restart() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    var keepSettings = settings;
    state = freshState();
    settings = keepSettings;
    syncWorldToState();
    showScreen('title');
    refreshQuest(true);
  }
  function bindSettings() {
    $('set-sound').checked = settings.sound;
    $('set-volume').value = Math.round(settings.volume * 100);
    $('set-quality').value = settings.quality;
    $('set-motion').checked = settings.reducedMotion;
    $('set-text').checked = settings.largeText;
    document.body.classList.toggle('large-text', settings.largeText);
    TA.Audio.setEnabled(settings.sound);
    TA.Audio.setVolume(settings.volume);
    $('set-sound').addEventListener('change', function (e) {
      settings.sound = e.target.checked; TA.Audio.setEnabled(settings.sound); save();
    });
    $('set-volume').addEventListener('input', function (e) {
      settings.volume = e.target.value / 100; TA.Audio.setVolume(settings.volume); save();
    });
    $('set-quality').addEventListener('change', function (e) {
      settings.quality = e.target.value; applyQuality(); save();
    });
    $('set-motion').addEventListener('change', function (e) {
      settings.reducedMotion = e.target.checked; save();
    });
    $('set-text').addEventListener('change', function (e) {
      settings.largeText = e.target.checked;
      document.body.classList.toggle('large-text', settings.largeText); save();
    });
  }
  function applyQuality() {
    var ratio = settings.quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, 1.6);
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = settings.quality !== 'low';
    scene.traverse(function (o) { if (o.material) o.material.needsUpdate = true; });
  }
  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  /* ---------- interaction: talk, board, light, gather ---------- */
  function nearestInteraction() {
    var p = state.player;
    if (state.mode === 'boat') {
      var shore = T.heightAt(state.boat.x, state.boat.z);
      return { kind: 'disembark', label: shore > -2.2 ? 'Step ashore' : 'Anchor here', dist: 0 };
    }
    var best = null;
    npcs.forEach(function (npc) {
      var d = R.dist(p.x, p.z, npc.x, npc.z);
      if (d < 9 && (!best || d < best.dist)) {
        best = { kind: 'talk', npc: npc, label: 'Talk to ' + npc.data.name, dist: d };
      }
    });
    var boatDist = R.dist(p.x, p.z, state.boat.x, state.boat.z);
    if (boatDist < 13 && (!best || boatDist < best.dist)) {
      best = { kind: 'board', label: 'Board the Paper Moon', dist: boatDist };
    }
    if (state.questIndex === 3) {
      T.BEACONS.forEach(function (b, i) {
        if (state.beaconsLit[i]) return;
        var d = R.dist(p.x, p.z, b.worldX, b.worldZ);
        if (d < 11 && (!best || d < best.dist)) {
          best = { kind: 'beacon', index: i, label: 'Light the beacon', dist: d };
        }
      });
    }
    if (state.questIndex === 5 && R.dist(p.x, p.z, -46, 250) < 26) {
      best = { kind: 'festival', label: 'Begin the Festival', dist: 1 };
    }
    return best;
  }
  function interact() {
    var action = nearestInteraction();
    if (!action) return;
    if (action.kind === 'talk') speak(action.npc);
    else if (action.kind === 'board') {
      state.mode = 'boat';
      state.player.x = state.boat.x; state.player.z = state.boat.z;
      award('sailor');
      toast('Under sail. W raises canvas, A/D steer, E steps ashore.');
      TA.Audio.creak();
      refreshQuest(true);
    } else if (action.kind === 'disembark') {
      state.mode = 'foot';
      state.player.x = state.boat.x + Math.sin(state.boat.angle) * 6;
      state.player.z = state.boat.z + Math.cos(state.boat.angle) * 6;
      if (T.isWater(state.player.x, state.player.z)) {
        state.player.x = state.boat.x; state.player.z = state.boat.z;
      }
      state.player.y = Math.max(T.heightAt(state.player.x, state.player.z), 0);
      toast('Ashore. The Paper Moon waits where you left her.');
      refreshQuest(true);
    } else if (action.kind === 'beacon') {
      state.beaconsLit[action.index] = true;
      refs.flames[action.index].visible = true;
      state.score += 400;
      TA.Audio.beacon();
      banner('Beacon lit', ['Choir Hill', 'Mount Aurelia', 'The Observatory'][action.index]);
      if (state.beaconsLit.every(Boolean)) { award('beacons'); completeQuest(); }
      else refreshQuest(true);
      save();
    } else if (action.kind === 'festival') {
      completeQuest();
    }
  }

  /* ---------- movement with weight ---------- */
  var stepTimer = 0;
  function updatePlayer(dt) {
    var p = state.player;
    if (state.mode === 'boat') { updateBoat(dt); return; }
    var ix = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    var iz = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    var moving = ix !== 0 || iz !== 0;
    var sprint = (keys.ShiftLeft || keys.ShiftRight) && p.stamina > 0.02 && moving;
    var targetSpeed = moving ? (sprint ? 15.5 : 8.2) : 0;
    p.speed = R.lerp(p.speed, targetSpeed, 1 - Math.pow(0.0018, dt));
    if (sprint) p.stamina = Math.max(0, p.stamina - dt * 0.16);
    else p.stamina = Math.min(1, p.stamina + dt * 0.11);
    if (moving) {
      var inputAngle = Math.atan2(ix, iz);
      var worldAngle = state.cam.yaw + inputAngle + Math.PI;
      p.angle = R.angleLerp(p.angle, worldAngle, 1 - Math.pow(0.0001, dt));
    }
    var nx = p.x + Math.sin(p.angle) * p.speed * dt;
    var nz = p.z + Math.cos(p.angle) * p.speed * dt;
    var ground = T.heightAt(nx, nz);
    var slope = T.slopeAt(nx, nz);
    if (ground > -1.1 && slope < 1.15) { p.x = nx; p.z = nz; }
    else if (ground > -1.1) {
      if (T.slopeAt(nx, p.z) < 1.15) p.x = nx;
      else if (T.slopeAt(p.x, nz) < 1.15) p.z = nz;
      p.speed *= 0.55;
    }
    var floor = Math.max(T.heightAt(p.x, p.z), -0.4);
    if (keys.Space && p.y <= floor + 0.05 && !dialogue) {
      p.vy = 10.5; TA.Audio.jump();
    }
    /* Wing: hold Space while falling to glide forward on the sea air. */
    var gliding = keys.Space && p.y > floor + 2.2 && p.vy < 2 && !dialogue;
    if (gliding) {
      p.vy = Math.max(p.vy - 30 * dt, -3.1);
      p.x += Math.sin(p.angle) * 21 * dt;
      p.z += Math.cos(p.angle) * 21 * dt;
      p.speed = Math.max(p.speed, 15);
      if (!p.wingToast) { p.wingToast = true; toast('🪂 Wing open — steer with A/D, release Space to drop.'); }
    } else {
      p.vy -= 30 * dt;
    }
    wingMesh.visible = gliding;
    p.y += p.vy * dt;
    if (p.y < floor) { p.y = floor; p.vy = 0; wingMesh.visible = false; }
    if (p.speed > 2 && p.y <= floor + 0.1) {
      stepTimer -= dt * p.speed;
      if (stepTimer <= 0) { TA.Audio.step(sprint); stepTimer = 3.4; }
    }
    collectNear(p.x, p.z);
  }
  function updateBoat(dt) {
    var b = state.boat;
    var thrust = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 0.55 : 0);
    var steer = (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
    b.steer = R.lerp(b.steer, steer, 1 - Math.pow(0.01, dt));
    b.speed += thrust * 7.5 * dt;
    b.speed -= b.speed * 0.32 * dt;
    b.speed = R.clamp(b.speed, -5, 24);
    b.angle += b.steer * dt * (0.34 + Math.min(0.5, Math.abs(b.speed) * 0.028))
      * (b.speed < 0 ? -1 : 1);
    var nx = b.x + Math.sin(b.angle) * b.speed * dt;
    var nz = b.z + Math.cos(b.angle) * b.speed * dt;
    if (T.heightAt(nx, nz) < -1.6) { b.x = nx; b.z = nz; }
    else {
      b.speed *= -0.22;
      TA.Audio.splash();
      toast('Shallows — the Paper Moon grounds gently. Reverse with S.', 2.6);
    }
    state.player.x = b.x; state.player.z = b.z;
    state.player.angle = b.angle;
    state.player.speed = Math.abs(b.speed);
    if (state.questIndex === 4) {
      var buoy = T.BUOYS[state.buoyIndex];
      if (buoy && R.dist(b.x, b.z, buoy[0], buoy[1]) < 21) {
        state.buoyIndex++;
        state.score += 300;
        TA.Audio.buoy();
        toast('Buoy ' + state.buoyIndex + ' of 6 rounded clean.');
        if (state.buoyIndex >= 6) { award('race'); completeQuest(); }
        else refreshQuest(true);
      }
    }
    collectNear(b.x, b.z);
  }
  function collectNear(x, z) {
    refs.shards.forEach(function (mesh, i) {
      if (state.shardsTaken[i] || !mesh.visible) return;
      if (R.dist(x, z, mesh.position.x, mesh.position.z) < 7.5) {
        state.shardsTaken[i] = true;
        mesh.visible = false;
        state.score += 150;
        TA.Audio.pickup();
        var n = countTaken(state.shardsTaken);
        toast('◆ Tide shard gathered — ' + n + ' of 18.');
        if (n === 1) award('first-shard');
        if (n >= 5) award('five-shards');
        if (n >= 18) award('all-shards');
        if (state.questIndex === 1 && n >= 5) completeQuest();
        else if (state.questIndex === 1) refreshQuest(true);
        save();
      }
    });
    refs.shells.forEach(function (mesh, i) {
      if (state.shellsTaken[i] || !mesh.visible) return;
      if (R.dist(x, z, mesh.position.x, mesh.position.z) < 6) {
        state.shellsTaken[i] = true;
        mesh.visible = false;
        state.score += 80;
        TA.Audio.shell();
        toast('Shell gathered — ' + countTaken(state.shellsTaken) + ' of 12.');
        if (countTaken(state.shellsTaken) >= 6) award('shells');
        save();
      }
    });
  }
  function updateNpcs(dt) {
    npcs.forEach(function (npc) {
      var d = R.dist(npc.x, npc.z, npc.tx, npc.tz);
      npc.wanderTimer -= dt;
      if (npc.wanderTimer <= 0) {
        npc.wanderTimer = 4 + Math.random() * 7;
        if (Math.random() < 0.45) { npc.tx = npc.x; npc.tz = npc.z; }
        else {
          npc.tx = npc.homeX + (Math.random() - 0.5) * 46;
          npc.tz = npc.homeZ + (Math.random() - 0.5) * 46;
          if (T.isWater(npc.tx, npc.tz)) { npc.tx = npc.homeX; npc.tz = npc.homeZ; }
        }
      }
      var targetSpeed = d > 2.5 && !dialogue ? 2.6 : 0;
      npc.speed = R.lerp(npc.speed, targetSpeed, dt * 2.4);
      if (npc.speed > 0.2) {
        npc.angle = R.angleLerp(npc.angle, Math.atan2(npc.tx - npc.x, npc.tz - npc.z), dt * 3);
        npc.x += Math.sin(npc.angle) * npc.speed * dt;
        npc.z += Math.cos(npc.angle) * npc.speed * dt;
      }
      npc.mesh.position.set(npc.x, Math.max(T.heightAt(npc.x, npc.z), 0), npc.z);
      npc.mesh.rotation.y = npc.angle;
      B.animatePerson(npc.mesh, npc.speed, state.t, npc.phase);
    });
  }
  function checkDiscovery() {
    var me = state.mode === 'boat' ? state.boat : state.player;
    T.LANDMARKS.forEach(function (lm) {
      if (state.discovered[lm.id]) return;
      if (R.dist(me.x, me.z, lm.x, lm.z) < 62) {
        state.discovered[lm.id] = true;
        state.score += 200;
        TA.Audio.discover();
        banner('Landmark discovered', lm.name);
        toast(lm.lore, 5);
        if (lm.id === 'islet') award('islet');
        if (lm.id === 'summit') award('summit');
        if (countTaken(state.discovered) >= 6) award('names');
        if (countTaken(state.discovered) >= 12) award('all-names');
        save();
      }
    });
  }
  function nearestPlace() {
    var me = state.mode === 'boat' ? state.boat : state.player;
    var best = T.LANDMARKS[0], bd = 1e12;
    T.LANDMARKS.forEach(function (lm) {
      var d = R.dist(me.x, me.z, lm.x, lm.z);
      if (d < bd) { bd = d; best = lm; }
    });
    if (bd > 150) return T.isWater(me.x, me.z) ? 'The open water' : 'The wilds of Aurelia';
    return best.name;
  }

  /* ---------- HUD refresh ---------- */
  function updateHud(weatherLabel) {
    var quest = QUESTS[Math.min(state.questIndex, QUESTS.length - 1)];
    ui.questChapter.textContent = state.questIndex >= QUESTS.length ? 'Free roam' : quest.chapter;
    ui.questCount.textContent = state.questIndex >= QUESTS.length
      ? 'Island charted' : 'Quest ' + (state.questIndex + 1) + ' of 6';
    ui.questTitle.textContent = state.questIndex >= QUESTS.length ? 'Aurelia, whole' : quest.title;
    var text = state.questIndex >= QUESTS.length
      ? 'The festival is lit. Gather the last shards, name the last places, sail where you like.'
      : quest.text;
    if (state.questIndex === 1) text += ' (' + Math.min(5, countTaken(state.shardsTaken)) + '/5)';
    if (state.questIndex === 2 && state.parcelTimer > 0) {
      text += ' Light left: ' + R.fmtTime(state.parcelTimer) + '.';
    }
    if (state.questIndex === 4) text += ' Next: buoy ' + (state.buoyIndex + 1) + '.';
    ui.questText.textContent = text;
    var me = state.mode === 'boat' ? state.boat : state.player;
    ui.questDist.textContent = state.questTarget
      ? '➤ ' + Math.round(R.dist(me.x, me.z, state.questTarget.x, state.questTarget.z)) + ' m · ' + state.questTarget.label
      : '✦ complete';
    ui.questBar.style.width = Math.round(questProgress() * 100) + '%';
    ui.clock.textContent = R.fmtClock(state.hours);
    ui.clockIcon.textContent = state.hours > 6.2 && state.hours < 18.9 ? '☀' : '☾';
    ui.day.textContent = 'Day ' + state.day;
    ui.weather.textContent = weatherLabel;
    ui.place.textContent = nearestPlace();
    ui.score.textContent = state.score.toLocaleString();
    ui.shards.textContent = countTaken(state.shardsTaken) + '/18';
    ui.found.textContent = countTaken(state.discovered) + '/12';
    ui.charted.textContent = completionPct() + '%';
    ui.modeTitle.textContent = state.mode === 'boat' ? 'Under sail — Paper Moon' : (state.gliding ? 'By wing — gliding' : 'On foot');
    ui.controlsHint.textContent = state.mode === 'boat'
      ? 'W sail · S slow · A/D steer · E step ashore · M chart'
      : 'WASD move · Shift sprint · Space jump · E interact · drag camera · M chart · J journal';
    ui.stamina.style.width = Math.round(state.player.stamina * 100) + '%';
    ui.needle.style.transform = 'rotate(' + Math.round(-state.cam.yaw * 57.3) + 'deg)';
    updateCompassAndRoutes(me);
  }
  /* Compass strip: cardinals and named landmarks slide past as you turn;
     route card prices the same task three ways — foot, sloop, wing. */
  var compassTrack = null;
  function fmtEta(seconds) {
    var m = Math.floor(seconds / 60), sec = Math.round(seconds % 60);
    return m + ':' + (sec < 10 ? '0' : '') + sec;
  }
  function updateCompassAndRoutes(me) {
    if (!compassTrack) compassTrack = document.getElementById('compass-track');
    if (compassTrack) {
      var heading = Math.atan2(Math.sin(me.angle), -Math.cos(me.angle));
      var html = '';
      [['N', 0], ['NE', Math.PI / 4], ['E', Math.PI / 2], ['SE', 3 * Math.PI / 4],
       ['S', Math.PI], ['SW', -3 * Math.PI / 4], ['W', -Math.PI / 2], ['NW', -Math.PI / 4]
      ].forEach(function (c) {
        var rel = Math.atan2(Math.sin(c[1] - heading), Math.cos(c[1] - heading));
        if (Math.abs(rel) < 1.25) {
          html += '<span class="cardinal" style="left:' + (50 + rel / 1.25 * 50) + '%">' + c[0] + '</span>';
        }
      });
      T.LANDMARKS.slice().sort(function (a, b) {
        return R.dist(me.x, me.z, a.x, a.z) - R.dist(me.x, me.z, b.x, b.z);
      }).slice(0, 4).forEach(function (lm) {
        var d = R.dist(me.x, me.z, lm.x, lm.z);
        if (d > 520 || d < 24) return;
        var bearing = Math.atan2(lm.x - me.x, -(lm.z - me.z));
        var rel = Math.atan2(Math.sin(bearing - heading), Math.cos(bearing - heading));
        if (Math.abs(rel) < 1.25) {
          html += '<span style="left:' + (50 + rel / 1.25 * 50) + '%">⚑<small>' +
            lm.name.replace('The ', '') + ' ' + Math.round(d) + 'm</small></span>';
        }
      });
      if (state.questTarget) {
        var qd = R.dist(me.x, me.z, state.questTarget.x, state.questTarget.z);
        var qb = Math.atan2(state.questTarget.x - me.x, -(state.questTarget.z - me.z));
        var qrel = Math.atan2(Math.sin(qb - heading), Math.cos(qb - heading));
        if (Math.abs(qrel) < 1.25) {
          html += '<span style="left:' + (50 + qrel / 1.25 * 50) + '%;color:#ffd76a">★<small>' +
            Math.round(qd) + 'm</small></span>';
        }
      }
      compassTrack.innerHTML = html;
    }
    var dest = document.getElementById('route-dest');
    if (dest && state.questTarget) {
      var dist = R.dist(me.x, me.z, state.questTarget.x, state.questTarget.z);
      dest.textContent = state.questTarget.label;
      document.getElementById('route-foot').textContent = fmtEta(dist / 8.2 + 4);
      document.getElementById('route-boat').textContent = fmtEta(dist / 19 + 9);
      document.getElementById('route-wing').textContent = fmtEta(dist / 21 + 6);
    }
    var set = function (id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    set('chip-chapters', Math.min(6, state.questIndex + 1) + '/6');
    set('chip-shards', countTaken(state.shardsTaken) + '/18');
    set('chip-places', countTaken(state.discovered) + '/12');
    set('chip-beacons', state.beaconsLit.filter(Boolean).length + '/3');
    set('chip-shells', countTaken(state.shellsTaken) + '/12');
    set('chip-ach', countTaken(state.achievements) + '/12');
  }

  /* ---------- world sync and animation ---------- */
  function syncWorldToState() {
    refs.shards.forEach(function (mesh, i) { mesh.visible = !state.shardsTaken[i]; });
    refs.shells.forEach(function (mesh, i) { mesh.visible = !state.shellsTaken[i]; });
    refs.flames.forEach(function (flame, i) { flame.visible = !!state.beaconsLit[i]; });
    state.player.y = Math.max(T.heightAt(state.player.x, state.player.z), 0);
    refreshQuest(true);
  }
  var birdTimer = 6, bellTimer = 20;
  function animateWorld(dt, daylight) {
    refs.shards.forEach(function (mesh, i) {
      if (!mesh.visible) return;
      mesh.rotation.y += dt * 1.7;
      mesh.position.y = mesh.userData.baseY + Math.sin(state.t * 2 + i) * 0.55;
    });
    refs.buoys.forEach(function (buoy, i) {
      buoy.position.y = Math.sin(state.t * 1.5 + i * 1.3) * 0.5;
      buoy.rotation.z = Math.sin(state.t * 1.2 + i) * 0.09;
      var active = state.questIndex === 4 && i === state.buoyIndex;
      buoy.scale.setScalar(active ? 1.22 + Math.sin(state.t * 5) * 0.07 : 1);
    });
    refs.flames.forEach(function (flame, i) {
      if (!flame.visible) return;
      flame.scale.set(1 + Math.sin(state.t * 11 + i * 2) * 0.16,
        1 + Math.sin(state.t * 13 + i) * 0.24, 1);
      flame.rotation.y += dt * 2.4;
    });
    if (refs.blades) refs.blades.rotation.z += dt * (state.weather === 'rain' ? 0.85 : 0.42);
    if (refs.beam) {
      refs.beam.rotation.y += dt * 0.32;
      refs.beamMat.opacity = R.clamp(0.3 - daylight * 0.55, 0, 0.3);
    }
    if (refs.flag) refs.flag.rotation.y = Math.sin(state.t * 3.2) * 0.28;
    var lampGlow = R.clamp(1.15 - daylight * 1.5, 0.06, 1.5);
    refs.lamps.forEach(function (m) { m.emissiveIntensity = lampGlow; });
    refs.windows.forEach(function (m) { m.emissiveIntensity = lampGlow * 0.95; });
    refs.ambientBoats.forEach(function (boat) {
      var o = boat.userData.orbit;
      var a = state.t * 0.016 + o.phase;
      boat.position.set(o.cx + Math.cos(a) * o.radius,
        Math.sin(state.t * 1.3 + o.phase) * 0.35, o.cz + Math.sin(a) * o.radius);
      boat.rotation.y = -a;
      boat.rotation.z = Math.sin(state.t * 1.1 + o.phase) * 0.045;
    });
    beam.material.opacity = 0.16 + Math.sin(state.t * 3) * 0.05;
    birdTimer -= dt;
    if (birdTimer <= 0) {
      birdTimer = 7 + Math.random() * 14;
      if (daylight > 0.4 && state.weather === 'clear' && state.screen === 'play') TA.Audio.bird();
    }
    bellTimer -= dt;
    if (bellTimer <= 0) {
      bellTimer = 26 + Math.random() * 20;
      if (state.screen === 'play' && R.dist(state.player.x, state.player.z, -196, 52) < 260) TA.Audio.bell();
    }
  }
  function placeActors(dt) {
    var p = state.player;
    if (state.mode === 'boat') {
      boatMesh.position.set(state.boat.x, Math.sin(state.t * 1.4) * 0.32, state.boat.z);
      boatMesh.rotation.set(Math.sin(state.t * 1.1) * 0.02, state.boat.angle,
        Math.sin(state.t * 0.9) * 0.035 - state.boat.steer * 0.06);
      playerMesh.position.set(state.boat.x - Math.sin(state.boat.angle) * 3.4,
        2.5 + Math.sin(state.t * 1.4) * 0.32,
        state.boat.z - Math.cos(state.boat.angle) * 3.4);
      playerMesh.rotation.y = state.boat.angle;
      B.animatePerson(playerMesh, 0, state.t, 0);
    } else {
      playerMesh.position.set(p.x, p.y, p.z);
      playerMesh.rotation.y = p.angle;
      B.animatePerson(playerMesh, p.speed, state.t, 0);
      boatMesh.position.set(state.boat.x, Math.sin(state.t * 1.4) * 0.3, state.boat.z);
      boatMesh.rotation.set(0, state.boat.angle, Math.sin(state.t * 0.9) * 0.03);
    }
    var lanternOn = p.lantern || state.hours > 18.6 || state.hours < 6.4;
    lanternLight.intensity = lanternOn ? 1.35 : 0;
    lanternLight.position.copy(playerMesh.position).add(new THREE.Vector3(0, 4.4, 0));
    lanternMesh.material.emissiveIntensity = lanternOn ? 1.6 : 0.25;
  }
  function updateCamera(dt) {
    var me = state.mode === 'boat' ? state.boat : state.player;
    var focus = new THREE.Vector3(me.x, (state.mode === 'boat' ? 4 : state.player.y) + 5.2, me.z);
    if (state.screen === 'title') {
      var a = shot ? 2.55 : state.t * 0.028 + 2.35;
      camera.position.set(-46 + Math.cos(a) * 128, 46, 238 + Math.sin(a) * 128);
      camera.lookAt(-70, 14, 215);
      return focus;
    }
    var pitch = state.cam.pitch, yaw = state.cam.yaw, dist = state.cam.dist;
    var desired = new THREE.Vector3(
      focus.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      focus.y + Math.sin(pitch) * dist,
      focus.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    var minY = T.heightAt(desired.x, desired.z) + 3.2;
    if (desired.y < minY) desired.y = minY;
    if (shot || settings.reducedMotion) camera.position.copy(desired);
    else camera.position.lerp(desired, 1 - Math.pow(0.000001, dt));
    camera.lookAt(focus.x + Math.sin(yaw + Math.PI) * 7, focus.y + 1.5,
      focus.z + Math.cos(yaw + Math.PI) * 7);
    return focus;
  }

  /* ---------- main loop ---------- */
  var lastTime = performance.now(), frame = 0, hudTimer = 0, minimapTimer = 0;
  var fpsSamples = [], qualityChecked = false;
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    frame++;
    if (!shot) state.t += dt;
    else state.t = 12 + frame * 0.016;
    var playing = state.screen === 'play' && !dialogue;
    if (playing && !shot) {
      updatePlayer(dt);
      updateNpcs(dt);
      checkDiscovery();
      if (state.questIndex === 2 && state.parcelTimer > 0) {
        state.parcelTimer -= dt;
        if (state.parcelTimer <= 0) {
          state.parcelTimer = 240;
          toast('The light went, but Wren keeps a lamp lit. Keep going.', 4.5);
        }
      }
      state.hours += dt * 24 / 360;
      if (state.hours >= 24) { state.hours -= 24; state.day++; save(); }
      state.weatherTimer -= dt;
      if (state.weatherTimer <= 0) {
        state.weatherTimer = 130 + Math.random() * 160;
        var roll = Math.random();
        state.weather = roll < 0.52 ? 'clear' : roll < 0.74 ? 'cloud' : roll < 0.9 ? 'rain' : 'fog';
        toast('Weather turns: ' + sky.WEATHER[state.weather].label.toLowerCase() + '.');
      }
    } else if (state.screen === 'title' && !shot) {
      state.hours = 17.55 + Math.sin(state.t * 0.01) * 0.25;
      updateNpcs(dt * 0.6);
    }
    if (dialogue && dialogue.chars < dialogue.lines[dialogue.idx].length) {
      dialogue.chars = Math.min(dialogue.lines[dialogue.idx].length,
        dialogue.chars + dt * 55);
      renderDialogue();
    }
    if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) ui.toast.classList.add('hidden'); }
    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) ui.banner.classList.add('hidden'); }
    var focus = updateCamera(dt);
    var skyState = sky.update(state, shot ? 0 : dt, focus);
    animateWorld(shot ? 0.016 : dt, skyState.daylight);
    placeActors(dt);
    if (state.screen !== 'title') {
      hudTimer -= dt;
      if (hudTimer <= 0) { hudTimer = 0.14; updateHud(skyState.weatherLabel); }
      minimapTimer -= dt;
      if (minimapTimer <= 0) {
        minimapTimer = 0.12;
        TA.Hud.drawMinimap(ui.minimap, state);
        if (state.screen === 'map') TA.Hud.drawBigMap(ui.bigmap, state);
      }
      var action = state.screen === 'play' && !dialogue ? nearestInteraction() : null;
      if (action) {
        ui.promptText.textContent = action.label;
        ui.prompt.classList.remove('hidden');
      } else ui.prompt.classList.add('hidden');
    }
    TA.Audio.setWeather(state.weather,
      T.isWater(state.player.x, state.player.z) || state.mode === 'boat');
    /* Auto quality: one honest check after the world settles. */
    if (!qualityChecked && frame > 90 && frame < 260 && settings.quality === 'auto' && !shot) {
      fpsSamples.push(1 / Math.max(dt, 0.001));
      if (frame === 259) {
        qualityChecked = true;
        var avg = fpsSamples.reduce(function (a, b) { return a + b; }, 0) / fpsSamples.length;
        if (avg < 34) { renderer.setPixelRatio(1); toast('Quality tuned for a smooth crossing.'); }
      }
    }
    renderer.render(scene, camera);
    if (shot && frame === 30) window.__shotReady = true;
  }

  /* ---------- screenshot staging and self-test ---------- */
  function stageShot(name) {
    settings.reducedMotion = true;
    state = freshState();
    state.screen = 'play';
    ui.title.classList.add('hidden');
    ui.hud.classList.remove('hidden');
    if (name === 'cover' || name === 'world') {
      /* Golden-hour overlook: cartographer in frame, town and lighthouse
         below, mountain and sea holding the horizon. */
      state.hours = 10.65; state.weather = 'clear';
      state.questIndex = 2; state.parcelTimer = 264;
      state.shardsTaken = { 0: true, 4: true, 1: true, 2: true, 3: true };
      state.discovered = { port: true, lighthouse: true, cove: true, windmill: true };
      state.score = 1450;
      state.player.x = -26; state.player.z = 300;
      state.player.angle = Math.PI + 0.5;
      state.boat.x = 20; state.boat.z = 322; state.boat.angle = 0.7;
      state.cam = { yaw: 0.82, pitch: 0.18, dist: 31 };
      var mara = npcs[0]; mara.x = -40; mara.z = 264;
    } else if (name === 'sail') {
      state.hours = 15.1; state.weather = 'clear';
      state.questIndex = 4; state.buoyIndex = 2;
      state.shardsTaken = { 0: true, 1: true, 2: true, 3: true, 4: true };
      state.discovered = { port: true, lighthouse: true, cove: true, gate: true };
      state.score = 3650;
      state.mode = 'boat';
      state.boat.x = 120; state.boat.z = 352; state.boat.angle = 1.35; state.boat.speed = 17;
      state.player.x = 120; state.player.z = 352;
      state.cam = { yaw: -0.85, pitch: 0.17, dist: 40 };
    } else if (name === 'night') {
      state.hours = 20.9; state.weather = 'clear';
      state.festival = true;
      state.questIndex = 3;
      state.beaconsLit = [true, false, false];
      state.shardsTaken = { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true };
      state.discovered = { port: true, lighthouse: true, windmill: true, lake: true, farm: true };
      state.score = 3100;
      state.player.x = -58; state.player.z = 258;
      state.player.angle = 2.9; state.player.lantern = true;
      state.cam = { yaw: 0.55, pitch: 0.24, dist: 25 };
      var mara2 = npcs[0]; mara2.x = -50; mara2.z = 266;
      speak(mara2, ['Rain on the quay, beacons half-lit, and you still smiling. Choir Hill next, cartographer — mind the wet stones.']);
    } else if (name === 'map' || name === 'chart') {
      state.hours = 11.2; state.weather = 'clear';
      state.questIndex = 3;
      state.shardsTaken = { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true, 7: true, 11: true };
      state.shellsTaken = { 0: true, 1: true, 4: true, 8: true };
      state.beaconsLit = [true, true, false];
      state.discovered = { port: true, lighthouse: true, windmill: true, emberwood: true,
        lake: true, choir: true, farm: true, cove: true };
      state.score = 3900;
      state.player.x = 60; state.player.z = -60;
      state.chartAll = true;
      showScreen('map');
    } else if (name === 'festival' || name === 'complete') {
      state.hours = 20.4; state.weather = 'clear';
      state.questIndex = 6; state.festival = true; state.finished = true;
      state.shardsTaken = {}; for (var i = 0; i < 14; i++) state.shardsTaken[i] = true;
      state.shellsTaken = {}; for (var j = 0; j < 9; j++) state.shellsTaken[j] = true;
      T.LANDMARKS.forEach(function (lm) { state.discovered[lm.id] = true; });
      ACHIEVEMENTS.forEach(function (a) { state.achievements[a[0]] = true; });
      state.score = 9840;
      state.player.x = -46; state.player.z = 252; state.player.angle = Math.PI;
      state.cam = { yaw: 0.15, pitch: 0.3, dist: 34 };
    } else if (name === 'wing' || name === 'glide') {
      /* Wing shot: gliding off the Windmill hill over the harbour town,
         lighthouse and sea beyond — the third way across Aurelia. */
      state.hours = 16.15; state.weather = 'clear';
      state.questIndex = 3;
      state.beaconsLit = [true, false, false];
      state.shardsTaken = { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true, 6: true };
      state.discovered = { port: true, lighthouse: true, windmill: true, lake: true, farm: true, choir: true };
      state.score = 4200;
      state.player.x = -128; state.player.z = 150;
      state.player.angle = 0.75; state.player.speed = 21; state.gliding = true;
      state.boat.x = -24; state.boat.z = 306; state.boat.angle = 0.4;
      state.cam = { yaw: -2.39, pitch: 0.12, dist: 30 };
    } else if (name === 'title') {
      state.screen = 'title';
      state.hours = 17.55;
      ui.title.classList.remove('hidden');
      ui.hud.classList.add('hidden');
    }
    syncWorldToState();
    if (name === 'cover' || name === 'world') state.player.y = 1.95;
    if (name === 'wing' || name === 'glide') {
      state.player.y = T.heightAt(state.player.x, state.player.z) + 42;
      wingMesh.visible = true;
    }
    if (name === 'map' || name === 'chart') showScreen('map');
    updateHud(sky.WEATHER[state.weather].label);
    TA.Hud.drawMinimap(ui.minimap, state);
    if (state.screen === 'map') TA.Hud.drawBigMap(ui.bigmap, state);
  }
  function selfTest() {
    var results = [];
    function check(name, ok) { results.push(name + ': ' + (ok ? 'PASS' : 'FAIL')); }
    check('town is land', !T.isWater(-46, 238));
    check('harbour is water', T.isWater(-24, 330));
    check('lake is water', T.isWater(58, -96));
    check('islet is land', !T.isWater(438, 338));
    check('summit is high', T.heightAt(-238, -238) > 34);
    check('six quests', QUESTS.length === 6);
    check('twelve landmarks', T.LANDMARKS.length === 12);
    check('ten islanders', npcs.length === 10);
    check('eighteen shards', refs.shards.length === 18);
    check('six buoys', refs.buoys.length === 6);
    check('completion math', completionPct() >= 0 && completionPct() <= 100);
    check('chart paints', !!TA.Hud.paintChart());
    window.__testResults = results;
    document.title = 'Tidebound Atlas — ' + results.join(' · ');
    if (window.console) console.log(results.join('\n'));
  }

  /* ---------- boot ---------- */
  load();
  bindSettings();
  resize();
  applyQuality();
  syncWorldToState();
  if (shot) stageShot(shot);
  else showScreen('title');
  if (isTest) selfTest();
  window.__game = {
    state: function () { return state; }, startGame: startGame,
    terrain: T, quests: QUESTS
  };
  requestAnimationFrame(loop);
})();

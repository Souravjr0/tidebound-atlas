/* Tidebound Atlas — the island of Aurelia: seeded heightfield, biomes,
   paths, landmarks and every named place the chart and quests refer to.
   One analytic heightAt() drives the mesh, feet, boat, minimap and chart,
   so the map always matches the world the player crosses. */
(function () {
  'use strict';
  var TA = window.TA = window.TA || {};
  var R = TA.Rng;
  var SEED = 20261224;
  var WORLD = 1180;              /* terrain plane edge, metres */
  var SEA = 0;                   /* water level */

  /* Named places. x east, z south; north is -z, as on the chart. */
  var LANDMARKS = [
    { id: 'port',        name: 'Port Saffron',        x: -46,  z: 238, lore: 'Fourteen roofs, one quay, and every rumour the tide brings in.' },
    { id: 'lighthouse',  name: 'The Salt Lighthouse', x: -168, z: 252, lore: 'Its beam has never once gone out. The keepers take turns not sleeping.' },
    { id: 'windmill',    name: 'Windmill of Bells',   x: -196, z: 52,  lore: 'Each sail carries a bell; the chord tells the wind before the flags do.' },
    { id: 'emberwood',   name: 'The Emberwood',       x: 214,  z: -46, lore: 'Autumn never leaves here. The leaves fall upward on still days, or so they say.' },
    { id: 'lake',        name: 'Mirror Lake',         x: 58,   z: -96, lore: 'On a calm morning it holds a second island, upside down and better behaved.' },
    { id: 'choir',       name: 'Choir Hill Stones',   x: -96,  z: -176, lore: 'Nine stones hum when the tide turns. Nobody carved them; everybody listens.' },
    { id: 'observatory', name: 'The Observatory',     x: 156,  z: -238, lore: 'Keeper Ansel charts stars the way you chart shores: patiently, and twice.' },
    { id: 'farm',        name: 'Ternfield Farm',      x: 238,  z: 148, lore: 'Wheat, pumpkins, and a scarecrow the gulls have formally adopted.' },
    { id: 'summit',      name: 'Mount Aurelia',       x: -238, z: -238, lore: 'From the summit the whole island fits inside one held breath.' },
    { id: 'cove',        name: 'Lantern Cove',        x: 268,  z: 246, lore: 'A crescent of warm sand where the festival lanterns are first lit.' },
    { id: 'islet',       name: 'The Sailor\'s Islet', x: 438,  z: 338, lore: 'Reachable only under sail. Someone left a chair facing the sunrise.' },
    { id: 'gate',        name: 'The Tide Gate',       x: 96,   z: 330, lore: 'Two pillars in the shallows. Sail between them and the island approves.' }
  ];
  function landmark(id) {
    for (var i = 0; i < LANDMARKS.length; i++) if (LANDMARKS[i].id === id) return LANDMARKS[i];
    return LANDMARKS[0];
  }

  /* Islanders: name, role, home, coat colour, and what they say. */
  var PEOPLE = [
    { id: 'mara',  name: 'Mara Vane',   role: 'harbour keeper', x: -38, z: 268, coat: 0xc8553d, lines: [
      'You came for the chart, cartographer? Good. Aurelia is tired of being guessed at.',
      'Walk her shores, sail her water, learn the twelve names. Then we light the festival.',
      'Start with the tide shards — five of them, glowing teal. The route is marked gold.'] },
    { id: 'sella', name: 'Sella',       role: 'net-mender',     x: -66, z: 252, coat: 0x2a9d8f, lines: [
      'Mind the gulls. They have unionised and they negotiate hard.',
      'The Paper Moon is yours while you chart. She likes a steady hand and a following wind.'] },
    { id: 'nico',  name: 'Nico',        role: 'market boy',     x: -20, z: 224, coat: 0xe9c46a, lines: [
      'I counted the island once. It moved. Islands do that when you are not looking.',
      'Shards sing if you stand close. Or that is the windmill. Either way, follow the sound.'] },
    { id: 'pip',   name: 'Pip',         role: 'bell-ringer',    x: -188, z: 66, coat: 0x7f6fb2, lines: [
      'Four bells, four winds. Today they are arguing in harmony.',
      'Climb the hill at dusk. The whole island turns the colour of apricots.'] },
    { id: 'ana',   name: 'Ana Mar',     role: 'baker',          x: -58, z: 216, coat: 0xd97b8f, lines: [
      'Saffron buns for the festival. You bring the tide home, I will bring the tray.',
      'Old Fen says the stones hum. Old Fen also hums. Coincidence, probably.'] },
    { id: 'fen',   name: 'Old Fen',     role: 'stone-listener', x: -88, z: -162, coat: 0x5b7553, lines: [
      'Hear that? Ninth stone, flat as a pancake. It has been flat for ninety years.',
      'Light the beacons in any order, child. The island is not fussy. I am, but it is not.'] },
    { id: 'ansel', name: 'Ansel',       role: 'star-keeper',    x: 148, z: -228, coat: 0x3d5a80, lines: [
      'I chart the sky; you chart the shore. Between us, nobody gets lost politely.',
      'Come back at night. The observatory earns its keep after dark.'] },
    { id: 'tern',  name: 'Wren Tern',   role: 'farmer',         x: 228, z: 138, coat: 0xbc7a3c, lines: [
      'Parcel from Mara? You are a saint with boots. Mind the pumpkin rows.',
      'The scarecrow has a name now. The gulls voted. It is Captain.'] },
    { id: 'ivo',   name: 'Ivo',         role: 'lighthouse hand', x: -156, z: 240, coat: 0x4361ee, lines: [
      'Beam turns, ships turn. That is the whole job and I love it.',
      'From the top you can see the islet chair. Someone is always almost sitting in it.'] },
    { id: 'luma',  name: 'Luma',        role: 'lantern-maker',  x: 252, z: 232, coat: 0xf4a259, lines: [
      'Every festival lantern gets a wish inside. Yours is already written, I checked.',
      'Sail the buoys clean and the cove will glow for you. That is a promise, not a metaphor.'] }
  ];

  /* Tide shards and shells: scattered so routes reward looking around. */
  var SHARDS = [
    [-120, 210], [30, 262], [120, 190], [196, 60], [150, -30], [20, -160],
    [-60, -60], [-150, -120], [-240, 130], [300, 120], [86, -96], [240, -160],
    [-20, 90], [330, 262], [438, 322], [-300, -40], [60, 356], [-96, 330]
  ];
  var SHELLS = [
    [-90, 286], [70, 292], [268, 262], [318, 196], [-262, 196], [150, 268],
    [36, -70], [92, -122], [-210, 300], [392, 300], [470, 360], [120, 330]
  ];
  /* Sailing race: six buoys in a harbour-to-cove loop. */
  var BUOYS = [[-20, 352], [96, 330], [210, 356], [318, 300], [356, 196], [250, 330]];
  var BEACONS = [
    { id: 'choir', x: -96, z: -176 }, { id: 'summit', x: -226, z: -226 },
    { id: 'observatory', x: 156, z: -238 }
  ];

  /* Paths the village actually walks; painted into the terrain colours. */
  var PATHS = [
    [[-46, 268], [-46, 238], [-60, 190], [-110, 120], [-196, 60]],
    [[-46, 238], [40, 210], [140, 180], [238, 148]],
    [[-60, 190], [-20, 90], [20, -20], [58, -80]],
    [[20, -20], [-40, -110], [-96, -176]],
    [[58, -80], [110, -160], [156, -238]],
    [[-96, -176], [-170, -210], [-226, -226]],
    [[238, 148], [262, 200], [268, 246]],
    [[-46, 268], [-110, 262], [-168, 252]]
  ];

  function gauss(x, z, cx, cz, radius) {
    var dx = x - cx, dz = z - cz;
    return Math.exp(-(dx * dx + dz * dz) / (radius * radius));
  }

  /* The island's shape. Elliptical falloff, fbm hills, one true mountain,
     a flattened town shelf, a lake bowl, and the sail-only islet. */
  function heightAt(x, z) {
    var ex = x / 430, ez = z / 360;
    var d = Math.sqrt(ex * ex + ez * ez);
    var base = Math.max(0, 1 - d);
    var hills = R.fbm(x * 0.004 + 9, z * 0.004 + 3, SEED, 4);
    var detail = R.fbm(x * 0.02, z * 0.02, SEED + 7, 3);
    var h = -7 + Math.pow(base, 1.35) * 34 + (hills - 0.5) * 15 * Math.min(1, base * 2.2)
      + (detail - 0.5) * 2.4 * Math.min(1, base * 3);
    h += gauss(x, z, -248, -248, 150) * 46;          /* Mount Aurelia */
    h += gauss(x, z, -96, -176, 95) * 9;             /* Choir Hill */
    h += gauss(x, z, 156, -238, 90) * 8;             /* observatory rise */
    h += gauss(x, z, 438, 338, 62) * 15;             /* sailor's islet */
    h -= gauss(x, z, 58, -96, 82) * 21;              /* Mirror Lake bowl */
    /* Flatten shelves where people build: town, farm, cove. */
    h = shelf(h, x, z, -46, 238, 92, 4.2);
    h = shelf(h, x, z, 238, 148, 72, 5.0);
    h = shelf(h, x, z, 268, 246, 58, 2.2);
    h = shelf(h, x, z, -168, 252, 40, 5.4);
    return h;
  }
  function shelf(h, x, z, cx, cz, radius, level) {
    var t = R.clamp(1 - R.dist(x, z, cx, cz) / radius, 0, 1);
    return R.lerp(h, level + (h - level) * 0.12, R.smooth(t));
  }
  function isWater(x, z) { return heightAt(x, z) < SEA + 0.15; }
  function slopeAt(x, z) {
    var e = 3;
    var dx = heightAt(x + e, z) - heightAt(x - e, z);
    var dz = heightAt(x, z + e) - heightAt(x, z - e);
    return Math.sqrt(dx * dx + dz * dz) / (2 * e);
  }
  function pathDistance(x, z) {
    var best = 1e9;
    for (var p = 0; p < PATHS.length; p++) {
      var line = PATHS[p];
      for (var i = 0; i < line.length - 1; i++) {
        var ax = line[i][0], az = line[i][1], bx = line[i + 1][0], bz = line[i + 1][1];
        var vx = bx - ax, vz = bz - az;
        var t = R.clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
        var dd = R.dist(x, z, ax + vx * t, az + vz * t);
        if (dd < best) best = dd;
      }
    }
    return best;
  }

  /* Biome colours, varied on purpose: saffron sand, three greens, ember
     orange, wheat gold, slate rock, summit snow, lake-bed teal. */
  var C = {
    deep: [0.10, 0.30, 0.36], bed: [0.35, 0.55, 0.48], sand: [0.93, 0.80, 0.55],
    grass: [0.36, 0.62, 0.30], meadow: [0.52, 0.72, 0.34], pine: [0.20, 0.45, 0.30],
    ember: [0.82, 0.45, 0.20], wheat: [0.85, 0.68, 0.32], rock: [0.48, 0.47, 0.50],
    snow: [0.95, 0.96, 0.98], path: [0.78, 0.66, 0.46]
  };
  function mix3(a, b, t) {
    return [R.lerp(a[0], b[0], t), R.lerp(a[1], b[1], t), R.lerp(a[2], b[2], t)];
  }
  function colourAt(x, z, h, slope) {
    var n = R.fbm(x * 0.012 + 4, z * 0.012, SEED + 21, 3);
    var col;
    if (h < -2.5) col = mix3(C.deep, C.bed, R.clamp((h + 7) / 4.5, 0, 1));
    else if (h < 0.7) col = mix3(C.bed, C.sand, R.clamp((h + 2.5) / 3.2, 0, 1));
    else if (h < 2.2) col = C.sand;
    else {
      col = mix3(C.grass, C.meadow, n);
      col = mix3(col, C.pine, R.clamp((h - 14) / 22, 0, 0.75));
      var ember = gauss(x, z, 214, -46, 130);
      col = mix3(col, C.ember, R.clamp(ember * 1.15, 0, 0.82) * R.clamp(h / 4, 0, 1));
      var farm = gauss(x, z, 238, 148, 78);
      col = mix3(col, C.wheat, R.clamp(farm * 1.2, 0, 0.8) * R.clamp(h / 4, 0, 1));
    }
    col = mix3(col, C.rock, R.clamp((slope - 0.42) * 1.7, 0, 0.9));
    col = mix3(col, C.snow, R.clamp((h - 40) / 12, 0, 1) * R.clamp(1 - slope, 0, 1));
    if (h > 0.9 && h < 30) {
      var pd = pathDistance(x, z);
      if (pd < 7) col = mix3(col, C.path, R.clamp(1 - pd / 7, 0, 1) * 0.85);
    }
    var shade = 0.92 + n * 0.16;
    return [col[0] * shade, col[1] * shade, col[2] * shade];
  }

  /* Terrain mesh: one draw call, vertex colours, flat-shaded facets so
     the low-poly style holds at distance. */
  function buildTerrainMesh(THREE) {
    var seg = 200;
    var geo = new THREE.PlaneGeometry(WORLD, WORLD, seg, seg);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var colours = new Float32Array(pos.count * 3);
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), z = pos.getZ(i);
      var h = heightAt(x, z);
      pos.setY(i, h);
      var c = colourAt(x, z, h, slopeAt(x, z));
      colours[i * 3] = c[0]; colours[i * 3 + 1] = c[1]; colours[i * 3 + 2] = c[2];
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    geo.computeVertexNormals();
    var mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'aurelia-terrain';
    return mesh;
  }

  /* Scatter points for forests and rocks, rejection-sampled by biome. */
  function scatter(count, accept) {
    var rng = R.make(SEED + count);
    var out = [], guard = count * 40;
    while (out.length < count && guard-- > 0) {
      var x = (rng() - 0.5) * 980, z = (rng() - 0.5) * 900;
      var h = heightAt(x, z);
      if (accept(x, z, h, rng)) out.push({ x: x, z: z, h: h, s: 0.75 + rng() * 0.9, r: rng() * Math.PI * 2 });
    }
    return out;
  }
  function nearTown(x, z, pad) {
    return R.dist(x, z, -46, 238) < 78 + pad || R.dist(x, z, 238, 148) < 62 + pad
      || pathDistance(x, z) < 9;
  }

  TA.Terrain = {
    SEED: SEED, WORLD: WORLD, SEA: SEA, LANDMARKS: LANDMARKS, PEOPLE: PEOPLE,
    SHARDS: SHARDS, SHELLS: SHELLS, BUOYS: BUOYS, BEACONS: BEACONS, PATHS: PATHS,
    landmark: landmark, heightAt: heightAt, isWater: isWater, slopeAt: slopeAt,
    pathDistance: pathDistance, colourAt: colourAt, buildTerrainMesh: buildTerrainMesh,
    scatter: scatter, nearTown: nearTown, gauss: gauss
  };
})();

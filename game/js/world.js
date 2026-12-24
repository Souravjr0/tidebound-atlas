/* Tidebound Atlas — the island of Aurelia, generated from one seed.
   Terrain is layered value-noise shaped by authored landmasses and "pins"
   that guarantee the town, lake, harbour and islet sit where the story needs
   them. Roads, fields, forest, buildings, people and lore are placed on top.
   The same seed always builds the same island: no assets, no network. */
(function () {
  'use strict';
  var TA = window.TA = window.TA || {};
  var R = TA.Rng;

  var W = 3840, H = 2880, TILE = 48, COLS = W / TILE, ROWS = H / TILE;
  var SEED = 20261224;

  /* ---- authored geography -------------------------------------------- */
  var LANDMARKS = [
    { id: 'port',      name: 'Port Saffron',            x: 980,  y: 2080, icon: '⚓',
      lore: 'Saffron sails, tar, oranges and gossip. Every crossing of Aurelia begins and ends at this quay, where the harbour bell counts the tides instead of the hours.' },
    { id: 'lighthouse',name: 'Gullwatch Lighthouse',    x: 620,  y: 2470, icon: '✦',
      lore: 'Keeper Odile swears the light does not warn ships away from the rocks. It reminds the rocks where the ships are, which she considers the politer arrangement.' },
    { id: 'windmill',  name: 'Windmill of Bells',       x: 1620, y: 1780, icon: '❋',
      lore: 'Its sails carry nine small bells. Millers read the wind by which bells ring first, and farmers swear a full chord means rain by supper.' },
    { id: 'emberwood', name: 'The Emberwood',           x: 880,  y: 880,  icon: '♣',
      lore: 'The trees here keep their autumn colours all year. Islanders leave ribbons for travellers, and the ribbons are never found where they were tied.' },
    { id: 'lake',      name: 'Mirror Lake',             x: 1980, y: 1180, icon: '◐',
      lore: 'On a still dawn the lake shows the island upside down, roofs and all. Cartographers refuse to chart the reflection, on principle.' },
    { id: 'choir',     name: 'The Stone Choir',         x: 2400, y: 980,  icon: '♩',
      lore: 'Twelve standing stones, each a different height, each humming a different note when the sea wind crosses the hill. Nobody built them. Everybody maintains them.' },
    { id: 'observatory',name:'Observatory of Tides',    x: 2980, y: 720,  icon: '☾',
      lore: 'Astronomer Pell charts the moon to predict the tide, and the tide to correct the moon. Both ledgers agree, which worries him deeply.' },
    { id: 'farm',      name: 'Sunspill Farm',           x: 2820, y: 1980, icon: '☀',
      lore: 'Wheat, pumpkins, sunflowers and one very opinionated goat named Mayor. The farm feeds the port; the port feeds the farm its news.' },
    { id: 'firstlight',name: 'Beacon of First Light',   x: 3310, y: 1470, icon: '✧',
      lore: 'The easternmost point of Aurelia. The beacon is lit before dawn on festival day so the sun, arriving, knows it is expected.' },
    { id: 'cove',      name: 'Whisper Cove',            x: 540,  y: 1420, icon: '≈',
      lore: 'The cliffs repeat anything said at the waterline, a little softer and a little later. Confessions and marriage proposals share the cove, by custom, on different days.' },
    { id: 'summit',    name: 'Mount Aurelia',           x: 2080, y: 540,  icon: '▲',
      lore: 'From the summit the whole chart is visible at once: port, lake, choir, farm and the small islet that only appears on honest maps.' },
    { id: 'islet',     name: 'Islet of the Ninth Bell', x: 3380, y: 2380, icon: '♪',
      lore: 'Eight bells hang in Port Saffron. The ninth hangs here, rung only by the tide itself, and only for sailors who are nearly home.' }
  ];

  var ROADS = [
    [[980, 2240], [1240, 2080], [1620, 1830], [1840, 1560], [1980, 1260], [2220, 1100], [2400, 1020], [2720, 860], [2980, 760]],
    [[1620, 1830], [2050, 1900], [2450, 1960], [2820, 2010], [3120, 1760], [3310, 1500]],
    [[980, 2240], [820, 2360], [660, 2440]],
    [[1620, 1830], [1330, 1480], [1080, 1120], [900, 920]],
    [[2400, 1020], [2260, 760], [2080, 580]],
    [[980, 2080], [760, 1780], [590, 1460]],
    [[2820, 2010], [2820, 2240], [2960, 2440]]
  ];
  var STREAM = [[1980, 1480], [1900, 1780], [1960, 2080], [1880, 2380], [1900, 2680]];

  /* Elevation pins: [x, y, radius, target]. They bend the noise so authored
     places land correctly without hand-drawing the whole island. */
  var PINS = [
    [980, 2120, 430, 0.30], [980, 2560, 380, -0.42], [620, 2470, 260, 0.34],
    [1620, 1780, 300, 0.36], [880, 880, 430, 0.42], [1980, 1340, 330, -0.30],
    [1980, 1130, 240, 0.30], [2400, 980, 330, 0.48], [2980, 720, 340, 0.44],
    [2820, 1980, 430, 0.30], [3310, 1470, 300, 0.36], [540, 1420, 280, 0.26],
    [2080, 540, 430, 0.98], [3380, 2380, 270, 0.34],
    [1400, 2620, 420, -0.45], [300, 300, 520, -0.55], [3560, 300, 520, -0.55],
    [300, 2620, 460, -0.5], [2050, 2720, 460, -0.45]
  ];
  var LOBES = [
    [1920, 1440, 1560, 1130, 0.62], [1050, 2020, 760, 620, 0.55],
    [900, 850, 760, 620, 0.58], [2900, 820, 780, 600, 0.56],
    [2880, 2020, 820, 640, 0.54], [2080, 620, 700, 520, 0.72]
  ];

  function elevation(x, y) {
    var e = -0.62;
    for (var i = 0; i < LOBES.length; i++) {
      var L = LOBES[i];
      var dx = (x - L[0]) / L[2], dy = (y - L[1]) / L[3];
      var d = dx * dx + dy * dy;
      e = Math.max(e, L[4] * Math.exp(-d * 1.55) - 0.30);
    }
    e += (R.fbm(x / 620, y / 620, SEED, 4) - 0.5) * 0.52;
    e += (R.fbm(x / 190, y / 190, SEED + 77, 3) - 0.5) * 0.13;
    /* The islet is its own small landmass, far from the main shore. */
    var ix = (x - 3380) / 235, iy = (y - 2380) / 195;
    e = Math.max(e, 0.58 * Math.exp(-(ix * ix + iy * iy) * 1.7) - 0.32);
    /* Mirror Lake and its stream are carved after the hills rise. */
    var lx = (x - 1980) / 300, ly = (y - 1360) / 205;
    var lake = lx * lx + ly * ly;
    if (lake < 1.35) e = R.lerp(-0.34, e, R.smooth(R.clamp((lake - 0.55) / 0.8, 0, 1)));
    var sd = distToPolyline(x, y, STREAM);
    if (sd < 95) e = R.lerp(-0.26, e, R.smooth(R.clamp((sd - 34) / 61, 0, 1)));
    for (var p = 0; p < PINS.length; p++) {
      var P = PINS[p], pd = R.dist(x, y, P[0], P[1]);
      if (pd < P[2]) {
        var t = R.smooth(1 - pd / P[2]);
        e = R.lerp(e, P[3], t * 0.88);
      }
    }
    return e;
  }
  function moisture(x, y) { return R.fbm(x / 540 + 9, y / 540 + 3, SEED + 913, 3); }

  function distToSegment(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    var len2 = dx * dx + dy * dy || 1;
    var t = R.clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
    return R.dist(px, py, ax + dx * t, ay + dy * t);
  }
  function distToPolyline(x, y, line) {
    var best = Infinity;
    for (var i = 1; i < line.length; i++) {
      best = Math.min(best, distToSegment(x, y, line[i - 1][0], line[i - 1][1], line[i][0], line[i][1]));
    }
    return best;
  }
  function roadDist(x, y) {
    var best = Infinity;
    for (var i = 0; i < ROADS.length; i++) best = Math.min(best, distToPolyline(x, y, ROADS[i]));
    return best;
  }

  var FIELDS = [
    { x: 2560, y: 1820, w: 420, h: 240, crop: 'wheat' },
    { x: 2620, y: 2100, w: 380, h: 230, crop: 'pumpkin' },
    { x: 3060, y: 1840, w: 300, h: 300, crop: 'sunflower' },
    { x: 1460, y: 1990, w: 225, h: 150, crop: 'lavender' }
  ];
  function fieldAt(x, y) {
    for (var i = 0; i < FIELDS.length; i++) {
      var f = FIELDS[i];
      if (x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h) return f;
    }
    return null;
  }

  /* Tile kinds, classified once so rendering and collision agree. */
  var T = { DEEP: 0, SHALLOW: 1, SAND: 2, GRASS: 3, MEADOW: 4, FOREST: 5, ROCK: 6, SNOW: 7, PATH: 8, PLAZA: 9, FIELD: 10, MARSH: 11, DOCK: 12 };
  function classify(x, y, e) {
    if (e < -0.16) return T.DEEP;
    if (e < 0.005) return T.SHALLOW;
    var rd = roadDist(x, y);
    var inTown = R.dist(x, y, 980, 2120) < 300;
    if (inTown && e > 0.02) return rd < 62 ? T.PLAZA : T.GRASS;
    if (rd < 27 && e > 0.02) return T.PATH;
    if (fieldAt(x, y) && e > 0.03) return T.FIELD;
    if (e < 0.045) return T.SAND;
    if (e > 0.80) return T.SNOW;
    if (e > 0.60) return T.ROCK;
    var m = moisture(x, y);
    if (e < 0.10 && m > 0.62) return T.MARSH;
    if (m > 0.56 && e > 0.12) return T.FOREST;
    if (m < 0.42) return T.MEADOW;
    return T.GRASS;
  }

  /* ---- people --------------------------------------------------------- */
  var PEOPLE = [
    { id: 'mara', name: 'Mara Vane', role: 'Harbourmaster', x: 1015, y: 2265, hue: 8, skin: 2,
      route: [[1015, 2265], [930, 2295], [1060, 2210], [980, 2140]],
      lines: ['Mind the gulls, cartographer. They audit every arrival.', 'The tide bell rang twice at dawn. A good day for crossings.'] },
    { id: 'odile', name: 'Odile', role: 'Lighthouse keeper', x: 665, y: 2435, hue: 210, skin: 0,
      route: [[665, 2435], [600, 2400], [700, 2490]],
      lines: ['I polish the lens, the lens polishes the night. Fair trade.', 'If the light ever blinks twice, that is me saying hello.'] },
    { id: 'tomas', name: 'Tomas Reed', role: 'Miller of Bells', x: 1585, y: 1845, hue: 95, skin: 1,
      route: [[1585, 1845], [1680, 1880], [1620, 1960]],
      lines: ['Three bells this morning. Flour weather, mark me.', 'The wind signs its name on the sails. I just read it aloud.'] },
    { id: 'pell', name: 'Pell', role: 'Astronomer of tides', x: 2940, y: 790, hue: 265, skin: 3,
      route: [[2940, 790], [3030, 820], [2980, 880]],
      lines: ['The moon is early again. I have written to it twice.', 'Every tide is a letter the sea sends the shore.'] },
    { id: 'june', name: 'June Hart', role: 'Farmer, Sunspill', x: 2800, y: 2065, hue: 42, skin: 2,
      route: [[2800, 2065], [2720, 1980], [2900, 1990], [2840, 2140]],
      lines: ['Mayor the goat ate the festival bunting. Again.', 'Sunflowers follow the sun. I follow the sunflowers. We get along.'] },
    { id: 'nico', name: 'Nico', role: 'Market trader', x: 905, y: 2085, hue: 18, skin: 1,
      route: [[905, 2085], [980, 2030], [1055, 2090]],
      lines: ['Oranges! Charts! Orange-scented charts!', 'For you, cartographer, the good rope. The other rope is also good.'] },
    { id: 'sella', name: 'Sella', role: 'Fisher', x: 1120, y: 2310, hue: 180, skin: 3,
      route: [[1120, 2310], [1040, 2345], [1180, 2270]],
      lines: ['The fish are gossiping below the pier. I pretend not to listen.', 'A calm sea is just a storm holding its breath politely.'] },
    { id: 'bram', name: 'Bram', role: 'Stone mason', x: 2360, y: 1045, hue: 28, skin: 0,
      route: [[2360, 1045], [2450, 1010], [2400, 1100]],
      lines: ['The Choir hummed a new note Tuesday. Wrote it down. Lost the paper.', 'Stone remembers everything. That is its whole job.'] },
    { id: 'ivy', name: 'Ivy', role: 'Herbalist', x: 930, y: 960, hue: 130, skin: 1,
      route: [[930, 960], [840, 900], [980, 860]],
      lines: ['Emberwood ribbons moved again. The trees are redecorating.', 'Brew of pine and patience. Mostly patience.'] },
    { id: 'captain', name: 'Old Fen', role: 'Retired captain', x: 860, y: 2210, hue: 200, skin: 2,
      route: [[860, 2210], [940, 2170], [820, 2120]],
      lines: ['Sailed round this island forty years. Still find new corners.', 'A boat is a promise you keep with your hands.'] },
    { id: 'pip', name: 'Pip', role: 'Bell ringer, age nine', x: 1030, y: 2020, hue: 330, skin: 0, small: true,
      route: [[1030, 2020], [950, 1980], [1080, 2100], [980, 2140]],
      lines: ['I can ring the harbour bell with my whole body. Watch. Later.', 'When I grow up I am going to be the ninth bell.'] },
    { id: 'wren', name: 'Wren', role: 'Cartographer’s rival', x: 2010, y: 1210, hue: 290, skin: 1,
      route: [[2010, 1210], [1900, 1170], [2060, 1280]],
      lines: ['Your chart has feelings. Mine has measurements. We are both doomed.', 'The lake reflection is not on my map either. Solidarity.'] },
    { id: 'sol', name: 'Sol', role: 'Beacon warden', x: 3270, y: 1525, hue: 36, skin: 3,
      route: [[3270, 1525], [3340, 1560], [3300, 1420]],
      lines: ['First light lands here before anywhere. I put the kettle on for it.', 'A beacon is a lighthouse that trusts you more.'] },
    { id: 'ana', name: 'Ana Mar', role: 'Sailmaker', x: 1085, y: 2135, hue: 155, skin: 2,
      route: [[1085, 2135], [1010, 2180], [1120, 2060]],
      lines: ['Paper Moon’s sail is patched with festival cloth. She will fly.', 'Every sail remembers the wind it was sewn for.'] }
  ];

  var SHARDS = [
    [760, 2320], [1180, 1900], [1450, 1520], [880, 1180], [640, 1560], [1760, 1080],
    [2140, 860], [2520, 1240], [2900, 980], [3180, 1240], [3060, 2280], [2620, 2320],
    [2140, 2140], [1560, 2240], [3380, 2320], [2085, 585], [520, 1380], [1240, 760]
  ];
  var SHELLS = [
    [700, 2240], [1260, 2300], [470, 1520], [1620, 2420], [2460, 2440], [3220, 1560],
    [3440, 2400], [3320, 2300], [1080, 1620], [2860, 560], [760, 620], [2050, 1680]
  ];
  var BEACONS = [
    { id: 'b-west', name: 'Gullwatch Beacon', x: 585, y: 2520 },
    { id: 'b-choir', name: 'Choir Hill Beacon', x: 2475, y: 930 },
    { id: 'b-east', name: 'Beacon of First Light', x: 3310, y: 1470 }
  ];
  var BUOYS = [[760, 2620], [1120, 2720], [1520, 2620], [1680, 2380], [1380, 2440], [1040, 2520]];

  var QUESTS = [
    { chapter: 'Chapter I', title: 'A Chart for the Keeper',
      text: 'Speak with Harbourmaster Mara at the quay in Port Saffron.' },
    { chapter: 'Chapter II', title: 'Five Lights of the Shore',
      text: 'Gather 5 tide shards scattered across Aurelia. They glow teal, on land and shore.' },
    { chapter: 'Chapter III', title: 'The Parcel Run',
      text: 'Take Nico’s parcel from the market and deliver it to June at Sunspill Farm before the timer ends.' },
    { chapter: 'Chapter IV', title: 'Beacon Weather',
      text: 'Light the three great beacons: Gullwatch, Choir Hill and First Light. Press E at each.' },
    { chapter: 'Chapter V', title: 'The Buoy Race',
      text: 'Board Paper Moon and sail through the six harbour buoys in order, against the clock.' },
    { chapter: 'Chapter VI', title: 'Festival of Returning Tides',
      text: 'Return to Mara at the quay and ring in the festival.' }
  ];

  var ACHIEVEMENTS = [
    { id: 'first-steps', name: 'First Steps', desc: 'Begin the crossing' },
    { id: 'first-sail', name: 'First Sail', desc: 'Take Paper Moon out on the water' },
    { id: 'cartographer', name: 'Cartographer', desc: 'Discover 6 landmarks' },
    { id: 'whole-chart', name: 'The Whole Chart', desc: 'Discover all 12 landmarks' },
    { id: 'shard-hunter', name: 'Shard Hunter', desc: 'Gather 10 tide shards' },
    { id: 'shell-collector', name: 'Shell Collector', desc: 'Find 8 shells' },
    { id: 'beacon-keeper', name: 'Beacon Keeper', desc: 'Light all three beacons' },
    { id: 'buoy-racer', name: 'Buoy Racer', desc: 'Finish the buoy race' },
    { id: 'night-owl', name: 'Night Owl', desc: 'Be abroad after 22:00' },
    { id: 'storm-rider', name: 'Storm Rider', desc: 'Sail in the rain' },
    { id: 'summit', name: 'Above the Chart', desc: 'Stand on Mount Aurelia' },
    { id: 'festival', name: 'Returning Tides', desc: 'Complete the festival chapter' }
  ];

  /* ---- build ---------------------------------------------------------- */
  function build() {
    var rng = R.make(SEED);
    var tiles = new Uint8Array(COLS * ROWS);
    var elev = new Float32Array(COLS * ROWS);
    var i, x, y;
    for (y = 0; y < ROWS; y++) for (x = 0; x < COLS; x++) {
      var wx = x * TILE + TILE / 2, wy = y * TILE + TILE / 2;
      var e = elevation(wx, wy);
      elev[y * COLS + x] = e;
      tiles[y * COLS + x] = classify(wx, wy, e);
    }

    /* Buildings: a harbour town of streets, plus farm and landmark houses. */
    var buildings = [];
    var roofHues = [14, 24, 200, 168, 36, 348];
    function house(hx, hy, w, h, kind) {
      buildings.push({
        x: hx, y: hy, w: w, h: h, kind: kind || 'house',
        roof: roofHues[Math.floor(rng() * roofHues.length)],
        wall: 0.82 + rng() * 0.18, seed: rng() * 1000
      });
    }
    var rows = [1960, 2055, 2150];
    for (var r = 0; r < rows.length; r++) {
      for (var hx = 700; hx <= 1260; hx += 92) {
        if (Math.abs(hx - 980) < 70) continue;               /* main street */
        if (rng() < 0.14) continue;                          /* gaps & gardens */
        house(hx + (rng() - 0.5) * 22, rows[r] + (rng() - 0.5) * 18, 62 + rng() * 26, 52 + rng() * 18);
      }
    }
    house(980, 1905, 120, 74, 'hall');
    house(2820, 1935, 104, 72, 'barn');
    house(2700, 2020, 66, 54); house(2945, 2055, 60, 50);
    house(1620, 1905, 64, 52); house(2950, 815, 70, 56);
    house(700, 2405, 58, 48); house(880, 920, 56, 46);
    house(3310, 1565, 58, 46); house(2350, 1080, 60, 48);

    /* Market stalls, crates and lamps dress the town and docks. */
    var stalls = [];
    for (i = 0; i < 7; i++) stalls.push({ x: 845 + i * 46, y: 2115 + (i % 2) * 26, hue: [350, 36, 170, 210, 95, 18, 285][i] });
    var lamps = [];
    [[760, 2200], [900, 2200], [1060, 2200], [1200, 2200], [980, 1980], [980, 2320],
     [820, 2055], [1140, 2055], [2820, 2050], [1620, 1860], [2980, 800], [3310, 1500],
     [620, 2440], [2400, 1010], [1040, 2400], [920, 2400]].forEach(function (p) { lamps.push({ x: p[0], y: p[1] }); });
    var crates = [];
    for (i = 0; i < 22; i++) {
      var cx = 760 + rng() * 480, cy = 2215 + rng() * 95;
      if (roadDist(cx, cy) > 40) crates.push({ x: cx, y: cy, s: 14 + rng() * 10, a: rng() * 0.5 - 0.25 });
    }

    /* Forest and scrub: density follows moisture, kept off roads and roofs. */
    var trees = [], rocks = [], bushes = [];
    for (i = 0; i < 15000 && trees.length < 1250; i++) {
      x = rng() * W; y = rng() * H;
      var te = elevation(x, y);
      if (te < 0.05 || te > 0.66) continue;
      if (roadDist(x, y) < 44 || fieldAt(x, y)) continue;
      if (R.dist(x, y, 980, 2120) < 330) continue;
      var m = moisture(x, y);
      var ember = R.dist(x, y, 880, 880) < 430;
      var density = ember ? 0.92 : (m - 0.34) * 1.5;
      if (rng() > density) continue;
      var kind = te < 0.09 ? 'palm' : (te > 0.44 || m > 0.66 ? 'pine' : (ember ? 'ember' : 'oak'));
      trees.push({ x: x, y: y, kind: kind, s: 0.75 + rng() * 0.75, seed: rng() * 1000, sway: rng() * 6.28 });
    }
    /* Street trees and garden oaks inside Port Saffron. */
    [[742, 2008], [1218, 2008], [742, 2196], [1218, 2196], [880, 1928], [1085, 1928],
     [700, 2105], [1265, 2105], [830, 2262], [1140, 2262], [2820, 2125], [1620, 1705]
    ].forEach(function (p, idx) {
      trees.push({ x: p[0], y: p[1], kind: idx % 3 === 2 ? 'palm' : 'oak', s: 0.85, seed: idx * 37, sway: idx * 1.3 });
    });
    for (i = 0; i < 2600 && rocks.length < 300; i++) {
      x = rng() * W; y = rng() * H;
      var re = elevation(x, y);
      if (re < -0.05 || re > 0.92 || roadDist(x, y) < 42) continue;
      if (R.dist(x, y, 980, 2120) < 430 || fieldAt(x, y)) continue;
      if (rng() > (re > 0.5 ? 0.8 : 0.16)) continue;
      rocks.push({ x: x, y: y, s: 0.5 + rng() * 1.15, seed: rng() * 1000 });
    }
    for (i = 0; i < 3200 && bushes.length < 520; i++) {
      x = rng() * W; y = rng() * H;
      var be = elevation(x, y);
      if (be < 0.05 || be > 0.58 || roadDist(x, y) < 34 || fieldAt(x, y)) continue;
      bushes.push({ x: x, y: y, s: 0.6 + rng() * 0.9, seed: rng() * 1000, berry: rng() < 0.3 });
    }

    /* Standing stones of the Choir, ruins pillars, shrine ribbons. */
    var stones = [];
    for (i = 0; i < 12; i++) {
      var a = (i / 12) * Math.PI * 2;
      stones.push({ x: 2400 + Math.cos(a) * 118, y: 980 + Math.sin(a) * 92, h: 44 + (i % 5) * 13, a: a });
    }

    var world = {
      W: W, H: H, TILE: TILE, COLS: COLS, ROWS: ROWS, T: T, seed: SEED,
      tiles: tiles, elev: elev, buildings: buildings, stalls: stalls,
      lamps: lamps, crates: crates, trees: trees, rocks: rocks, bushes: bushes,
      stones: stones, landmarks: LANDMARKS, people: PEOPLE, quests: QUESTS,
      achievements: ACHIEVEMENTS, beacons: BEACONS, buoys: BUOYS,
      shards: SHARDS.map(function (p, idx) { return { id: idx, x: p[0], y: p[1] }; }),
      shells: SHELLS.map(function (p, idx) { return { id: idx, x: p[0], y: p[1] }; }),
      roads: ROADS, fields: FIELDS, stream: STREAM,
      start: { x: 980, y: 2235 }, boatStart: { x: 1095, y: 2475 }
    };
    world.elevationAt = elevation;
    world.tileAt = function (wx, wy) {
      var tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
      if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return T.DEEP;
      return tiles[ty * COLS + tx];
    };
    world.isWater = function (wx, wy) {
      var t = world.tileAt(wx, wy);
      return t === T.DEEP || t === T.SHALLOW;
    };
    world.isDeep = function (wx, wy) { return world.tileAt(wx, wy) === T.DEEP; };
    /* Solid things a walker cannot cross. Water is handled by mode. */
    world.blocked = function (wx, wy) {
      for (var b = 0; b < buildings.length; b++) {
        var B = buildings[b];
        if (wx > B.x - B.w / 2 - 6 && wx < B.x + B.w / 2 + 6 && wy > B.y - B.h / 2 - 4 && wy < B.y + B.h / 2 + 8) return true;
      }
      return false;
    };
    return world;
  }

  TA.World = { build: build, W: W, H: H, TILE: TILE };
})();

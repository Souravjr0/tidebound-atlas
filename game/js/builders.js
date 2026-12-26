/* Tidebound Atlas — everything built on the island: village, lighthouse,
   windmill, forests, farm, docks, beacons, islanders and the sloop.
   Low-poly primitives with flat shading and warm, varied colour; instanced
   where the island repeats itself, hand-placed where it should be named. */
(function () {
  'use strict';
  var TA = window.TA = window.TA || {};
  var T = TA.Terrain, R = TA.Rng;
  var refs = { windows: [], lamps: [], shards: [], shells: [], buoys: [], flames: [] };

  function mat(colour, opts) {
    var m = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.9, metalness: 0, flatShading: true });
    if (opts) for (var k in opts) m[k] = opts[k];
    return m;
  }
  function box(w, h, d, colour, x, y, z, ry) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(colour));
    m.position.set(x, y, z); if (ry) m.rotation.y = ry;
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function cyl(rt, rb, h, colour, x, y, z, seg) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 10), mat(colour));
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function cone(r, h, colour, x, y, z, seg) {
    var m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg || 9), mat(colour));
    m.position.set(x, y, z); m.castShadow = true;
    return m;
  }
  function ball(r, colour, x, y, z) {
    var m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(colour));
    m.position.set(x, y, z); m.castShadow = true;
    return m;
  }
  function groundY(x, z) { return T.heightAt(x, z); }

  /* One village house: plaster walls, steep coloured roof, chimney,
     windows that glow after dark, a door facing the lane. */
  var ROOFS = [0xc8553d, 0x2a9d8f, 0xe07a3f, 0x4361ee, 0xb23a48, 0x588157, 0xd9a441];
  var WALLS = [0xf3e5cf, 0xf7ead7, 0xeed9b7, 0xf1e3d3, 0xe8dcc8];
  function buildHouse(x, z, ry, scale, rng) {
    var g = new THREE.Group();
    var w = 9 + rng() * 4, d = 8 + rng() * 3, h = 5.5 + rng() * 2;
    var wall = WALLS[Math.floor(rng() * WALLS.length)];
    var roof = ROOFS[Math.floor(rng() * ROOFS.length)];
    g.add(box(w, h, d, wall, 0, h / 2, 0));
    g.add(box(w + 0.5, 0.7, d + 0.5, 0xb08968, 0, 0.35, 0));       /* stone foot */
    if (rng() < 0.45) {                                            /* second storey */
      g.add(box(w * 0.82, 3.6, d * 0.82, wall, 0, h + 1.8, 0));
      h = h + 3.6;
    }
    if (rng() < 0.3) {                                             /* harbour dome */
      var dome = new THREE.Mesh(new THREE.SphereGeometry(Math.max(w, d) * 0.52, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(roof));
      dome.position.y = h; dome.castShadow = true; g.add(dome);
      g.add(ball(0.55, 0xe9c46a, 0, h + Math.max(w, d) * 0.52 + 0.4, 0));
    } else {
      var roofMesh = cone(Math.max(w, d) * 0.8, 5.2, roof, 0, h + 2.6, 0, 4);
      roofMesh.rotation.y = Math.PI / 4;
      roofMesh.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
      g.add(roofMesh);
    }
    var awning = box(w * 0.62, 0.18, 2.6, roof, 0, 3.9, d / 2 + 1.2);  /* striped shop awning */
    awning.rotation.x = 0.32; g.add(awning);
    [-w * 0.3, w * 0.3].forEach(function (wx) {                    /* flower boxes */
      g.add(box(1.9, 0.5, 0.6, 0x7c4f2e, wx, 2.15, d / 2 + 0.35));
      for (var f = 0; f < 4; f++) g.add(ball(0.3, [0xd64550, 0xf4a7c3, 0xf7d154][f % 3], wx - 0.7 + f * 0.47, 2.55, d / 2 + 0.4));
    });
    g.add(box(1.1, 3, 1.1, 0x9b6b4f, w * 0.28, h + 3.4, 0));
    g.add(box(1.7, 3.1, 0.24, 0x6b4429, 0, 1.55, d / 2 + 0.1));
    var winMat = new THREE.MeshStandardMaterial({
      color: 0x33475b, emissive: 0xffb45e, emissiveIntensity: 0, roughness: 0.4 });
    refs.windows.push(winMat);
    [[-w * 0.3, 3.2], [w * 0.3, 3.2]].forEach(function (p) {
      var win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.7, 0.18), winMat);
      win.position.set(p[0], p[1], d / 2 + 0.1); g.add(win);
      var win2 = win.clone(); win2.position.z = -d / 2 - 0.1; g.add(win2);
    });
    g.position.set(x, groundY(x, z) - 0.2, z);
    g.rotation.y = ry;
    g.scale.setScalar(scale || 1);
    return g;
  }

  function buildVillage(scene) {
    var rng = R.make(T.SEED + 41);
    var plots = [
      [-78, 218], [-58, 208], [-34, 210], [-12, 220], [4, 238], [-84, 244],
      [-70, 262], [2, 258], [-24, 196], [-96, 228], [18, 214], [-104, 256],
      [-64, 232], [-28, 232], [14, 246], [-88, 206], [-6, 200], [30, 228],
      [-118, 240], [36, 252], [-44, 182], [8, 182],
      [228, 128], [252, 162], [216, 166], [262, 230], [282, 258], [244, 244]
    ];
    plots.forEach(function (p, i) {
      scene.add(buildHouse(p[0], p[1], Math.atan2(-46 - p[0], 238 - p[1]) + (rng() - 0.5) * 0.5,
        i > 21 ? 1.08 : 1, rng));
    });
    /* Market stalls with striped canopies on the square. */
    [[-52, 232], [-38, 230], [-46, 246]].forEach(function (p, i) {
      var g = new THREE.Group();
      g.add(box(6, 1.1, 3, 0x8a5a36, 0, 1.4, 0));
      [-2.7, 2.7].forEach(function (dx) { g.add(cyl(0.14, 0.14, 4.4, 0x6b4429, dx, 2.2, 0)); });
      for (var s = 0; s < 6; s++) {
        var stripe = box(1.15, 0.16, 4.2, s % 2 ? 0xf3e5cf : [0xc8553d, 0x2a9d8f, 0xe9c46a][i],
          -2.9 + s * 1.16, 4.5, 0);
        stripe.rotation.z = 0.1; g.add(stripe);
      }
      for (var c = 0; c < 7; c++) g.add(ball(0.42, [0xe07a3f, 0xd64550, 0x7fb069][c % 3],
        -2.4 + c * 0.8, 2.2, (rng() - 0.5) * 1.6));
      g.position.set(p[0], groundY(p[0], p[1]), p[1]);
      g.rotation.y = rng() * 0.8 - 0.4;
      scene.add(g);
    });
    /* Lamps along the quay and lanes; they own the night screenshots. */
    [[-46, 266], [-70, 256], [-22, 256], [-46, 228], [-96, 258], [6, 244],
     [-140, 256], [238, 150], [262, 238], [-188, 62]].forEach(function (p) {
      var g = new THREE.Group();
      g.add(cyl(0.16, 0.22, 5.4, 0x2f3e46, 0, 2.7, 0));
      var lampMat = new THREE.MeshStandardMaterial({
        color: 0xffe6b0, emissive: 0xffb45e, emissiveIntensity: 0.15 });
      refs.lamps.push(lampMat);
      var globe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), lampMat);
      globe.position.y = 5.7; g.add(globe);
      g.add(cone(0.95, 0.8, 0x2f3e46, 0, 6.5, 0, 8));
      g.position.set(p[0], groundY(p[0], p[1]), p[1]);
      scene.add(g);
    });
    /* Clock tower: the town's hero landmark, visible across the harbour. */
    var tower = new THREE.Group();
    tower.add(box(9, 26, 9, 0xf1e3d3, 0, 13, 0));
    tower.add(box(10.4, 2, 10.4, 0xb08968, 0, 26.8, 0));
    var clockMat = new THREE.MeshStandardMaterial({ color: 0xf7ead7, emissive: 0xffd27a, emissiveIntensity: 0.25 });
    refs.lamps.push(clockMat);
    var face = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.4, 20), clockMat);
    face.rotation.x = Math.PI / 2; face.position.set(0, 22.5, 4.7); tower.add(face);
    tower.add(box(0.35, 2.6, 0.2, 0x2f3e46, 0, 23.2, 5));
    var hand = box(0.35, 1.9, 0.2, 0x2f3e46, 0.7, 22.2, 5); hand.rotation.z = -1.1; tower.add(hand);
    var spire = cone(6.4, 13, 0x2a9d8f, 0, 34.5, 0, 8); tower.add(spire);
    tower.add(ball(0.8, 0xe9c46a, 0, 41.6, 0));
    tower.position.set(-46, groundY(-46, 222) - 0.2, 222);
    scene.add(tower);
    /* Fountain square with hedges and benches. */
    var fy = groundY(-46, 240);
    scene.add(cyl(6.4, 7, 1.5, 0x9aa5ad, -46, fy + 0.7, 240, 16));
    var pool = cyl(5.6, 5.6, 0.4, 0x2fd4c4, -46, fy + 1.45, 240, 16); scene.add(pool);
    scene.add(cyl(0.7, 1, 4.6, 0x9aa5ad, -46, fy + 3.4, 240, 10));
    scene.add(ball(1.15, 0x57c8b4, -46, fy + 6.2, 240));
    for (var hb = 0; hb < 10; hb++) {
      var ha = hb / 10 * Math.PI * 2;
      scene.add(ball(1.7, hb % 2 ? 0x3f8a4c : 0x4c9455, -46 + Math.cos(ha) * 10.5, fy + 1.1, 240 + Math.sin(ha) * 10.5));
    }
    /* Festival bunting strung across the square and quay. */
    [[-70, 232, -22, 232], [-64, 252, -28, 252], [-70, 214, -22, 214], [-58, 266, -34, 266]].forEach(function (line) {
      var cols = [0xc8553d, 0xe9c46a, 0x2a9d8f, 0xf4a7c3, 0x4361ee];
      for (var b = 0; b <= 14; b++) {
        var t = b / 14, bx = line[0] + (line[2] - line[0]) * t, bz = line[1] + (line[3] - line[1]) * t;
        var by = groundY(bx, bz) + 10.5 - Math.sin(t * Math.PI) * 2.2;
        var flag = cone(0.85, 1.9, cols[b % 5], bx, by, bz, 4);
        flag.rotation.x = Math.PI; flag.scale.z = 0.25;
        scene.add(flag);
      }
    });
    /* Harbour crane and moored rowing boats. */
    var crane = new THREE.Group();
    crane.add(box(1.2, 17, 1.2, 0x6b4429, 0, 8.5, 0));
    var jib = box(0.8, 0.8, 15, 0x6b4429, 0, 16.4, 5.5); jib.rotation.x = -0.22; crane.add(jib);
    crane.add(box(2.4, 2.4, 2.4, 0xa9744f, 0, 9.5, 11.5));
    crane.position.set(-64, groundY(-64, 276), 276); crane.rotation.y = 0.5;
    scene.add(crane);
    [[-8, 300, 0.4], [-58, 306, -0.3], [16, 318, 1.1], [-96, 296, 0.9]].forEach(function (p) {
      var rb = new THREE.Group();
      rb.add(box(3.4, 1.4, 8, [0xc8553d, 0x2a9d8f, 0xe9c46a, 0x4361ee][Math.floor(rng() * 4)], 0, 0.8, 0));
      rb.add(box(2.8, 0.4, 7, 0xf1e3d3, 0, 1.6, 0));
      rb.position.set(p[0], 0.1, p[1]); rb.rotation.y = p[2];
      scene.add(rb);
    });
    /* Dock: planks on posts reaching into the harbour, crates and barrels. */
    var dock = new THREE.Group();
    for (var i = 0; i < 9; i++) {
      dock.add(box(7, 0.5, 4.4, i % 2 ? 0x9b6b4f : 0x8a5a36, 0, 1.6, i * 4.4));
      [-3, 3].forEach(function (dx) { dock.add(cyl(0.32, 0.32, 4.4, 0x6b4429, dx, -0.4, i * 4.4)); });
    }
    dock.position.set(-30, 0, 282);
    scene.add(dock);
    [[-52, 272], [-58, 268], [-16, 274], [-12, 268]].forEach(function (p, i) {
      scene.add(box(2.6, 2.6, 2.6, 0xa9744f, p[0], groundY(p[0], p[1]) + 1.3, p[1], i * 0.4));
      scene.add(cyl(1.05, 1.05, 2.6, 0x7c4f2e, p[0] + 3.4, groundY(p[0], p[1]) + 1.3, p[1] + 1, 10));
    });
  }

  function buildLighthouse(scene) {
    var p = T.landmark('lighthouse'), g = new THREE.Group();
    var y = groundY(p.x, p.z);
    for (var i = 0; i < 5; i++) {
      g.add(cyl(4.6 - i * 0.42, 5 - i * 0.42, 6.4, i % 2 ? 0xf3e5cf : 0xc0392b, 0, 3.2 + i * 6.4, 0, 14));
    }
    g.add(cyl(3.4, 3.4, 1.2, 0x2f3e46, 0, 32.6, 0, 14));
    var lampMat = new THREE.MeshStandardMaterial({
      color: 0xfff2c4, emissive: 0xffd27a, emissiveIntensity: 0.4 });
    refs.lamps.push(lampMat);
    var lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 1), lampMat);
    lamp.position.y = 35; g.add(lamp);
    g.add(cone(3.6, 4.4, 0x2f3e46, 0, 38.6, 0, 12));
    /* Rotating beam: two additive cones, visible after dark. */
    var beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe9a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide });
    var beam = new THREE.Group();
    [0, Math.PI].forEach(function (ry) {
      var c = new THREE.Mesh(new THREE.ConeGeometry(11, 150, 18, 1, true), beamMat);
      c.rotation.z = Math.PI / 2; c.position.x = 75;
      var holder = new THREE.Group(); holder.rotation.y = ry; holder.add(c); beam.add(holder);
    });
    beam.position.y = 35;
    g.add(beam);
    refs.beam = beam; refs.beamMat = beamMat;
    g.position.set(p.x, y - 0.4, p.z);
    scene.add(g);
  }

  function buildWindmill(scene) {
    var p = T.landmark('windmill'), g = new THREE.Group();
    g.add(cyl(4.2, 6.4, 24, 0xf1e3d3, 0, 12, 0, 12));
    g.add(cone(5.6, 6, 0x7f6fb2, 0, 27, 0, 12));
    g.add(box(2.2, 4, 0.3, 0x6b4429, 0, 2, 6.1));
    var blades = new THREE.Group();
    for (var i = 0; i < 4; i++) {
      var arm = new THREE.Group();
      arm.add(box(0.5, 17, 0.5, 0x8a5a36, 0, 8.5, 0));
      var sail = box(3.6, 12.5, 0.18, 0xf7ead7, 2, 10.5, 0);
      arm.add(sail);
      arm.add(ball(0.62, 0xe9c46a, 0, 16.8, 0.4));   /* the bell */
      arm.rotation.z = i * Math.PI / 2 + 0.4;
      blades.add(arm);
    }
    blades.position.set(0, 23.5, 5.6);
    g.add(blades);
    refs.blades = blades;
    g.position.set(p.x, groundY(p.x, p.z) - 0.3, p.z);
    g.rotation.y = 0.7;
    scene.add(g);
  }

  function buildLandmarks(scene) {
    var rng = R.make(T.SEED + 97);
    /* Choir Hill: nine standing stones in a ring. */
    var choir = T.landmark('choir');
    for (var i = 0; i < 9; i++) {
      var a = i / 9 * Math.PI * 2, x = choir.x + Math.cos(a) * 17, z = choir.z + Math.sin(a) * 17;
      var stone = box(3.2, 8 + rng() * 5, 2.2, 0x8d9299, x, groundY(x, z) + 3.6, z, a);
      stone.rotation.z = (rng() - 0.5) * 0.14;
      scene.add(stone);
    }
    /* Observatory: tower, dome, telescope slit. */
    var obs = T.landmark('observatory'), og = new THREE.Group();
    og.add(cyl(7, 8.4, 17, 0xe8dcc8, 0, 8.5, 0, 14));
    var dome = new THREE.Mesh(new THREE.SphereGeometry(7.6, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      mat(0x3d5a80));
    dome.position.y = 17; dome.castShadow = true; og.add(dome);
    og.add(box(2, 7, 0.4, 0x14202c, 0, 20.5, 7.2));
    og.position.set(obs.x, groundY(obs.x, obs.z) - 0.3, obs.z);
    scene.add(og);
    /* Farm: barn, silo, fences, pumpkin rows. */
    var farm = T.landmark('farm'), fg = new THREE.Group();
    fg.add(box(15, 8, 11, 0xb23a48, 0, 4, 0));
    var barnRoof = cone(10.6, 6, 0x6b4429, 0, 11, 0, 4);
    barnRoof.rotation.y = Math.PI / 4; barnRoof.scale.set(1, 1, 0.74); fg.add(barnRoof);
    fg.add(cyl(3.2, 3.2, 15, 0xc9ced6, 12, 7.5, -2, 12));
    fg.add(cone(3.6, 3.4, 0x8d9299, 12, 16.7, -2, 12));
    fg.position.set(farm.x - 6, groundY(farm.x, farm.z) - 0.3, farm.z - 14);
    fg.rotation.y = -0.35;
    scene.add(fg);
    for (var r2 = 0; r2 < 5; r2++) for (var c2 = 0; c2 < 8; c2++) {
      var px = farm.x - 34 + c2 * 5.4, pz = farm.z + 16 + r2 * 6;
      scene.add(ball(1.05, c2 % 3 ? 0xe07a3f : 0x7fb069, px, groundY(px, pz) + 0.8, pz));
    }
    /* Tide Gate pillars in the shallows, Lantern Cove posts, islet chair. */
    var gate = T.landmark('gate');
    [-13, 13].forEach(function (dx) {
      scene.add(cyl(2.4, 3.2, 17, 0x8d9299, gate.x + dx, 6.5, gate.z, 9));
      scene.add(ball(1.7, 0x57c8b4, gate.x + dx, 15.8, gate.z));
    });
    var islet = T.landmark('islet');
    var iy = groundY(islet.x, islet.z);
    scene.add(box(2.4, 0.4, 2.4, 0x8a5a36, islet.x, iy + 1.4, islet.z));
    scene.add(box(2.4, 3.2, 0.4, 0x8a5a36, islet.x, iy + 3, islet.z + 1.1));
    /* Summit cairn and flag: the island's high point reads from anywhere. */
    var summit = T.landmark('summit'), sy = groundY(summit.x, summit.z);
    scene.add(cone(4.5, 6, 0x8d9299, summit.x, sy + 2.6, summit.z, 8));
    scene.add(cyl(0.18, 0.18, 11, 0x6b4429, summit.x, sy + 9, summit.z));
    var flag = box(4.6, 2.2, 0.14, 0xc8553d, summit.x + 2.4, sy + 13.2, summit.z);
    scene.add(flag); refs.flag = flag;
  }

  /* Forests and rocks as instanced meshes: thousands of trees, 4 draws. */
  function buildNature(scene) {
    var dummy = new THREE.Object3D();
    var colour = new THREE.Color();
    function instanced(geo, material, points, place) {
      var mesh = new THREE.InstancedMesh(geo, material, points.length);
      points.forEach(function (p, i) { place(p, i); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
      mesh.castShadow = true; mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    }
    var pines = T.scatter(900, function (x, z, h) {
      return h > 3 && h < 34 && T.slopeAt(x, z) < 0.75 && !T.nearTown(x, z, 6)
        && T.gauss(x, z, 58, -96, 70) < 0.5;
    });
    instanced(new THREE.CylinderGeometry(0.42, 0.62, 4.4, 7), mat(0x6b4429), pines,
      function (p) { dummy.position.set(p.x, p.h + 2 * p.s, p.z); dummy.rotation.set(0, p.r, 0); dummy.scale.setScalar(p.s); });
    var pineCrowns = instanced(new THREE.ConeGeometry(3.4, 11, 8),
      new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), pines,
      function (p) { dummy.position.set(p.x, p.h + 9.4 * p.s, p.z); dummy.rotation.set(0, p.r, 0); dummy.scale.setScalar(p.s); });
    pines.forEach(function (p, i) {
      var ember = T.gauss(p.x, p.z, 214, -46, 130);
      colour.setHex(ember > 0.45 ? 0xe07a3f : (i % 5 ? 0x35784a : 0x4c9a58));
      if (ember > 0.45 && i % 3 === 0) colour.setHex(0xe9a13b);
      pineCrowns.setColorAt(i, colour);
    });
    var rounds = T.scatter(520, function (x, z, h) {
      return h > 2.4 && h < 22 && T.slopeAt(x, z) < 0.55 && !T.nearTown(x, z, 2);
    });
    instanced(new THREE.CylinderGeometry(0.5, 0.8, 5, 7), mat(0x7c4f2e), rounds,
      function (p) { dummy.position.set(p.x, p.h + 2.4 * p.s, p.z); dummy.rotation.set(0, p.r, 0); dummy.scale.setScalar(p.s); });
    var roundCrowns = instanced(new THREE.IcosahedronGeometry(4.3, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), rounds,
      function (p) {
        dummy.position.set(p.x, p.h + 8 * p.s, p.z); dummy.rotation.set(0, p.r, 0);
        dummy.scale.set(p.s, p.s * 0.88, p.s);
      });
    rounds.forEach(function (p, i) {
      var ember = T.gauss(p.x, p.z, 214, -46, 130);
      colour.setHex(ember > 0.4 ? [0xe07a3f, 0xd64550, 0xe9c46a][i % 3]
        : [0x4c9455, 0x5da85f, 0x3f8a4c, 0x86b04c][i % 4]);
      roundCrowns.setColorAt(i, colour);
    });
    var rocks = T.scatter(320, function (x, z, h) { return h > -1.5 && !T.nearTown(x, z, 0); });
    instanced(new THREE.DodecahedronGeometry(1.9, 0), mat(0x8d9299), rocks,
      function (p) {
        dummy.position.set(p.x, p.h + 0.5 * p.s, p.z);
        dummy.rotation.set(p.r, p.r * 2, 0); dummy.scale.set(p.s * 1.4, p.s, p.s * 1.2);
      });
    var palms = T.scatter(110, function (x, z, h) { return h > 0.8 && h < 4.5 && T.slopeAt(x, z) < 0.4; });
    palms.forEach(function (p) {
      var g = new THREE.Group();
      var trunk = cyl(0.34, 0.55, 9, 0x9b6b4f, 0, 4.5, 0, 7);
      trunk.rotation.z = 0.16; g.add(trunk);
      for (var i = 0; i < 6; i++) {
        var frond = cone(0.42, 7.2, 0x3f9e57, 0, 0, 0, 5);
        frond.scale.set(1, 1, 0.32);
        frond.position.set(Math.cos(i * 1.047) * 2.6 + 1.4, 9.6, Math.sin(i * 1.047) * 2.6);
        frond.rotation.set(Math.sin(i * 1.047) * 1.25, 0, -Math.cos(i * 1.047) * 1.25 + 0.35);
        g.add(frond);
      }
      g.position.set(p.x, p.h - 0.2, p.z);
      g.scale.setScalar(p.s);
      scene.add(g);
    });
    /* Flower meadows as coloured points of light near paths and town. */
    var flowers = T.scatter(1600, function (x, z, h) {
      return h > 2 && h < 18 && T.slopeAt(x, z) < 0.5;
    });
    var fgeo = new THREE.BufferGeometry();
    var fpos = new Float32Array(flowers.length * 3), fcol = new Float32Array(flowers.length * 3);
    var palette = [new THREE.Color(0xf4a7c3), new THREE.Color(0xf7d154),
      new THREE.Color(0xffffff), new THREE.Color(0xb388eb)];
    flowers.forEach(function (p, i) {
      fpos.set([p.x, p.h + 0.55, p.z], i * 3);
      var c = palette[i % 4]; fcol.set([c.r, c.g, c.b], i * 3);
    });
    fgeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
    fgeo.setAttribute('color', new THREE.BufferAttribute(fcol, 3));
    scene.add(new THREE.Points(fgeo, new THREE.PointsMaterial({
      size: 1.05, vertexColors: true, sizeAttenuation: true })));
    var tufts = T.scatter(2400, function (x, z, h) {
      return h > 1.8 && h < 26 && T.slopeAt(x, z) < 0.6 && T.pathDistance(x, z) > 4;
    });
    var tuftMesh = instanced(new THREE.ConeGeometry(0.85, 1.9, 5),
      new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), tufts,
      function (p) { dummy.position.set(p.x, p.h + 0.8 * p.s, p.z); dummy.rotation.set(0, p.r, 0); dummy.scale.setScalar(p.s); });
    tufts.forEach(function (p, i) {
      colour.setHex([0x4c9455, 0x63b04c, 0x86b04c, 0x3f8a4c][i % 4]);
      tuftMesh.setColorAt(i, colour);
    });
  }

  /* Collectibles, beacons and race buoys — the task made visible. */
  function buildObjectives(scene) {
    T.SHARDS.forEach(function (p, i) {
      var m = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0),
        new THREE.MeshStandardMaterial({ color: 0x57c8b4, emissive: 0x1f8a76,
          emissiveIntensity: 0.9, roughness: 0.25, flatShading: true }));
      var y = Math.max(groundY(p[0], p[1]), 0) + 3.2;
      m.position.set(p[0], y, p[1]);
      m.userData = { kind: 'shard', index: i, baseY: y };
      scene.add(m); refs.shards.push(m);
    });
    T.SHELLS.forEach(function (p, i) {
      var m = ball(0.95, 0xf4a7c3, p[0], Math.max(groundY(p[0], p[1]), 0) + 1.1, p[1]);
      m.scale.y = 0.55;
      m.userData = { kind: 'shell', index: i, baseY: m.position.y };
      scene.add(m); refs.shells.push(m);
    });
    T.BEACONS.forEach(function (b, i) {
      var y = groundY(b.x, b.z), g = new THREE.Group();
      g.add(cyl(1.7, 2.5, 7.5, 0x8d9299, 0, 3.7, 0, 9));
      g.add(cyl(2.6, 2.6, 0.9, 0x2f3e46, 0, 7.8, 0, 9));
      var flame = cone(1.65, 4.6, 0xf28c28, 0, 10.4, 0, 8);
      flame.material = new THREE.MeshStandardMaterial({ color: 0xf28c28,
        emissive: 0xd95d0e, emissiveIntensity: 1.4, transparent: true, opacity: 0.92 });
      flame.visible = false;
      g.add(flame);
      g.position.set(b.x + 9, y - 0.3, b.z + 6);
      scene.add(g);
      refs.flames.push(flame);
      b.worldX = b.x + 9; b.worldZ = b.z + 6; b.index = i;
    });
    T.BUOYS.forEach(function (p, i) {
      var g = new THREE.Group();
      g.add(cyl(1.5, 2.1, 3.4, i % 2 ? 0xf3e5cf : 0xc8553d, 0, 1.2, 0, 10));
      g.add(cone(1.5, 2.6, i % 2 ? 0xc8553d : 0xf3e5cf, 0, 4.2, 0, 10));
      g.add(ball(0.55, 0xe9c46a, 0, 5.9, 0));
      g.position.set(p[0], 0, p[1]);
      g.userData = { kind: 'buoy', index: i };
      scene.add(g); refs.buoys.push(g);
    });
  }

  /* A stylised islander: coat, head, hat, swinging arms and legs.
     The player wears saffron and carries the lantern. */
  function buildPerson(coat, hatColour, skin) {
    var g = new THREE.Group();
    var body = cyl(0.62, 0.85, 2.5, coat, 0, 2.35, 0, 10);
    g.add(body);
    g.add(ball(0.78, skin || 0xe8b58c, 0, 4.25, 0));
    var hat = cone(0.92, 1.25, hatColour, 0, 5.05, 0, 10);
    g.add(hat);
    g.add(cyl(1.05, 1.05, 0.16, hatColour, 0, 4.5, 0, 12));
    g.add(box(1.15, 1.7, 0.7, 0x8a5a36, 0, 2.7, -0.95));            /* cartographer's pack */
    var scroll = cyl(0.22, 0.22, 1.7, 0xf7ead7, 0.45, 3.9, -1, 8); /* rolled chart */
    scroll.rotation.z = 0.5; g.add(scroll);
    var feather = cone(0.22, 1.7, 0xc8553d, 0.72, 5.7, 0, 6);      /* hat feather */
    feather.rotation.z = -0.45; g.add(feather);
    var scarf = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.24, 8, 14), mat(0xf3e5cf));
    scarf.rotation.x = Math.PI / 2; scarf.position.y = 3.62; scarf.castShadow = true;
    g.add(scarf);
    function limb(x, y, colour, len) {
      var pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      var m = cyl(0.24, 0.2, len, colour, 0, -len / 2, 0, 7);
      pivot.add(m); g.add(pivot);
      return pivot;
    }
    var armL = limb(-0.95, 3.35, coat, 2.1), armR = limb(0.95, 3.35, coat, 2.1);
    var legL = limb(-0.42, 1.35, 0x3d4a57, 1.35), legR = limb(0.42, 1.35, 0x3d4a57, 1.35);
    g.userData.parts = { armL: armL, armR: armR, legL: legL, legR: legR, body: body };
    g.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  function animatePerson(person, speed, t, phase) {
    var p = person.userData.parts;
    var swing = Math.min(1, speed / 7) * 0.85;
    var s = Math.sin(t * (4 + speed * 0.9) + (phase || 0));
    p.armL.rotation.x = s * swing; p.armR.rotation.x = -s * swing;
    p.legL.rotation.x = -s * swing * 0.9; p.legR.rotation.x = s * swing * 0.9;
    person.position.y += Math.abs(Math.cos(t * (4 + speed * 0.9) + (phase || 0))) * 0.09 * Math.min(1, speed / 6);
  }
  function nameSprite(name) {
    var canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 64;
    var ctx = canvas.getContext('2d');
    ctx.font = '600 30px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 7;
    ctx.fillStyle = '#f7ead7';
    ctx.fillText(name, 128, 40);
    var tex = new THREE.CanvasTexture(canvas);
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sprite.scale.set(11, 2.75, 1);
    sprite.position.y = 7.6;
    return sprite;
  }

  /* The sloop Paper Moon: hull, mast, cream sail, lantern, wake anchor. */
  function buildBoat() {
    var g = new THREE.Group();
    /* Hull: tapered boxes rising to a bow at +z, cream stripe, deck. */
    var hull = box(5.2, 2.6, 10.5, 0x8a5a36, 0, 1.15, -0.8);
    g.add(hull);
    var bow = cone(2.75, 5.6, 0x8a5a36, 0, 1.25, 7.2, 4);
    bow.rotation.set(Math.PI / 2, Math.PI / 4, 0);
    bow.scale.set(1, 1, 0.62);
    g.add(bow);
    g.add(box(5.5, 0.65, 11, 0xc8553d, 0, 2.55, -0.5));
    g.add(box(4.7, 0.4, 10.2, 0xc99a63, 0, 2.9, -0.6));
    g.add(box(4.2, 1.5, 3.4, 0xf1e3d3, 0, 3.8, -3.6));
    var cabinRoof = cone(3.3, 1.7, 0x2a9d8f, 0, 5.35, -3.6, 4);
    cabinRoof.rotation.y = Math.PI / 4; cabinRoof.scale.set(1, 1, 0.8);
    g.add(cabinRoof);
    g.add(cyl(0.3, 0.42, 16.5, 0x6b4429, 0, 10.6, 1.4, 8));
    var boom = cyl(0.16, 0.16, 8.8, 0x6b4429, 0, 4.7, -2.4, 6);
    boom.rotation.x = Math.PI / 2; g.add(boom);
    var sailMat = new THREE.MeshStandardMaterial({ color: 0xf7ead7, side: THREE.DoubleSide, roughness: 0.85 });
    var sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0); sailShape.lineTo(0, 13.2);
    sailShape.quadraticCurveTo(3.4, 7.5, 8.2, 0.7); sailShape.closePath();
    var sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape), sailMat);
    sail.rotation.y = -Math.PI / 2;
    sail.position.set(0.12, 4.9, 1.35);
    sail.castShadow = true;
    g.add(sail);
    var stripeShape = new THREE.Shape();
    stripeShape.moveTo(0, 3.4); stripeShape.lineTo(0, 6.2);
    stripeShape.quadraticCurveTo(2.6, 4.6, 5.4, 3.7); stripeShape.closePath();
    var stripe = new THREE.Mesh(new THREE.ShapeGeometry(stripeShape),
      new THREE.MeshStandardMaterial({ color: 0xc8553d, side: THREE.DoubleSide, roughness: 0.85 }));
    stripe.rotation.y = -Math.PI / 2;
    stripe.position.set(0.2, 4.9, 1.35);
    g.add(stripe);
    var jibShape = new THREE.Shape();
    jibShape.moveTo(0, 0); jibShape.lineTo(0, 11.4); jibShape.lineTo(6.8, 0.5); jibShape.closePath();
    var jib = new THREE.Mesh(new THREE.ShapeGeometry(jibShape),
      new THREE.MeshStandardMaterial({ color: 0x9fd8cb, side: THREE.DoubleSide, roughness: 0.85 }));
    jib.rotation.y = Math.PI / 2;
    jib.position.set(-0.12, 4.8, 1.45);
    jib.castShadow = true;
    g.add(jib);
    var pennant = box(0.12, 1.05, 3.6, 0xc8553d, 0, 18.9, -0.2);
    g.add(pennant);
    refs.pennant = pennant; refs.sail = sail;
    var lampMat = new THREE.MeshStandardMaterial({ color: 0xffe6b0, emissive: 0xffb45e, emissiveIntensity: 0.3 });
    refs.lamps.push(lampMat);
    var lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), lampMat);
    lamp.position.set(0, 4.6, -6); g.add(lamp);
    g.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  /* Ambient sailboats on slow harbour loops. */
  function buildAmbientBoats(scene) {
    refs.ambientBoats = [];
    [[-190, 380, 0.6], [180, 430, 2.4], [420, 120, 4.1]].forEach(function (p) {
      var boat = buildBoat();
      boat.scale.setScalar(0.82);
      boat.position.set(p[0], 0, p[1]);
      boat.userData.orbit = { cx: p[0], cz: p[1], phase: p[2], radius: 55 + p[2] * 14 };
      scene.add(boat);
      refs.ambientBoats.push(boat);
    });
  }

  /* Named landmark labels floating over the world, so a screenshot
     reads as a charted open world, not anonymous scenery. */
  function buildLandmarkLabels(scene) {
    T.LANDMARKS.forEach(function (lm) {
      if (lm.id === 'port') return;
      var sprite = nameSprite(lm.name);
      sprite.scale.set(23, 5.75, 1);
      sprite.position.set(lm.x, Math.max(groundY(lm.x, lm.z), 0) + 26, lm.z);
      scene.add(sprite);
    });
  }

  function buildWorld(scene) {
    scene.add(T.buildTerrainMesh(THREE));
    buildVillage(scene);
    buildLighthouse(scene);
    buildWindmill(scene);
    buildLandmarks(scene);
    buildNature(scene);
    buildObjectives(scene);
    buildAmbientBoats(scene);
    buildLandmarkLabels(scene);
    return refs;
  }

  TA.Builders = {
    refs: refs, buildWorld: buildWorld, buildPerson: buildPerson,
    animatePerson: animatePerson, nameSprite: nameSprite, buildBoat: buildBoat,
    buildHouse: buildHouse, mat: mat, box: box, cyl: cyl, cone: cone, ball: ball
  };
})();

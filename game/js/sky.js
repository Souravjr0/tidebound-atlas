/* Tidebound Atlas — sky, sea and weather: gradient dome with sun glow,
   animated shader water, drifting clouds, stars, rain, birds, fireflies
   and festival fireworks. One update() grades the whole scene by hour. */
(function () {
  'use strict';
  var TA = window.TA = window.TA || {};
  var R = TA.Rng;

  var skyUniforms = {
    topColour: { value: new THREE.Color(0x3d7ab8) },
    horizonColour: { value: new THREE.Color(0xf6d9a8) },
    sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    sunColour: { value: new THREE.Color(0xffe3ae) }
  };
  function buildSkyDome() {
    var geo = new THREE.SphereGeometry(2400, 28, 16);
    var mat = new THREE.ShaderMaterial({
      uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position);' +
        ' gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader:
        'uniform vec3 topColour; uniform vec3 horizonColour;' +
        'uniform vec3 sunDirection; uniform vec3 sunColour; varying vec3 vDir;' +
        'void main(){ float h = clamp(vDir.y, -0.08, 1.0);' +
        ' vec3 col = mix(horizonColour, topColour, pow(max(h,0.0), 0.34));' +
        ' float sun = max(dot(normalize(vDir), normalize(sunDirection)), 0.0);' +
        ' col += sunColour * (pow(sun, 340.0) * 1.5 + pow(sun, 18.0) * 0.34);' +
        ' gl_FragColor = vec4(col, 1.0); }'
    });
    var dome = new THREE.Mesh(geo, mat);
    dome.name = 'sky-dome';
    return dome;
  }

  var waterUniforms = {
    time: { value: 0 },
    shallow: { value: new THREE.Color(0x2fd4c4) },
    deep: { value: new THREE.Color(0x0d6e96) },
    sunColour: { value: new THREE.Color(0xffe3ae) },
    sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    opacity: { value: 0.93 }
  };
  function buildWater() {
    var geo = new THREE.PlaneGeometry(3600, 3600, 90, 90);
    geo.rotateX(-Math.PI / 2);
    var mat = new THREE.ShaderMaterial({
      uniforms: waterUniforms, transparent: true, fog: false,
      vertexShader:
        'uniform float time; varying vec3 vWorld; varying float vWave;' +
        'void main(){ vec4 wp = modelMatrix * vec4(position,1.0);' +
        ' float w = sin(wp.x*0.055 + time*1.25) + sin(wp.z*0.07 - time*0.9)' +
        ' + sin((wp.x+wp.z)*0.028 + time*0.55);' +
        ' wp.y += w * 0.22; vWave = w;' +
        ' vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
      fragmentShader:
        'uniform vec3 shallow; uniform vec3 deep; uniform vec3 sunColour;' +
        'uniform vec3 sunDirection; uniform float time; uniform float opacity;' +
        'varying vec3 vWorld; varying float vWave;' +
        'void main(){ float sparkle = sin(vWorld.x*0.23 + time*1.4 + sin(vWorld.z*0.31)) * sin(vWorld.z*0.27 - time*1.1 + sin(vWorld.x*0.19));' +
        ' sparkle = smoothstep(0.88, 1.0, sparkle) * 0.5;' +
        ' float foam = smoothstep(2.35, 2.98, vWave) * 0.28;' +
        ' vec3 col = mix(deep, shallow, clamp(0.55 + vWave*0.18, 0.0, 1.0));' +
        ' col += sunColour * sparkle; col = mix(col, vec3(0.96,0.98,0.97), foam);' +
        ' gl_FragColor = vec4(col, opacity); }'
    });
    var water = new THREE.Mesh(geo, mat);
    water.position.y = 0;
    water.name = 'aurelia-sea';
    return water;
  }

  function buildStars() {
    var rng = R.make(777), n = 900;
    var pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      var a = rng() * Math.PI * 2, e = Math.asin(rng() * 0.96);
      var r = 2250;
      pos.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r + 40, Math.sin(a) * Math.cos(e) * r], i * 3);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var stars = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffffff, size: 3.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false }));
    stars.name = 'stars';
    return stars;
  }

  function buildClouds(scene) {
    var rng = R.make(4242), clouds = [];
    var mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.9, fog: false });
    for (var i = 0; i < 34; i++) {
      var g = new THREE.Group();
      var puffs = 5 + Math.floor(rng() * 5);
      for (var j = 0; j < puffs; j++) {
        var p = new THREE.Mesh(new THREE.IcosahedronGeometry(12 + rng() * 17, 1), mat);
        p.position.set(j * 13 - puffs * 6 + rng() * 6, rng() * 4, (rng() - 0.5) * 16);
        p.scale.y = 0.42;
        g.add(p);
      }
      g.position.set((rng() - 0.5) * 1900, 215 + rng() * 90, (rng() - 0.5) * 1700);
      g.userData.speed = 1.6 + rng() * 2.4;
      scene.add(g); clouds.push(g);
    }
    return { group: clouds, material: mat };
  }

  function buildRain() {
    var n = 1600, pos = new Float32Array(n * 3), rng = R.make(99);
    for (var i = 0; i < n; i++) pos.set([(rng() - 0.5) * 240, rng() * 130, (rng() - 0.5) * 240], i * 3);
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var rain = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xbcd6e8, size: 0.55, transparent: true, opacity: 0.75 }));
    rain.visible = false;
    rain.name = 'rain';
    return rain;
  }

  function buildBirds(scene) {
    var birds = [], mat = new THREE.MeshBasicMaterial({ color: 0x22303c, side: THREE.DoubleSide });
    for (var flock = 0; flock < 3; flock++) {
      for (var i = 0; i < 7; i++) {
        var shape = new THREE.Shape();
        shape.moveTo(-1.7, 0); shape.lineTo(0, 0.55); shape.lineTo(1.7, 0);
        shape.lineTo(0, -0.3); shape.closePath();
        var bird = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
        bird.userData = { flock: flock, index: i, phase: i * 0.7 + flock * 2.1 };
        scene.add(bird); birds.push(bird);
      }
    }
    return birds;
  }

  function buildFireflies() {
    var rng = R.make(31337), n = 260, pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      var x = (rng() - 0.5) * 760, z = (rng() - 0.5) * 680;
      pos.set([x, Math.max(TA.Terrain.heightAt(x, z), 0) + 2 + rng() * 6, z], i * 3);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var flies = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffe27a, size: 0.8, transparent: true, opacity: 0 }));
    flies.name = 'fireflies';
    return flies;
  }

  /* Festival fireworks: pooled particle bursts over the harbour. */
  function buildFireworks(scene) {
    var bursts = [];
    var colours = [0xf4a259, 0x57c8b4, 0xf4a7c3, 0xe9c46a, 0x7fb2e5];
    for (var b = 0; b < 7; b++) {
      var n = 220, pos = new Float32Array(n * 3), vel = [];
      var rng = R.make(500 + b);
      for (var i = 0; i < n; i++) {
        var a = rng() * Math.PI * 2, e = Math.acos(rng() * 2 - 1), sp = 17 + rng() * 15;
        vel.push([Math.cos(a) * Math.sin(e) * sp, Math.cos(e) * sp, Math.sin(a) * Math.sin(e) * sp]);
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      var points = new THREE.Points(geo, new THREE.PointsMaterial({
        color: colours[b % colours.length], size: 1.5, transparent: true, opacity: 0 }));
      points.visible = false;
      scene.add(points);
      bursts.push({ points: points, vel: vel, age: 99, delay: b * 0.85 });
    }
    return bursts;
  }
  function updateFireworks(bursts, dt, active, t) {
    bursts.forEach(function (burst, bi) {
      if (!active) { burst.points.visible = false; return; }
      burst.age += dt;
      if (burst.age > 3.4) {
        burst.age = -burst.delay;
        burst.points.position.set(-90 + bi * 26, 105 + (bi % 3) * 26, 300 + (bi % 2) * 40);
      }
      if (burst.age < 0) { burst.points.visible = false; return; }
      burst.points.visible = true;
      var pos = burst.points.geometry.attributes.position;
      var age = burst.age;
      for (var i = 0; i < burst.vel.length; i++) {
        var v = burst.vel[i];
        pos.setXYZ(i, v[0] * age, v[1] * age - 7.5 * age * age, v[2] * age);
      }
      pos.needsUpdate = true;
      burst.points.material.opacity = Math.max(0, 1 - age / 3.2);
    });
  }

  /* Hour-of-day grade: keyframed sky, sun, fog and lamp warmth. */
  var GRADE = [
    /* hour, top, horizon, sun, sunIntensity, hemiIntensity, fogNear, fogFar */
    [0.0,  0x0a1830, 0x1d3350, 0x9db8e8, 0.16, 0.34, 260, 1500],
    [5.2,  0x16294a, 0x4a4a6e, 0xc9a0c8, 0.22, 0.40, 240, 1450],
    [6.6,  0x2b74b8, 0xffc98a, 0xffd09a, 1.05, 0.6, 340, 1850],
    [9.0,  0x1f7fd0, 0xbfe6f2, 0xfff3d6, 1.55, 0.78, 460, 2300],
    [15.5, 0x1b78c8, 0xcfe9e4, 0xfff0c8, 1.5, 0.76, 460, 2300],
     [17.6, 0x2b7fc4, 0xffd9a0, 0xffe2ae, 1.35, 0.74, 400, 2050],
    [18.9, 0x3a5f9e, 0xf6a06a, 0xffb37a, 0.78, 0.56, 320, 1700],
    [20.0, 0x14264a, 0x5c4a72, 0xc9a0c8, 0.2, 0.38, 250, 1450],
    [24.0, 0x0a1830, 0x1d3350, 0x9db8e8, 0.16, 0.34, 260, 1500]
  ];
  var tmpA = new THREE.Color(), tmpB = new THREE.Color();
  function gradeAt(hours) {
    var i = 0;
    while (i < GRADE.length - 2 && GRADE[i + 1][0] <= hours) i++;
    var a = GRADE[i], b = GRADE[i + 1];
    var t = R.clamp((hours - a[0]) / (b[0] - a[0] || 1), 0, 1);
    function col(idx) {
      tmpA.setHex(a[idx]); tmpB.setHex(b[idx]);
      return tmpA.clone().lerp(tmpB, t);
    }
    return {
      top: col(1), horizon: col(2), sun: col(3),
      sunI: R.lerp(a[4], b[4], t), hemiI: R.lerp(a[5], b[5], t),
      fogNear: R.lerp(a[6], b[6], t), fogFar: R.lerp(a[7], b[7], t)
    };
  }

  function createSky(scene) {
    var dome = buildSkyDome(); scene.add(dome);
    var water = buildWater(); scene.add(water);
    var stars = buildStars(); scene.add(stars);
    var clouds = buildClouds(scene);
    var rain = buildRain(); scene.add(rain);
    var birds = buildBirds(scene);
    var fireflies = buildFireflies(); scene.add(fireflies);
    var fireworks = buildFireworks(scene);
    var sun = new THREE.DirectionalLight(0xffe3ae, 1.3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -260; sun.shadow.camera.right = 260;
    sun.shadow.camera.top = 260; sun.shadow.camera.bottom = -260;
    sun.shadow.camera.near = 10; sun.shadow.camera.far = 1600;
    sun.shadow.bias = -0.0006;
    scene.add(sun); scene.add(sun.target);
    var hemi = new THREE.HemisphereLight(0xbfe0f2, 0x5c7a4a, 0.65);
    scene.add(hemi);
    var moon = new THREE.Mesh(new THREE.IcosahedronGeometry(30, 2),
      new THREE.MeshBasicMaterial({ color: 0xf2ead2, fog: false }));
    scene.add(moon);
    scene.fog = new THREE.Fog(0xd8e8e2, 420, 2100);

    var WEATHER = {
      clear: { label: 'Clear skies', fog: 1, cloud: 0.85, rain: false, dim: 1 },
      cloud: { label: 'Drifting cloud', fog: 0.8, cloud: 1, rain: false, dim: 0.88 },
      rain:  { label: 'Harbour rain', fog: 0.52, cloud: 1, rain: true, dim: 0.66 },
      fog:   { label: 'Sea fog', fog: 0.3, cloud: 0.7, rain: false, dim: 0.8 }
    };

    function update(state, dt, focus) {
      var hours = state.hours;
      var grade = gradeAt(hours);
      var weather = WEATHER[state.weather] || WEATHER.clear;
      /* Sun path: east at dawn, west at dusk, below at night. */
      var sunAngle = (hours - 6.2) / 12.6 * Math.PI;
      var sunDir = new THREE.Vector3(Math.cos(sunAngle), Math.sin(sunAngle), 0.38).normalize();
      var daylight = R.clamp(Math.sin(sunAngle) * 1.6 + 0.12, 0, 1);
      skyUniforms.topColour.value.copy(grade.top);
      skyUniforms.horizonColour.value.copy(grade.horizon);
      skyUniforms.sunDirection.value.copy(sunDir);
      skyUniforms.sunColour.value.copy(grade.sun);
      waterUniforms.time.value = state.t;
      waterUniforms.sunDirection.value.copy(sunDir);
      waterUniforms.sunColour.value.copy(grade.sun);
      waterUniforms.shallow.value.setHex(0x2fd4c4).lerp(new THREE.Color(0x14384a), 1 - daylight);
      waterUniforms.deep.value.setHex(0x0d6e96).lerp(new THREE.Color(0x081c2c), 1 - daylight);
      sun.position.copy(focus).addScaledVector(sunDir, 720);
      sun.target.position.copy(focus);
      sun.intensity = grade.sunI * weather.dim * 2.35;
      sun.color.copy(grade.sun);
      hemi.intensity = grade.hemiI * weather.dim * 1.7;
      hemi.color.copy(grade.horizon).lerp(new THREE.Color(0xffffff), 0.35);
      scene.fog.color.copy(grade.horizon);
      scene.fog.near = grade.fogNear * weather.fog;
      scene.fog.far = grade.fogFar * weather.fog;
      dome.position.copy(focus);
      stars.position.copy(focus);
      stars.material.opacity = R.clamp(0.85 - daylight * 1.9, 0, 0.95)
        * (state.weather === 'clear' ? 1 : 0.25);
      moon.position.copy(focus).add(new THREE.Vector3(-sunDir.x * 1900, Math.max(0.24, -sunDir.y) * 1500, -700));
      moon.visible = daylight < 0.3;
      clouds.group.forEach(function (cloud) {
        cloud.position.x += cloud.userData.speed * dt * (state.weather === 'rain' ? 2.2 : 1);
        if (cloud.position.x > 1050) cloud.position.x = -1050;
        cloud.visible = weather.cloud > 0.5 || cloud.position.y > 260;
      });
      clouds.material.opacity = 0.55 + weather.cloud * 0.4;
      clouds.material.color.setHex(0xffffff).lerp(new THREE.Color(0x5c6a7a),
        (1 - daylight) * 0.75 + (state.weather === 'rain' ? 0.45 : 0));
      rain.visible = weather.rain;
      if (rain.visible) {
        rain.position.set(focus.x, focus.y + 30, focus.z);
        var pos = rain.geometry.attributes.position;
        for (var i = 0; i < pos.count; i++) {
          var y = pos.getY(i) - dt * 95;
          if (y < -28) y = 105;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }
      birds.forEach(function (bird) {
        var u = bird.userData;
        var cx = [-60, 160, -210][u.flock], cz = [300, -60, 90][u.flock];
        var a = state.t * 0.045 + u.phase;
        bird.position.set(cx + Math.cos(a) * (95 + u.index * 7),
          78 + u.flock * 16 + Math.sin(state.t * 1.4 + u.phase) * 3,
          cz + Math.sin(a) * (95 + u.index * 7));
        bird.rotation.set(-Math.PI / 2.4, 0, -a + Math.sin(state.t * 9 + u.phase) * 0.35);
        bird.visible = daylight > 0.25 && state.weather !== 'rain';
      });
      fireflies.material.opacity = R.clamp(0.75 - daylight, 0, 0.85)
        * (0.65 + Math.sin(state.t * 2.3) * 0.35);
      updateFireworks(fireworks, dt, !!state.festival, state.t);
      return { daylight: daylight, weatherLabel: weather.label };
    }
    return { update: update, sun: sun, hemi: hemi, water: water, WEATHER: WEATHER };
  }

  TA.Sky = { createSky: createSky, gradeAt: gradeAt };
})();

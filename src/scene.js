import * as THREE from 'three';
import * as P from './parts.js';

const { box, cyl, mesh, std, MAT, canvasTex } = P;

function noiseTex(w, h, base, dots, n, size) {
  const t = canvasTex(w, h, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      c.fillStyle = dots[(Math.random() * dots.length) | 0];
      c.fillRect(Math.random() * w, Math.random() * h, size * (0.5 + Math.random()), size * (0.5 + Math.random()));
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function tube(points, r, mat, seg = 64) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  return mesh(new THREE.TubeGeometry(curve, seg, r, 8), mat);
}

// Kabel jumper sejajar: offset diagonal kecil memisahkan tiap kabel di jalur arah x maupun z.
function bundle(points, colors, r = 0.07) {
  const g = new THREE.Group();
  colors.forEach((c, k) => {
    const d = (k - (colors.length - 1) / 2) * 0.17;
    g.add(tube(points.map(([x, y, z]) => [x + d, y, z + d]), r, MAT.wire[c], 96));
  });
  return g;
}

function sign(text, w = 6, h = 2) {
  const g = new THREE.Group();
  const face = std(0xffffff, {
    map: canvasTex(w * 100, h * 100, (c, W, H) => {
      c.fillStyle = '#fbfbf8';
      c.fillRect(0, 0, W, H);
      c.strokeStyle = '#8a8a84';
      c.lineWidth = 6;
      c.strokeRect(3, 3, W - 6, H - 6);
      c.fillStyle = '#1e1e1e';
      c.font = `600 ${Math.min(H * 0.42, (W * 1.6) / text.length)}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, W / 2, H / 2 + 2);
    }),
  });
  const edge = std(0xe6e6e0);
  g.add(mesh(new THREE.BoxGeometry(w, h, 0.2), [edge, edge, edge, edge, face, edge], 0, 0, 0));
  return g;
}

function leafGeometry() {
  const g = new THREE.PlaneGeometry(1, 1, 1, 12);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5;
    const half = 0.09 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95)), 0.7);
    const x = p.getX(i) * 2 * half;
    p.setXYZ(i, x, t * 0.85 - 0.3 * t * t, t * 0.45 + 0.35 * t * t - Math.abs(x) * 0.6);
  }
  g.computeVertexNormals();
  return g;
}

export function buildScene(scene) {
  const parts = {};
  const tag = (id, ...objs) => {
    for (const o of objs) o.userData.part = id;
    (parts[id] ??= []).push(...objs);
  };
  const add = (...o) => scene.add(...o);

  // ---------- Meja & alas maket ----------
  const woodMap = canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = '#a07b54';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      c.fillStyle = Math.random() < 0.5 ? 'rgba(90,60,35,0.18)' : 'rgba(200,165,120,0.16)';
      c.fillRect(0, Math.random() * h, w, 1 + Math.random() * 3);
    }
  });
  woodMap.wrapS = woodMap.wrapT = THREE.RepeatWrapping;
  woodMap.repeat.set(3, 6);
  const wood = std(0xffffff, { map: woodMap, roughness: 0.7 });
  const table = mesh(new THREE.PlaneGeometry(400, 400), wood, 0, -2.5, 0);
  table.rotation.x = -Math.PI / 2;
  table.castShadow = false;
  add(table);

  const grassMap = noiseTex(512, 512, '#4f8a35', ['#5d9a3e', '#437a2d', '#6aa648', '#3b6d27'], 22000, 3);
  grassMap.repeat.set(5, 4);
  const grass = std(0xffffff, { map: grassMap, roughness: 1 });
  const plywood = std(0xc49a68, { roughness: 0.75 });
  add(mesh(new THREE.BoxGeometry(64, 2.5, 46), [plywood, plywood, grass, plywood, plywood, plywood], 0, -1.25, 0));

  // ---------- Bedengan tanah & tanaman ----------
  const soilMap = noiseTex(512, 512, '#c9b59a', ['#a38c70', '#ddcbb2', '#8f7a60', '#b8a285'], 26000, 3);
  soilMap.repeat.set(4, 3);
  const soilMat = std(0x8a6a4a, { map: soilMap, roughness: 1 });
  add(mesh(new THREE.BoxGeometry(38, 1.5, 31), soilMat, -9, 0.75, 3.5));
  const rows = [-21, -9, 3];
  const plantZ = Array.from({ length: 7 }, (_, i) => -8 + i * 4.1);
  for (const x of rows) add(mesh(new THREE.CylinderGeometry(2.6, 2.6, 29, 28).rotateX(Math.PI / 2).scale(1, 0.35, 1), soilMat, x, 1.5, 3.5));

  const leafGeo = leafGeometry();
  const leafMat = std(0x56a330, { side: THREE.DoubleSide, roughness: 0.55 });
  const nPlants = rows.length * plantZ.length;
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, nPlants * 7);
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.22, 1, 8).translate(0, 0.5, 0), std(0x6aa840), nPlants);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
  const col = new THREE.Color();
  let li = 0, si = 0;
  for (const x of rows) for (const z of plantZ) {
    const h = 1.8 + Math.random() * 1.2;
    stems.setMatrixAt(si++, m4.compose(v.set(x, 2.3, z), q.identity(), s.set(1, h, 1)));
    const spin = Math.random() * Math.PI * 2;
    for (let k = 0; k < 7; k++) {
      const len = 3.2 + Math.random() * 3 - k * 0.15;
      e.set(-0.15 + Math.random() * 0.3, spin + k * 2.4, 0);
      leaves.setMatrixAt(li, m4.compose(v.set(x, 2.3 + h * (0.25 + 0.11 * k), z), q.setFromEuler(e), s.set(len * 1.2, len, len)));
      leaves.setColorAt(li++, col.setHSL(0.27 + Math.random() * 0.04, 0.55, 0.36 + Math.random() * 0.1));
    }
  }
  leaves.castShadow = stems.castShadow = true;
  add(leaves, stems);

  // ---------- Pagar putih ----------
  const pk = new THREE.Shape();
  pk.moveTo(-0.45, 0);
  pk.lineTo(0.45, 0);
  pk.lineTo(0.45, 5);
  pk.lineTo(0, 5.7);
  pk.lineTo(-0.45, 5);
  pk.closePath();
  const pickGeo = new THREE.ExtrudeGeometry(pk, { depth: 0.25, bevelEnabled: false });
  const fenceMat = std(0xf6f6f2, { roughness: 0.55 });
  const lines = [
    [[-31, 21.8], [31, 21.8]],
    [[-31.2, -22], [-31.2, 21.8]],
    [[-31, -22.4], [3, -22.4]],
  ];
  const posts = [];
  for (const [[x0, z0], [x1, z1]] of lines) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.floor(len / 1.6);
    const ang = Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i <= n; i++) posts.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, -ang]);
    for (const y of [1.4, 3.8]) {
      const rail = box(len, 0.5, 0.2, fenceMat, (x0 + x1) / 2, y, (z0 + z1) / 2);
      rail.rotation.y = -ang;
      rail.translateZ(-0.2);
      add(rail);
    }
  }
  const pickets = new THREE.InstancedMesh(pickGeo, fenceMat, posts.length);
  posts.forEach(([x, z, a], i) => pickets.setMatrixAt(i, m4.compose(v.set(x, 0, z), q.setFromEuler(e.set(0, a, 0)), s.set(1, 1, 1))));
  pickets.castShadow = true;
  add(pickets);

  // ---------- Rumah ----------
  const house = new THREE.Group();
  house.position.set(-23.5, 0, -17);
  const wall = std(0xe4e2dc, { roughness: 0.8 });
  house.add(box(11, 6.5, 7, wall, 0, 3.25, 0));
  const gable = new THREE.Shape();
  gable.moveTo(-3.5, 0);
  gable.lineTo(3.5, 0);
  gable.lineTo(0, 2.6);
  gable.closePath();
  for (const x of [-5.5, 5.35]) {
    const gm = mesh(new THREE.ExtrudeGeometry(gable, { depth: 0.15, bevelEnabled: false }), wall, x, 6.5, 0);
    gm.rotation.y = Math.PI / 2;
    house.add(gm);
  }
  const roofMap = canvasTex(256, 256, (c) => {
    c.fillStyle = '#b9bdc2';
    c.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 16) {
      c.fillStyle = '#d7dadd';
      c.fillRect(x, 0, 6, 256);
      c.fillStyle = '#9ea3a8';
      c.fillRect(x + 11, 0, 3, 256);
    }
  });
  roofMap.wrapS = roofMap.wrapT = THREE.RepeatWrapping;
  roofMap.repeat.set(4, 1);
  const roof = std(0xffffff, { map: roofMap, metalness: 0.5, roughness: 0.45 });
  for (const sgn of [-1, 1]) {
    const r = box(12.4, 0.25, 4.9, roof, 0, 7.85, sgn * 1.95);
    r.rotation.x = sgn * 0.64;
    house.add(r);
  }
  house.add(box(2, 4, 0.15, std(0x3a3230), -2, 2.15, 3.55));
  house.add(box(2.6, 2.2, 0.15, MAT.white, 2.2, 3.9, 3.55), box(2.1, 1.7, 0.18, std(0x2c3a4a, { roughness: 0.2 }), 2.2, 3.9, 3.56));
  house.add(box(0.12, 1.7, 0.22, MAT.white, 2.2, 3.9, 3.58), box(2.1, 0.12, 0.22, MAT.white, 2.2, 3.9, 3.58));
  house.add(box(3, 0.4, 1.2, std(0x8f6a45), -2, 0.2, 4.1));
  add(house);

  // ---------- Pohon ----------
  const foliage = std(0x3f8a32, { flatShading: true, roughness: 0.8 });
  const trunk = std(0x6b4a2b);
  for (const [x, z, hgt] of [[-29, -20.8, 13], [-23.5, -21.5, 15], [-17.5, -21, 12], [-12.5, -21.4, 10]]) {
    add(cyl(0.45, hgt * 0.5, trunk, x, hgt * 0.25, z, 8));
    for (let i = 0; i < 6; i++) {
      const r = 2.2 + Math.random() * 1.2;
      add(mesh(new THREE.IcosahedronGeometry(r, 0), foliage, x + (Math.random() - 0.5) * 3, hgt * 0.55 + Math.random() * hgt * 0.45, z + (Math.random() - 0.5) * 2.2));
    }
  }

  // ---------- Menara tangki & pompa ----------
  const TX = -6, TZ = -18, TOP = 15.8;
  for (const dx of [-5.5, 5.5]) for (const dz of [-5.5, 5.5]) add(box(1, 15.4, 1, plywood, TX + dx, 7.7, TZ + dz));
  for (const dz of [-5.5, 5.5]) add(box(11, 0.6, 0.6, plywood, TX, 5, TZ + dz));
  add(box(13, 0.8, 13, plywood, TX, TOP - 0.4, TZ));
  const tank = P.canTank();
  tank.position.set(TX, TOP, TZ);
  add(tank);
  tag('tank', tank);
  const pumpObj = P.pump();
  pumpObj.position.set(TX - 1.5, TOP + 0.1, TZ);
  add(pumpObj);
  tag('pump', pumpObj);

  // ---------- Selang: utama biru (seperti foto), tetes hitam per baris ----------
  const hoseBlue = std(0x3d9be0, { roughness: 0.35 });
  const hoseBlack = std(0x1b1b1b, { roughness: 0.5 });
  const HY = 2.36;
  const hoses = new THREE.Group();
  hoses.add(tube([
    [TX + 0.9, TOP + 2.45, TZ], [TX + 1.7, TOP + 2.6, TZ], [TX + 2.4, TOP + 8.8, TZ], [TX + 3.8, TOP + 9.4, TZ],
    [TX + 5.5, TOP + 8.4, TZ], [TX + 6.4, TOP + 7.6, TZ], [TX + 6.6, TOP + 4, TZ + 3], [TX + 6.3, TOP + 0.7, TZ + 5.6],
    [TX + 6.3, 3, TZ + 5.9], [TX + 6.3, HY, TZ + 6.6], [TX + 6.3, HY, -11],
  ], 0.35, hoseBlue, 160));
  const dripX = rows.map((x) => x + 1.8);
  hoses.add(tube([[dripX[0] - 0.6, HY, -11], [dripX[2] + 0.6, HY, -11]], 0.35, hoseBlue, 8));
  const tMat = std(0x7cc0ef, { roughness: 0.35 });
  for (const x of [...dripX, TX + 6.3]) {
    hoses.add(cyl(0.5, 1.3, tMat, x, HY, -11, 14));
    hoses.children.at(-1).rotation.z = Math.PI / 2;
  }
  for (const x of dripX) {
    hoses.add(tube([[x, HY, -11], [x, HY, 18]], 0.22, hoseBlack, 8));
    hoses.add(cyl(0.3, 0.6, hoseBlack, x, HY, 18.2, 10));
    hoses.children.at(-1).rotation.x = Math.PI / 2;
  }
  add(hoses);
  tag('hose', hoses);

  // Tetesan air dari emitter ke pangkal tanaman.
  const emitters = [];
  for (const [i, x] of dripX.entries()) for (const z of plantZ) emitters.push([new THREE.Vector3(x - 0.15, HY, z), new THREE.Vector3(rows[i] + 0.5, 2.35, z)]);
  const dropMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshStandardMaterial({ color: 0x8fd0ff, roughness: 0.05, transparent: true, opacity: 0.85 }), emitters.length * 3);
  dropMesh.visible = false;
  add(dropMesh);
  const drops = (t, on) => {
    dropMesh.visible = on;
    if (!on) return;
    emitters.forEach(([a, b], i) => {
      for (let k = 0; k < 3; k++) {
        const u = (t * 1.6 + k / 3 + i * 0.37) % 1;
        v.lerpVectors(a, b, u);
        v.y += Math.sin(Math.PI * u) * 0.7;
        dropMesh.setMatrixAt(i * 3 + k, m4.makeTranslation(v.x, v.y, v.z));
      }
    });
    dropMesh.instanceMatrix.needsUpdate = true;
  };

  // ---------- Sensor di kebun ----------
  const soil = P.soilSensor();
  soil.position.set(-15, -4, 16);
  add(soil);
  tag('soil', soil);
  const soilSign = sign('Moisture Sensor', 6, 2);
  soilSign.position.set(-15, 0, 19.6);
  add(soilSign, box(0.5, 1.4, 0.3, plywood, -16.8, 0.6, 19.5), box(0.5, 1.4, 0.3, plywood, -13.2, 0.6, 19.5));
  soilSign.position.y = 2.1;

  add(box(0.7, 11, 0.7, plywood, 2, 5.5, -16));
  const dht = P.dht11();
  dht.position.set(2, 8.9, -15.55);
  add(dht);
  tag('dht11', dht);
  const tSign = sign('Temperature Sensor', 6.4, 2);
  tSign.position.set(2, 6, -15.55);
  add(tSign);

  add(cyl(0.35, 13, MAT.metal, 13, 6.5, -17, 12));
  const rainB = P.rainBoard();
  rainB.position.set(13, 13.1, -17);
  rainB.rotation.x = 0.45;
  add(rainB, box(3, 0.3, 3, MAT.metal, 13, 12.9, -17));
  const film = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 3.8), new THREE.MeshPhysicalMaterial({ color: 0xbfe6ff, roughness: 0, transparent: true, opacity: 0.35 }));
  film.rotation.x = -Math.PI / 2;
  film.position.y = 0.2;
  film.visible = false;
  rainB.add(film);
  const lm = P.lm393();
  lm.position.set(13, 9.6, -16.55);
  lm.rotation.x = Math.PI / 2;
  add(lm);
  tag('rain', rainB, lm);
  const wSign = sign('Weather Station', 6, 2);
  wSign.position.set(13, 6, -16.55);
  add(wSign);
  add(bundle([[11.6, 13.3, -16.4], [11.8, 12, -16.2], [12.6, 10.4, -16.3]], ['red', 'black'], 0.05));

  // ---------- Panel surya ----------
  add(cyl(0.4, 16, MAT.metal, 25, 8, -16, 12));
  const solar = P.solarPanel();
  solar.position.set(25, 16.4, -16);
  solar.rotation.x = 0.6;
  add(solar);
  tag('solar', solar);

  // ---------- AI Control Unit ----------
  const cu = P.controlUnit();
  cu.position.set(23, 0, 0.5);
  cu.rotation.y = -0.45;
  add(cu);
  tag('casing', cu);
  const lcd = P.lcd1602();
  lcd.position.set(0, 6.5, 4.3);
  cu.add(lcd);
  tag('lcd', lcd);
  const led = P.led5mm();
  led.rotation.x = Math.PI / 2;
  led.position.set(-2, 2.9, 4.5);
  cu.add(led);
  const knob = P.potKnob();
  knob.rotation.x = Math.PI / 2;
  knob.position.set(2.4, 2.9, 4.5);
  cu.add(knob);
  tag('pot', knob);

  // ---------- Kotak MCU bening & isinya ----------
  const mb = new THREE.Group();
  mb.position.set(22.5, 0, 15);
  mb.rotation.y = -0.2;
  add(mb);
  const shell = P.clearBox(18, 6, 12);
  mb.add(shell);
  tag('mcubox', shell);
  const bb = P.breadboard();
  bb.position.set(-3.6, 0.1, -2.4);
  const esp = P.esp32();
  esp.position.set(-4.6, 0.95, -2.4);
  const lvl = P.bss138();
  lvl.position.set(-1.2, 1.2, -2.4);
  const res = P.resistor220();
  res.position.set(-1.2, 1.05, -4.55);
  const elco = P.elco470();
  elco.position.set(-0.3, 0.95, -0.4);
  const rel = P.relay();
  rel.position.set(4.8, 0.1, -3.2);
  const dio = P.diode1n4007();
  dio.position.set(7.4, 0.35, -0.6);
  const chg = P.j5019();
  chg.position.set(4.6, 0.1, 1.4);
  const bat = P.battery18650();
  bat.position.set(-3.4, 0.1, 3.6);
  mb.add(bb, esp, lvl, res, elco, rel, dio, chg, bat);
  tag('esp32', esp);
  tag('bss138', lvl);
  tag('led', led, res);
  tag('elco', elco);
  tag('relay', rel);
  tag('diode', dio);
  tag('j5019', chg);
  tag('battery', bat);

  const jump = (a, b, c, h = 1.2) => mb.add(bundle([a, [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + h, (a[2] + b[2]) / 2], b], c, 0.05));
  jump([-3.2, 0.95, -0.25], [2.4, 0.5, -3.2], ['yellow', 'red', 'black'], 0.8);
  jump([-2.6, 0.95, -4.6], [-1.0, 0.95, -4.4], ['green', 'blue'], 0.5);
  jump([0.3, 3.0, 3.6], [3.4, 0.4, 1.4], ['red', 'black'], 0.6);
  jump([5.8, 0.4, 1.4], [-0.5, 1.0, -0.4], ['red', 'black']);
  // Dioda paralel terbalik pada pompa: katoda (sisi gelang) ke NO relay = pompa +, anoda ke GND = pompa -.
  jump([6.8, 1.3, -2.7], [8.5, 0.35, -0.6], ['red'], 0.5);
  jump([0.3, 0.95, 0.15], [6.3, 0.35, -0.6], ['black'], 0.6);
  for (const x of [6.3, 8.5]) mb.add(mesh(new THREE.SphereGeometry(0.09, 10, 8), MAT.metal, x, 0.35, -0.6));

  // ---------- Kabel luar kotak MCU ----------
  scene.updateMatrixWorld(true);
  const B = (x, y, z) => mb.localToWorld(new THREE.Vector3(x, y, z)).toArray();
  const CU = (x, y, z) => cu.localToWorld(new THREE.Vector3(x, y, z)).toArray();
  const wires = new THREE.Group();
  wires.add(bundle([B(-0.6, 0.95, -4.7), B(-0.6, 2.5, -5.7), B(-0.6, 0.3, -6.8), CU(-3, 0.3, 6), CU(-3, 1.5, 4.4)], ['red', 'black', 'blue', 'green']));
  wires.add(bundle([B(-6, 0.95, -0.2), B(-8.6, 2.5, 0.6), B(-9.6, 0.3, 1.2), [12, 0.3, 20.3], [-13.6, 0.3, 20.3], [-14.6, 1.7, 18.4], [-15, 6.4, 17.2], [-15, 5.95, 16.25]], ['red', 'black', 'yellow']));
  const corridor = [B(-6.5, 0.95, -4.7), B(-6.5, 2.5, -5.7), B(-6.5, 0.3, -6.8), [14.5, 0.3, 6], [14.5, 0.3, -12.6]];
  wires.add(bundle([...corridor, [3, 0.3, -13.2], [2.4, 0.3, -15.4], [2.4, 8.4, -15.4], [2.0, 9.0, -15.6]], ['red', 'black', 'yellow']));
  wires.add(bundle([...corridor, [12.6, 0.3, -13.4], [13.2, 0.3, -16.4], [13.4, 8.6, -16.4], [11.6, 9.7, -16.2]], ['red', 'black', 'orange', 'white']));
  wires.add(bundle([...corridor, [1.2, 0.3, -13.2], [-0.2, 0.3, -12.7], [-0.2, 15, -12.7], [-0.4, 22.5, -16.4], [TX + 1, TOP + 5.8, TZ], [TX - 1.9, TOP + 3.9, TZ]], ['red', 'black']));
  wires.add(bundle([B(8.6, 1.5, -1.6), B(9.4, 4.5, -1), B(10.2, 0.3, -1), [28.5, 0.3, 4], [28.5, 0.3, -15.2], [25.6, 0.3, -15.6], [25.6, 15.6, -15.6], [25, 16.1, -16.8]], ['red', 'black']));
  add(wires);

  // ---------- Hujan & senter ----------
  const N = 1400;
  const rainPos = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) {
    const x = (Math.random() - 0.5) * 66, y = Math.random() * 50, z = (Math.random() - 0.5) * 48;
    rainPos.set([x, y, z, x - 0.15, y + 1.3, z], i * 6);
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainObj = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xa9d8ff, transparent: true, opacity: 0.55 }));
  rainObj.visible = false;
  add(rainObj);
  const rain = (dt, on) => {
    rainObj.visible = film.visible = on;
    if (!on) return;
    for (let i = 0; i < N; i++) {
      let y = rainPos[i * 6 + 1] - 45 * dt;
      if (y < 0) y += 50;
      rainPos[i * 6 + 1] = y;
      rainPos[i * 6 + 4] = y + 1.3;
    }
    rainGeo.attributes.position.needsUpdate = true;
  };

  const torch = new THREE.SpotLight(0xfff4e0, 0, 60, 0.32, 0.5, 1.2);
  torch.position.set(25, 34, 2);
  torch.target = solar;
  const phone = box(1.6, 0.25, 3.2, std(0x22252b, { metalness: 0.4 }), 25, 34.3, 2);
  phone.lookAt(solar.position);
  phone.visible = false;
  add(torch, phone);
  const setTorch = (on) => {
    torch.intensity = on ? 4000 : 0;
    phone.visible = on;
  };

  return {
    parts,
    lcd: lcd.userData.setLines,
    soilMat,
    tank,
    statusLed: led.userData.setOn,
    leds: { espPower: esp.userData.leds.power, relayPwr: rel.userData.leds.pwr, relayAct: rel.userData.leds.act, charge: chg.userData.leds.charge, rainPwr: lm.userData.leds.pwr, rainDo: lm.userData.leds.dout },
    drops,
    rain,
    setTorch,
  };
}

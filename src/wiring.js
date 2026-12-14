import * as THREE from 'three';
import { BB, MAT, mesh, std } from './parts.js';

// Semua kabel dihitung dari titik terminal nyata (lubang breadboard, pin header, terminal sekrup,
// pad solder, konektor), lalu ditarik di koordinat dunia.
//
// Net listrik kotak MCU:
//   5V   = rel atas +    : J5019 OUT+, ESP32 VIN, relay DC+ & COM, BSS138 HV, LCD VCC, elco +
//   GND  = rel atas - dan rel bawah - (dijembatani) : semua GND, dioda anoda, pompa -
//   3V3  = rel bawah +   : dari pin 3V3 ESP32, untuk BSS138 LV, DHT11, sensor tanah, LM393
//   D34 sensor tanah, D35 hujan (DO), D33 DHT11, D26 relay IN, D27 LED (via 220 ohm),
//   D21/D22 = SDA/SCL ke BSS138 LV1/LV2, HV1/HV2 ke LCD.

const UP = new THREE.Vector3(0, 1, 0);
const v3 = (a) => (a.isVector3 ? a.clone() : new THREE.Vector3(...a));
const housingMat = std(0x111111, { roughness: 0.5 });
const solderMat = std(0xb9bcc0, { metalness: 0.8, roughness: 0.35 });
const gromMat = std(0x1a1a1a, { roughness: 0.7 });

export function buildWiring(scene, k) {
  const g = new THREE.Group();
  scene.add(g);
  const yaw = k.box.rotation.y;
  const Bw = (x, y, z) => k.box.localToWorld(new THREE.Vector3(x, y, z));
  const dirOf = (obj, d) => v3(d).transformDirection(obj.matrixWorld);

  const tube = (pts, color, r = 0.06) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(v3), false, 'centripetal');
    g.add(mesh(new THREE.TubeGeometry(curve, pts.length * 20, r, 8), MAT.wire[color]));
  };

  // Rumah dupont sepanjang arah `dir` dari `base`; mengembalikan ujung tempat kabel keluar.
  const housing = (base, dir, len) => {
    const m = mesh(new THREE.BoxGeometry(0.25, len, 0.25), housingMat);
    m.position.copy(base).addScaledVector(dir, len / 2);
    if (dir.y > 0.99) m.rotation.y = yaw;
    else m.quaternion.setFromUnitVectors(UP, dir);
    g.add(m);
    return base.clone().addScaledVector(dir, len);
  };
  const blob = (p, r = 0.1) => g.add(mesh(new THREE.SphereGeometry(r, 10, 8), solderMat, p.x, p.y, p.z));

  // Jenis terminal -> { p: titik kabel menempel, d: arah kabel meninggalkan terminal }.
  const hole = (local) => ({ p: housing(k.bb.localToWorld(local.clone()), UP, 1.2), d: UP });
  const H = (col, row) => hole(BB.hole(col, row));
  const R = (slot, rail) => hole(BB.rail(slot, rail));
  const female = (obj, base, dir) => {
    const d = dirOf(obj, dir);
    return { p: housing(obj.localToWorld(v3(base)), d, 1.0), d };
  };
  const pad = (obj, local, r) => {
    const p = obj.localToWorld(v3(local));
    blob(p, r);
    return { p, d: UP };
  };
  const raw = (obj, local, dir) => ({ p: obj.localToWorld(v3(local)), d: dirOf(obj, dir) });

  const route = (a, b, via, color, r) => tube([a.p, a.p.clone().addScaledVector(a.d, 0.5), ...via, b.p.clone().addScaledVector(b.d, 0.5), b.p], color, r);
  const arc = (a, b, color, h) => {
    const m = a.p.clone().lerp(b.p, 0.5);
    m.y = Math.max(a.p.y, b.p.y) + h;
    route(a, b, [m], color);
  };

  // Jumper kaku pipih di permukaan breadboard (bisa lewat di bawah modul).
  const flat = (la, lb, color) => {
    const A = k.bb.localToWorld(la.clone()), B = k.bb.localToWorld(lb.clone());
    const path = new THREE.CurvePath();
    const pts = [A.clone().setY(A.y - 0.05), A.clone().setY(A.y + 0.06), B.clone().setY(B.y + 0.06), B.clone().setY(B.y - 0.05)];
    for (let i = 0; i < 3; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    g.add(mesh(new THREE.TubeGeometry(path, 48, 0.05, 6), MAT.wire[color]));
  };

  // Geser titik jalur sejajar (tegak lurus arah jalur di bidang XZ).
  const offsetPath = (pts, d) => {
    let n = new THREE.Vector3(1, 0, 0);
    return pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const t = new THREE.Vector3(b.x - a.x, 0, b.z - a.z);
      if (t.lengthSq() > 1e-4) n = new THREE.Vector3(-t.z, 0, t.x).normalize();
      return p.clone().addScaledVector(n, d);
    });
  };

  // Kabel keluar kotak MCU lewat grommet di dinding.
  const cable = ({ from, to, colors, hole: [hx, hz], normal: [nx, nz], inside = [], spine }) => {
    const n = new THREE.Vector3(nx, 0, nz), tan = new THREE.Vector3(-nz, 0, nx);
    const gp = Bw(hx, 2.2, hz);
    const grom = mesh(new THREE.TorusGeometry(0.32, 0.08, 8, 20), gromMat, gp.x, gp.y, gp.z);
    grom.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.clone().transformDirection(k.box.matrixWorld));
    g.add(grom);
    const sp = spine.map(v3);
    colors.forEach((c, i) => {
      const d = (i - (colors.length - 1) / 2) * 0.15;
      const at = (s) => Bw(hx + tan.x * d + n.x * s, 2.2, hz + tan.z * d + n.z * s);
      const a = from[i], b = to[i];
      tube([
        a.p, a.p.clone().addScaledVector(a.d, 0.5), ...inside.map((p) => v3(p)), at(-0.6), at(0.6),
        ...offsetPath(sp, d), b.p.clone().addScaledVector(b.d, 0.6), b.p,
      ], c);
    });
  };

  // ---------- Daya 5V & GND di breadboard ----------
  arc(H(2, 'a'), R(0, 'top+'), 'red', 0.5); // ESP32 VIN
  arc(H(3, 'a'), R(1, 'top-'), 'black', 0.5); // ESP32 GND
  arc(H(24, 'a'), R(22, 'top+'), 'red', 0.6); // BSS138 HV
  arc(R(10, 'top-'), R(10, 'bot-'), 'black', 1.6); // jembatan GND atas-bawah

  // ---------- 3V3 & I2C (jumper pipih di bawah ESP32) ----------
  flat(BB.hole(2, 'g'), BB.hole(20, 'g'), 'orange'); // 3V3 ESP32 -> kolom 20
  flat(BB.hole(20, 'j'), BB.rail(19, 'bot+'), 'orange');
  flat(BB.hole(12, 'h'), BB.hole(22, 'h'), 'blue'); // D21 SDA -> LV1
  flat(BB.hole(15, 'i'), BB.hole(23, 'i'), 'green'); // D22 SCL -> LV2
  flat(BB.hole(24, 'j'), BB.rail(22, 'bot+'), 'orange'); // LV <- 3V3
  flat(BB.hole(25, 'j'), BB.rail(24, 'bot-'), 'black'); // GND sisi LV

  // ---------- Relay & pompa ----------
  const relPin = (z) => female(k.rel, [-2.3, 0.41, z], [0, 1, 0]);
  const term = (z) => raw(k.rel, [2.5, 0.45, z], [1, 0, 0]);
  arc(relPin(-0.254), R(27, 'top+'), 'red', 1.0); // DC+
  arc(relPin(0), R(28, 'top-'), 'black', 0.9); // DC-
  arc(relPin(0.254), H(8, 'a'), 'yellow', 1.4); // IN <- D26
  route(term(0), R(26, 'top+'), [Bw(8.1, 0.9, -3.2), Bw(7.6, 2.3, -4.0), Bw(4.0, 2.6, -4.7)], 'red'); // COM <- 5V
  const cath = pad(k.box, [8.5, 0.35, -0.6], 0.12), anode = pad(k.box, [6.3, 0.35, -0.6], 0.12);
  route(term(0.5), cath, [Bw(8.3, 0.7, -1.8)], 'red'); // NO -> pompa + (katoda)
  route(anode, R(27, 'top-'), [Bw(4.2, 2.7, -2.4)], 'black'); // anoda -> GND

  // ---------- Baterai & J5019 ----------
  const jPad = (x, z) => pad(k.chg, [x, 0.16, z], 0.07);
  route(raw(k.bat, [3.85, 0.5, 0], [1, 0, 0]), jPad(1.58, -0.56), [Bw(2.4, 1.4, 2.9)], 'red'); // B+
  route(raw(k.bat, [-3.85, 0.5, 0], [-1, 0, 0]), jPad(1.58, -0.2), [Bw(-7.9, 0.5, 5.3), Bw(4.4, 0.5, 5.3), Bw(7.2, 1.0, 2.4)], 'black'); // B-
  route(jPad(1.58, 0.22), R(25, 'top+'), [Bw(1.9, 2.8, -1.4)], 'red'); // OUT+
  route(jPad(1.58, 0.6), R(26, 'top-'), [Bw(1.5, 2.6, -1.2)], 'black'); // OUT-

  // ---------- LED: D27 -> resistor 220 (kolom 29-30) -> LED di casing ----------
  arc(H(7, 'a'), H(29, 'a'), 'white', 1.6);

  // ---------- Kabel keluar kotak ----------
  const CUf = (x, y, z) => k.cu.localToWorld(new THREE.Vector3(x, y, z));
  const gland = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.6, 16), std(0x6b6b6b, { roughness: 0.5 }));
  gland.position.copy(CUf(-4.5, 1.2, 4.75));
  gland.quaternion.copy(k.cu.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
  g.add(gland);
  const gl = (dx, dy) => raw(k.cu, [-4.5 + dx, 1.2 + dy, 5.05], [0, 0, 1]);
  cable({
    from: [R(12, 'top+'), R(13, 'top-'), H(22, 'a'), H(23, 'a'), H(30, 'a'), R(14, 'top-')],
    to: [gl(-0.14, 0.07), gl(0, 0.07), gl(0.14, 0.07), gl(-0.14, -0.07), gl(0, -0.07), gl(0.14, -0.07)],
    colors: ['red', 'black', 'blue', 'green', 'white', 'brown'], // LCD VCC, GND, SDA, SCL, LED +, LED -
    hole: [-2, -6], normal: [0, -1],
    spine: [Bw(-2, 0.3, -7.4), CUf(-4.5, 0.3, 6.6), CUf(-4.5, 1.2, 5.9)],
  });

  const lane = (x, tail) => [[x, 0.3, 6.0], [x, 0.3, -11.6], ...tail];
  const dhtPin = (x) => female(k.dht, [x, -0.15, 0], [0, -1, 0]);
  cable({
    from: [H(10, 'a'), R(2, 'bot+'), R(3, 'bot-')],
    to: [dhtPin(0), dhtPin(-0.254), dhtPin(0.254)],
    colors: ['yellow', 'red', 'black'], // OUT -> D33, +, -
    hole: [-7.5, -6], normal: [0, -1], inside: [Bw(-7.0, 2.9, -3.4)],
    spine: [Bw(-7.5, 0.3, -7.4), ...lane(12.4, [[12.4, 0.3, -12.9], [3, 0.3, -13.2], [2.0, 0.3, -15.0], [2.0, 6.6, -15.0]])],
  });

  const lmPin = (z) => female(k.lm, [-1.45, 0.41, z], [0, 1, 0]);
  cable({
    from: [H(12, 'a'), R(6, 'bot+'), R(7, 'bot-')],
    to: [lmPin(-0.127), lmPin(0.381), lmPin(0.127)],
    colors: ['orange', 'red', 'black'], // DO -> D35, VCC, GND
    hole: [-5, -6], normal: [0, -1], inside: [Bw(-5.6, 2.9, -3.4)],
    spine: [Bw(-5, 0.3, -7.4), ...lane(12.9, [[13.3, 0.3, -13.6], [12.6, 0.3, -16.2], [12.6, 8.4, -16.2], [11.6, 9.0, -14.6]])],
  });
  // Papan hujan FC-37 -> input 2 pin LM393.
  ['red', 'black'].forEach((c, i) => {
    const z = -(i - 0.5) * 0.254;
    route(female(k.rainB, [-2.45, 0.41, z], [0, 1, 0]), female(k.lm, [1.45, 0.41, z], [0, 1, 0]), [], c);
  });

  cable({
    from: [H(13, 'a'), R(0, 'bot+'), R(1, 'bot-')],
    to: [-0.254, 0, 0.254].map((x) => raw(k.soil, [x, 9.725, 0.36], [0, 1, 0])),
    colors: ['green', 'red', 'black'], // AOUT -> D34, VCC, GND
    hole: [-9, -1.5], normal: [-1, 0], inside: [Bw(-7.6, 2.9, -2.0)],
    spine: [Bw(-10.2, 0.3, -1.5), [12, 0.3, 20.3], [-13.6, 0.3, 20.3], [-14.6, 1.7, 18.4], [-15, 6.9, 17.0]],
  });

  // Kabel pompa: dari kedua ujung dioda (disolder bersama) ke kabel pompa.
  const stub = (z) => {
    const e = raw(k.pump, [-0.4, 4.0, z], [0, 1, 0]);
    g.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.45, 10), housingMat, e.p.x, e.p.y + 0.05, e.p.z));
    return e;
  };
  cable({
    from: [cath, anode],
    to: [stub(0.25), stub(-0.25)],
    colors: ['red', 'black'],
    hole: [7.5, -6], normal: [0, -1], inside: [Bw(8.6, 1.2, -1.4), Bw(8.6, 1.9, -5.0)],
    spine: [Bw(7.5, 0.3, -7.4), [13.9, 0.45, 6.0], [13.9, 0.45, -11.6], [12.0, 0.5, -12.0], [1.2, 0.5, -12.4], [-0.2, 0.3, -12.6], [-0.2, 15, -12.6], [-0.4, 22.5, -16.4], [k.TX + 1, k.TOP + 5.8, k.TZ]],
  });

  cable({
    from: [jPad(-1.45, -0.72), jPad(-1.45, 0.72)],
    to: [-0.25, 0.25].map((x) => raw(k.solar, [x, -0.2, -1.3], [0, -1, 0])),
    colors: ['red', 'black'], // panel -> IN+ / IN-
    hole: [1.2, -6], normal: [0, -1], inside: [Bw(1.4, 1.6, 0.3)],
    spine: [Bw(1.2, 0.3, -7.4), ...lane(13.4, [[14.4, 0.3, -12.4], [25.6, 0.3, -12.6], [25.6, 0.3, -15.6], [25.6, 15.0, -15.6]])],
  });
}

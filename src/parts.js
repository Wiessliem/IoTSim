import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Satuan scene: sentimeter. Dimensi part mengikuti ukuran modul aslinya.

export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

export const MAT = {
  black: std(0x161616, { roughness: 0.45 }),
  chip: std(0x101010, { roughness: 0.35 }),
  metal: std(0xc9ccd1, { metalness: 0.9, roughness: 0.3 }),
  gold: std(0xd8b25a, { metalness: 1, roughness: 0.3 }),
  white: std(0xf2f2ee, { roughness: 0.5 }),
  relayBlue: std(0x2367c9, { roughness: 0.35 }),
  potBlue: std(0x2a62c9, { roughness: 0.4 }),
  wire: {
    red: std(0xc62828), black: std(0x1e1e1e), yellow: std(0xe8b923), green: std(0x2e8b3d),
    blue: std(0x2459c4), orange: std(0xe06a1b), white: std(0xe9e9e9), brown: std(0x6d4325),
  },
};

export function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
export const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
export const cyl = (r, h, mat, x, y, z, seg = 20) => mesh(new THREE.CylinderGeometry(r, r, h, seg), mat, x, y, z);

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function txt(c, s, x, y, size, color = '#ececec', align = 'left', rot = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.fillStyle = color;
  c.font = `bold ${size}px "Consolas", monospace`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(s, 0, 0);
  c.restore();
}

const hex = (color) => '#' + new THREE.Color(color).getHexString();

// PCB mendatar, sablon (silkscreen) di sisi atas. Kanvas: kiri = -x, atas = -z.
function pcb(w, d, color, draw, t = 0.16) {
  const side = std(color, { roughness: 0.45 });
  const top = draw
    ? std(0xffffff, {
        roughness: 0.45,
        map: canvasTex(Math.round(w * 100), Math.round(d * 100), (c, W, H) => {
          c.fillStyle = hex(color);
          c.fillRect(0, 0, W, H);
          draw(c, W, H);
        }),
      })
    : side;
  return mesh(new THREE.BoxGeometry(w, t, d), [side, side, top, side, side, side], 0, t / 2, 0);
}

// PCB tegak menghadap +z. Kanvas: kiri = -x, atas = +y.
function pcbUpright(w, h, color, draw, t = 0.16) {
  const side = std(color, { roughness: 0.45 });
  const front = std(0xffffff, {
    roughness: 0.45,
    map: canvasTex(Math.round(w * 100), Math.round(h * 100), (c, W, H) => {
      c.fillStyle = hex(color);
      c.fillRect(0, 0, W, H);
      draw?.(c, W, H);
    }),
  });
  return mesh(new THREE.BoxGeometry(w, h, t), [side, side, side, side, front, side]);
}

function smdLed(color) {
  return box(0.16, 0.07, 0.09, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0, roughness: 0.3 }));
}
export const setLed = (m, on) => (m.material.emissiveIntensity = on ? 3 : 0);

// Header pin 2,54 mm. Sumbu panjang = x.
function pinHeader(n, down = false, pitch = 0.254) {
  const g = new THREE.Group();
  g.add(box(n * pitch, 0.25, 0.25, MAT.black, 0, 0.125, 0));
  const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.064, 0.85, 0.064), MAT.gold, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) pins.setMatrixAt(i, m.makeTranslation((i - (n - 1) / 2) * pitch, down ? -0.175 : 0.55, 0));
  pins.castShadow = true;
  g.add(pins);
  return g;
}

function at(obj, x, y, z, ry = 0) {
  obj.position.set(x, y, z);
  obj.rotation.y = ry;
  return obj;
}

// ---------- Mikrokontroler ----------

export function esp32() {
  const g = new THREE.Group();
  const L = 5.15, W = 2.8, T = 0.16, base = 0.25;
  const left = ['EN', 'VP', 'VN', 'D34', 'D35', 'D32', 'D33', 'D25', 'D26', 'D27', 'D14', 'D12', 'D13', 'GND', 'VIN'];
  const right = ['D23', 'D22', 'TX0', 'RX0', 'D21', 'D19', 'D18', 'D5', 'TX2', 'RX2', 'D4', 'D2', 'D15', 'GND', '3V3'];
  const board = pcb(L, W, 0x161616, (c, w, h) => {
    for (let i = 0; i < 15; i++) {
      const px = (L / 2 + 1.778 - i * 0.254) * 100;
      c.fillStyle = '#c9a54c';
      for (const py of [h / 2 - 127, h / 2 + 127]) {
        c.beginPath();
        c.arc(px, py, 7, 0, Math.PI * 2);
        c.fill();
      }
      txt(c, left[i], px, h / 2 - 102, 9, '#e6e6e6', 'center', -Math.PI / 2);
      txt(c, right[i], px, h / 2 + 102, 9, '#e6e6e6', 'center', -Math.PI / 2);
    }
    txt(c, 'ESP32 DEVKIT V1', 150, h / 2 + 4, 17);
    txt(c, 'EN', 75, 40, 11);
    txt(c, 'BOOT', 75, h - 40, 11);
  }, T);
  board.position.y = base + T / 2;
  g.add(board);
  const y0 = base + T;

  // ESP-WROOM-32: antena di ujung +x, USB di ujung -x.
  const mod = new THREE.Group();
  mod.position.set(L / 2 - 1.3, y0, 0);
  mod.add(pcb(2.55, 1.8, 0x1b1b1b, (c, w, h) => {
    c.strokeStyle = '#c9a54c';
    c.lineWidth = 4;
    c.beginPath();
    let x = w - 52;
    c.moveTo(x, 18);
    for (let i = 0; i < 6; i++) {
      c.lineTo(x, h - 18);
      x += 7;
      c.lineTo(x, h - 18);
      c.lineTo(x, 18);
      x += 7;
      c.lineTo(x, 18);
    }
    c.stroke();
  }, 0.08));
  const shieldTop = std(0xffffff, {
    metalness: 0.7, roughness: 0.35,
    map: canvasTex(175, 160, (c, w, h) => {
      c.fillStyle = '#cfd2d6';
      c.fillRect(0, 0, w, h);
      txt(c, 'ESP-WROOM-32', w / 2, 46, 17, '#333', 'center');
      txt(c, 'Espressif', w / 2, 76, 14, '#333', 'center');
      txt(c, 'FCC ID: 2AC7Z', w / 2, 112, 11, '#444', 'center');
    }),
  });
  mod.add(mesh(new THREE.BoxGeometry(1.75, 0.3, 1.6), [MAT.metal, MAT.metal, shieldTop, MAT.metal, MAT.metal, MAT.metal], -0.35, 0.23, 0));
  g.add(mod);

  g.add(box(0.55, 0.27, 0.75, MAT.metal, -L / 2 + 0.22, y0 + 0.135, 0));
  for (const z of [-0.95, 0.95]) {
    g.add(box(0.42, 0.12, 0.36, MAT.metal, -L / 2 + 0.75, y0 + 0.06, z));
    g.add(cyl(0.1, 0.1, MAT.black, -L / 2 + 0.75, y0 + 0.17, z, 12));
  }
  g.add(box(0.5, 0.1, 0.5, MAT.chip, -0.9, y0 + 0.05, 0.1));
  g.add(box(0.65, 0.16, 0.35, MAT.chip, -1.55, y0 + 0.08, -0.7));
  g.add(box(0.3, 0.04, 0.35, MAT.metal, -1.1, y0 + 0.02, -0.7));
  const power = at(smdLed(0xff2a2a), -1.95, y0 + 0.035, 0.75);
  const gpio2 = at(smdLed(0x3b7bff), -1.95, y0 + 0.035, 0.45);
  g.add(power, gpio2);

  for (const z of [-1.27, 1.27]) g.add(at(pinHeader(15, true), 0, 0, z));
  g.userData.leds = { power, gpio2 };
  return g;
}

// ---------- Sensor ----------

export function soilSensor() {
  // Capacitive Soil Moisture v1.2: pelat hitam 23 x 98 mm, ujung meruncing.
  const g = new THREE.Group();
  const W = 2.3, H = 9.8, T = 0.16;
  const s = new THREE.Shape();
  s.moveTo(-W / 2, 1.1);
  s.lineTo(-0.35, 0);
  s.lineTo(0.35, 0);
  s.lineTo(W / 2, 1.1);
  s.lineTo(W / 2, H);
  s.lineTo(-W / 2, H);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false });
  geo.translate(0, 0, -T / 2);
  const face = canvasTex(230, 980, (c, w, h) => {
    c.fillStyle = '#141414';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1d1d1d';
    c.fillRect(30, 380, w - 60, 560);
    c.fillStyle = '#e8e8e8';
    c.fillRect(8, 330, w - 16, 5);
    txt(c, 'Capacitive Soil Moisture Sensor', w / 2 + 24, 600, 17, '#e8e8e8', 'center', -Math.PI / 2);
    txt(c, 'v1.2', w / 2 - 34, 600, 22, '#e8e8e8', 'center', -Math.PI / 2);
    txt(c, 'AOUT  VCC  GND', w / 2, 40, 15, '#e8e8e8', 'center');
  });
  face.repeat.set(1 / W, 1 / H);
  face.offset.set(0.5, 0);
  g.add(mesh(geo, [std(0xffffff, { map: face, roughness: 0.45 }), MAT.black]));
  const f = T / 2;
  g.add(box(0.5, 0.6, 0.12, MAT.chip, 0, 8.55, f + 0.06));
  g.add(box(0.2, 0.12, 0.08, std(0x8a6a3a), -0.6, 8.2, f + 0.04));
  g.add(box(0.2, 0.12, 0.08, std(0x8a6a3a), 0.6, 8.2, f + 0.04));
  g.add(box(0.95, 0.45, 0.55, MAT.white, 0, 9.5, f + 0.28));
  return g;
}

export function dht11() {
  // Modul DHT11: rumah sensor biru berkisi di atas PCB modul 3 pin.
  const g = new THREE.Group();
  const board = pcbUpright(1.6, 2.8, 0x1f4f9a, (c, w, h) => {
    txt(c, 'DHT11', w / 2, h - 34, 18, '#ececec', 'center');
    txt(c, '+  OUT  -', w / 2, h - 12, 12, '#ececec', 'center');
  });
  board.position.y = 1.4;
  g.add(board);
  const grill = std(0xffffff, {
    roughness: 0.55,
    map: canvasTex(155, 200, (c, w, h) => {
      c.fillStyle = '#4c8fe0';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#163a6b';
      for (let r = 0; r < 6; r++) for (let k = 0; k < 4; k++) c.fillRect(14 + k * 34, 14 + r * 30, 22, 18);
    }),
  });
  const blue = std(0x4c8fe0, { roughness: 0.55 });
  g.add(mesh(new THREE.BoxGeometry(1.55, 2.0, 0.6), [blue, blue, blue, blue, grill, blue], 0, 1.75, 0.38));
  const pins = pinHeader(3);
  pins.rotation.x = Math.PI;
  pins.position.set(0, 0.1, 0);
  g.add(pins);
  return g;
}

export function rainBoard() {
  // Papan hujan FC-37: jalur sisir nikel saling mengunci.
  const g = new THREE.Group();
  g.add(pcb(5.4, 4.0, 0x151515, (c, w, h) => {
    c.fillStyle = '#cfd3d6';
    c.fillRect(20, 20, 16, h - 40);
    c.fillRect(w - 36, 20, 16, h - 40);
    for (let i = 0; i < 18; i++) {
      const y = 30 + i * 19;
      if (i % 2) c.fillRect(20, y, w - 70, 8);
      else c.fillRect(50, y, w - 70, 8);
    }
  }));
  g.add(at(pinHeader(2), -2.45, 0.16, 0, Math.PI / 2));
  return g;
}

export function lm393() {
  // Modul komparator LM393 untuk sensor hujan.
  const g = new THREE.Group();
  g.add(pcb(3.2, 1.4, 0x1f4f9a, (c, w, h) => {
    txt(c, 'PWR', 130, 22, 11);
    txt(c, 'DO', 200, 22, 11);
    ['VCC', 'GND', 'DO', 'AO'].forEach((t, k) => txt(c, t, 30, (0.7 - (k - 1.5) * 0.254) * 100, 9));
  }));
  const pot = box(0.95, 0.65, 0.95, MAT.potBlue, 0.6, 0.48, 0.05);
  g.add(pot, box(0.5, 0.05, 0.08, MAT.white, 0.6, 0.82, 0.05), box(0.08, 0.05, 0.5, MAT.white, 0.6, 0.82, 0.05));
  g.add(box(0.5, 0.12, 0.4, MAT.chip, -0.4, 0.22, 0.1));
  const pwr = at(smdLed(0xff2a2a), -0.3, 0.2, -0.45);
  const dout = at(smdLed(0x2bd94b), 0.4, 0.2, -0.45);
  g.add(pwr, dout);
  const h4 = pinHeader(4);
  h4.rotation.y = Math.PI / 2;
  h4.position.set(-1.45, 0.16, 0);
  const h2 = pinHeader(2);
  h2.rotation.y = Math.PI / 2;
  h2.position.set(1.45, 0.16, 0);
  g.add(h4, h2);
  g.userData.leds = { pwr, dout };
  return g;
}

// ---------- Aktuator & antarmuka ----------

export function pump() {
  // Pompa celup mini DC 3-5 V, nosel keluaran menyamping.
  const g = new THREE.Group();
  const body = std(0x1c1c1c, { roughness: 0.4 });
  g.add(cyl(1.35, 0.35, body, 0, 0.175, 0, 28));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    g.add(box(0.12, 0.25, 0.08, MAT.chip, Math.cos(a) * 1.36, 0.2, Math.sin(a) * 1.36)).children.at(-1).rotation.y = -a;
  }
  g.add(cyl(1.2, 2.5, body, 0, 1.6, 0, 28));
  g.add(mesh(new THREE.TorusGeometry(1.2, 0.05, 6, 32).rotateX(Math.PI / 2), MAT.chip, 0, 2.2, 0));
  const noz = cyl(0.33, 1.3, body, 1.75, 2.35, 0, 16);
  noz.rotation.z = Math.PI / 2;
  g.add(noz);
  for (const [z, m] of [[0.25, MAT.wire.red], [-0.25, MAT.wire.black]]) g.add(cyl(0.08, 1.2, m, -0.4, 3.4, z, 8));
  g.userData.outlet = new THREE.Vector3(2.4, 2.35, 0);
  return g;
}

export function relay() {
  // Relay 1-channel 5 V optocoupler (relay Songle SRD-05VDC-SL-C).
  const g = new THREE.Group();
  g.add(pcb(5.0, 2.6, 0x1f4f9a, (c, w, h) => {
    txt(c, 'DC+', 38, 104.6, 11);
    txt(c, 'DC-', 38, 130, 11);
    txt(c, 'IN', 38, 155.4, 11);
    txt(c, '1 Relay Module', 70, h - 16, 12);
  }));
  const top = std(0xffffff, {
    roughness: 0.35,
    map: canvasTex(190, 150, (c, w) => {
      c.fillStyle = '#2367c9';
      c.fillRect(0, 0, w, 150);
      txt(c, 'SONGLE', w / 2, 28, 20, '#f4f4f4', 'center');
      txt(c, 'SRD-05VDC-SL-C', w / 2, 66, 13, '#f4f4f4', 'center');
      txt(c, '10A 250VAC', w / 2, 96, 12, '#f4f4f4', 'center');
      txt(c, '10A 30VDC', w / 2, 120, 12, '#f4f4f4', 'center');
    }),
  });
  const rb = MAT.relayBlue;
  g.add(mesh(new THREE.BoxGeometry(1.9, 1.55, 1.5), [rb, rb, top, rb, rb, rb], 0.35, 0.16 + 0.775, -0.1));
  const term = box(1.0, 1.0, 1.5, MAT.potBlue, 2.0, 0.66, 0);
  g.add(term);
  for (const z of [-0.5, 0, 0.5]) g.add(cyl(0.18, 0.06, MAT.metal, 2.0, 1.19, z, 14));
  // Lubang kabel di sisi +x terminal, label NC (-z) COM NO (+z).
  for (const z of [-0.5, 0, 0.5]) g.add(box(0.02, 0.32, 0.32, MAT.chip, 2.51, 0.45, z));
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.3), new THREE.MeshStandardMaterial({
    map: canvasTex(150, 30, (c) => {
      c.fillStyle = '#2a62c9';
      c.fillRect(0, 0, 150, 30);
      [['NO', 25], ['COM', 75], ['NC', 125]].forEach(([t, x]) => txt(c, t, x, 16, 13, '#f4f4f4', 'center'));
    }),
  }));
  lab.position.set(2.511, 0.92, 0);
  lab.rotation.y = Math.PI / 2;
  g.add(lab);
  g.add(box(0.65, 0.35, 0.45, MAT.chip, -1.2, 0.34, -0.5));
  g.add(box(0.35, 0.3, 0.25, MAT.chip, -1.3, 0.31, 0.6));
  const pwr = at(smdLed(0xff2a2a), -1.75, 0.2, -0.95);
  const act = at(smdLed(0x2bd94b), -1.75, 0.2, 0.95);
  g.add(pwr, act);
  const h = pinHeader(3);
  h.rotation.y = Math.PI / 2;
  h.position.set(-2.3, 0.16, 0);
  g.add(h);
  g.userData.leds = { pwr, act };
  return g;
}

export function lcd1602() {
  // LCD 16x2 biru + backpack I2C PCF8574 di belakang. Layar menghadap +z.
  const g = new THREE.Group();
  const pcbBoard = pcbUpright(8.0, 3.6, 0x2f6b3a, (c, w, h) => {
    c.fillStyle = '#c9a54c';
    for (const [x, y] of [[20, 20], [w - 20, 20], [20, h - 20], [w - 20, h - 20]]) {
      c.beginPath();
      c.arc(x, y, 12, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 16; i++) c.fillRect(110 + i * 25, 6, 14, 14);
  });
  g.add(pcbBoard);
  g.add(box(7.1, 2.4, 0.7, std(0x0d0d0d, { roughness: 0.35, metalness: 0.4 }), 0, 0, 0.43));
  const canvas = document.createElement('canvas');
  canvas.width = 645;
  canvas.height = 145;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(6.45, 1.45), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  screen.position.z = 0.785;
  g.add(screen);
  const back = pcbUpright(4.2, 1.9, 0x161616, (c, w, h) => txt(c, 'GND VCC SDA SCL', 20, h - 18, 13));
  back.position.set(0, -0.6, -0.36);
  g.add(back, box(0.8, 0.6, 0.6, MAT.potBlue, -1.3, -0.4, -0.75));

  let last = '';
  g.userData.setLines = (l1, l2) => {
    const key = l1 + '|' + l2;
    if (key === last) return;
    last = key;
    const c = canvas.getContext('2d');
    c.fillStyle = '#123fbf';
    c.fillRect(0, 0, 645, 145);
    c.font = 'bold 50px "Consolas", monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    [l1, l2].forEach((line, row) => {
      for (let i = 0; i < 16; i++) {
        const x = 12 + i * 39.4, y = 10 + row * 66;
        c.fillStyle = '#1d4fd6';
        c.fillRect(x, y, 35, 58);
        const ch = line[i];
        if (ch && ch !== ' ') {
          c.fillStyle = '#eef3ff';
          c.fillText(ch, x + 17.5, y + 31);
        }
      }
    });
    tex.needsUpdate = true;
  };
  g.userData.setLines('', '');
  return g;
}

export function led5mm(color = 0x2f6bff) {
  // LED 5 mm, sumbu +y.
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0, roughness: 0.15, transparent: true, opacity: 0.85 });
  g.add(cyl(0.29, 0.1, m, 0, 0.05, 0), cyl(0.25, 0.5, m, 0, 0.35, 0));
  g.add(mesh(new THREE.SphereGeometry(0.25, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, 0.6, 0));
  g.userData.setOn = (on) => (m.emissiveIntensity = on ? 2.5 : 0);
  return g;
}

export function resistor220() {
  // Resistor 220 ohm berdiri (merah-merah-cokelat-emas), kaki berjarak 2,54 mm ke arah +x.
  const g = new THREE.Group();
  g.add(cyl(0.11, 0.62, std(0xd9c39a), 0, 0.55, 0, 14));
  [[0xc62828, 0.75], [0xc62828, 0.65], [0x6d4325, 0.55], [0xc9a54c, 0.35]].forEach(([c, y]) => g.add(cyl(0.115, 0.05, std(c), 0, y, 0, 14)));
  const lead = new THREE.CatmullRomCurve3([[0, -0.1, 0], [0, 1.0, 0], [0.127, 1.13, 0], [0.254, 1.0, 0], [0.254, -0.1, 0]].map((v) => new THREE.Vector3(...v)));
  g.add(mesh(new THREE.TubeGeometry(lead, 40, 0.03, 6), MAT.metal));
  return g;
}

export function potKnob() {
  // Potensiometer 10 k dengan kenop. Sumbu +y.
  const g = new THREE.Group();
  g.add(cyl(0.85, 0.5, MAT.metal, 0, -0.25, 0, 24));
  g.add(cyl(0.3, 0.7, MAT.metal, 0, 0.35, 0, 16));
  const knob = std(0x1a1d22, { roughness: 0.35, flatShading: true });
  g.add(cyl(0.75, 0.85, knob, 0, 0.6, 0, 18));
  g.add(cyl(0.6, 0.06, MAT.metal, 0, 1.04, 0, 18));
  g.add(box(0.08, 0.03, 0.4, MAT.white, 0, 1.08, 0.22));
  return g;
}

export function bss138() {
  // Level shifter 4 kanal BSS138. Baris pin berjarak 12,7 mm: HV di -z, LV di +z.
  const g = new THREE.Group();
  const names = ['1', '2', '', 'G', '3', '4'];
  g.add(pcb(1.6, 1.5, 0x1f4f9a, (c, w, h) => {
    names.forEach((n, k) => {
      const x = w / 2 + (k - 2.5) * 25.4;
      txt(c, n === 'G' ? 'G' : 'HV' + n, x, 32, 8, '#ececec', 'center');
      txt(c, n === 'G' ? 'G' : 'LV' + n, x, h - 32, 8, '#ececec', 'center');
    });
  }));
  for (let i = 0; i < 4; i++) g.add(box(0.22, 0.08, 0.26, MAT.chip, -0.54 + i * 0.36, 0.2, 0));
  for (const z of [-0.635, 0.635]) g.add(at(pinHeader(6, true), 0, -0.25, z));
  return g;
}

// ---------- Daya & proteksi ----------

export function solarPanel() {
  // Panel surya mini 6 V 1 W, epoksi, 12 sel (2 x 6).
  const g = new THREE.Group();
  const W = 11, D = 6;
  const top = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08,
    map: canvasTex(1100, 600, (c, w, h) => {
      c.fillStyle = '#121418';
      c.fillRect(0, 0, w, h);
      const cw = 170, ch = 255;
      for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) {
        const x = 35 + k * (cw + 4), y = 40 + r * (ch + 10);
        c.fillStyle = '#1b2f6b';
        c.fillRect(x, y, cw, ch);
        c.fillStyle = '#25408c';
        for (let i = 0; i < 12; i++) c.fillRect(x, y + 10 + i * 21, cw, 1);
        c.fillStyle = '#c9ccd1';
        c.fillRect(x + 55, y, 5, ch);
        c.fillRect(x + 112, y, 5, ch);
      }
      txt(c, '6V 1W', w - 40, h - 18, 22, '#9aa3b5', 'right');
    }),
  });
  const edge = std(0x0e0e0e, { roughness: 0.3 });
  g.add(mesh(new THREE.BoxGeometry(W, 0.3, D), [edge, edge, top, std(0x7a5a2a), edge, edge], 0, 0.15, 0));
  g.add(box(1.4, 0.2, 1.0, MAT.white, 0, -0.1, -1.6));
  return g;
}

export function j5019() {
  // Modul J5019: charger TP4056 + boost MT3608, port USB-C.
  const g = new THREE.Group();
  g.add(pcb(3.3, 1.8, 0x1f4f9a, (c, w, h) => {
    txt(c, 'B+', w - 34, 34, 12);
    txt(c, 'B-', w - 34, 70, 12);
    txt(c, 'OUT+', w - 50, 112, 11);
    txt(c, 'OUT-', w - 50, 150, 11);
    c.fillStyle = '#c9a54c';
    for (const y of [34, 70, 112, 150]) c.fillRect(w - 12, y - 8, 10, 16);
    for (const y of [18, 162]) c.fillRect(14, y - 6, 12, 12);
    txt(c, 'IN+', 32, 18, 10);
    txt(c, 'IN-', 32, 162, 10);
  }));
  g.add(mesh(new RoundedBoxGeometry(0.75, 0.32, 0.9, 2, 0.12), MAT.metal, -1.35, 0.32, 0));
  g.add(box(0.5, 0.12, 0.4, MAT.chip, -0.55, 0.22, 0.35));
  g.add(box(0.3, 0.1, 0.18, MAT.chip, 0.15, 0.21, -0.45));
  g.add(box(0.55, 0.35, 0.55, std(0x2b2b2b), 0.5, 0.33, 0.25));
  g.add(box(0.45, 0.3, 0.45, MAT.potBlue, 0.15, 0.31, 0.45), box(0.25, 0.04, 0.04, MAT.white, 0.15, 0.48, 0.45));
  const charge = at(smdLed(0xff2a2a), -0.6, 0.2, -0.55);
  const full = at(smdLed(0x2bd94b), -0.3, 0.2, -0.55);
  g.add(charge, full);
  g.userData.leds = { charge, full };
  return g;
}

export function battery18650() {
  // Sel 18650 bekas laptop di dudukan tunggal.
  const g = new THREE.Group();
  const hold = std(0x151515, { roughness: 0.5 });
  g.add(box(7.7, 0.3, 2.1, hold, 0, 0.15, 0));
  for (const x of [-3.7, 3.7]) g.add(box(0.3, 1.9, 2.1, hold, x, 0.95, 0));
  for (const z of [-0.98, 0.98]) g.add(box(7.1, 0.9, 0.15, hold, 0, 0.6, z));
  const spring = cyl(0.4, 0.55, MAT.metal, -3.25, 1.15, 0, 10);
  spring.rotation.z = Math.PI / 2;
  g.add(spring);
  const wrap = std(0xffffff, {
    roughness: 0.4,
    map: canvasTex(512, 256, (c, w, h) => {
      c.fillStyle = '#1f8a7a';
      c.fillRect(0, 0, w, h);
      txt(c, '18650  3.7V  Li-ion', w / 2, h / 2, 34, '#f2f2f2', 'center', Math.PI / 2);
    }),
  });
  const cell = mesh(new THREE.CylinderGeometry(0.9, 0.9, 6.4, 28), [wrap, MAT.metal, MAT.metal], 0.2, 1.2, 0);
  cell.rotation.z = Math.PI / 2;
  const cap = cyl(0.35, 0.15, MAT.metal, 3.47, 1.2, 0, 16);
  cap.rotation.z = Math.PI / 2;
  g.add(cell, cap);
  return g;
}

export function diode1n4007() {
  // Dioda 1N4007: badan hitam, gelang perak di sisi katoda. Sumbu x.
  const g = new THREE.Group();
  for (const [r, h, m, x] of [[0.03, 2.2, MAT.metal, 0], [0.135, 0.52, MAT.chip, 0], [0.138, 0.08, MAT.metal, 0.19]]) {
    const c = cyl(r, h, m, x, 0, 0, 14);
    c.rotation.z = Math.PI / 2;
    g.add(c);
  }
  return g;
}

export function elco470() {
  // Elco 470 uF / 16 V, 10 x 13 mm, tegak.
  const g = new THREE.Group();
  const sleeve = std(0xffffff, {
    roughness: 0.35,
    map: canvasTex(512, 160, (c, w, h) => {
      c.fillStyle = '#16213d';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#9aa3b5';
      c.fillRect(0, 0, 90, h);
      for (let y = 18; y < h; y += 36) txt(c, '-', 45, y, 30, '#16213d', 'center');
      txt(c, '470uF 16V', 300, h / 2, 30, '#d9dee8', 'center', -Math.PI / 2);
    }),
  });
  const topMat = std(0xffffff, {
    metalness: 0.8, roughness: 0.3,
    map: canvasTex(64, 64, (c) => {
      c.fillStyle = '#c9ccd1';
      c.fillRect(0, 0, 64, 64);
      c.strokeStyle = '#7d8187';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(32, 6); c.lineTo(32, 58); c.moveTo(32, 32); c.lineTo(8, 50); c.moveTo(32, 32); c.lineTo(56, 50);
      c.stroke();
    }),
  });
  g.add(mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.3, 24), [sleeve, topMat, MAT.chip], 0, 0.65 + 0.2, 0));
  sleeve.map.wrapS = THREE.RepeatWrapping;
  sleeve.map.offset.x = 0.088;
  // Kaki + di -z, kaki - (sisi garis) di +z.
  for (const z of [-0.125, 0.125]) g.add(cyl(0.03, 0.5, MAT.metal, 0, 0, z, 6));
  return g;
}

export function breadboard() {
  // Breadboard half-size 400 titik. Origin di dasar, permukaan atas y = 0,85.
  const top = std(0xffffff, {
    roughness: 0.6,
    map: canvasTex(830, 550, (c, w, h) => {
      const X = (x) => w / 2 + x * 100, Z = (z) => h / 2 + z * 100;
      c.fillStyle = '#f1efe8';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#d8d4c8';
      c.fillRect(0, Z(-0.2), w, 40);
      c.fillStyle = '#3a3a3a';
      for (let col = 1; col <= 30; col++) for (const r of Object.keys(ROWZ)) {
        const p = BB.hole(col, r);
        c.fillRect(X(p.x) - 4.5, Z(p.z) - 4.5, 9, 9);
      }
      for (const rail of Object.keys(RAILZ)) for (let sl = 0; sl <= 28; sl++) {
        if (sl % 6 === 5) continue;
        const p = BB.rail(sl, rail);
        c.fillRect(X(p.x) - 4.5, Z(p.z) - 4.5, 9, 9);
      }
      for (const [z, col] of [[-2.47, '#c62828'], [-1.88, '#2459c4'], [1.88, '#2459c4'], [2.47, '#c62828']]) {
        c.fillStyle = col;
        c.fillRect(X(-3.7), Z(z) - 1.5, 740, 3);
      }
      'abcdefghij'.split('').forEach((r) => txt(c, r, X(-3.95), Z(ROWZ[r]), 11, '#777', 'center'));
    }),
  });
  const side = std(0xf1efe8, { roughness: 0.6 });
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(8.3, 0.85, 5.5), [side, side, top, side, side, side], 0, 0.425, 0));
  return g;
}

const ROWZ = { a: -1.397, b: -1.143, c: -0.889, d: -0.635, e: -0.381, f: 0.381, g: 0.635, h: 0.889, i: 1.143, j: 1.397 };
const RAILZ = { 'top+': -2.3, 'top-': -2.05, 'bot-': 2.05, 'bot+': 2.3 };
// Titik lubang breadboard (lokal): kolom 1..30, baris a..j, slot rel 0..28 (kelipatan 6 dikurangi 1 = celah).
export const BB = {
  hole: (col, row) => new THREE.Vector3((col - 15.5) * 0.254, 0.85, ROWZ[row]),
  rail: (slot, rail) => new THREE.Vector3((slot - 14) * 0.254, 0.85, RAILZ[rail]),
};

// ---------- Maket DIY ----------

export function clearBox(w, h, d) {
  // Wadah thinwall bening: material tembus, klik diteruskan ke isinya.
  const g = new THREE.Group();
  const m = new THREE.MeshPhysicalMaterial({ color: 0xe8f2f7, roughness: 0.08, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  shell.position.y = h / 2;
  shell.userData.passThrough = true;
  shell.renderOrder = 2;
  const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.25, d + 0.4), new THREE.MeshPhysicalMaterial({ color: 0xe8f2f7, roughness: 0.2, transparent: true, opacity: 0.35, depthWrite: false }));
  rim.position.y = h;
  rim.userData.passThrough = true;
  rim.renderOrder = 2;
  g.add(shell, rim);
  return g;
}

export function controlUnit() {
  // Casing "AI Control Unit": LCD, LED status biru, kenop potensiometer.
  const g = new THREE.Group();
  const W = 14, H = 11, D = 9;
  g.add(mesh(new RoundedBoxGeometry(W, H, D, 4, 0.6), std(0xeeeeea, { roughness: 0.45 }), 0, H / 2, 0));
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.3), std(0xffffff, {
    map: canvasTex(700, 130, (c, w, h) => {
      c.fillStyle = '#f7f7f4';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#c8c8c2';
      c.lineWidth = 4;
      c.strokeRect(2, 2, w - 4, h - 4);
      txt(c, 'AI Control Unit', w / 2, h / 2 + 2, 62, '#1b2a44', 'center');
    }),
  }));
  plate.position.set(0, 9.4, D / 2 + 0.02);
  g.add(plate);
  return g;
}

export function canTank() {
  // Tangki air dari kaleng bekas. shell bisa dibuat tembus agar pompa terlihat.
  const g = new THREE.Group();
  const R = 5.5, H = 11;
  const shellMat = std(0xd5d8dc, { metalness: 0.85, roughness: 0.32, side: THREE.DoubleSide, transparent: true, opacity: 1 });
  const shell = mesh(new THREE.CylinderGeometry(R, R, H, 40, 1, true), shellMat, 0, H / 2, 0);
  const bottom = cyl(R, 0.1, shellMat, 0, 0.05, 0, 40);
  const rims = [0.25, 3.5, 7.5, H - 0.2].map((y) => mesh(new THREE.TorusGeometry(R + 0.02, 0.12, 6, 48).rotateX(Math.PI / 2), shellMat, 0, y, 0));
  const lid = cyl(R + 0.15, 0.3, shellMat, 0, H + 0.15, 0, 40);
  const handle = cyl(0.6, 0.5, shellMat, 0, H + 0.55, 0, 16);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.6), std(0xffffff, {
    transparent: true,
    map: canvasTex(480, 260, (c, w, h) => {
      c.fillStyle = '#fbfbf8';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#9a9a92';
      c.lineWidth = 6;
      c.strokeRect(3, 3, w - 6, h - 6);
      txt(c, 'Water', w / 2, 90, 68, '#222', 'center');
      txt(c, 'Tank', w / 2, 172, 68, '#222', 'center');
    }),
  }));
  label.position.set(0, 6.5, R + 0.05);
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(R - 0.15, R - 0.15, 7, 40),
    new THREE.MeshPhysicalMaterial({ color: 0x4f9fd6, roughness: 0.1, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  water.position.y = 3.6;
  g.add(shell, bottom, ...rims, lid, handle, label, water);
  const fade = [shell, bottom, ...rims, lid, handle, label];
  g.userData.reveal = (on) => {
    for (const m of fade) {
      m.material.opacity = on ? 0.18 : 1;
      m.material.depthWrite = !on;
      m.userData.passThrough = on;
    }
  };
  return g;
}

// ---------- Data part (dari Blueprint PDF, Opsi A) ----------

export const PART_INFO = {
  esp32: {
    name: 'ESP32 DevKit V1',
    cat: 'Mikrokontroler',
    spec: ['Harga: Rp65.900 sampai Rp89.000', 'Wi-Fi dan dukungan TinyML'],
    notes: [
      'Pilih ESP32 jika membutuhkan Wi-Fi atau TinyML.',
      'Menjalankan Zero-Order Sugeno Fuzzy Logic dalam C++ murni (sekitar 40 baris, tanpa pustaka eksternal).',
      'Matikan fitur Wi-Fi saat demo luring agar tidak reboot saat pompa menyala (brownout).',
      'Wi-Fi bawaan mengirim telemetri MQTT lewat WebSocket aman (wss) ke broker publik untuk dashboard jarak jauh.',
    ],
  },
  soil: {
    name: 'Capacitive Soil Moisture V1.2/V2.0',
    cat: 'Sensor',
    spec: ['Keluaran analog (AOUT)'],
    notes: [
      'Wajib tipe kapasitif karena tahan korosi dibanding tipe YL-69.',
      'Kalibrasi ulang SOIL_DRY_ADC (tanah kering) dan SOIL_WET_ADC (tanah basah) sebelum demo.',
    ],
  },
  dht11: {
    name: 'DHT11',
    cat: 'Sensor',
    spec: ['Suhu dan kelembapan udara'],
    notes: ['Membaca suhu/kelembapan udara sebagai masukan logika fuzzy.'],
  },
  rain: {
    name: 'Raindrop LM393',
    cat: 'Sensor',
    spec: ['Papan hujan + modul komparator LM393'],
    notes: ['Mendeteksi hujan. Penyiraman dibatalkan otomatis saat hujan terdeteksi.', 'Uji di depan penguji dengan botol semprotan mini.'],
  },
  pump: {
    name: 'Pompa celup mini DC 3 sampai 5 V',
    cat: 'Aktuator',
    spec: ['Debit 80 sampai 120 L/jam', 'Arus mula 400 sampai 600 mA'],
    notes: [
      'Tidak punya katup satu arah: air dari tangki bertiang bisa terus mengalir (efek sifon).',
      'Solusi sifon: lubang jarum 0,8 sampai 1 mm di puncak lengkungan selang dalam tangki, di atas permukaan air.',
    ],
  },
  relay: {
    name: 'Relay 1-Channel 5 V Optocoupler',
    cat: 'Aktuator',
    spec: ['Mengendalikan pompa dari pin ESP32'],
    notes: ['LED hijau modul menyala saat relay aktif.'],
  },
  lcd: {
    name: 'LCD 16x2 I2C biru',
    cat: 'Antarmuka',
    spec: ['Antarmuka I2C (backpack di belakang)'],
    notes: ['Bekerja di 5 V, butuh level shifter BSS138 agar aman bagi pin 3,3 V ESP32.'],
  },
  led: {
    name: 'LED biru + resistor 220 ohm',
    cat: 'Antarmuka',
    spec: ['Indikator status'],
    notes: ['Di simulasi ini LED menyala selama pompa menyiram.'],
  },
  pot: {
    name: 'Potensiometer 10 k',
    cat: 'Antarmuka',
    spec: ['10 kilo-ohm'],
    notes: [],
  },
  bss138: {
    name: 'Logic Level Shifter BSS138',
    cat: 'Antarmuka',
    spec: ['4 kanal, HV 5 V / LV 3,3 V'],
    notes: ['Khusus ESP32: menjaga komunikasi I2C LCD 5 V tetap aman bagi pin 3,3 V.'],
  },
  solar: {
    name: 'Panel surya mini 6 V 1 W',
    cat: 'Daya',
    spec: ['6 V, 1 W'],
    notes: [
      'Cahaya ruangan 300 sampai 500 lux hanya menghasilkan kurang dari 1 mA, jauh di bawah kebutuhan sistem (sekitar 105 mA siaga, sekitar 375 mA menyiram).',
      'Gunakan senter HP jika penguji ingin melihat indikator pengisian surya menyala.',
    ],
  },
  j5019: {
    name: 'Modul J5019 (TP4056 + MT3608)',
    cat: 'Daya',
    spec: ['Pengisi baterai + penaik tegangan'],
    notes: ['LED merah menyala saat mengisi.'],
  },
  battery: {
    name: 'Baterai 18650 bekas laptop (teruji)',
    cat: 'Daya',
    spec: ['Daya tahan sekitar 8,5 jam saat penuh'],
    notes: ['Isi penuh via USB-C sebelum ujian, matikan saklar beban saat mengecas.'],
  },
  diode: {
    name: 'Dioda 1N4007',
    cat: 'Proteksi',
    spec: ['Dipasang paralel terbalik pada kaki pompa'],
    notes: ['Komponen proteksi wajib: mencegah lonjakan arus pompa merusak atau me-reset mikrokontroler.'],
  },
  elco: {
    name: 'Elco 470 uF / 16 V',
    cat: 'Proteksi',
    spec: ['Dipasang di rel 5 V'],
    notes: ['Menahan turunnya tegangan saat arus mula pompa 400 sampai 600 mA.'],
  },
  hose: {
    name: 'Selang aerator 4 mm + konektor T/L',
    cat: 'Perpipaan',
    spec: ['Beli di toko akuarium terdekat'],
    notes: ['Warna selang mengikuti foto referensi maket.'],
  },
  tank: {
    name: 'Tangki air (kaleng/botol bekas)',
    cat: 'Maket DIY',
    spec: ['Di atas menara kayu'],
    notes: ['Pilih komponen ini untuk melihat pompa celup di dalamnya.'],
  },
  mcubox: {
    name: 'Kotak MCU (wadah thinwall bening)',
    cat: 'Maket DIY',
    spec: ['Berisi ESP32, relay, level shifter, J5019, 18650, dioda, elco'],
    notes: [],
  },
  casing: {
    name: 'Casing AI Control Unit',
    cat: 'Maket DIY',
    spec: ['Menampung LCD, LED status, dan kenop'],
    notes: [],
  },
};

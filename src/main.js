import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildScene } from './scene.js';
import { PART_INFO, setLed } from './parts.js';
import { wateringSeconds } from './fuzzy.js';
import mqtt from 'mqtt';
import { BROKER_URL, topicFor, isDeviceId, encode, decode } from './telemetry.js';
import './style.css';

const $ = (s) => document.querySelector(s);
const canvas = $('#view');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd9d4cc);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(45, 1, 0.3, 800);
camera.position.set(-26, 50, 70);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 4, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 3;
controls.maxDistance = 180;

scene.add(new THREE.HemisphereLight(0xffffff, 0x6b5a45, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 2.3);
sun.position.set(30, 60, 28);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 40, bottom: -40, near: 1, far: 160 });
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.03;
scene.add(sun);

const W = buildScene(scene);
// Layar sempit (ponsel) butuh kamera lebih jauh agar maket muat.
camera.position.sub(controls.target).multiplyScalar(THREE.MathUtils.clamp(1.6 / (innerWidth / innerHeight), 1, 2.4)).add(controls.target);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- Daftar komponen ----------
const list = $('#part-list');
const buttons = {};
let lastCat = '';
for (const [id, info] of Object.entries(PART_INFO)) {
  if (!W.parts[id]) continue;
  if (info.cat !== lastCat) {
    list.insertAdjacentHTML('beforeend', `<h3>${info.cat}</h3>`);
    lastCat = info.cat;
  }
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = info.name;
  b.setAttribute('aria-pressed', 'false');
  b.onclick = () => select(id);
  list.append(b);
  buttons[id] = b;
}
if (matchMedia('(max-width: 720px)').matches) for (const d of document.querySelectorAll('details')) d.open = false;

// ---------- Seleksi & fokus kamera ----------
const pickables = Object.values(W.parts).flat();
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let selected = null, helper = null, tween = null;

function partAt(x, y) {
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  let fallback = null;
  for (const h of ray.intersectObjects(pickables, true)) {
    let o = h.object;
    while (o && !o.userData.part) o = o.parent;
    if (!o) continue;
    if (h.object.userData.passThrough) fallback ??= o.userData.part;
    else return o.userData.part;
  }
  return fallback;
}

function select(id) {
  if (helper) scene.remove(helper);
  helper = null;
  if (selected) buttons[selected].setAttribute('aria-pressed', 'false');
  selected = id;
  W.tank.userData.reveal(id === 'pump' || id === 'tank');
  const info = $('#info');
  if (!id) {
    info.hidden = true;
    return;
  }
  buttons[id].setAttribute('aria-pressed', 'true');
  const b3 = new THREE.Box3();
  for (const o of W.parts[id]) b3.expandByObject(o);
  helper = new THREE.Box3Helper(b3, 0xff9f1a);
  scene.add(helper);

  const p = PART_INFO[id];
  info.querySelector('.cat').textContent = p.cat;
  info.querySelector('h2').textContent = p.name;
  info.querySelector('.spec').replaceChildren(...p.spec.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  info.querySelector('.notes').replaceChildren(...p.notes.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  info.hidden = false;

  const center = b3.getCenter(new THREE.Vector3());
  const dist = Math.max(b3.getSize(new THREE.Vector3()).length() * 1.7, 6);
  const dir = camera.position.clone().sub(controls.target).normalize();
  if (dir.y < 0.35) dir.setY(0.35).normalize();
  tween = { t: 0, c0: camera.position.clone(), t0: controls.target.clone(), c1: center.clone().addScaledVector(dir, dist), t1: center };
}

controls.addEventListener('start', () => (tween = null));
$('#info .close').onclick = () => select(null);
addEventListener('keydown', (e) => e.key === 'Escape' && select(null));

let down = null;
canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
canvas.addEventListener('pointerup', (e) => {
  if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) select(partAt(e.clientX, e.clientY));
  down = null;
});
const tip = $('#tip');
let hoverEv = null;
canvas.addEventListener('pointermove', (e) => (hoverEv = e.pointerType === 'mouse' ? e : null));
canvas.addEventListener('pointerleave', () => (hoverEv = null, (tip.hidden = true)));

// ---------- Skenario & simulasi ----------
const S = { moisture: 45, temp: 28, raining: false, torch: false, wifi: true, pumpLeft: 0, decision: 0, evalIn: 1 };
const toggle = (btn, key, after) => ($(btn).onclick = (e) => {
  S[key] = !S[key];
  e.currentTarget.setAttribute('aria-pressed', String(S[key]));
  after?.(S[key]);
});
$('#dry').onclick = () => ((S.moisture = 12), (S.evalIn = 0));
$('#wet').onclick = () => ((S.moisture = 88), (S.evalIn = 0));
toggle('#rain', 'raining', () => (S.evalIn = 0));
toggle('#torch', 'torch', W.setTorch);
$('#temp').oninput = (e) => ($('#temp-out').textContent = S.temp = +e.target.value);

// ---------- Wi-Fi ESP32 + dashboard MQTT ----------
// ESP32 dan dashboard memakai koneksi terpisah, seperti alat di kebun dan HP pengelola.
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const ownId = isDeviceId(store.get('iotsim-id')) ? store.get('iotsim-id') : [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, '0')).join('');
store.set('iotsim-id', ownId);
const asked = new URLSearchParams(location.search).get('pantau');
const watchId = isDeviceId(asked) ? asked : ownId;
// Dibuka dari link pantau: dashboard yang dicari, jadi panelnya dibuka meski di layar ponsel.
if (watchId !== ownId) $('#sim-panel').open = true;
const shareUrl = new URL(location.href);
shareUrl.search = `?pantau=${ownId}`;
shareUrl.hash = '';
$('#share').value = shareUrl.href;
$('#copy').onclick = () => {
  $('#share').select();
  navigator.clipboard?.writeText(shareUrl.href).then(() => ($('#copy').textContent = 'Link tersalin'));
};

const net = { esp: 'Mati', dash: 'Menghubungkan', data: null };
const mqttOpts = { reconnectPeriod: 5000, connectTimeout: 10000 };
const track = (c, key) => {
  c.on('connect', () => (net[key] = 'Terhubung ke broker'));
  c.on('reconnect', () => (net[key] = 'Menghubungkan ulang'));
  c.on('offline', () => (net[key] = 'Terputus'));
  c.on('error', (e) => (net[key] = `Gagal: ${e.message}`));
};
let esp = null;
function setWifi(on) {
  esp?.end(true);
  esp = null;
  net.esp = 'Mati';
  if (!on) return;
  esp = mqtt.connect(BROKER_URL, mqttOpts);
  track(esp, 'esp');
}
toggle('#wifi', 'wifi', setWifi);
setWifi(S.wifi);
// retain: dashboard yang baru dibuka langsung menerima data terakhir.
setInterval(() => esp?.connected && esp.publish(topicFor(ownId), encode(S), { retain: true }), 2000);

const dash = mqtt.connect(BROKER_URL, mqttOpts);
track(dash, 'dash');
dash.on('connect', () => dash.subscribe(topicFor(watchId)));
dash.on('message', (_topic, payload) => {
  const d = decode(payload.toString());
  if (d) net.data = d;
});

const dashRows = Object.fromEntries(['Koneksi dashboard', 'Perangkat dipantau', 'Kelembapan tanah', 'Suhu udara', 'Hujan', 'Keputusan fuzzy', 'Pompa', 'Data terakhir'].map((k) => {
  const dt = Object.assign(document.createElement('dt'), { textContent: k });
  const dd = document.createElement('dd');
  $('#dash').append(dt, dd);
  return [k, dd];
}));
function renderDash() {
  const d = net.data;
  const age = d && Math.max(0, Math.round((Date.now() - d.t) / 1000));
  const rows = {
    'Koneksi dashboard': net.dash,
    'Perangkat dipantau': watchId === ownId ? `${watchId} (perangkat ini)` : watchId,
    'Kelembapan tanah': d ? `${d.tanah}%` : '-',
    'Suhu udara': d ? `${d.suhu} °C` : '-',
    'Hujan': d ? (d.hujan ? 'Terdeteksi' : 'Tidak') : '-',
    'Keputusan fuzzy': d ? (d.hujan ? 'Dibatalkan (hujan)' : d.durasi ? `Siram ${d.durasi} detik` : 'Tidak menyiram') : '-',
    'Pompa': d ? (d.pompa ? 'Menyala' : 'Mati') : '-',
    // shortcut: umur data memakai jam perangkat pengirim, bisa meleset bila jam kedua perangkat berbeda.
    'Data terakhir': !d ? 'Belum ada data' : age > 10 ? `${age} detik lalu, perangkat berhenti mengirim` : `${age} detik lalu`,
  };
  for (const [k, v] of Object.entries(rows)) if (dashRows[k].textContent !== v) dashRows[k].textContent = v;
}

function step(dt) {
  // Laju kering/basah hanya untuk visual maket, bukan data terukur.
  S.moisture += S.raining ? 1.2 * dt : -(0.25 + Math.max(0, S.temp - 25) * 0.04) * dt;
  if (S.raining) S.pumpLeft = 0;
  if (S.pumpLeft > 0) {
    S.pumpLeft -= dt;
    S.moisture += 5 * dt;
  } else if ((S.evalIn -= dt) <= 0) {
    S.evalIn = 3;
    S.decision = wateringSeconds(S.moisture, S.temp, S.raining);
    S.pumpLeft = S.decision;
  }
  S.moisture = THREE.MathUtils.clamp(S.moisture, 0, 100);
}

const dry = new THREE.Color(0xc29d72), wetC = new THREE.Color(0x3e2a1c);
const statusEl = $('#status');
let lastStatus = '';
function render(t, dt) {
  const on = S.pumpLeft > 0;
  const m = Math.round(S.moisture);
  W.soilMat.color.lerpColors(dry, wetC, S.moisture / 100);
  W.lcd(`Moisture: ${m}%`, `T:${S.temp}C ${S.raining ? 'Rain:SKIP' : on ? 'Water:ON' : 'Water:OFF'}`);
  W.statusLed(on);
  setLed(W.leds.espPower, true);
  setLed(W.leds.relayPwr, true);
  setLed(W.leds.relayAct, on);
  setLed(W.leds.rainPwr, true);
  setLed(W.leds.rainDo, S.raining);
  setLed(W.leds.charge, S.torch);
  W.drops(t, on);
  W.rain(dt, S.raining);

  const rows = [
    ['Kelembapan tanah', `${m}%`],
    ['Suhu udara (DHT11)', `${S.temp} °C`],
    ['Hujan (LM393)', S.raining ? 'Terdeteksi' : 'Tidak'],
    ['Keputusan fuzzy', S.raining ? 'Dibatalkan (hujan)' : S.decision ? `Siram ${S.decision} detik` : 'Tidak menyiram'],
    ['Pompa', on ? `Menyala, sisa ${(Math.ceil(S.pumpLeft * 10) / 10).toFixed(1).replace('.', ',')} s` : 'Mati'],
    ['Arus sistem', on ? 'Sekitar 375 mA (menyiram)' : 'Sekitar 105 mA (siaga)'],
    ['Panel surya', S.torch ? 'Indikator pengisian menyala' : 'Kurang dari 1 mA (cahaya ruangan)'],
    ['Wi-Fi ESP32 (MQTT)', net.esp],
  ];
  const html = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  if (html !== lastStatus) statusEl.innerHTML = lastStatus = html;
  renderDash();
}

const timer = new THREE.Timer();
timer.connect(document);
renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.1);
  step(dt);
  render(timer.getElapsed(), dt);
  if (tween) {
    tween.t = Math.min(1, tween.t + dt / 0.7);
    const k = tween.t * tween.t * (3 - 2 * tween.t);
    camera.position.lerpVectors(tween.c0, tween.c1, k);
    controls.target.lerpVectors(tween.t0, tween.t1, k);
    if (tween.t === 1) tween = null;
  }
  if (hoverEv) {
    const id = partAt(hoverEv.clientX, hoverEv.clientY);
    canvas.style.cursor = id ? 'pointer' : '';
    tip.hidden = !id;
    if (id) {
      tip.textContent = PART_INFO[id].name;
      tip.style.left = hoverEv.clientX + 14 + 'px';
      tip.style.top = hoverEv.clientY + 14 + 'px';
    }
    hoverEv = null;
  }
  controls.update();
  renderer.render(scene, camera);
});

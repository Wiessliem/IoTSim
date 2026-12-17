// Telemetri MQTT: ESP32 (simulasi) mengirim data ke broker publik, dashboard membacanya.
export const BROKER_URL = 'wss://broker.hivemq.com:8884/mqtt';
export const topicFor = (id) => `iotsim/kebun/${id}/telemetri`;
export const isDeviceId = (id) => /^[0-9a-f]{8}$/.test(id ?? '');

export function encode(s) {
  return JSON.stringify({ t: Date.now(), tanah: Math.round(s.moisture), suhu: s.temp, hujan: s.raining, durasi: s.decision, pompa: s.pumpLeft > 0 });
}

// Broker publik: siapa pun bisa menulis ke topik, jadi setiap pesan divalidasi sebelum ditampilkan.
export function decode(text) {
  if (typeof text !== 'string' || text.length > 512) return null;
  let d;
  try {
    d = JSON.parse(text);
  } catch {
    return null;
  }
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const ok = d && typeof d === 'object'
    && num(d.t, 0, 8.64e15)
    && num(d.tanah, 0, 100)
    && num(d.suhu, 0, 50)
    && typeof d.hujan === 'boolean'
    && [0, 2, 4, 6].includes(d.durasi)
    && typeof d.pompa === 'boolean';
  return ok ? { t: d.t, tanah: d.tanah, suhu: d.suhu, hujan: d.hujan, durasi: d.durasi, pompa: d.pompa } : null;
}

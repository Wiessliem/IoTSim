import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode, isDeviceId, topicFor } from './telemetry.js';

test('encode lalu decode mengembalikan data yang sama', () => {
  const d = decode(encode({ moisture: 44.6, temp: 28, raining: false, decision: 4, pumpLeft: 2.5 }));
  assert.deepEqual({ ...d, t: 0 }, { t: 0, tanah: 45, suhu: 28, hujan: false, durasi: 4, pompa: true });
});

test('pesan palsu atau rusak ditolak', () => {
  const ok = { t: 1, tanah: 50, suhu: 30, hujan: false, durasi: 2, pompa: false };
  for (const bad of [
    'bukan json', '"teks"', 'null', '[]',
    JSON.stringify({ ...ok, tanah: 150 }),
    JSON.stringify({ ...ok, durasi: 60 }),
    JSON.stringify({ ...ok, suhu: '<img src=x onerror=alert(1)>' }),
    JSON.stringify({ ...ok, pompa: 'true' }),
    JSON.stringify({ ...ok, pad: 'x'.repeat(600) }),
  ]) assert.equal(decode(bad), null, bad.slice(0, 60));
  assert.ok(decode(JSON.stringify(ok)));
});

test('ID perangkat hanya 8 digit heksadesimal', () => {
  assert.ok(isDeviceId('a1b2c3d4'));
  for (const bad of ['', 'A1B2C3D4', 'a1b2c3', 'a1b2c3d4/#', null]) assert.equal(isDeviceId(bad), false);
  assert.equal(topicFor('a1b2c3d4'), 'iotsim/kebun/a1b2c3d4/telemetri');
});

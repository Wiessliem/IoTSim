import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wateringSeconds } from './fuzzy.js';

test('tanah kering + panas = siram 6 detik', () => assert.equal(wateringSeconds(15, 35, false), 6));
test('tanah kering + sejuk = siram 4 detik', () => assert.equal(wateringSeconds(15, 22, false), 4));
test('tanah sedang + sejuk = siram 2 detik', () => assert.equal(wateringSeconds(50, 22, false), 2));
test('tanah basah = tidak menyiram', () => assert.equal(wateringSeconds(85, 38, false), 0));
test('hujan membatalkan penyiraman', () => assert.equal(wateringSeconds(10, 38, true), 0));
test('output selalu 0/2/4/6', () => {
  for (let m = 0; m <= 100; m += 5) for (let t = 15; t <= 40; t += 1)
    assert.ok([0, 2, 4, 6].includes(wateringSeconds(m, t, false)), `m=${m} t=${t}`);
});

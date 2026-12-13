// Zero-Order Sugeno: kelembapan tanah (%), suhu udara (°C), status hujan -> durasi siram (detik).
const down = (x, a, b) => (x <= a ? 1 : x >= b ? 0 : (b - x) / (b - a));
const up = (x, a, b) => 1 - down(x, a, b);
const tri = (x, a, b, c) => Math.max(0, Math.min((x - a) / (b - a), (c - x) / (c - b)));

export function wateringSeconds(moisture, temp, raining) {
  if (raining) return 0;
  const kering = down(moisture, 30, 50);
  const sedang = tri(moisture, 30, 50, 70);
  const basah = up(moisture, 50, 70);
  const sejuk = down(temp, 25, 32);
  const panas = up(temp, 25, 32);
  const rules = [
    [Math.min(kering, panas), 6],
    [Math.min(kering, sejuk), 4],
    [Math.min(sedang, panas), 4],
    [Math.min(sedang, sejuk), 2],
    [basah, 0],
  ];
  const w = rules.reduce((s, [a]) => s + a, 0);
  const z = rules.reduce((s, [a, out]) => s + a * out, 0) / w;
  // Output maket dibatasi ke 0, 2, 4, atau 6 detik.
  return Math.round(z / 2) * 2;
}

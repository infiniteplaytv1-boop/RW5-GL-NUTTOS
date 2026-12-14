import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyVirtualKey,
  chunkGattPayload,
  computeHoneycombSlot,
  createSpring,
  decodeGattFrame,
  elasticOverscroll,
  encodeGattFrame,
  evalWatchfaceLua,
  formatPaceMinPerKm,
  formatWatchTimeHHMM,
  getAndroidBlePermissions,
  haversineMeters,
  RW5_CMD,
  setSpringTarget,
  stepExerciseGpsPosition,
  stepSpring,
} from './rw5Engine';

test('spring physics converges smoothly to target', () => {
  let s = setSpringTarget(createSpring(0, 300, 26, 1), 100);
  for (let i = 0; i < 180; i++) {
    s = stepSpring(s, 1 / 60);
  }
  assert.equal(s.settled, true);
  assert.ok(Math.abs(s.value - 100) < 0.05);
  const ov = elasticOverscroll(140, 100, 0.55);
  assert.ok(ov > 0 && ov < 100);
});

test('honeycomb spatial layout places center slot larger than outer ring', () => {
  const center = computeHoneycombSlot(0, 0, 0);
  const ring1 = computeHoneycombSlot(1, 0, 0);
  assert.equal(center.x, 216);
  assert.equal(center.y, 257);
  assert.ok(center.scale > ring1.scale);
});

test('Lua watchface sandbox permits safe formulas and blocks dangerous calls', () => {
  const env = {
    hour: 10,
    minute: 24,
    second: 5,
    batteryPct: 86,
    steps: 6840,
    heartRate: 68,
    tempC: 21,
    weatherCond: 'Clear',
  };
  const ok = evalWatchfaceLua('sub="ring_pct" calc(steps / 100)', env);
  assert.equal(ok.valid, true);
  assert.equal(ok.sandboxBlocked, false);
  assert.match(ok.subText, /GOAL 68% · 68\.4/);

  const blocked = evalWatchfaceLua('os.execute("reboot")', env);
  assert.equal(blocked.valid, false);
  assert.equal(blocked.sandboxBlocked, true);

  const infinite = evalWatchfaceLua('while true do end', env);
  assert.equal(infinite.valid, false);
  assert.equal(infinite.sandboxBlocked, true);
});

test('BLE GATT framing, CRC32 corruption detection, and chunk reassembly', () => {
  const packet = encodeGattFrame({
    seq: 9,
    cmd: RW5_CMD.SET_BRIGHTNESS,
    payload: new Uint8Array([82]),
  });
  const decoded = decodeGattFrame(packet);
  assert.ok(decoded !== null);
  assert.equal(decoded.seq, 9);
  assert.equal(decoded.payload[0], 82);

  const corrupted = new Uint8Array(packet);
  corrupted[corrupted.length - 1] ^= 0xff;
  assert.equal(decodeGattFrame(corrupted), null);

  const payload = new Uint8Array(500);
  for (let i = 0; i < payload.length; i++) payload[i] = i % 251;
  const chunks = chunkGattPayload(RW5_CMD.RPK_CHUNK, payload, 1);
  assert.equal(chunks.length, 3);
  const reassembled = new Uint8Array(500);
  let offset = 0;
  for (const c of chunks) {
    const f = decodeGattFrame(c);
    assert.ok(f !== null);
    reassembled.set(f.payload, offset);
    offset += f.payload.length;
  }
  assert.deepEqual(reassembled, payload);
});

test('Android BLE permissions branch cleanly between API 24 and API 31+', () => {
  const nougat = getAndroidBlePermissions(24);
  assert.equal(nougat.requiresLocationServices, true);
  assert.ok(nougat.permissions.includes('ACCESS_FINE_LOCATION'));

  const android13 = getAndroidBlePermissions(33);
  assert.equal(android13.requiresLocationServices, false);
  assert.ok(android13.permissions.includes('BLUETOOTH_SCAN (neverForLocation)'));
});

test('GPS Haversine distance, pace, Morocco route stepping, alarm formatting & virtual keyboard', () => {
  const dist = haversineMeters(
    { lat: 33.5731, lng: -7.5898 },
    { lat: 34.0209, lng: -6.8416 }
  );
  // Casablanca to Rabat ~ 85-90 km
  assert.ok(dist > 80000 && dist < 95000);
  assert.equal(formatPaceMinPerKm(1000, 600), '10:00 /km');

  const step = stepExerciseGpsPosition('marrakech-koutoubia', 'Walk', 4);
  assert.ok(step.point.lat > 31 && step.point.lng < -7);
  assert.ok(step.speedMps > 1);

  assert.equal(formatWatchTimeHHMM(25, -5), '01:55');
  let txt = applyVirtualKey('', 'u');
  txt = applyVirtualKey(txt, 'n');
  txt = applyVirtualKey(txt, 'a');
  txt = applyVirtualKey(txt, 'SPACE');
  txt = applyVirtualKey(txt, 'BACKSPACE');
  assert.equal(txt, 'una');
});

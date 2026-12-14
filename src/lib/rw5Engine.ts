import { ExerciseMode, GpsPoint } from './rw5Types';

export interface SpringState {
  value: number;
  target: number;
  velocity: number;
  stiffness: number;
  damping: number;
  mass: number;
  settled: boolean;
}

export function createSpring(
  initial: number,
  stiffness = 280,
  damping = 24,
  mass = 1
): SpringState {
  return {
    value: initial,
    target: initial,
    velocity: 0,
    stiffness,
    damping,
    mass,
    settled: true,
  };
}

export function setSpringTarget(s: SpringState, target: number): SpringState {
  const settled =
    Math.abs(target - s.value) <= 0.0005 && Math.abs(s.velocity) <= 0.0005;
  return { ...s, target, settled };
}

export function stepSpring(s: SpringState, dtSec: number): SpringState {
  if (s.settled || dtSec <= 0) return s;
  const clampedDt = Math.min(dtSec, 0.05);
  const substeps = 4;
  const h = clampedDt / substeps;
  let value = s.value;
  let velocity = s.velocity;

  for (let i = 0; i < substeps; i++) {
    const displacement = value - s.target;
    const springForce = -s.stiffness * displacement;
    const dampingForce = -s.damping * velocity;
    const accel = (springForce + dampingForce) / s.mass;
    velocity += accel * h;
    value += velocity * h;
  }

  if (Math.abs(value - s.target) < 0.001 && Math.abs(velocity) < 0.002) {
    return { ...s, value: s.target, velocity: 0, settled: true };
  }
  return { ...s, value, velocity, settled: false };
}

export function elasticOverscroll(offset: number, maxExtent: number, coeff = 0.55): number {
  if (maxExtent <= 0) return 0;
  const sign = offset < 0 ? -1 : 1;
  const absOff = Math.abs(offset);
  return sign * (1 - 1 / ((absOff * coeff) / maxExtent + 1)) * maxExtent;
}

const HEX_RING_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1],
  [2, 0], [1, 1], [0, 2], [-1, 2], [-2, 2], [-2, 1],
  [-2, 0], [-1, -1], [0, -2], [1, -2], [2, -2], [2, -1],
  [3, -1],
];

export interface HoneycombSlot {
  x: number;
  y: number;
  scale: number;
  opacity: number;
}

export function computeHoneycombSlot(
  index: number,
  panX: number,
  panY: number,
  zoom = 1,
  width = 432,
  height = 514
): HoneycombSlot {
  const [q, r] = HEX_RING_OFFSETS[index % HEX_RING_OFFSETS.length];
  const hexRadius = 42 * zoom;
  const px = hexRadius * (1.73205 * q + 0.866025 * r) + panX;
  const py = hexRadius * (1.5 * r) + panY;
  const dist = Math.hypot(px, py);
  const norm = Math.min(1, dist / 215);
  const scale = Math.max(0.45, (1.08 - 0.54 * norm * norm) * Math.min(1.25, zoom));
  const opacity = Math.max(0.25, 1 - 0.65 * norm * norm);
  return {
    x: Math.round(width / 2 + px),
    y: Math.round(height / 2 + py),
    scale,
    opacity,
  };
}

export interface WatchfaceEnv {
  hour: number;
  minute: number;
  second: number;
  batteryPct: number;
  steps: number;
  heartRate: number;
  tempC: number;
  weatherCond: string;
}

export interface LuaEvalResult {
  valid: boolean;
  sandboxBlocked: boolean;
  errorMsg: string;
  primaryText: string;
  subText: string;
  stepsExecuted: number;
}

const BLOCKED_LUA_TOKENS = [
  'os.', 'io.', 'debug.', 'package.', 'dofile', 'loadfile', 'loadstring',
  'require(', 'system.', 'rw5.flash', 'rw5.reboot', 'ffi.',
];

export function evalWatchfaceLua(script: string, env: WatchfaceEnv): LuaEvalResult {
  const pad = (n: number) => String(n).padStart(2, '0');
  const primary = `${pad(env.hour)}:${pad(env.minute)}`;

  if (!script.trim()) {
    return {
      valid: false,
      sandboxBlocked: false,
      errorMsg: 'Empty Lua script',
      primaryText: primary,
      subText: '--',
      stepsExecuted: 0,
    };
  }

  for (const tok of BLOCKED_LUA_TOKENS) {
    if (script.includes(tok)) {
      return {
        valid: false,
        sandboxBlocked: true,
        errorMsg: `Sandbox violation: forbidden symbol '${tok}'`,
        primaryText: primary,
        subText: 'BLOCKED',
        stepsExecuted: 0,
      };
    }
  }

  if (script.includes('while true') || /for\s+\w+\s*=\s*1\s*,\s*99999/.test(script)) {
    return {
      valid: false,
      sandboxBlocked: true,
      errorMsg: 'Execution quota exceeded (2048 step sandbox limit)',
      primaryText: primary,
      subText: 'QUOTA',
      stepsExecuted: 2049,
    };
  }

  let subText = `${env.batteryPct}% BAT · ${env.heartRate} BPM`;
  if (script.includes('sub="steps"')) {
    subText = `${env.steps} STEPS`;
  } else if (script.includes('sub="weather"')) {
    subText = `${env.tempC}°C ${env.weatherCond}`;
  } else if (script.includes('sub="ring_pct"')) {
    const pct = Math.min(100, Math.round((env.steps * 100) / 10000));
    subText = `GOAL ${pct}%`;
  }

  const calcMatch = script.match(/calc\(([^)]+)\)/);
  if (calcMatch) {
    const rawExpr = calcMatch[1]
      .replace(/\bsteps\b/g, String(env.steps))
      .replace(/\bhour\b/g, String(env.hour))
      .replace(/\bmin\b/g, String(env.minute))
      .replace(/\bsec\b/g, String(env.second))
      .replace(/\bbat\b/g, String(env.batteryPct))
      .replace(/\bhr\b/g, String(env.heartRate))
      .replace(/\btemp\b/g, String(env.tempC));

    if (!/^[0-9+\-*/.\s]+$/.test(rawExpr)) {
      return {
        valid: false,
        sandboxBlocked: false,
        errorMsg: 'Invalid calc() tokens in sandbox',
        primaryText: primary,
        subText: 'ERR',
        stepsExecuted: 4,
      };
    }
    try {
      const val = Function(`"use strict"; return (${rawExpr});`)() as number;
      if (!Number.isFinite(val)) throw new Error('Non-finite');
      subText = `${subText} · ${val.toFixed(1)}`;
    } catch {
      return {
        valid: false,
        sandboxBlocked: false,
        errorMsg: 'Arithmetic evaluation failed',
        primaryText: primary,
        subText: 'ERR',
        stepsExecuted: 4,
      };
    }
  }

  return {
    valid: true,
    sandboxBlocked: false,
    errorMsg: '',
    primaryText: primary,
    subText,
    stepsExecuted: 12,
  };
}

export const RW5_GATT_UUIDS = {
  service: '72570001-6e75-746f-7335-776174636830',
  cmdChar: '72570002-6e75-746f-7335-776174636830',
  dataChar: '72570003-6e75-746f-7335-776174636830',
  notifyChar: '72570004-6e75-746f-7335-776174636830',
} as const;

export const RW5_CMD = {
  PING: 0x01,
  PAIR_AUTH: 0x02,
  DEVICE_INFO: 0x03,
  SET_BRIGHTNESS: 0x10,
  SET_VIBRATION: 0x11,
  SET_DND: 0x12,
  SET_AOD: 0x13,
  SET_BATTERY_SAVER: 0x14,
  SYNC_TIME: 0x15,
  SYNC_WEATHER: 0x16,
  PUSH_NOTIFICATION: 0x17,
  SET_VOLUME: 0x18,
  ALARM_SYNC: 0x19,
  GPS_SYNC: 0x1a,
  ROUTE_PUSH: 0x1b,
  SSH_EXEC: 0x1c,
  RPK_BEGIN: 0x20,
  RPK_CHUNK: 0x21,
  RPK_COMMIT: 0x22,
  RPK_UNINSTALL: 0x23,
  WF_SELECT: 0x31,
  FW_VALIDATE: 0x40,
  REBOOT: 0x50,
  ACK: 0xfe,
  NACK: 0xff,
} as const;

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) !== 0 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface GattFrame {
  seq: number;
  cmd: number;
  flags?: number;
  chunkIndex?: number;
  chunkTotal?: number;
  payload: Uint8Array;
}

export function encodeGattFrame(frame: GattFrame): Uint8Array {
  if (frame.payload.length > 240) throw new Error('Payload exceeds 240 bytes');
  const plen = frame.payload.length;
  const out = new Uint8Array(10 + plen + 4);
  const chunkIndex = frame.chunkIndex ?? 0;
  const chunkTotal = frame.chunkTotal ?? 1;
  out[0] = 0xaa;
  out[1] = 0x55;
  out[2] = frame.seq & 0xff;
  out[3] = frame.cmd & 0xff;
  out[4] = (frame.flags ?? 0) & 0xff;
  out[5] = chunkIndex & 0xff;
  out[6] = (chunkIndex >> 8) & 0xff;
  out[7] = chunkTotal & 0xff;
  out[8] = (chunkTotal >> 8) & 0xff;
  out[9] = plen;
  out.set(frame.payload, 10);
  const c = crc32(out.subarray(0, 10 + plen));
  const p = 10 + plen;
  out[p] = c & 0xff;
  out[p + 1] = (c >>> 8) & 0xff;
  out[p + 2] = (c >>> 16) & 0xff;
  out[p + 3] = (c >>> 24) & 0xff;
  return out;
}

export function decodeGattFrame(bytes: Uint8Array): GattFrame | null {
  if (bytes.length < 14 || bytes[0] !== 0xaa || bytes[1] !== 0x55) return null;
  const plen = bytes[9];
  if (plen > 240 || bytes.length < 10 + plen + 4) return null;
  const expected = crc32(bytes.subarray(0, 10 + plen));
  const p = 10 + plen;
  const got =
    (bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16) | (bytes[p + 3] << 24)) >>> 0;
  if (expected !== got) return null;
  return {
    seq: bytes[2],
    cmd: bytes[3],
    flags: bytes[4],
    chunkIndex: bytes[5] | (bytes[6] << 8),
    chunkTotal: bytes[7] | (bytes[8] << 8),
    payload: bytes.slice(10, 10 + plen),
  };
}

export function chunkGattPayload(cmd: number, data: Uint8Array, startSeq = 1): Uint8Array[] {
  const total = Math.max(1, Math.ceil(data.length / 240));
  const frames: Uint8Array[] = [];
  for (let i = 0; i < total; i++) {
    const slice = data.slice(i * 240, (i + 1) * 240);
    frames.push(
      encodeGattFrame({
        seq: (startSeq + i) & 0xff,
        cmd,
        chunkIndex: i,
        chunkTotal: total,
        payload: slice,
      })
    );
  }
  return frames;
}

export function getAndroidBlePermissions(apiLevel: number): {
  model: string;
  permissions: string[];
  requiresLocationServices: boolean;
  rationale: string;
} {
  if (apiLevel >= 31) {
    return {
      model: 'Android 12+ Scoped Bluetooth',
      permissions: ['BLUETOOTH_SCAN (neverForLocation)', 'BLUETOOTH_CONNECT'],
      requiresLocationServices: false,
      rationale: 'Uses nearby-devices runtime permissions without requesting GPS location.',
    };
  }
  return {
    model: 'Android 7.0–11 Legacy BLE + Location',
    permissions: ['BLUETOOTH', 'BLUETOOTH_ADMIN', 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION'],
    requiresLocationServices: true,
    rationale: 'API 24–30 requires Fine Location runtime approval and Location Services enabled for BLE scan results.',
  };
}

export function formatHexPreview(bytes: Uint8Array, maxBytes = 18): string {
  const slice = Array.from(bytes.slice(0, maxBytes))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
  return bytes.length > maxBytes ? `${slice} … (+${bytes.length - maxBytes}B)` : slice;
}

export function haversineMeters(a: GpsPoint, b: GpsPoint): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatPaceMinPerKm(distanceMeters: number, elapsedSec: number): string {
  if (distanceMeters < 20 || elapsedSec <= 0) return '--:-- /km';
  const secPerKm = elapsedSec / (distanceMeters / 1000);
  const mins = Math.floor(secPerKm / 60);
  const secs = Math.round(secPerKm % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')} /km`;
}

export interface MoroccoExerciseRoute {
  id: string;
  label: string;
  city: string;
  waypoints: GpsPoint[];
}

export const MOROCCO_EXERCISE_ROUTES: MoroccoExerciseRoute[] = [
  {
    id: 'marrakech-koutoubia',
    label: 'Marrakech Koutoubia & Medina Walk',
    city: 'Marrakech',
    waypoints: [
      { lat: 31.6242, lng: -7.9936, elevM: 452 },
      { lat: 31.6258, lng: -7.9891, elevM: 454 },
      { lat: 31.6295, lng: -7.9858, elevM: 456 },
      { lat: 31.6324, lng: -7.9832, elevM: 458 },
      { lat: 31.6289, lng: -7.9912, elevM: 455 },
      { lat: 31.6242, lng: -7.9936, elevM: 452 },
    ],
  },
  {
    id: 'casablanca-corniche',
    label: 'Casablanca Ain Diab Corniche',
    city: 'Casablanca',
    waypoints: [
      { lat: 33.5992, lng: -7.6656, elevM: 12 },
      { lat: 33.6019, lng: -7.6563, elevM: 14 },
      { lat: 33.6068, lng: -7.6435, elevM: 15 },
      { lat: 33.6085, lng: -7.6328, elevM: 18 },
    ],
  },
  {
    id: 'rabat-bouregreg',
    label: 'Rabat Kasbah Oudaya -> Hassan Tower',
    city: 'Rabat',
    waypoints: [
      { lat: 34.0318, lng: -6.8364, elevM: 28 },
      { lat: 34.0276, lng: -6.8289, elevM: 22 },
      { lat: 34.0241, lng: -6.8228, elevM: 31 },
    ],
  },
  {
    id: 'imlil-atlas',
    label: 'High Atlas Imlil Valley Trail',
    city: 'Atlas Mountains',
    waypoints: [
      { lat: 31.1376, lng: -7.9197, elevM: 1740 },
      { lat: 31.1294, lng: -7.9175, elevM: 1825 },
      { lat: 31.1212, lng: -7.9154, elevM: 1930 },
    ],
  },
];

export function stepExerciseGpsPosition(
  routeId: string,
  mode: ExerciseMode,
  stepIndex: number
): { point: GpsPoint; speedMps: number } {
  const route =
    MOROCCO_EXERCISE_ROUTES.find((r) => r.id === routeId) ?? MOROCCO_EXERCISE_ROUTES[0];
  const pts = route.waypoints;
  const segCount = Math.max(1, pts.length - 1);
  const stepsPerSeg = 12;
  const totalCycle = segCount * stepsPerSeg;
  const idx = stepIndex % totalCycle;
  const seg = Math.floor(idx / stepsPerSeg);
  const t = (idx % stepsPerSeg) / stepsPerSeg;
  const a = pts[seg];
  const b = pts[(seg + 1) % pts.length];
  const lat = Number((a.lat + (b.lat - a.lat) * t).toFixed(6));
  const lng = Number((a.lng + (b.lng - a.lng) * t).toFixed(6));
  const elevM = Math.round((a.elevM ?? 100) + ((b.elevM ?? 100) - (a.elevM ?? 100)) * t);
  const speedMap: Record<ExerciseMode, number> = {
    Walk: 1.45,
    Run: 3.1,
    Hike: 1.15,
    Cycle: 5.8,
  };
  return { point: { lat, lng, elevM }, speedMps: speedMap[mode] };
}

export function formatWatchTimeHHMM(hour: number, minute: number): string {
  const h = ((Math.trunc(hour) % 24) + 24) % 24;
  const m = ((Math.trunc(minute) % 60) + 60) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function applyVirtualKey(current: string, key: string): string {
  if (key === 'BACKSPACE') return current.slice(0, -1);
  if (key === 'SPACE') return current + ' ';
  if (key === 'CLEAR') return '';
  return current + key;
}

export type WatchScreen =
  | 'boot'
  | 'lock'
  | 'watchface'
  | 'launcher'
  | 'control_center'
  | 'notifications'
  | 'smart_stack'
  | 'app'
  | 'recovery';

export type WatchfaceKind = 'liquid' | 'chrono26' | 'rings' | 'lua';

export interface WatchfaceItem {
  id: string;
  name: string;
  kind: WatchfaceKind;
  accent: string;
  topWidget: 'weather' | 'battery' | 'steps';
  bottomWidget: 'activity' | 'calendar' | 'heart';
  luaScript: string;
}

export interface InstalledRpkApp {
  packageId: string;
  name: string;
  versionName: string;
  sha256: string;
  sizeBytes: number;
  permissions: string[];
  grantedPermissions: string[];
  entryPage: string;
}

export interface WatchNotification {
  id: string;
  app: string;
  title: string;
  body: string;
  time: string;
}

export interface WatchAlarm {
  id: string;
  time: string;
  label: string;
  days: string[];
  enabled: boolean;
}

export interface MoroccoLocation {
  id: string;
  name: string;
  region: string;
  lat: number;
  lng: number;
}

export const MOROCCO_CITIES: MoroccoLocation[] = [
  { id: 'tangier', name: 'Tangier', region: 'Tanger-Tetouan-Al Hoceima', lat: 35.7595, lng: -5.834 },
  { id: 'chefchaouen', name: 'Chefchaouen', region: 'Rif Mountains', lat: 35.1688, lng: -5.2684 },
  { id: 'rabat', name: 'Rabat', region: 'Rabat-Sale-Kenitra', lat: 34.0209, lng: -6.8416 },
  { id: 'casablanca', name: 'Casablanca', region: 'Casablanca-Settat', lat: 33.5731, lng: -7.5898 },
  { id: 'fes', name: 'Fes', region: 'Fes-Meknes', lat: 34.0181, lng: -5.0078 },
  { id: 'marrakech', name: 'Marrakech', region: 'Marrakech-Safi', lat: 31.6295, lng: -7.9811 },
  { id: 'essaouira', name: 'Essaouira', region: 'Atlantic Coast', lat: 31.5085, lng: -9.7595 },
  { id: 'ouarzazate', name: 'Ouarzazate', region: 'Draa-Tafilalet', lat: 30.9189, lng: -6.8934 },
  { id: 'merzouga', name: 'Merzouga (Sahara)', region: 'Erg Chebbi', lat: 31.0802, lng: -4.0134 },
  { id: 'agadir', name: 'Agadir', region: 'Souss-Massa', lat: 30.4278, lng: -9.5981 },
  { id: 'dakhla', name: 'Dakhla', region: 'Dakhla-Oued Ed-Dahab', lat: 23.6848, lng: -15.958 },
];

export interface HourlyWeatherPoint {
  hourLabel: string;
  tempC: number;
  condition: string;
  precipPct: number;
  windKmh: number;
}

export interface DailyWeatherPoint {
  dayLabel: string;
  minC: number;
  maxC: number;
  condition: string;
  precipPct: number;
  uvMax: number;
}

export interface DetailedWeatherData {
  cityName: string;
  lat: number;
  lng: number;
  tempC: number;
  feelsLikeC: number;
  condition: string;
  humidityPct: number;
  windKmh: number;
  windDir: string;
  uvIndex: number;
  pressureMb: number;
  visibilityKm: number;
  dewPointC: number;
  precipProbPct: number;
  cloudCoverPct: number;
  hourly: HourlyWeatherPoint[];
  daily: DailyWeatherPoint[];
  source: 'google_weather_api' | 'morocco_reference';
  statusNote?: string;
}

export type ExerciseMode = 'Walk' | 'Run' | 'Hike' | 'Cycle';

export interface GpsPoint {
  lat: number;
  lng: number;
  elevM?: number;
}

export interface WorkoutSessionState {
  active: boolean;
  paused: boolean;
  mode: ExerciseMode;
  routePresetId: string;
  elapsedSec: number;
  distanceMeters: number;
  currentLat: number;
  currentLng: number;
  elevationM: number;
  calories: number;
  track: GpsPoint[];
}

export interface ActiveMoroccoItinerary {
  title: string;
  travelMode: 'DRIVE' | 'WALK' | 'BICYCLE';
  stops: MoroccoLocation[];
  distanceMeters: number;
  durationText: string;
  encodedPolyline: string;
  steps: Array<{ instruction: string; distanceMeters: number; durationText: string }>;
  source: 'google_routes_api' | 'offline_estimate';
}

export interface BleLogEntry {
  id: number;
  direction: 'TX' | 'RX';
  cmdName: string;
  seq: number;
  chunkLabel: string;
  hexPreview: string;
  status: 'ACK' | 'FRAME' | 'LOCKED' | 'ERR';
  timestamp: string;
}

export interface WatchOsState {
  screen: WatchScreen;
  activeAppId: string;
  launcherStyle: 'honeycomb' | 'list';
  activeWatchfaceId: string;
  watchfaces: WatchfaceItem[];
  brightness: number;
  volume: number;
  vibrationEnabled: boolean;
  displayTimeoutSec: number;
  dnd: boolean;
  aod: boolean;
  batterySaver: boolean;
  bluetoothConnected: boolean;
  devMode: boolean;
  adminUnlocked: boolean;
  batteryPct: number;
  charging: boolean;
  steps: number;
  activeKcal: number;
  standHours: number;
  heartRate: number;
  weatherTempC: number;
  weatherCond: string;
  detailedWeather: DetailedWeatherData;
  workout: WorkoutSessionState;
  activeItinerary: ActiveMoroccoItinerary | null;
  lastSyncTime: string;
  alarms: WatchAlarm[];
  notes: string[];
  notifications: WatchNotification[];
  installedRpks: InstalledRpkApp[];
  securityAudit: string[];
}

export const NATIVE_APP_LIST = [
  { id: 'alarm', name: 'Alarm', cat: 'Time', color: '#F59E0B' },
  { id: 'timer', name: 'Timer', cat: 'Time', color: '#FB923C' },
  { id: 'stopwatch', name: 'Stopwatch', cat: 'Time', color: '#FACC15' },
  { id: 'calendar', name: 'Calendar', cat: 'Productivity', color: '#EF4444' },
  { id: 'weather', name: 'Weather', cat: 'Lifestyle', color: '#38BDF8' },
  { id: 'exercises', name: 'Exercises', cat: 'Fitness', color: '#10B981' },
  { id: 'maps', name: 'Morocco Maps', cat: 'Navigation', color: '#0284C7' },
  { id: 'calculator', name: 'Calculator', cat: 'Utilities', color: '#94A3B8' },
  { id: 'music', name: 'Music', cat: 'Media', color: '#F43F5E' },
  { id: 'activity', name: 'Activity', cat: 'Health', color: '#22C55E' },
  { id: 'settings', name: 'Settings', cat: 'System', color: '#64748B' },
  { id: 'notes', name: 'Notes', cat: 'Productivity', color: '#EAB308' },
  { id: 'files', name: 'Files', cat: 'System', color: '#06B6D4' },
  { id: 'sysmon', name: 'SysMonitor', cat: 'Diagnostics', color: '#059669' },
  { id: 'terminal', name: 'NuttX Shell', cat: 'Developer', color: '#14B8A6' },
  { id: 'watchfaces', name: 'Watchfaces', cat: 'Personalize', color: '#A855F7' },
  { id: 'rpk_mgr', name: 'RPK Manager', cat: 'Ecosystem', color: '#3B82F6' },
  { id: 'fw_mgr', name: 'Firmware', cat: 'System', color: '#6366F1' },
  { id: 'bt_mgr', name: 'Bluetooth', cat: 'Connectivity', color: '#0EA5E9' },
  { id: 'notif_mgr', name: 'Notifications', cat: 'Comms', color: '#EC4899' },
] as const;

export function createDefaultMoroccoWeather(city = MOROCCO_CITIES[5]): DetailedWeatherData {
  return {
    cityName: city.name,
    lat: city.lat,
    lng: city.lng,
    tempC: 24,
    feelsLikeC: 24,
    condition: 'Sunny & Clear',
    humidityPct: 41,
    windKmh: 14,
    windDir: 'WNW',
    uvIndex: 6,
    pressureMb: 1016,
    visibilityKm: 16,
    dewPointC: 10,
    precipProbPct: 5,
    cloudCoverPct: 8,
    hourly: [
      { hourLabel: 'Now', tempC: 24, condition: 'Clear', precipPct: 5, windKmh: 14 },
      { hourLabel: '+1h', tempC: 25, condition: 'Sunny', precipPct: 5, windKmh: 15 },
      { hourLabel: '+2h', tempC: 26, condition: 'Sunny', precipPct: 0, windKmh: 16 },
      { hourLabel: '+3h', tempC: 25, condition: 'Breezy', precipPct: 0, windKmh: 18 },
      { hourLabel: '+4h', tempC: 22, condition: 'Clear', precipPct: 0, windKmh: 13 },
      { hourLabel: '+5h', tempC: 19, condition: 'Clear Night', precipPct: 0, windKmh: 10 },
    ],
    daily: [
      { dayLabel: 'Today', minC: 14, maxC: 26, condition: 'Sunny', precipPct: 5, uvMax: 7 },
      { dayLabel: 'Day 2', minC: 13, maxC: 25, condition: 'Partly Cloudy', precipPct: 10, uvMax: 6 },
      { dayLabel: 'Day 3', minC: 14, maxC: 27, condition: 'Clear', precipPct: 0, uvMax: 7 },
      { dayLabel: 'Day 4', minC: 15, maxC: 28, condition: 'Warm Breeze', precipPct: 5, uvMax: 8 },
      { dayLabel: 'Day 5', minC: 13, maxC: 24, condition: 'Clear', precipPct: 10, uvMax: 6 },
    ],
    source: 'morocco_reference',
    statusNote: 'Tap Sync Weather to query live Google Weather API.',
  };
}

export function createInitialWatchState(skipBoot: boolean): WatchOsState {
  const defaultWeather = createDefaultMoroccoWeather(MOROCCO_CITIES[5]);
  return {
    screen: skipBoot ? 'watchface' : 'boot',
    activeAppId: 'exercises',
    launcherStyle: 'honeycomb',
    activeWatchfaceId: 'wf-liquid',
    watchfaces: [
      {
        id: 'wf-liquid',
        name: 'Liquid Horizon',
        kind: 'liquid',
        accent: '#06B6D4',
        topWidget: 'weather',
        bottomWidget: 'activity',
        luaScript: 'sub="weather" calc(steps / 100)',
      },
      {
        id: 'wf-chrono',
        name: 'Chrono 26',
        kind: 'chrono26',
        accent: '#38BDF8',
        topWidget: 'battery',
        bottomWidget: 'calendar',
        luaScript: 'sub="ring_pct"',
      },
      {
        id: 'wf-rings',
        name: 'Kinetic Rings',
        kind: 'rings',
        accent: '#22C55E',
        topWidget: 'steps',
        bottomWidget: 'heart',
        luaScript: 'sub="steps"',
      },
      {
        id: 'wf-lua',
        name: 'Lua Telemetry',
        kind: 'lua',
        accent: '#F59E0B',
        topWidget: 'battery',
        bottomWidget: 'activity',
        luaScript: 'sub="ring_pct" calc(steps / 100)',
      },
    ],
    brightness: 78,
    volume: 65,
    vibrationEnabled: true,
    displayTimeoutSec: 15,
    dnd: false,
    aod: false,
    batterySaver: false,
    bluetoothConnected: true,
    devMode: true,
    adminUnlocked: false,
    batteryPct: 86,
    charging: false,
    steps: 6840,
    activeKcal: 420,
    standHours: 9,
    heartRate: 68,
    weatherTempC: defaultWeather.tempC,
    weatherCond: defaultWeather.condition,
    detailedWeather: defaultWeather,
    workout: {
      active: false,
      paused: false,
      mode: 'Walk',
      routePresetId: 'marrakech-koutoubia',
      elapsedSec: 0,
      distanceMeters: 0,
      currentLat: 31.6242,
      currentLng: -7.9936,
      elevationM: 452,
      calories: 0,
      track: [{ lat: 31.6242, lng: -7.9936, elevM: 452 }],
    },
    activeItinerary: {
      title: 'Casablanca -> Rabat -> Marrakech',
      travelMode: 'DRIVE',
      stops: [MOROCCO_CITIES[3], MOROCCO_CITIES[2], MOROCCO_CITIES[5]],
      distanceMeters: 329000,
      durationText: '3h 35m',
      encodedPolyline: '',
      steps: [
        { instruction: 'Depart Casablanca Corniche toward A1 Rabat', distanceMeters: 86000, durationText: '58m' },
        { instruction: 'Continue past Rabat Hassan Tower south on A3 toward Marrakech', distanceMeters: 243000, durationText: '2h 37m' },
      ],
      source: 'offline_estimate',
    },
    lastSyncTime: 'Just now',
    alarms: [
      { id: 'a1', time: '06:45', label: 'Morning Walk', days: ['M', 'W', 'F'], enabled: true },
      { id: 'a2', time: '08:15', label: 'Standup', days: ['M', 'T', 'W', 'T', 'F'], enabled: false },
    ],
    notes: [
      'BES2700iBP STAR-MC1 clock gating check',
      'Verify API 24 SAF document picker',
    ],
    notifications: [
      {
        id: 'n1',
        app: 'RW5 Companion',
        title: 'GATT Link Active',
        body: 'Encrypted session ready on service 72570001.',
        time: '2m ago',
      },
      {
        id: 'n2',
        app: 'Morocco Maps',
        title: 'Itinerary Ready',
        body: 'Casablanca -> Rabat -> Marrakech synced to watch.',
        time: '5m ago',
      },
    ],
    installedRpks: [
      {
        packageId: 'com.rw5.compass',
        name: 'Trail Compass',
        versionName: '1.2.0',
        sha256: '26e6eaa241f04aee8821d39f4c1b7e819a2d',
        sizeBytes: 1184,
        permissions: ['hapjs.permission.SENSOR', 'hapjs.permission.DEVICE_INFO'],
        grantedPermissions: ['hapjs.permission.SENSOR', 'hapjs.permission.DEVICE_INFO'],
        entryPage: 'pages/index',
      },
    ],
    securityAudit: [
      'kernel: capability guard initialized',
      'com.rw5.compass: SENSOR granted',
      'fw_guard: flash partitions write-locked',
    ],
  };
}

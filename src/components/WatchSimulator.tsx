import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlarmClock,
  BatteryCharging,
  Bell,
  Bluetooth,
  Calculator as CalcIcon,
  Calendar,
  CloudSun,
  Compass,
  Cpu,
  FileText,
  Folder,
  Footprints,
  Gauge,
  Grid,
  Heart,
  Keyboard,
  Layers,
  List,
  Lock,
  MapPin,
  Moon,
  Music,
  Package,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings as SettingsIcon,
  Shield,
  Sliders,
  Square,
  Sun,
  Terminal as TerminalIcon,
  Timer,
  Trash2,
  Watch,
  Wrench,
} from 'lucide-react';
import {
  computeHoneycombSlot,
  createSpring,
  evalWatchfaceLua,
  formatPaceMinPerKm,
  formatWatchTimeHHMM,
  haversineMeters,
  MOROCCO_EXERCISE_ROUTES,
  setSpringTarget,
  stepExerciseGpsPosition,
  stepSpring,
} from '../lib/rw5Engine';
import {
  DetailedWeatherData,
  ExerciseMode,
  MOROCCO_CITIES,
  MoroccoLocation,
  NATIVE_APP_LIST,
  WatchOsState,
  WatchScreen,
} from '../lib/rw5Types';
import { VirtualWatchKeyboard } from './VirtualWatchKeyboard';

interface WatchSimulatorProps {
  state: WatchOsState;
  setState: React.Dispatch<React.SetStateAction<WatchOsState>>;
  onAppendAudit: (line: string) => void;
  onSyncCityWeather: (city: MoroccoLocation) => Promise<DetailedWeatherData | null>;
  onOpenMoroccoMaps: () => void;
}

const APP_ICONS: Record<string, React.ReactNode> = {
  alarm: <AlarmClock className="w-5 h-5" />,
  timer: <Timer className="w-5 h-5" />,
  stopwatch: <Gauge className="w-5 h-5" />,
  calendar: <Calendar className="w-5 h-5" />,
  weather: <CloudSun className="w-5 h-5" />,
  exercises: <Footprints className="w-5 h-5" />,
  maps: <MapPin className="w-5 h-5" />,
  calculator: <CalcIcon className="w-5 h-5" />,
  music: <Music className="w-5 h-5" />,
  activity: <Activity className="w-5 h-5" />,
  settings: <SettingsIcon className="w-5 h-5" />,
  notes: <FileText className="w-5 h-5" />,
  files: <Folder className="w-5 h-5" />,
  sysmon: <Cpu className="w-5 h-5" />,
  terminal: <TerminalIcon className="w-5 h-5" />,
  watchfaces: <Watch className="w-5 h-5" />,
  rpk_mgr: <Package className="w-5 h-5" />,
  fw_mgr: <Shield className="w-5 h-5" />,
  bt_mgr: <Bluetooth className="w-5 h-5" />,
  notif_mgr: <Bell className="w-5 h-5" />,
};

type VkbTarget = null | 'alarm_label' | 'terminal' | 'note';

export const WatchSimulator: React.FC<WatchSimulatorProps> = ({
  state,
  setState,
  onAppendAudit,
  onSyncCityWeather,
  onOpenMoroccoMaps,
}) => {
  const [clock, setClock] = useState(() => new Date());
  const [measuredFps, setMeasuredFps] = useState<number>(60);
  const [frameMs, setFrameMs] = useState<number>(16.6);
  const [crownPan, setCrownPan] = useState<{ x: number; y: number; zoom: number }>({
    x: 0,
    y: 0,
    zoom: 1,
  });
  const [springScale, setSpringScale] = useState<number>(1);
  const springRef = useRef(createSpring(1, 320, 24, 1));

  // Interactive app states
  const [swMs, setSwMs] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [timerSec, setTimerSec] = useState(180);
  const [timerRunning, setTimerRunning] = useState(false);
  const [calcExpr, setCalcExpr] = useState('0');
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [trackIdx, setTrackIdx] = useState(0);

  // Real NuttX Shell (nsh>)
  const [termInput, setTermInput] = useState('');
  const [termBusy, setTermBusy] = useState(false);
  const [termLines, setTermLines] = useState<string[]>([
    'NuttShell (NSH) RW5-NutOS',
    'Type "help" or tap Keys.',
  ]);

  // Notes & Virtual Keyboard
  const [newNote, setNewNote] = useState('');
  const [vkbTarget, setVkbTarget] = useState<VkbTarget>(null);

  // Alarm Creator inside watch
  const [creatingAlarm, setCreatingAlarm] = useState(false);
  const [draftHour, setDraftHour] = useState(7);
  const [draftMin, setDraftMin] = useState(30);
  const [draftLabel, setDraftLabel] = useState('Atlas Walk');
  const [draftDays, setDraftDays] = useState<string[]>(['M', 'W', 'F']);

  // Detailed Weather tab inside watch
  const [weatherTab, setWeatherTab] = useState<'now' | 'hourly' | 'daily'>('now');
  const [weatherCityIdx, setWeatherCityIdx] = useState(5); // Marrakech
  const [weatherSyncing, setWeatherSyncing] = useState(false);

  // Workout step counter ref
  const workoutTickRef = useRef(1);

  const [flashlight, setFlashlight] = useState(false);
  const [recoveryOutput, setRecoveryOutput] = useState(
    'Ready. Bootloader & Factory Partitions: WRITE-LOCKED.'
  );

  // Boot transition
  useEffect(() => {
    if (state.screen !== 'boot') return;
    const t = window.setTimeout(() => {
      setState((prev) => (prev.screen === 'boot' ? { ...prev, screen: 'watchface' } : prev));
    }, 1200);
    return () => window.clearTimeout(t);
  }, [state.screen, setState]);

  // Live clock + stopwatch
  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(new Date());
      if (swRunning) setSwMs((m) => m + 100);
    }, 100);
    return () => window.clearInterval(id);
  }, [swRunning]);

  // Timer
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSec((s) => {
        if (s <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  // Live Watch Exercises GPS tracking loop (continues while switching to Morocco Maps!)
  useEffect(() => {
    if (!state.workout.active || state.workout.paused) return;
    const id = window.setInterval(() => {
      const tickIdx = workoutTickRef.current++;
      setState((prev) => {
        if (!prev.workout.active || prev.workout.paused) return prev;
        const { point } = stepExerciseGpsPosition(
          prev.workout.routePresetId,
          prev.workout.mode,
          tickIdx
        );
        const prevPt =
          prev.workout.track[prev.workout.track.length - 1] ?? {
            lat: prev.workout.currentLat,
            lng: prev.workout.currentLng,
          };
        const deltaM = haversineMeters(prevPt, point);
        const kcalRate =
          prev.workout.mode === 'Run'
            ? 0.22
            : prev.workout.mode === 'Cycle'
            ? 0.19
            : 0.13;
        const hrBoost =
          prev.workout.mode === 'Run' ? 142 : prev.workout.mode === 'Hike' ? 124 : 112;
        return {
          ...prev,
          steps: prev.workout.mode === 'Cycle' ? prev.steps : prev.steps + 2,
          heartRate: hrBoost + (tickIdx % 5),
          workout: {
            ...prev.workout,
            elapsedSec: prev.workout.elapsedSec + 1,
            distanceMeters: prev.workout.distanceMeters + deltaM,
            currentLat: point.lat,
            currentLng: point.lng,
            elevationM: point.elevM ?? prev.workout.elevationM,
            calories: Number((prev.workout.calories + kcalRate).toFixed(1)),
            track: [...prev.workout.track.slice(-120), point],
          },
        };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.workout.active, state.workout.paused, setState]);

  // Real measured rAF spring physics & frame-rate telemetry
  useEffect(() => {
    let raf = 0;
    let lastTs = performance.now();
    let sampleAcc = 0;
    let frameCount = 0;

    const tick = (now: number) => {
      const dtMs = now - lastTs;
      lastTs = now;
      sampleAcc += dtMs;
      frameCount += 1;

      if (sampleAcc >= 500) {
        const avgMs = sampleAcc / frameCount;
        setFrameMs(Number(avgMs.toFixed(1)));
        setMeasuredFps(state.aod ? 1 : Math.min(60, Math.max(1, Math.round(1000 / avgMs))));
        sampleAcc = 0;
        frameCount = 0;
      }

      if (!springRef.current.settled) {
        springRef.current = stepSpring(springRef.current, dtMs / 1000);
        setSpringScale(springRef.current.value);
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [state.aod]);

  const triggerSpringBounce = () => {
    springRef.current = { ...springRef.current, value: 0.94, velocity: 1.8, settled: false };
    springRef.current = setSpringTarget(springRef.current, 1);
  };

  const goScreen = (screen: WatchScreen, appId?: string) => {
    setVkbTarget(null);
    triggerSpringBounce();
    setState((prev) => ({
      ...prev,
      screen,
      activeAppId: appId ?? prev.activeAppId,
    }));
  };

  const activeWatchface = useMemo(
    () => state.watchfaces.find((w) => w.id === state.activeWatchfaceId) ?? state.watchfaces[0],
    [state.watchfaces, state.activeWatchfaceId]
  );

  const luaResult = useMemo(
    () =>
      evalWatchfaceLua(activeWatchface.luaScript, {
        hour: clock.getHours(),
        minute: clock.getMinutes(),
        second: clock.getSeconds(),
        batteryPct: state.batteryPct,
        steps: state.steps,
        heartRate: state.heartRate,
        tempC: state.weatherTempC,
        weatherCond: state.weatherCond,
      }),
    [
      activeWatchface.luaScript,
      clock,
      state.batteryPct,
      state.steps,
      state.heartRate,
      state.weatherTempC,
      state.weatherCond,
    ]
  );

  const handleCrownStep = (delta: number) => {
    triggerSpringBounce();
    if (state.screen === 'launcher' && state.launcherStyle === 'honeycomb') {
      setCrownPan((p) => ({
        ...p,
        zoom: Math.max(0.75, Math.min(1.25, Number((p.zoom + delta * 0.08).toFixed(2)))),
      }));
    } else if (state.screen === 'watchface') {
      goScreen('smart_stack');
    } else if (state.screen === 'smart_stack' && delta < 0) {
      goScreen('watchface');
    }
  };

  // Real NuttX NSH shell execution against compiled C binary rw5_nsh
  const runNshCommand = async (raw: string) => {
    const cmd = raw.trim();
    if (!cmd) return;
    if (cmd === 'clear') {
      setTermLines([]);
      setTermInput('');
      return;
    }
    setTermBusy(true);
    setTermInput('');
    try {
      const res = await fetch('/api/nsh/exec', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd, ssh: false }),
      });
      const data = (await res.json()) as { output?: string };
      const out = (data.output ?? '').split('\n').slice(0, 6);
      setTermLines((prev) => [...prev.slice(-6), `nsh> ${cmd}`, ...out]);
    } catch {
      setTermLines((prev) => [...prev.slice(-6), `nsh> ${cmd}`, 'nsh: bridge offline']);
    } finally {
      setTermBusy(false);
    }
  };

  const handleCalcPress = (key: string) => {
    if (key === 'C') {
      setCalcExpr('0');
      return;
    }
    if (key === '=') {
      try {
        if (!/^[0-9+\-*/.\s]+$/.test(calcExpr)) {
          setCalcExpr('ERR');
          return;
        }
        const val = Function(`"use strict"; return (${calcExpr});`)() as number;
        setCalcExpr(Number.isFinite(val) ? String(Number(val.toFixed(4))) : 'ERR');
      } catch {
        setCalcExpr('ERR');
      }
      return;
    }
    setCalcExpr((prev) => (prev === '0' || prev === 'ERR' ? key : prev + key));
  };

  const combinedApps = useMemo(() => {
    const rpkEntries = state.installedRpks.map((r) => ({
      id: `rpk:${r.packageId}`,
      name: r.name,
      cat: 'RPK',
      color: '#06B6D4',
    }));
    return [...NATIVE_APP_LIST, ...rpkEntries];
  }, [state.installedRpks]);

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const timeStr = `${pad2(clock.getHours())}:${pad2(clock.getMinutes())}`;
  const secStr = pad2(clock.getSeconds());
  const tracks = ['BES2700 Synth', 'Orbit Telemetry', 'Midnight Kernel'];

  const startOrSwitchWorkout = (mode: ExerciseMode, routeId: string) => {
    const route =
      MOROCCO_EXERCISE_ROUTES.find((r) => r.id === routeId) ?? MOROCCO_EXERCISE_ROUTES[0];
    workoutTickRef.current = 1;
    setState((prev) => ({
      ...prev,
      workout: {
        active: true,
        paused: false,
        mode,
        routePresetId: route.id,
        elapsedSec: 0,
        distanceMeters: 0,
        currentLat: route.waypoints[0].lat,
        currentLng: route.waypoints[0].lng,
        elevationM: route.waypoints[0].elevM ?? 100,
        calories: 0,
        track: [route.waypoints[0]],
      },
    }));
  };

  const saveNewAlarm = () => {
    const formatted = formatWatchTimeHHMM(draftHour, draftMin);
    const label = draftLabel.trim() || 'Watch Alarm';
    setState((prev) => ({
      ...prev,
      alarms: [
        ...prev.alarms,
        {
          id: `a-${Date.now()}`,
          time: formatted,
          label,
          days: draftDays.length > 0 ? draftDays : ['Once'],
          enabled: true,
        },
      ],
    }));
    setCreatingAlarm(false);
    setVkbTarget(null);
  };

  const renderWatchface = () => {
    if (state.aod) {
      return (
        <div className="flex flex-col items-center justify-center h-full bg-black text-slate-300 select-none">
          <span className="font-display text-5xl font-semibold tracking-tight tabular-nums opacity-75">
            {timeStr}
          </span>
          <span className="mt-2 text-[11px] font-mono text-slate-500">AOD · 1 Hz</span>
          <button
            type="button"
            onClick={() => setState((p) => ({ ...p, aod: false }))}
            className="mt-5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-300"
          >
            Wake Display
          </button>
        </div>
      );
    }

    return (
      <div
        className="relative h-full w-full flex flex-col justify-between p-4 select-none overflow-hidden"
        style={{
          background:
            activeWatchface.kind === 'liquid'
              ? 'radial-gradient(circle at 25% 15%, rgba(6,182,212,0.34), transparent 55%), radial-gradient(circle at 80% 85%, rgba(56,189,248,0.22), transparent 55%), #050811'
              : activeWatchface.kind === 'rings'
              ? 'radial-gradient(circle at 50% 45%, rgba(34,197,94,0.20), transparent 60%), #05090C'
              : '#070A12',
        }}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between text-[11px] text-slate-300">
          <button
            type="button"
            onClick={() => goScreen('notifications')}
            aria-label="Open Notification Center"
            className="px-2 py-1 rounded-md rw5-glass-pill text-[11px] font-medium hover:border-cyan-400/50 transition-colors"
          >
            {state.notifications.length} Alerts
          </button>
          <span className="font-mono text-slate-300 tabular-nums">{state.batteryPct}%</span>
          <button
            type="button"
            onClick={() => goScreen('control_center')}
            aria-label="Open Control Center"
            className="px-2 py-1 rounded-md rw5-glass-pill text-[11px] font-medium hover:border-cyan-400/50 transition-colors"
          >
            Controls
          </button>
        </div>

        {/* Center Watchface Rendering */}
        {activeWatchface.kind === 'chrono26' ? (
          <div className="flex flex-col items-center justify-center my-auto">
            <div className="relative w-44 h-44 rounded-full rw5-glass-surface flex items-center justify-center">
              <svg viewBox="0 0 120 120" className="w-40 h-40">
                <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="2" />
                {Array.from({ length: 12 }).map((_, i) => {
                  const ang = (i * 30 * Math.PI) / 180;
                  return (
                    <line
                      key={i}
                      x1={60 + Math.sin(ang) * 45}
                      y1={60 - Math.cos(ang) * 45}
                      x2={60 + Math.sin(ang) * 51}
                      y2={60 - Math.cos(ang) * 51}
                      stroke="rgba(226,232,240,0.65)"
                      strokeWidth={i % 3 === 0 ? '2' : '1'}
                    />
                  );
                })}
                <line
                  x1="60"
                  y1="60"
                  x2={60 + Math.sin((((clock.getHours() % 12) + clock.getMinutes() / 60) * 30 * Math.PI) / 180) * 28}
                  y2={60 - Math.cos((((clock.getHours() % 12) + clock.getMinutes() / 60) * 30 * Math.PI) / 180) * 28}
                  stroke="#F8FAFC"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
                <line
                  x1="60"
                  y1="60"
                  x2={60 + Math.sin((clock.getMinutes() * 6 * Math.PI) / 180) * 40}
                  y2={60 - Math.cos((clock.getMinutes() * 6 * Math.PI) / 180) * 40}
                  stroke="#38BDF8"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <line
                  x1="60"
                  y1="60"
                  x2={60 + Math.sin((clock.getSeconds() * 6 * Math.PI) / 180) * 44}
                  y2={60 - Math.cos((clock.getSeconds() * 6 * Math.PI) / 180) * 44}
                  stroke="#F59E0B"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
                <circle cx="60" cy="60" r="3" fill="#F8FAFC" />
              </svg>
            </div>
            <span className="mt-2 text-xs font-mono text-slate-300 tabular-nums">
              {clock.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
            </span>
          </div>
        ) : activeWatchface.kind === 'rings' ? (
          <div className="flex flex-col items-center justify-center my-auto gap-2">
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg viewBox="0 0 120 120" className="w-36 h-36 -rotate-90">
                <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(239,68,68,0.2)" strokeWidth="8" />
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="#EF4444"
                  strokeWidth="8"
                  strokeDasharray="314"
                  strokeDashoffset={314 * (1 - Math.min(1, state.activeKcal / 600))}
                  strokeLinecap="round"
                />
                <circle cx="60" cy="60" r="38" fill="none" stroke="rgba(34,197,94,0.2)" strokeWidth="8" />
                <circle
                  cx="60"
                  cy="60"
                  r="38"
                  fill="none"
                  stroke="#22C55E"
                  strokeWidth="8"
                  strokeDasharray="239"
                  strokeDashoffset={239 * (1 - Math.min(1, state.steps / 10000))}
                  strokeLinecap="round"
                />
                <circle cx="60" cy="60" r="26" fill="none" stroke="rgba(6,182,212,0.2)" strokeWidth="8" />
                <circle
                  cx="60"
                  cy="60"
                  r="26"
                  fill="none"
                  stroke="#06B6D4"
                  strokeWidth="8"
                  strokeDasharray="163"
                  strokeDashoffset={163 * (1 - Math.min(1, state.standHours / 12))}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute font-display text-lg font-bold tabular-nums text-white">
                {timeStr}
              </span>
            </div>
            <div className="text-xs font-mono text-slate-300 tabular-nums">
              {state.steps} steps · {state.activeKcal} kcal
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center my-auto text-center">
            <span className="text-xs uppercase tracking-widest text-cyan-300/90 font-medium">
              {clock.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
            </span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-display text-6xl font-bold tracking-tight text-white tabular-nums">
                {timeStr}
              </span>
              <span className="font-mono text-lg text-cyan-300 tabular-nums">{secStr}</span>
            </div>
            <div className="mt-3 px-3 py-1.5 rounded-xl rw5-glass-surface text-xs font-mono text-slate-100 tabular-nums">
              {luaResult.valid ? luaResult.subText : luaResult.errorMsg}
            </div>
          </div>
        )}

        {/* Bottom Complication Deck */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => goScreen('app', 'weather')}
            className="rw5-glass-surface rounded-xl py-2 px-1 flex flex-col items-center text-[10px] hover:border-cyan-400/50 transition-colors"
          >
            <span className="text-slate-400 truncate max-w-full">{state.detailedWeather.cityName}</span>
            <span className="font-mono text-[11px] font-semibold text-white tabular-nums">{state.weatherTempC}°C</span>
          </button>
          <button
            type="button"
            onClick={() => goScreen('app', 'exercises')}
            className="rw5-glass-surface rounded-xl py-2 px-1.5 flex flex-col items-center text-[11px] hover:border-cyan-400/50 transition-colors"
          >
            <span className="text-slate-400">{state.workout.active ? state.workout.mode : 'Workout'}</span>
            <span className="font-semibold text-emerald-300 tabular-nums">
              {state.workout.active ? `${(state.workout.distanceMeters / 1000).toFixed(2)}km` : 'GPS'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => goScreen('app', 'maps')}
            className="rw5-glass-surface rounded-xl py-2 px-1.5 flex flex-col items-center text-[11px] hover:border-cyan-400/50 transition-colors"
          >
            <span className="text-slate-400">Maps</span>
            <span className="font-mono font-semibold text-cyan-300">Morocco</span>
          </button>
        </div>
      </div>
    );
  };

  const renderLauncher = () => {
    if (state.launcherStyle === 'list') {
      return (
        <div className="h-full flex flex-col bg-[#070B14] p-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="font-display text-sm font-semibold text-white">Applications</span>
            <button
              type="button"
              onClick={() => setState((p) => ({ ...p, launcherStyle: 'honeycomb' }))}
              aria-label="Switch to Honeycomb Launcher"
              className="px-2 py-1 rounded bg-slate-800 text-[11px] text-cyan-300 flex items-center gap-1"
            >
              <Grid className="w-3 h-3" /> Hex
            </button>
          </div>
          <div className="mt-2 flex-1 overflow-y-auto space-y-1.5 pr-1">
            {combinedApps.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => goScreen('app', app.id)}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl rw5-glass-surface text-left hover:border-cyan-400/50 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-white"
                    style={{ backgroundColor: app.color }}
                  >
                    {APP_ICONS[app.id] ?? <Package className="w-4 h-4" />}
                  </span>
                  <span className="text-xs font-medium text-slate-100">{app.name}</span>
                </div>
                <span className="text-[10px] font-mono text-slate-400">{app.cat}</span>
              </button>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="relative h-full w-full bg-[#060912] overflow-hidden select-none">
        <div className="absolute top-2.5 left-3 right-3 z-10 flex items-center justify-between">
          <span className="text-[11px] font-mono text-slate-300">Honeycomb · {crownPan.zoom}x</span>
          <button
            type="button"
            onClick={() => setState((p) => ({ ...p, launcherStyle: 'list' }))}
            aria-label="Switch to List Launcher"
            className="px-2 py-1 rounded rw5-glass-pill text-[11px] text-cyan-300 flex items-center gap-1"
          >
            <List className="w-3 h-3" /> List
          </button>
        </div>

        <div className="relative w-full h-full">
          {combinedApps.slice(0, 20).map((app, idx) => {
            const slot = computeHoneycombSlot(idx, crownPan.x, crownPan.y + 10, crownPan.zoom, 260, 310);
            const size = Math.round(35 * slot.scale);
            return (
              <button
                key={app.id}
                type="button"
                title={app.name}
                aria-label={`Open ${app.name}`}
                onClick={() => goScreen('app', app.id)}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center text-white shadow-lg transition-transform duration-150 hover:scale-110"
                style={{
                  left: `${slot.x}px`,
                  top: `${slot.y}px`,
                  width: `${size}px`,
                  height: `${size}px`,
                  opacity: slot.opacity,
                  backgroundColor: app.color,
                  border: '1px solid rgba(255,255,255,0.28)',
                }}
              >
                {APP_ICONS[app.id] ?? <Package className="w-4 h-4" />}
              </button>
            );
          })}
        </div>

        <div className="absolute bottom-2 left-3 right-3 flex justify-between text-[10px]">
          <button
            type="button"
            onClick={() => setCrownPan((p) => ({ ...p, x: p.x - 24 }))}
            className="px-2 py-0.5 rounded bg-slate-900/80 border border-slate-700 text-slate-300"
          >
            Pan L
          </button>
          <button
            type="button"
            onClick={() => setCrownPan({ x: 0, y: 0, zoom: 1 })}
            className="px-2 py-0.5 rounded bg-slate-900/80 border border-slate-700 text-slate-300"
          >
            Center
          </button>
          <button
            type="button"
            onClick={() => setCrownPan((p) => ({ ...p, x: p.x + 24 }))}
            className="px-2 py-0.5 rounded bg-slate-900/80 border border-slate-700 text-slate-300"
          >
            Pan R
          </button>
        </div>
      </div>
    );
  };

  const renderControlCenter = () => (
    <div className="h-full bg-[#080D18] p-3 flex flex-col justify-between">
      <div className="flex items-center justify-between">
        <span className="font-display text-xs font-semibold text-white">Control Center</span>
        <button
          type="button"
          onClick={() => goScreen('watchface')}
          className="text-[11px] text-cyan-300 hover:underline"
        >
          Done
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 my-2">
        <button
          type="button"
          onClick={() => setState((p) => ({ ...p, dnd: !p.dnd }))}
          className={`p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 border ${
            state.dnd ? 'bg-indigo-500/30 border-indigo-400 text-white' : 'rw5-glass-surface text-slate-300'
          }`}
        >
          <Moon className="w-4 h-4" /> DND
        </button>
        <button
          type="button"
          onClick={() => setState((p) => ({ ...p, aod: !p.aod, screen: !p.aod ? 'watchface' : p.screen }))}
          className={`p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 border ${
            state.aod ? 'bg-cyan-500/30 border-cyan-400 text-white' : 'rw5-glass-surface text-slate-300'
          }`}
        >
          <Watch className="w-4 h-4" /> AOD
        </button>
        <button
          type="button"
          onClick={() => setState((p) => ({ ...p, batterySaver: !p.batterySaver }))}
          className={`p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 border ${
            state.batterySaver ? 'bg-amber-500/30 border-amber-400 text-white' : 'rw5-glass-surface text-slate-300'
          }`}
        >
          <BatteryCharging className="w-4 h-4" /> Saver
        </button>
        <button
          type="button"
          onClick={() => setFlashlight((f) => !f)}
          className={`p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 border ${
            flashlight ? 'bg-white text-slate-900 border-white' : 'rw5-glass-surface text-slate-300'
          }`}
        >
          <Sun className="w-4 h-4" /> Torch
        </button>
        <button
          type="button"
          onClick={() => goScreen('lock')}
          className="p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 rw5-glass-surface text-slate-200"
        >
          <Lock className="w-4 h-4" /> Lock
        </button>
        <button
          type="button"
          onClick={() => goScreen('recovery')}
          className="p-2.5 rounded-xl text-xs font-medium flex items-center gap-2 rw5-glass-surface text-amber-300"
        >
          <Wrench className="w-4 h-4" /> Recovery
        </button>
      </div>
      <div>
        <div className="flex justify-between text-[11px] text-slate-300 mb-1">
          <span>Brightness</span>
          <span className="font-mono tabular-nums">{state.brightness}%</span>
        </div>
        <input
          aria-label="Watch Display Brightness"
          type="range"
          min={10}
          max={100}
          value={state.brightness}
          onChange={(e) => setState((p) => ({ ...p, brightness: Number(e.target.value) }))}
          className="w-full accent-cyan-400"
        />
      </div>
    </div>
  );

  const renderApp = () => {
    const id = state.activeAppId;

    if (id.startsWith('rpk:')) {
      const pkgId = id.slice(4);
      const rpk = state.installedRpks.find((r) => r.packageId === pkgId);
      return (
        <div className="h-full bg-[#070B14] p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
            <span className="text-xs font-semibold text-cyan-300 truncate">{rpk?.name ?? 'RPK App'}</span>
            <button type="button" onClick={() => goScreen('launcher')} className="text-[11px] text-slate-400">
              Back
            </button>
          </div>
          <div className="my-auto text-center space-y-2">
            <div className="mx-auto w-12 h-12 rounded-2xl rw5-glass-surface flex items-center justify-center text-cyan-300">
              <Package className="w-6 h-6" />
            </div>
            <div className="text-sm font-semibold text-white">{rpk?.name}</div>
            <div className="text-[11px] font-mono text-slate-400">
              QuickJS Sandbox · v{rpk?.versionName}
            </div>
            <div className="text-[11px] text-emerald-400">
              {pkgId === 'com.rw5.compass' ? 'Heading 318° NW · Baro 1014 hPa' : 'Page: ' + (rpk?.entryPage ?? 'pages/index')}
            </div>
          </div>
          <div className="text-[10px] font-mono text-slate-500 text-center">
            Granted: {rpk?.grantedPermissions.length ?? 0}/{rpk?.permissions.length ?? 0} perms
          </div>
        </div>
      );
    }

    switch (id) {
      case 'weather': {
        const w = state.detailedWeather;
        const nextCity = MOROCCO_CITIES[(weatherCityIdx + 1) % MOROCCO_CITIES.length];
        return (
          <div className="h-full bg-[#060B15] p-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-800 pb-1">
              <button
                type="button"
                onClick={async () => {
                  const nextIdx = (weatherCityIdx + 1) % MOROCCO_CITIES.length;
                  setWeatherCityIdx(nextIdx);
                  setWeatherSyncing(true);
                  await onSyncCityWeather(MOROCCO_CITIES[nextIdx]);
                  setWeatherSyncing(false);
                }}
                className="text-[11px] font-semibold text-cyan-300 truncate flex items-center gap-1"
                title={`Switch city (${nextCity.name})`}
              >
                <CloudSun className="w-3.5 h-3.5" />
                {weatherSyncing ? 'Syncing…' : w.cityName}
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    setWeatherSyncing(true);
                    await onSyncCityWeather(MOROCCO_CITIES[weatherCityIdx]);
                    setWeatherSyncing(false);
                  }}
                  className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-600 text-white"
                >
                  Sync
                </button>
                <button type="button" onClick={() => goScreen('launcher')} className="text-[10px] text-slate-400">
                  Back
                </button>
              </div>
            </div>

            {/* Mode switcher */}
            <div className="grid grid-cols-3 gap-1 my-1 text-[10px]">
              {(['now', 'hourly', 'daily'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setWeatherTab(t)}
                  className={`py-1 rounded font-medium capitalize ${
                    weatherTab === t ? 'bg-cyan-600 text-white' : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {weatherTab === 'now' ? (
              <div className="flex-1 overflow-y-auto space-y-1.5">
                <div className="flex items-baseline justify-between px-1">
                  <div>
                    <div className="font-display text-2xl font-bold text-white tabular-nums">
                      {w.tempC}°C
                    </div>
                    <div className="text-[10px] text-cyan-300">{w.condition}</div>
                  </div>
                  <div className="text-right text-[10px] text-slate-400 font-mono tabular-nums">
                    <div>Feels {w.feelsLikeC}°C</div>
                    <div>Dew {w.dewPointC}°C</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1 text-[10px] font-mono tabular-nums">
                  <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                    <span className="text-slate-400">Hum </span>
                    <span className="text-white">{w.humidityPct}%</span>
                  </div>
                  <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                    <span className="text-slate-400">Wind </span>
                    <span className="text-white">{w.windKmh}km/h</span>
                  </div>
                  <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                    <span className="text-slate-400">UV </span>
                    <span className="text-amber-300">{w.uvIndex}</span>
                  </div>
                  <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                    <span className="text-slate-400">Pres </span>
                    <span className="text-white">{w.pressureMb}mb</span>
                  </div>
                  <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                    <span className="text-slate-400">Vis </span>
                    <span className="text-white">{w.visibilityKm}km</span>
                  </div>
                  <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                    <span className="text-slate-400">Rain </span>
                    <span className="text-cyan-300">{w.precipProbPct}%</span>
                  </div>
                </div>
              </div>
            ) : weatherTab === 'hourly' ? (
              <div className="flex-1 overflow-y-auto space-y-1 text-[10px] font-mono tabular-nums">
                {w.hourly.map((h, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between px-2 py-1 rounded bg-slate-900/90 border border-slate-800"
                  >
                    <span className="text-slate-300">{h.hourLabel}</span>
                    <span className="text-cyan-300">{h.tempC}°C</span>
                    <span className="text-slate-400 truncate max-w-[70px]">{h.condition}</span>
                    <span className="text-sky-400">{h.precipPct}%</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-1 text-[10px] font-mono tabular-nums">
                {w.daily.map((d, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between px-2 py-1 rounded bg-slate-900/90 border border-slate-800"
                  >
                    <span className="text-slate-200">{d.dayLabel}</span>
                    <span className="text-slate-400 truncate max-w-[65px]">{d.condition}</span>
                    <span className="text-amber-300">
                      {d.minC}°/{d.maxC}°
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="text-[9px] font-mono text-slate-500 text-center truncate">
              {w.source === 'google_weather_api' ? 'Live Google Weather API' : 'Morocco Reference'} · Tap city to switch
            </div>
          </div>
        );
      }

      case 'alarm':
        if (creatingAlarm) {
          return (
            <div className="h-full bg-[#060912] p-2.5 flex flex-col justify-between">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span className="text-amber-300 font-semibold">Set Watch Alarm</span>
                <button type="button" onClick={() => setCreatingAlarm(false)}>Cancel</button>
              </div>
              <div className="flex items-center justify-center gap-2 my-1">
                <div className="flex flex-col items-center">
                  <button
                    type="button"
                    aria-label="Increment alarm hour"
                    onClick={() => setDraftHour((h) => (h + 1) % 24)}
                    className="px-2.5 py-0.5 rounded bg-slate-800 text-xs text-cyan-300"
                  >
                    +
                  </button>
                  <span className="font-mono text-2xl font-bold text-white tabular-nums my-0.5">
                    {pad2(draftHour)}
                  </span>
                  <button
                    type="button"
                    aria-label="Decrement alarm hour"
                    onClick={() => setDraftHour((h) => (h + 23) % 24)}
                    className="px-2.5 py-0.5 rounded bg-slate-800 text-xs text-cyan-300"
                  >
                    -
                  </button>
                </div>
                <span className="font-mono text-2xl text-slate-500">:</span>
                <div className="flex flex-col items-center">
                  <button
                    type="button"
                    aria-label="Increment alarm minute"
                    onClick={() => setDraftMin((m) => (m + 5) % 60)}
                    className="px-2.5 py-0.5 rounded bg-slate-800 text-xs text-cyan-300"
                  >
                    +
                  </button>
                  <span className="font-mono text-2xl font-bold text-white tabular-nums my-0.5">
                    {pad2(draftMin)}
                  </span>
                  <button
                    type="button"
                    aria-label="Decrement alarm minute"
                    onClick={() => setDraftMin((m) => (m + 55) % 60)}
                    className="px-2.5 py-0.5 rounded bg-slate-800 text-xs text-cyan-300"
                  >
                    -
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVkbTarget('alarm_label')}
                className="w-full px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-200 flex items-center justify-between"
              >
                <span className="truncate">{draftLabel || 'Tap to label'}</span>
                <Keyboard className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              </button>
              <div className="flex justify-between gap-0.5">
                {['M', 'T', 'W', 'T2', 'F', 'S', 'S2'].map((d) => {
                  const lbl = d.slice(0, 1);
                  const active = draftDays.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() =>
                        setDraftDays((prev) =>
                          prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]
                        )
                      }
                      className={`w-6 h-6 rounded-full text-[10px] font-mono ${
                        active ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={saveNewAlarm}
                className="w-full py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs"
              >
                Save Alarm
              </button>
            </div>
          );
        }

        return (
          <div className="h-full bg-[#060912] p-2.5 flex flex-col">
            <div className="flex justify-between items-center text-[11px] text-slate-400 pb-1.5">
              <span>Alarms ({state.alarms.length})</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="New Alarm"
                  onClick={() => setCreatingAlarm(true)}
                  className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-semibold flex items-center gap-0.5 text-[10px]"
                >
                  <Plus className="w-3 h-3" /> Set
                </button>
                <button type="button" onClick={() => goScreen('launcher')}>Back</button>
              </div>
            </div>
            <div className="space-y-1.5 flex-1 overflow-y-auto">
              {state.alarms.map((a) => (
                <div
                  key={a.id}
                  className="w-full p-2 rounded-xl rw5-glass-surface flex items-center justify-between gap-1"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setState((p) => ({
                        ...p,
                        alarms: p.alarms.map((x) =>
                          x.id === a.id ? { ...x, enabled: !x.enabled } : x
                        ),
                      }))
                    }
                    className="flex-1 text-left"
                  >
                    <div className="font-mono text-sm font-semibold text-white tabular-nums">{a.time}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {a.label} · {a.days.map((d) => d.slice(0, 1)).join('')}
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5">
                    <span className={`text-[10px] font-mono ${a.enabled ? 'text-emerald-400' : 'text-slate-500'}`}>
                      {a.enabled ? 'ON' : 'OFF'}
                    </span>
                    <button
                      type="button"
                      aria-label={`Delete alarm ${a.time}`}
                      onClick={() =>
                        setState((p) => ({
                          ...p,
                          alarms: p.alarms.filter((x) => x.id !== a.id),
                        }))
                      }
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case 'exercises': {
        const w = state.workout;
        const km = (w.distanceMeters / 1000).toFixed(2);
        const pace = formatPaceMinPerKm(w.distanceMeters, w.elapsedSec);
        return (
          <div className="h-full bg-[#040A08] p-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] text-slate-300 border-b border-emerald-900/60 pb-1">
              <span className="font-semibold text-emerald-300 flex items-center gap-1">
                <Footprints className="w-3.5 h-3.5" /> Exercises GPS
              </span>
              <button type="button" onClick={() => goScreen('launcher')} className="text-slate-400">
                Back
              </button>
            </div>

            {/* Sport Selector */}
            <div className="grid grid-cols-4 gap-1 text-[10px] my-1">
              {(['Walk', 'Run', 'Hike', 'Cycle'] as ExerciseMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    setState((p) => ({ ...p, workout: { ...p.workout, mode: m } }))
                  }
                  className={`py-1 rounded font-medium ${
                    w.mode === m ? 'bg-emerald-500 text-slate-950 font-bold' : 'bg-slate-900 text-slate-300'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <select
              aria-label="Morocco exercise trail"
              value={w.routePresetId}
              onChange={(e) => {
                const routeId = e.target.value;
                const route =
                  MOROCCO_EXERCISE_ROUTES.find((r) => r.id === routeId) ?? MOROCCO_EXERCISE_ROUTES[0];
                setState((p) => ({
                  ...p,
                  workout: {
                    ...p.workout,
                    routePresetId: route.id,
                    currentLat: route.waypoints[0].lat,
                    currentLng: route.waypoints[0].lng,
                    elevationM: route.waypoints[0].elevM ?? 100,
                    track: [route.waypoints[0]],
                  },
                }));
              }}
              className="w-full px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-200"
            >
              {MOROCCO_EXERCISE_ROUTES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>

            {/* Telemetry */}
            <div className="grid grid-cols-2 gap-1.5 my-1 text-center font-mono tabular-nums">
              <div className="p-1.5 rounded-lg bg-slate-900/90 border border-emerald-900/50">
                <div className="text-[9px] text-slate-400">TIME</div>
                <div className="text-sm font-bold text-white">
                  {pad2(Math.floor(w.elapsedSec / 60))}:{pad2(w.elapsedSec % 60)}
                </div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-900/90 border border-emerald-900/50">
                <div className="text-[9px] text-slate-400">DIST</div>
                <div className="text-sm font-bold text-emerald-300">{km} km</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800">
                <div className="text-[9px] text-slate-400">PACE</div>
                <div className="text-[11px] font-semibold text-cyan-300">{pace}</div>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800">
                <div className="text-[9px] text-slate-400">HR / ELEV</div>
                <div className="text-[11px] font-semibold text-rose-300">
                  {state.heartRate} · {w.elevationM}m
                </div>
              </div>
            </div>

            <div className="text-[9px] font-mono text-emerald-400/90 text-center tabular-nums truncate">
              GNSS: {w.currentLat.toFixed(4)}, {w.currentLng.toFixed(4)} ({w.track.length} pts)
            </div>

            {/* Controls */}
            <div className="flex gap-1.5">
              {!w.active ? (
                <button
                  type="button"
                  onClick={() => startOrSwitchWorkout(w.mode, w.routePresetId)}
                  className="flex-1 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs flex items-center justify-center gap-1"
                >
                  <Play className="w-3.5 h-3.5" /> Start {w.mode}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setState((p) => ({
                        ...p,
                        workout: { ...p.workout, paused: !p.workout.paused },
                      }))
                    }
                    className="flex-1 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1"
                  >
                    {w.paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                    {w.paused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setState((p) => ({
                        ...p,
                        workout: { ...p.workout, active: false, paused: false },
                      }))
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs flex items-center gap-1"
                  >
                    <Square className="w-3 h-3" /> End
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onOpenMoroccoMaps}
                title="View live track on Google Maps"
                className="px-2 py-1.5 rounded-lg bg-slate-800 text-cyan-300 text-[10px]"
              >
                Map
              </button>
            </div>
          </div>
        );
      }

      case 'maps': {
        const it = state.activeItinerary;
        const stops = it?.stops ?? MOROCCO_CITIES.slice(0, 3);
        // Project Morocco bbox (lat 23..36, lng -16..-2) into SVG 180x84
        const projX = (lng: number) => ((lng + 16.5) / 15) * 164 + 8;
        const projY = (lat: number) => (1 - (lat - 23) / 13.5) * 70 + 7;
        const ptsAttr = stops.map((s) => `${projX(s.lng).toFixed(1)},${projY(s.lat).toFixed(1)}`).join(' ');
        return (
          <div className="h-full bg-[#060B15] p-2.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-[11px] text-slate-300 border-b border-slate-800 pb-1">
              <span className="font-semibold text-cyan-300 flex items-center gap-1">
                <Compass className="w-3.5 h-3.5" /> Morocco Maps
              </span>
              <button type="button" onClick={() => goScreen('launcher')} className="text-slate-400">
                Back
              </button>
            </div>

            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-1.5">
              <svg viewBox="0 0 180 84" className="w-full h-20">
                <polyline
                  fill="none"
                  stroke="#06B6D4"
                  strokeWidth="2"
                  strokeDasharray="3 2"
                  points={ptsAttr}
                />
                {stops.map((s, i) => (
                  <g key={`${s.id}-${i}`}>
                    <circle cx={projX(s.lng)} cy={projY(s.lat)} r="3.5" fill="#06B6D4" />
                    <text
                      x={projX(s.lng) + 5}
                      y={projY(s.lat) + 3}
                      fill="#E2E8F0"
                      fontSize="6.5"
                    >
                      {s.name.split(' ')[0]}
                    </text>
                  </g>
                ))}
                {/* Live GPS fix dot */}
                <circle
                  cx={projX(state.workout.currentLng)}
                  cy={projY(state.workout.currentLat)}
                  r="4"
                  fill="#10B981"
                  stroke="#FFFFFF"
                  strokeWidth="1"
                />
              </svg>
            </div>

            <div className="space-y-1 text-[10px]">
              <div className="font-semibold text-white truncate">
                {it?.title ?? 'Morocco Itinerary'}
              </div>
              <div className="font-mono text-cyan-300 tabular-nums">
                {it ? `${(it.distanceMeters / 1000).toFixed(1)} km · ${it.durationText} (${it.travelMode})` : 'Ready'}
              </div>
              <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 truncate">
                Next: {it?.steps[0]?.instruction ?? 'Open Maps tab for Google turn-by-turn'}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenMoroccoMaps}
              className="w-full py-1.5 rounded-lg bg-cyan-600 text-white text-[11px] font-semibold"
            >
              Open Full Morocco Google Map
            </button>
          </div>
        );
      }

      case 'calculator':
        return (
          <div className="h-full bg-[#060912] p-2.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-[11px] text-slate-400">
              <span>Calculator</span>
              <button type="button" onClick={() => goScreen('launcher')}>Exit</button>
            </div>
            <div className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-right font-mono text-lg text-white tabular-nums truncate">
              {calcExpr}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', 'C', '0', '=', '+'].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleCalcPress(k)}
                  className={`py-2 rounded-lg font-mono text-xs font-semibold ${
                    ['/', '*', '-', '+', '='].includes(k)
                      ? 'bg-cyan-600 text-white'
                      : k === 'C'
                      ? 'bg-rose-600/80 text-white'
                      : 'bg-slate-800 text-slate-100'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        );

      case 'stopwatch':
        return (
          <div className="h-full bg-[#060912] p-3 flex flex-col justify-between text-center">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Stopwatch</span>
              <button type="button" onClick={() => goScreen('launcher')}>Back</button>
            </div>
            <div className="font-mono text-3xl font-bold text-amber-300 tabular-nums">
              {(swMs / 1000).toFixed(1)}s
            </div>
            <div className="flex gap-2 justify-center">
              <button
                type="button"
                onClick={() => setSwRunning((r) => !r)}
                className="px-3 py-1.5 rounded-lg bg-cyan-600 text-white text-xs font-medium"
              >
                {swRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                onClick={() => { setSwRunning(false); setSwMs(0); }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs"
              >
                Reset
              </button>
            </div>
          </div>
        );

      case 'timer':
        return (
          <div className="h-full bg-[#060912] p-3 flex flex-col justify-between text-center">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Timer</span>
              <button type="button" onClick={() => goScreen('launcher')}>Back</button>
            </div>
            <div className="font-mono text-3xl font-bold text-orange-300 tabular-nums">
              {pad2(Math.floor(timerSec / 60))}:{pad2(timerSec % 60)}
            </div>
            <div className="flex gap-2 justify-center">
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-medium"
              >
                {timerRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                onClick={() => { setTimerRunning(false); setTimerSec(180); }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs"
              >
                3:00
              </button>
            </div>
          </div>
        );

      case 'music':
        return (
          <div className="h-full bg-[#070B14] p-3 flex flex-col justify-between text-center">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Music</span>
              <button type="button" onClick={() => goScreen('launcher')}>Back</button>
            </div>
            <div>
              <div className="text-sm font-semibold text-white">{tracks[trackIdx]}</div>
              <div className="text-[11px] text-slate-400">AVRCP / BLE Relay</div>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setTrackIdx((i) => (i + tracks.length - 1) % tracks.length)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-xs text-white"
              >
                Prev
              </button>
              <button
                type="button"
                onClick={() => setMusicPlaying((p) => !p)}
                aria-label={musicPlaying ? 'Pause music' : 'Play music'}
                className="p-2.5 rounded-full bg-rose-600 text-white"
              >
                {musicPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setTrackIdx((i) => (i + 1) % tracks.length)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-xs text-white"
              >
                Next
              </button>
            </div>
          </div>
        );

      case 'terminal':
        return (
          <div className="h-full bg-[#04070D] p-2.5 flex flex-col justify-between font-mono text-[10px]">
            <div className="flex justify-between items-center text-cyan-300 border-b border-slate-800 pb-1">
              <span>nsh&gt; NuttX Shell</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Open Watch Virtual Keyboard for Shell"
                  onClick={() => setVkbTarget('terminal')}
                  className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 flex items-center gap-0.5"
                >
                  <Keyboard className="w-3 h-3" /> Keys
                </button>
                <button type="button" onClick={() => goScreen('launcher')} className="text-slate-400">Exit</button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto py-1 space-y-0.5 text-emerald-300">
              {termLines.map((l, i) => (
                <div key={i} className="break-words whitespace-pre-wrap">{l}</div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runNshCommand(termInput);
              }}
              className="flex gap-1"
            >
              <input
                aria-label="NuttX shell command"
                value={termInput}
                onChange={(e) => setTermInput(e.target.value)}
                placeholder="uname -a / ps / gps"
                className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[10px] text-white"
              />
              <button
                type="submit"
                disabled={termBusy}
                className="px-2 py-1 rounded bg-cyan-600 text-white"
              >
                {termBusy ? '…' : 'Run'}
              </button>
            </form>
          </div>
        );

      case 'notes':
        return (
          <div className="h-full bg-[#070B14] p-2.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-[11px] text-slate-400">
              <span>Notes</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Open Watch Virtual Keyboard for Notes"
                  onClick={() => setVkbTarget('note')}
                  className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 flex items-center gap-0.5 text-[10px]"
                >
                  <Keyboard className="w-3 h-3" /> Keys
                </button>
                <button type="button" onClick={() => goScreen('launcher')}>Back</button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1 my-1.5">
              {state.notes.map((n, i) => (
                <div key={i} className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-200">
                  {n}
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newNote.trim()) return;
                setState((p) => ({ ...p, notes: [newNote.trim(), ...p.notes] }));
                setNewNote('');
              }}
              className="flex gap-1"
            >
              <input
                aria-label="New watch note"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="Add note..."
                className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-white"
              />
              <button type="submit" className="px-2 py-1 rounded bg-cyan-600 text-white text-[11px]">Add</button>
            </form>
          </div>
        );

      case 'watchfaces':
        return (
          <div className="h-full bg-[#070B14] p-2.5 flex flex-col">
            <div className="flex justify-between text-[11px] text-slate-400 pb-1.5">
              <span>Watchface Manager</span>
              <button type="button" onClick={() => goScreen('launcher')}>Back</button>
            </div>
            <div className="space-y-1.5 overflow-y-auto">
              {state.watchfaces.map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => {
                    setState((p) => ({ ...p, activeWatchfaceId: wf.id, screen: 'watchface' }));
                  }}
                  className={`w-full p-2 rounded-xl border text-left flex items-center justify-between ${
                    wf.id === state.activeWatchfaceId
                      ? 'bg-cyan-500/20 border-cyan-400 text-white'
                      : 'rw5-glass-surface text-slate-200'
                  }`}
                >
                  <span className="text-xs font-medium">{wf.name}</span>
                  <span className="text-[10px] font-mono text-slate-400">{wf.kind}</span>
                </button>
              ))}
            </div>
          </div>
        );

      case 'rpk_mgr':
        return (
          <div className="h-full bg-[#070B14] p-2.5 flex flex-col">
            <div className="flex justify-between text-[11px] text-slate-400 pb-1.5">
              <span>RPK Packages ({state.installedRpks.length})</span>
              <button type="button" onClick={() => goScreen('launcher')}>Back</button>
            </div>
            <div className="space-y-1.5 flex-1 overflow-y-auto">
              {state.installedRpks.map((r) => (
                <div key={r.packageId} className="p-2 rounded-xl rw5-glass-surface text-[11px]">
                  <div className="flex justify-between font-medium text-white">
                    <span>{r.name}</span>
                    <span className="font-mono text-slate-400">v{r.versionName}</span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 truncate">{r.packageId}</div>
                  <div className="mt-1.5 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => goScreen('app', `rpk:${r.packageId}`)}
                      className="px-2 py-0.5 rounded bg-cyan-600 text-white text-[10px]"
                    >
                      Launch
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setState((p) => ({
                          ...p,
                          installedRpks: p.installedRpks.filter((x) => x.packageId !== r.packageId),
                        }))
                      }
                      className="px-2 py-0.5 rounded bg-rose-600/80 text-white text-[10px]"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case 'fw_mgr':
        return (
          <div className="h-full bg-[#070B14] p-3 flex flex-col justify-between">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Firmware Guard</span>
              <button type="button" onClick={() => goScreen('launcher')}>Back</button>
            </div>
            <div className="space-y-1.5 text-[11px]">
              <div className="text-white font-semibold">M2462W1 · BES2700iBP</div>
              <div className="font-mono text-slate-400">OS: RW5-NutOS 0.9.5-sim</div>
              <div className="p-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-[10px]">
                Flash Write Locked: Xiaomi Bootloader, Calibration, and Recovery partitions preserved.
              </div>
            </div>
            <button
              type="button"
              onClick={() => goScreen('recovery')}
              className="w-full py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-200"
            >
              Open Safe Recovery
            </button>
          </div>
        );

      case 'sysmon':
        return (
          <div className="h-full bg-[#070B14] p-3 flex flex-col justify-between text-[11px]">
            <div className="flex justify-between text-slate-400">
              <span>System Monitor</span>
              <button type="button" onClick={() => goScreen('launcher')}>Back</button>
            </div>
            <div className="space-y-1.5 font-mono text-slate-200 tabular-nums">
              <div className="flex justify-between"><span>CPU</span><span>STAR-MC1 x2</span></div>
              <div className="flex justify-between"><span>Measured FPS</span><span className="text-cyan-300">{measuredFps} Hz</span></div>
              <div className="flex justify-between"><span>Frame Time</span><span>{frameMs} ms</span></div>
              <div className="flex justify-between"><span>Flash Avail</span><span>164 MB</span></div>
              <div className="flex justify-between"><span>Battery</span><span>{state.batteryPct}%</span></div>
            </div>
            <div className="text-[10px] text-slate-500">Host rAF Telemetry</div>
          </div>
        );

      case 'settings':
        return (
          <div className="h-full bg-[#070B14] p-2.5 flex flex-col">
            <div className="flex justify-between text-[11px] text-slate-400 pb-1.5">
              <span>Settings</span>
              <button type="button" onClick={() => goScreen('launcher')}>Back</button>
            </div>
            <div className="space-y-1.5 text-[11px] overflow-y-auto">
              <button
                type="button"
                onClick={() => setState((p) => ({ ...p, vibrationEnabled: !p.vibrationEnabled }))}
                className="w-full p-2 rounded-lg rw5-glass-surface flex justify-between text-slate-200"
              >
                <span>Haptics</span>
                <span className="font-mono text-cyan-300">{state.vibrationEnabled ? 'ON' : 'OFF'}</span>
              </button>
              <button
                type="button"
                onClick={() => setState((p) => ({ ...p, devMode: !p.devMode }))}
                className="w-full p-2 rounded-lg rw5-glass-surface flex justify-between text-slate-200"
              >
                <span>Developer Mode</span>
                <span className="font-mono text-cyan-300">{state.devMode ? 'ON' : 'OFF'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setState((p) => ({
                    ...p,
                    launcherStyle: p.launcherStyle === 'honeycomb' ? 'list' : 'honeycomb',
                  }))
                }
                className="w-full p-2 rounded-lg rw5-glass-surface flex justify-between text-slate-200"
              >
                <span>Launcher</span>
                <span className="font-mono text-cyan-300">{state.launcherStyle}</span>
              </button>
            </div>
          </div>
        );

      case 'calendar': {
        const year = clock.getFullYear();
        const month = clock.getMonth();
        const today = clock.getDate();
        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const cells = Array.from({ length: firstDay }, () => 0).concat(
          Array.from({ length: daysInMonth }, (_, i) => i + 1)
        );
        return (
          <div className="h-full bg-[#070B14] p-2.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-[11px] text-slate-300 border-b border-slate-800 pb-1">
              <span className="font-semibold text-rose-300">
                {clock.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
              </span>
              <button type="button" onClick={() => goScreen('launcher')} className="text-slate-400">
                Back
              </button>
            </div>
            <div className="grid grid-cols-7 gap-0.5 text-center text-[9px] font-mono my-1">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                <span key={i} className="text-slate-500">{d}</span>
              ))}
              {cells.slice(0, 35).map((d, idx) => (
                <span
                  key={idx}
                  className={`py-0.5 rounded ${
                    d === today
                      ? 'bg-rose-500 text-white font-bold'
                      : d > 0
                      ? 'text-slate-300'
                      : 'text-transparent'
                  }`}
                >
                  {d > 0 ? d : '.'}
                </span>
              ))}
            </div>
            <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-[10px] space-y-0.5">
              <div className="text-cyan-300 font-semibold truncate">
                Next Alarm: {state.alarms.find((a) => a.enabled)?.time ?? 'None'}
              </div>
              <div className="text-slate-400 truncate">
                Route: {state.activeItinerary?.title ?? 'Morocco Standby'}
              </div>
            </div>
          </div>
        );
      }

      case 'activity': {
        const movePct = Math.min(100, Math.round((state.activeKcal / 600) * 100));
        const stepPct = Math.min(100, Math.round((state.steps / 10000) * 100));
        const standPct = Math.min(100, Math.round((state.standHours / 12) * 100));
        return (
          <div className="h-full bg-[#060B12] p-2.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-[11px] text-slate-300 border-b border-slate-800 pb-1">
              <span className="font-semibold text-emerald-300">Daily Activity</span>
              <button type="button" onClick={() => goScreen('launcher')} className="text-slate-400">
                Back
              </button>
            </div>
            <div className="space-y-2 my-auto font-mono text-[10px] tabular-nums">
              <div>
                <div className="flex justify-between text-rose-300 mb-0.5">
                  <span>Move</span>
                  <span>{state.activeKcal} / 600 kcal</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-rose-500" style={{ width: `${movePct}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-emerald-300 mb-0.5">
                  <span>Steps</span>
                  <span>{state.steps} / 10000</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-emerald-500" style={{ width: `${stepPct}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-cyan-300 mb-0.5">
                  <span>Stand</span>
                  <span>{state.standHours} / 12 hrs</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-cyan-500" style={{ width: `${standPct}%` }} />
                </div>
              </div>
              <div className="flex justify-between items-center pt-1 text-slate-300">
                <span>Resting HR</span>
                <span className="text-rose-400 font-semibold">{state.heartRate} bpm</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => goScreen('app', 'exercises')}
              className="w-full py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold"
            >
              Open GPS Exercises
            </button>
          </div>
        );
      }

      case 'files': {
        const fsItems = [
          { path: '/system/rw5_nutos.bin', size: '38 KB', mode: 'ro' },
          { path: '/mnt/rpk', size: `${state.installedRpks.length} apps`, mode: 'rw' },
          { path: '/watchfaces', size: `${state.watchfaces.length} lua`, mode: 'rw' },
          { path: '/dev/gnss0', size: '5-GNSS', mode: 'dev' },
          { path: '/proc/partitions', size: 'LOCKED', mode: 'ro' },
        ];
        return (
          <div className="h-full bg-[#070B14] p-2.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-[11px] text-slate-300 border-b border-slate-800 pb-1">
              <span className="font-semibold text-cyan-300">VFS Files (164MB)</span>
              <button type="button" onClick={() => goScreen('launcher')} className="text-slate-400">
                Back
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1 my-1.5 font-mono text-[10px]">
              {fsItems.map((item) => (
                <div
                  key={item.path}
                  className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-1"
                >
                  <span className="text-slate-200 truncate">{item.path}</span>
                  <span className="text-cyan-300 shrink-0">{item.size}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => goScreen('app', 'terminal')}
              className="w-full py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-[10px] font-mono text-cyan-300"
            >
              Open in NuttX Shell (ls)
            </button>
          </div>
        );
      }

      case 'bt_mgr':
        return (
          <div className="h-full bg-[#070B14] p-2.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-[11px] text-slate-300 border-b border-slate-800 pb-1">
              <span className="font-semibold text-sky-300">BLE 5.3 Link</span>
              <button type="button" onClick={() => goScreen('launcher')} className="text-slate-400">
                Back
              </button>
            </div>
            <div className="space-y-1.5 text-[10px] font-mono my-auto">
              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-400">Controller</span>
                  <span className="text-white">BES2700iBP BT</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">GATT UUID</span>
                  <span className="text-cyan-300">72570001</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">MTU / Link</span>
                  <span className="text-emerald-300">247 B · IPSP SSH</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">State</span>
                  <span className={state.bluetoothConnected ? 'text-emerald-400' : 'text-amber-400'}>
                    {state.bluetoothConnected ? 'PAIRED' : 'ADVERTISING'}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setState((p) => ({ ...p, bluetoothConnected: !p.bluetoothConnected }))
              }
              className={`w-full py-1.5 rounded-lg text-xs font-semibold ${
                state.bluetoothConnected
                  ? 'bg-slate-800 text-amber-300 border border-slate-700'
                  : 'bg-sky-600 text-white'
              }`}
            >
              {state.bluetoothConnected ? 'Disconnect Companion' : 'Enable Advertising'}
            </button>
          </div>
        );

      case 'notif_mgr':
        return (
          <div className="h-full bg-[#070B14] p-2.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-[11px] text-slate-300 border-b border-slate-800 pb-1">
              <span className="font-semibold text-pink-300">
                Alerts ({state.notifications.length})
              </span>
              <button type="button" onClick={() => goScreen('launcher')} className="text-slate-400">
                Back
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1 my-1.5">
              {state.notifications.length === 0 ? (
                <div className="text-[11px] text-slate-500 text-center mt-8">Inbox clear</div>
              ) : (
                state.notifications.map((n) => (
                  <div key={n.id} className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-[10px]">
                    <div className="flex justify-between text-pink-300 font-medium">
                      <span className="truncate">{n.app}</span>
                      <span className="text-slate-500">{n.time}</span>
                    </div>
                    <div className="text-white font-semibold truncate">{n.title}</div>
                  </div>
                ))
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setState((p) => ({ ...p, dnd: !p.dnd }))}
                className="py-1.5 rounded-lg bg-slate-800 text-slate-200 text-[10px]"
              >
                DND: {state.dnd ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => goScreen('notifications')}
                className="py-1.5 rounded-lg bg-pink-600 text-white text-[10px] font-semibold"
              >
                Full Shade
              </button>
            </div>
          </div>
        );

      default: {
        const meta = NATIVE_APP_LIST.find((x) => x.id === id);
        return (
          <div className="h-full bg-[#070B14] p-3 flex flex-col justify-between">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>{meta?.name ?? id}</span>
              <button type="button" onClick={() => goScreen('launcher')}>Back</button>
            </div>
            <div className="my-auto text-center space-y-1.5">
              <div
                className="mx-auto w-10 h-10 rounded-xl flex items-center justify-center text-white"
                style={{ backgroundColor: meta?.color ?? '#06B6D4' }}
              >
                {APP_ICONS[id] ?? <Sliders className="w-5 h-5" />}
              </div>
              <div className="text-sm font-semibold text-white">{meta?.name}</div>
            </div>
            <div className="text-[10px] font-mono text-slate-500 text-center">RW5-NutOS Native C App</div>
          </div>
        );
      }
    }
  };

  return (
    <div className="flex flex-col items-center">
      {/* Watch Bezel + Crown + Side Button */}
      <div className="relative flex items-center gap-2">
        <div
          data-testid="watch-display"
          className="relative w-[260px] h-[310px] rounded-[42px] bg-[#030509] p-[6px] border-2 border-slate-700/80 shadow-2xl overflow-hidden"
          style={{
            filter: `brightness(${Math.max(0.45, state.brightness / 100)})`,
          }}
        >
          <div
            className="w-full h-full rounded-[35px] overflow-hidden bg-black relative"
            style={{
              transform: `scale(${springScale})`,
            }}
          >
            {flashlight ? (
              <div className="w-full h-full bg-white text-slate-900 flex flex-col items-center justify-center p-4">
                <span className="font-semibold text-sm">AMOLED Torch</span>
                <button
                  type="button"
                  onClick={() => setFlashlight(false)}
                  className="mt-4 px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs"
                >
                  Turn Off
                </button>
              </div>
            ) : state.screen === 'boot' ? (
              <div className="w-full h-full bg-[#050811] flex flex-col items-center justify-center gap-2">
                <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center text-cyan-300">
                  <Watch className="w-5 h-5" />
                </div>
                <div className="font-display text-sm font-semibold text-white">RW5-NutOS</div>
                <div className="text-[10px] font-mono text-slate-400">BES2700iBP · LVGL</div>
              </div>
            ) : state.screen === 'lock' ? (
              <div className="w-full h-full bg-[#060A13] flex flex-col items-center justify-center gap-3 p-4">
                <Lock className="w-6 h-6 text-cyan-400" />
                <div className="font-display text-2xl font-bold text-white tabular-nums">{timeStr}</div>
                <button
                  type="button"
                  onClick={() => goScreen('watchface')}
                  className="px-4 py-1.5 rounded-xl bg-cyan-600 text-white text-xs font-medium"
                >
                  Unlock Watch
                </button>
              </div>
            ) : state.screen === 'watchface' ? (
              renderWatchface()
            ) : state.screen === 'launcher' ? (
              renderLauncher()
            ) : state.screen === 'control_center' ? (
              renderControlCenter()
            ) : state.screen === 'notifications' ? (
              <div className="h-full bg-[#070B14] p-3 flex flex-col">
                <div className="flex justify-between items-center pb-1.5 border-b border-slate-800">
                  <span className="text-xs font-semibold text-white">Notifications</span>
                  <button type="button" onClick={() => goScreen('watchface')} className="text-[11px] text-cyan-300">
                    Close
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto space-y-1.5 mt-2">
                  {state.notifications.length === 0 ? (
                    <div className="text-xs text-slate-500 text-center mt-10">No notifications</div>
                  ) : (
                    state.notifications.map((n) => (
                      <div key={n.id} className="p-2 rounded-xl rw5-glass-surface text-[11px]">
                        <div className="flex justify-between text-cyan-300 font-medium">
                          <span>{n.app}</span>
                          <span className="text-slate-400">{n.time}</span>
                        </div>
                        <div className="font-semibold text-white">{n.title}</div>
                        <div className="text-slate-300">{n.body}</div>
                      </div>
                    ))
                  )}
                </div>
                {state.notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setState((p) => ({ ...p, notifications: [] }))}
                    className="mt-1.5 py-1 rounded-lg bg-slate-800 text-[11px] text-slate-300"
                  >
                    Clear All
                  </button>
                )}
              </div>
            ) : state.screen === 'smart_stack' ? (
              <div className="h-full bg-[#070B14] p-3 flex flex-col justify-between">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-white flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-cyan-400" /> Smart Stack
                  </span>
                  <button type="button" onClick={() => goScreen('watchface')} className="text-[11px] text-cyan-300">
                    Face
                  </button>
                </div>
                <div className="space-y-2 my-auto">
                  <div className="p-2.5 rounded-xl rw5-glass-surface text-xs">
                    <div className="text-slate-400 text-[10px]">Activity</div>
                    <div className="font-mono font-semibold text-emerald-300 tabular-nums">
                      {state.steps} steps · {state.activeKcal} kcal
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl rw5-glass-surface text-xs">
                    <div className="text-slate-400 text-[10px]">Weather ({state.detailedWeather.cityName})</div>
                    <div className="font-mono font-semibold text-cyan-300 tabular-nums">
                      {state.weatherTempC}°C · {state.weatherCond}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl rw5-glass-surface text-xs flex justify-between items-center">
                    <span>Heart Rate</span>
                    <span className="font-mono text-rose-300 flex items-center gap-1 tabular-nums">
                      <Heart className="w-3 h-3" /> {state.heartRate}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => goScreen('launcher')}
                  className="py-1.5 rounded-lg bg-cyan-600 text-white text-xs font-medium"
                >
                  Open Launcher
                </button>
              </div>
            ) : state.screen === 'recovery' ? (
              <div className="h-full bg-[#0A080C] p-3 flex flex-col justify-between">
                <div className="text-xs font-semibold text-amber-300">RW5 Safe Recovery</div>
                <div className="text-[10px] font-mono text-slate-300 bg-slate-900/90 p-2 rounded border border-slate-800">
                  {recoveryOutput}
                </div>
                <div className="space-y-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setRecoveryOutput('Self-check OK: LTALM057 + SHA-256 + Heap OK.')}
                    className="w-full py-1.5 rounded bg-slate-800 text-slate-100"
                  >
                    Run Self-Diagnostics
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setState((p) => ({ ...p, activeWatchfaceId: 'wf-liquid' }));
                      onAppendAudit('recovery: reset active watchface');
                      setRecoveryOutput('Watchface restored to Liquid Horizon.');
                    }}
                    className="w-full py-1.5 rounded bg-slate-800 text-slate-100"
                  >
                    Reset Watchface Defaults
                  </button>
                  <button
                    type="button"
                    onClick={() => goScreen('watchface')}
                    className="w-full py-1.5 rounded bg-cyan-600 text-white font-medium"
                  >
                    Boot Normal OS
                  </button>
                </div>
              </div>
            ) : (
              renderApp()
            )}

            {/* Watch Virtual Keyboard Overlay */}
            {vkbTarget === 'alarm_label' && (
              <VirtualWatchKeyboard
                value={draftLabel}
                onChange={setDraftLabel}
                onSubmit={() => setVkbTarget(null)}
                onClose={() => setVkbTarget(null)}
                placeholder="Alarm label…"
                submitLabel="Save"
              />
            )}
            {vkbTarget === 'terminal' && (
              <VirtualWatchKeyboard
                value={termInput}
                onChange={setTermInput}
                onSubmit={() => {
                  const cmd = termInput;
                  setVkbTarget(null);
                  runNshCommand(cmd);
                }}
                onClose={() => setVkbTarget(null)}
                placeholder="nsh> command…"
                submitLabel="Run"
              />
            )}
            {vkbTarget === 'note' && (
              <VirtualWatchKeyboard
                value={newNote}
                onChange={setNewNote}
                onSubmit={() => {
                  if (newNote.trim()) {
                    setState((p) => ({ ...p, notes: [newNote.trim(), ...p.notes] }));
                    setNewNote('');
                  }
                  setVkbTarget(null);
                }}
                onClose={() => setVkbTarget(null)}
                placeholder="Watch note…"
                submitLabel="Add"
              />
            )}
          </div>
        </div>

        {/* Hardware Digital Crown + Side Button */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              aria-label="Rotate Digital Crown Up"
              onClick={() => handleCrownStep(1)}
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs text-slate-200 font-mono"
            >
              +
            </button>
            <button
              type="button"
              aria-label="Press Digital Crown"
              onClick={() => goScreen(state.screen === 'watchface' ? 'launcher' : 'watchface')}
              className="w-7 h-12 rounded-lg bg-slate-700 hover:bg-slate-600 border border-slate-500 text-[10px] font-mono text-white flex items-center justify-center"
              title="Digital Crown: Launcher / Home"
            >
              CRN
            </button>
            <button
              type="button"
              aria-label="Rotate Digital Crown Down"
              onClick={() => handleCrownStep(-1)}
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs text-slate-200 font-mono"
            >
              -
            </button>
          </div>
          <button
            type="button"
            aria-label="Side Hardware Button"
            onClick={() => goScreen(state.screen === 'control_center' ? 'watchface' : 'control_center')}
            className="w-7 h-10 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-mono text-cyan-300"
            title="Side Button: Control Center"
          >
            SYS
          </button>
        </div>
      </div>

      {/* Host Measured Frame Telemetry */}
      <div className="mt-3 w-full max-w-[300px] flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums px-1">
        <span>LTALM057 432×514</span>
        <span>{measuredFps} Hz ({frameMs} ms)</span>
      </div>

      {/* Quick Navigation Bar for Testing & Accessibility */}
      <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
        <button
          type="button"
          onClick={() => goScreen('watchface')}
          className="px-2.5 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700"
        >
          Face
        </button>
        <button
          type="button"
          onClick={() => goScreen('launcher')}
          className="px-2.5 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700"
        >
          Launcher
        </button>
        <button
          type="button"
          onClick={() => goScreen('app', 'weather')}
          className="px-2.5 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700"
        >
          Weather
        </button>
        <button
          type="button"
          onClick={() => goScreen('app', 'alarm')}
          className="px-2.5 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700"
        >
          Alarms
        </button>
        <button
          type="button"
          onClick={() => goScreen('app', 'exercises')}
          className="px-2.5 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700"
        >
          Exercises
        </button>
        <button
          type="button"
          onClick={() => goScreen('app', 'terminal')}
          className="px-2.5 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700"
        >
          NSH
        </button>
        <button
          type="button"
          onClick={() => goScreen('boot')}
          aria-label="Reboot Simulator"
          className="px-2.5 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700 flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" /> Reboot
        </button>
      </div>
    </div>
  );
};

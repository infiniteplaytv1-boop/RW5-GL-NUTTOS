import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Moon, Sun } from 'lucide-react';
import {
  ArchitectureAndTests,
  HostTestRunResult,
  WorkspaceSummary,
} from './components/ArchitectureAndTests';
import { CompanionSimulator } from './components/CompanionSimulator';
import { MoroccoMapsPanel } from './components/MoroccoMapsPanel';
import { SshTerminalPanel } from './components/SshTerminalPanel';
import { WatchSimulator } from './components/WatchSimulator';
import {
  BleLogEntry,
  createDefaultMoroccoWeather,
  createInitialWatchState,
  DetailedWeatherData,
  MoroccoLocation,
  WatchOsState,
} from './lib/rw5Types';

type TopSection = 'simulator' | 'maps' | 'ssh' | 'architecture' | 'verification';

export default function App() {
  const skipBoot =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [section, setSection] = useState<TopSection>('simulator');
  const [darkTheme, setDarkTheme] = useState<boolean>(true);
  const [watchState, setWatchState] = useState<WatchOsState>(() =>
    createInitialWatchState(skipBoot)
  );
  const [bleLogs, setBleLogs] = useState<BleLogEntry[]>([]);
  const [summary, setSummary] = useState<WorkspaceSummary | null>(null);
  const [testResult, setTestResult] = useState<HostTestRunResult | null>(null);
  const [runningTests, setRunningTests] = useState<boolean>(false);
  const [quotaBannerReason, setQuotaBannerReason] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkTheme) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkTheme]);

  useEffect(() => {
    const handleQuota = (ev: Event) => {
      const detail = (ev as CustomEvent<{ reason?: string }>).detail;
      setQuotaBannerReason(detail?.reason || 'Quota Limit Reached');
    };
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const refreshSummary = useCallback(() => {
    fetch('/api/workspace/summary')
      .then((r) => r.json())
      .then((data: WorkspaceSummary) => setSummary(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshSummary();
  }, [refreshSummary]);

  const pushBleLog = (entry: Omit<BleLogEntry, 'id' | 'timestamp'>) => {
    setBleLogs((prev) => [
      {
        ...entry,
        id: Date.now() + Math.floor(Math.random() * 1000),
        timestamp: new Date().toLocaleTimeString(),
      },
      ...prev.slice(0, 49),
    ]);
  };

  const appendAudit = (line: string) => {
    setWatchState((prev) => ({
      ...prev,
      securityAudit: [...prev.securityAudit, line],
    }));
  };

  const runHostTests = async () => {
    setRunningTests(true);
    setSection('verification');
    try {
      const res = await fetch('/api/host/run-tests', { method: 'POST' });
      const data = (await res.json()) as HostTestRunResult;
      setTestResult(data);
      refreshSummary();
    } catch {
      setTestResult({
        ok: false,
        exitCode: 1,
        stdout: '',
        stderr: 'Failed to invoke host build test endpoint.',
        timestamp: new Date().toISOString(),
      });
    } finally {
      setRunningTests(false);
    }
  };

  const compileBinaries = async () => {
    setRunningTests(true);
    setSection('verification');
    try {
      const res = await fetch('/api/host/compile-binaries', { method: 'POST' });
      const data = (await res.json()) as HostTestRunResult;
      setTestResult(data);
      refreshSummary();
    } catch {
      setTestResult({
        ok: false,
        exitCode: 1,
        stdout: '',
        stderr: 'Failed to compile host binaries & firmware images.',
        timestamp: new Date().toISOString(),
      });
    } finally {
      setRunningTests(false);
    }
  };

  const syncCityWeather = useCallback(
    async (city: MoroccoLocation): Promise<DetailedWeatherData | null> => {
      try {
        const res = await fetch(
          `/api/weather/detailed?lat=${encodeURIComponent(city.lat)}&lng=${encodeURIComponent(city.lng)}&city=${encodeURIComponent(city.name)}`
        );
        const data = await res.json();
        if (!res.ok || data.quotaExceeded) {
          if (res.status === 429 || data.quotaExceeded) {
            window.dispatchEvent(
              new CustomEvent('gmp-quota-exceeded', { detail: { reason: 'Weather 429' } })
            );
          }
          const fallback = createDefaultMoroccoWeather(city);
          fallback.statusNote = `Weather API HTTP ${res.status} — showing Morocco reference data.`;
          setWatchState((prev) => ({
            ...prev,
            weatherTempC: fallback.tempC,
            weatherCond: fallback.condition,
            detailedWeather: fallback,
          }));
          return fallback;
        }

        const cur = data.current ?? {};
        const hourlyRaw = Array.isArray(data.hourly) ? data.hourly : [];
        const dailyRaw = Array.isArray(data.daily) ? data.daily : [];

        const detailed: DetailedWeatherData = {
          cityName: city.name,
          lat: city.lat,
          lng: city.lng,
          tempC: Math.round(cur.temperature?.degrees ?? 23),
          feelsLikeC: Math.round(cur.feelsLikeTemperature?.degrees ?? cur.temperature?.degrees ?? 23),
          condition: cur.weatherCondition?.description?.text ?? 'Clear',
          humidityPct: Math.round(cur.relativeHumidity ?? 45),
          windKmh: Math.round(cur.wind?.speed?.value ?? 12),
          windDir: cur.wind?.direction?.cardinal ?? 'NW',
          uvIndex: Math.round(cur.uvIndex ?? 5),
          pressureMb: Math.round(cur.airPressure?.meanSeaLevelMillibars ?? 1016),
          visibilityKm: Math.round(cur.visibility?.distance ?? 16),
          dewPointC: Math.round(cur.dewPoint?.degrees ?? 10),
          precipProbPct: Math.round(cur.precipitation?.probability?.percent ?? 0),
          cloudCoverPct: Math.round(cur.cloudCover ?? 10),
          hourly:
            hourlyRaw.length > 0
              ? hourlyRaw.slice(0, 8).map((h: Record<string, any>, idx: number) => ({
                  hourLabel:
                    idx === 0
                      ? 'Now'
                      : `${String(h.displayDateTime?.hours ?? idx).padStart(2, '0')}:00`,
                  tempC: Math.round(h.temperature?.degrees ?? 22),
                  condition: h.weatherCondition?.description?.text ?? 'Clear',
                  precipPct: Math.round(h.precipitation?.probability?.percent ?? 0),
                  windKmh: Math.round(h.wind?.speed?.value ?? 10),
                }))
              : createDefaultMoroccoWeather(city).hourly,
          daily:
            dailyRaw.length > 0
              ? dailyRaw.slice(0, 5).map((d: Record<string, any>, idx: number) => ({
                  dayLabel:
                    idx === 0
                      ? 'Today'
                      : `${d.displayDate?.month ?? ''}/${d.displayDate?.day ?? idx + 1}`,
                  minC: Math.round(d.minTemperature?.degrees ?? 14),
                  maxC: Math.round(d.maxTemperature?.degrees ?? 25),
                  condition: d.daytimeForecast?.weatherCondition?.description?.text ?? 'Sunny',
                  precipPct: Math.round(d.daytimeForecast?.precipitation?.probability?.percent ?? 5),
                  uvMax: Math.round(d.daytimeForecast?.uvIndex ?? 6),
                }))
              : createDefaultMoroccoWeather(city).daily,
          source: 'google_weather_api',
          statusNote: 'Live Google Maps Platform Weather API',
        };

        setWatchState((prev) => ({
          ...prev,
          weatherTempC: detailed.tempC,
          weatherCond: detailed.condition,
          detailedWeather: detailed,
          lastSyncTime: new Date().toLocaleTimeString(),
        }));
        return detailed;
      } catch {
        const fallback = createDefaultMoroccoWeather(city);
        setWatchState((prev) => ({
          ...prev,
          weatherTempC: fallback.tempC,
          weatherCond: fallback.condition,
          detailedWeather: fallback,
        }));
        return fallback;
      }
    },
    []
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080B12] text-slate-900 dark:text-slate-100 transition-colors">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#080B12]/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#simulator"
            onClick={(e) => {
              e.preventDefault();
              setSection('simulator');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            RW5-NutOS
          </a>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {(
              [
                ['simulator', 'Simulator'],
                ['maps', 'Morocco Maps'],
                ['ssh', 'SSH'],
                ['architecture', 'Architecture'],
                ['verification', 'Binaries & Verify'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSection(key)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 pb-0.5 transition-colors border-b-2 ${
                  section === key
                    ? 'border-cyan-500 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={compileBinaries}
              className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              {runningTests ? 'Compiling…' : 'Compile & Test'}
            </button>
          </div>
        </div>
      </header>

      {/* Two-Tier Demo Key Sticky Quota Banner (only shown if Maps/Weather API quota hits 429/OverQuota) */}
      {quotaBannerReason && (
        <div
          role="alert"
          className="bg-amber-500/15 border-b border-amber-500/40 text-amber-800 dark:text-amber-200 px-4 py-2.5 text-xs"
        >
          <div className="max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
              <span>
                Google Maps Platform daily Demo Key quota reached ({quotaBannerReason}). Map/route
                live calls are paused — switch to your own Cloud API key to continue without limits.{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-semibold"
                >
                  Upgrade API Key
                </a>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setQuotaBannerReason(null)}
              className="text-xs underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="max-w-[1380px] mx-auto px-4 sm:px-6 py-6">
        {/* Mobile Section Switcher */}
        <nav
          aria-label="Mobile section navigation"
          className="md:hidden grid grid-cols-5 gap-1 p-1 mb-4 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        >
          {(
            [
              ['simulator', 'Watch'],
              ['maps', 'Maps'],
              ['ssh', 'SSH'],
              ['architecture', 'Arch'],
              ['verification', 'Bins'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSection(key)}
              className={`py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                section === key
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Sub-header Workbench Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-200 dark:border-slate-800/80">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Redmi Watch 5 Global Ecosystem
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              M2462W1 · BES2700iBP (Dual STAR-MC1) · LTALM057 432×514 · NuttX NSH + Android 7.0+ Companion
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDarkTheme((d) => !d)}
              aria-label={darkTheme ? 'Switch to light theme' : 'Switch to dark theme'}
              className="px-3 py-2 rounded-lg bg-white dark:bg-[#0F1522] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {darkTheme ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkTheme ? 'Light Theme' : 'Dark Theme'}</span>
            </button>
          </div>
        </div>

        {/* Keep simulator mounted so Workout GPS, Alarms, Calculator, and Shell state persist across tabs */}
        <div
          className={
            section === 'simulator'
              ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch'
              : 'hidden'
          }
        >
          <section className="lg:col-span-5 bg-white dark:bg-[#0F1522] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col items-center justify-between">
            <div className="w-full flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  RW5-NutOS Watch Simulator
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  LVGL Liquid Glass · 20 Native Apps · NSH Shell · Virtual Keyboard
                </p>
              </div>
              <span className="text-xs font-mono text-cyan-600 dark:text-cyan-300">
                {watchState.screen}
              </span>
            </div>

            <WatchSimulator
              state={watchState}
              setState={setWatchState}
              onAppendAudit={appendAudit}
              onSyncCityWeather={syncCityWeather}
              onOpenMoroccoMaps={() => setSection('maps')}
            />

            <div className="w-full mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex justify-between">
              <span>Alarms: {watchState.alarms.length} · RPKs: {watchState.installedRpks.length}</span>
              <span>GPS: {watchState.workout.active ? `${watchState.workout.mode} Live` : 'Standby'}</span>
            </div>
          </section>

          <section className="lg:col-span-7">
            <CompanionSimulator
              state={watchState}
              setState={setWatchState}
              bleLogs={bleLogs}
              onPushBleLog={pushBleLog}
              samplePackages={summary?.samplePackages ?? []}
              onSyncCityWeather={syncCityWeather}
              onOpenSection={(s) => setSection(s)}
            />
          </section>
        </div>

        {section === 'maps' && (
          <MoroccoMapsPanel
            watchState={watchState}
            setWatchState={setWatchState}
            onSyncCityWeather={syncCityWeather}
          />
        )}

        {section === 'ssh' && <SshTerminalPanel />}

        {(section === 'architecture' || section === 'verification') && (
          <ArchitectureAndTests
            mode={section}
            summary={summary}
            bleLogs={bleLogs}
            watchState={watchState}
            testResult={testResult}
            runningTests={runningTests}
            onRunHostTests={runHostTests}
            onCompileBinaries={compileBinaries}
          />
        )}
      </main>
    </div>
  );
}

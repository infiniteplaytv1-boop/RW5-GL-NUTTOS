import React, { useState } from 'react';
import {
  Bluetooth,
  CheckCircle2,
  FileArchive,
  Lock,
  Package,
  RefreshCw,
  Send,
  ShieldAlert,
  Sliders,
  Upload,
  Watch,
} from 'lucide-react';
import {
  chunkGattPayload,
  decodeGattFrame,
  encodeGattFrame,
  evalWatchfaceLua,
  formatHexPreview,
  getAndroidBlePermissions,
  RW5_CMD,
} from '../lib/rw5Engine';
import { BleLogEntry, WatchOsState } from '../lib/rw5Types';

interface CompanionSimulatorProps {
  state: WatchOsState;
  setState: React.Dispatch<React.SetStateAction<WatchOsState>>;
  bleLogs: BleLogEntry[];
  onPushBleLog: (entry: Omit<BleLogEntry, 'id' | 'timestamp'>) => void;
  samplePackages: Array<{ filename: string; sizeBytes: number; sha256: string }>;
  onSyncCityWeather: (city: import('../lib/rw5Types').MoroccoLocation) => Promise<import('../lib/rw5Types').DetailedWeatherData | null>;
  onOpenSection: (sec: 'maps' | 'ssh') => void;
}

type CompanionTab = 'dashboard' | 'rpk' | 'watchfaces' | 'controls' | 'firmware';

interface InspectedRpk {
  valid: boolean;
  sha256: string;
  sizeBytes: number;
  files: string[];
  manifest?: {
    package: string;
    name: string;
    versionName: string;
    versionCode?: number;
    minAPILevel?: number;
    permissions?: Array<{ name: string }>;
    router?: { entry?: string };
  };
  error?: string | null;
}

export const CompanionSimulator: React.FC<CompanionSimulatorProps> = ({
  state,
  setState,
  bleLogs,
  onPushBleLog,
  samplePackages,
  onSyncCityWeather,
  onOpenSection,
}) => {
  const [tab, setTab] = useState<CompanionTab>('dashboard');
  const [apiLevel, setApiLevel] = useState<number>(24);
  const [permGranted, setPermGranted] = useState<boolean>(true);
  const [seq, setSeq] = useState<number>(1);
  const [inspected, setInspected] = useState<InspectedRpk | null>(null);
  const [inspectStatus, setInspectStatus] = useState<string>('');
  const [notifTitle, setNotifTitle] = useState<string>('Build Complete');
  const [notifBody, setNotifBody] = useState<string>('RW5-NutOS C suite verified.');
  const [luaDraft, setLuaDraft] = useState<string>(
    state.watchfaces.find((w) => w.id === state.activeWatchfaceId)?.luaScript ?? 'sub="ring_pct"'
  );
  const [luaCheckMsg, setLuaCheckMsg] = useState<string>('');
  const [fwCheckedSha, setFwCheckedSha] = useState<string>('');

  const permSpec = getAndroidBlePermissions(apiLevel);

  const sendGattCommand = (cmdName: string, cmdCode: number, payloadBytes: Uint8Array) => {
    const nextSeq = (seq % 255) + 1;
    setSeq(nextSeq);
    const frameBytes = encodeGattFrame({
      seq: nextSeq,
      cmd: cmdCode,
      payload: payloadBytes,
    });
    const decoded = decodeGattFrame(frameBytes);
    onPushBleLog({
      direction: 'TX',
      cmdName,
      seq: nextSeq,
      chunkLabel: '1/1',
      hexPreview: formatHexPreview(frameBytes),
      status: decoded ? 'FRAME' : 'ERR',
    });

    const ackBytes = encodeGattFrame({
      seq: nextSeq,
      cmd: RW5_CMD.ACK,
      payload: new Uint8Array([cmdCode, cmdCode === RW5_CMD.FW_VALIDATE ? 0x06 : 0x00]),
    });
    onPushBleLog({
      direction: 'RX',
      cmdName: cmdCode === RW5_CMD.FW_VALIDATE ? 'NACK_FLASH_LOCKED' : 'ACK',
      seq: nextSeq,
      chunkLabel: '1/1',
      hexPreview: formatHexPreview(ackBytes),
      status: cmdCode === RW5_CMD.FW_VALIDATE ? 'LOCKED' : 'ACK',
    });
  };

  const inspectSampleRpk = async (filename: string) => {
    setInspectStatus(`Inspecting ${filename}...`);
    try {
      const res = await fetch('/api/rpk/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sampleFilename: filename }),
      });
      const data = (await res.json()) as InspectedRpk;
      setInspected(data);
      setInspectStatus(data.valid ? 'Package manifest & SHA-256 verified.' : data.error ?? 'Invalid RPK');
    } catch {
      setInspectStatus('Failed to inspect RPK archive.');
    }
  };

  const handleSafFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setInspectStatus(`Reading SAF stream: ${file.name}...`);
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const base64Data = btoa(bin);
    try {
      const res = await fetch('/api/rpk/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ base64Data }),
      });
      const data = (await res.json()) as InspectedRpk;
      setInspected(data);
      setInspectStatus(data.valid ? `SAF parsed ${file.name}` : data.error ?? 'Invalid RPK');
    } catch {
      setInspectStatus('Upload inspection error.');
    }
  };

  const installInspectedRpkOverBle = () => {
    if (!inspected?.valid || !inspected.manifest) return;
    const man = inspected.manifest;
    const manifestBytes = new TextEncoder().encode(JSON.stringify(man));
    const chunks = chunkGattPayload(RW5_CMD.RPK_CHUNK, manifestBytes, seq + 1);
    chunks.forEach((chunk, idx) => {
      onPushBleLog({
        direction: 'TX',
        cmdName: 'RPK_CHUNK',
        seq: (seq + 1 + idx) & 0xff,
        chunkLabel: `${idx + 1}/${chunks.length}`,
        hexPreview: formatHexPreview(chunk),
        status: 'FRAME',
      });
    });
    const commitAck = encodeGattFrame({
      seq: (seq + chunks.length + 1) & 0xff,
      cmd: RW5_CMD.ACK,
      payload: new Uint8Array([RW5_CMD.RPK_COMMIT, 0x00]),
    });
    onPushBleLog({
      direction: 'RX',
      cmdName: 'RPK_COMMIT_ACK',
      seq: (seq + chunks.length + 1) & 0xff,
      chunkLabel: '1/1',
      hexPreview: formatHexPreview(commitAck),
      status: 'ACK',
    });
    setSeq((s) => s + chunks.length + 2);

    const perms = (man.permissions ?? []).map((p) => p.name);
    setState((prev) => {
      const exists = prev.installedRpks.some((r) => r.packageId === man.package);
      const nextItem = {
        packageId: man.package,
        name: man.name,
        versionName: man.versionName || '1.0.0',
        sha256: inspected.sha256,
        sizeBytes: inspected.sizeBytes,
        permissions: perms,
        grantedPermissions: perms.filter((p) => !p.includes('STORAGE')),
        entryPage: man.router?.entry ?? 'pages/index',
      };
      return {
        ...prev,
        installedRpks: exists
          ? prev.installedRpks.map((r) => (r.packageId === man.package ? nextItem : r))
          : [...prev.installedRpks, nextItem],
        securityAudit: [
          ...prev.securityAudit,
          `rpk_mgr: installed ${man.package} v${nextItem.versionName}`,
        ],
      };
    });
    setInspectStatus(`Transferred & installed ${man.name} over GATT.`);
  };

  const applyLuaScript = () => {
    const testRes = evalWatchfaceLua(luaDraft, {
      hour: 10,
      minute: 24,
      second: 0,
      batteryPct: state.batteryPct,
      steps: state.steps,
      heartRate: state.heartRate,
      tempC: state.weatherTempC,
      weatherCond: state.weatherCond,
    });
    if (!testRes.valid) {
      setLuaCheckMsg(`Sandbox Blocked: ${testRes.errorMsg}`);
      return;
    }
    setState((prev) => ({
      ...prev,
      watchfaces: prev.watchfaces.map((w) =>
        w.id === prev.activeWatchfaceId ? { ...w, luaScript: luaDraft } : w
      ),
    }));
    sendGattCommand('WF_LUA_SYNC', RW5_CMD.WF_SELECT, new TextEncoder().encode(luaDraft.slice(0, 120)));
    setLuaCheckMsg(`Lua script applied (${testRes.stepsExecuted} sandbox steps).`);
  };

  return (
    <div className="bg-white dark:bg-[#0F1522] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col h-full">
      {/* Companion Header & API Level Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            RW5 Companion (Android 7+)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            minSdk 24 · Material Views · {permSpec.model}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="api-level-select" className="text-xs text-slate-500 dark:text-slate-400">
            Target API
          </label>
          <select
            id="api-level-select"
            value={apiLevel}
            onChange={(e) => setApiLevel(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100"
          >
            <option value={24}>API 24 (Android 7.0)</option>
            <option value={29}>API 29 (Android 10)</option>
            <option value={33}>API 33 (Android 13)</option>
          </select>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 mt-3 rounded-xl bg-slate-100 dark:bg-slate-900 overflow-x-auto">
        {(
          [
            ['dashboard', 'Home'],
            ['rpk', 'RPK Apps'],
            ['watchfaces', 'Watchfaces'],
            ['controls', 'Controls'],
            ['firmware', 'Firmware'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === key
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="mt-4 flex-1 space-y-4 overflow-y-auto">
        {tab === 'dashboard' && (
          <div className="space-y-4">
            {/* Permission Guard Panel */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Runtime BLE Permissions (API {apiLevel})
                </span>
                <button
                  type="button"
                  onClick={() => setPermGranted((p) => !p)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                    permGranted
                      ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {permGranted ? 'Granted' : 'Denied (Tap to Grant)'}
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{permSpec.rationale}</p>
              <div className="text-[11px] font-mono text-slate-700 dark:text-slate-300">
                {permSpec.permissions.join(' · ')}
              </div>
            </div>

            {/* Watch Summary Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Connection</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Bluetooth className="w-3.5 h-3.5 text-cyan-500" />
                  {permGranted && state.bluetoothConnected ? 'Simulated GATT' : 'Blocked / Off'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Battery</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {state.batteryPct}% · 550 mAh
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Storage</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  164 MB Flash
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Active Face</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {state.watchfaces.find((w) => w.id === state.activeWatchfaceId)?.name}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Installed RPKs</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {state.installedRpks.length} packages
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Last Sync</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {state.lastSyncTime}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!permGranted}
                onClick={() => {
                  setState((p) => ({
                    ...p,
                    bluetoothConnected: true,
                    lastSyncTime: new Date().toLocaleTimeString(),
                  }));
                  sendGattCommand('PING_SYNC', RW5_CMD.PING, new Uint8Array([0x01]));
                }}
                className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Ping & Sync Watch
              </button>
              <button
                type="button"
                onClick={() => setTab('rpk')}
                className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5"
              >
                <Package className="w-3.5 h-3.5" /> Manage RPK Packages
              </button>
              <button
                type="button"
                onClick={async () => {
                  const { MOROCCO_CITIES } = await import('../lib/rw5Types');
                  const target =
                    MOROCCO_CITIES.find((c) => c.name === state.detailedWeather.cityName) ??
                    MOROCCO_CITIES[5];
                  const w = await onSyncCityWeather(target);
                  if (w) {
                    sendGattCommand(
                      'SYNC_WEATHER',
                      RW5_CMD.SYNC_WEATHER,
                      new TextEncoder().encode(`${w.cityName}:${w.tempC}C`)
                    );
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium"
              >
                Sync Detailed Weather ({state.detailedWeather.cityName})
              </button>
              <button
                type="button"
                onClick={() => onOpenSection('maps')}
                className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium"
              >
                Morocco Maps & Itinerary
              </button>
              <button
                type="button"
                onClick={() => onOpenSection('ssh')}
                className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium"
              >
                SSH to Watch
              </button>
            </div>

            {/* Live Weather & GPS Summary Card */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Detailed Weather ({state.detailedWeather.cityName})</div>
                <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                  {state.detailedWeather.tempC}°C · {state.detailedWeather.condition}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                  Humidity {state.detailedWeather.humidityPct}% · Wind {state.detailedWeather.windKmh} km/h · UV {state.detailedWeather.uvIndex}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Watch Workout & GNSS</div>
                <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                  {state.workout.mode} · {(state.workout.distanceMeters / 1000).toFixed(2)} km
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {state.workout.currentLat.toFixed(4)}, {state.workout.currentLng.toFixed(4)}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'rpk' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Storage Access Framework (.rpk ZIP Inspector)
                </span>
                <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Select .rpk</span>
                  <input
                    type="file"
                    accept=".rpk,.zip"
                    onChange={handleSafFileUpload}
                    className="sr-only"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {samplePackages.map((pkg) => (
                  <button
                    key={pkg.filename}
                    type="button"
                    onClick={() => inspectSampleRpk(pkg.filename)}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 flex items-center gap-1.5 hover:border-cyan-500"
                  >
                    <FileArchive className="w-3.5 h-3.5 text-cyan-500" />
                    <span>{pkg.filename}</span>
                  </button>
                ))}
              </div>
              {inspectStatus && (
                <div className="text-xs font-mono text-cyan-600 dark:text-cyan-300">{inspectStatus}</div>
              )}
            </div>

            {inspected && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {inspected.manifest?.name ?? 'Invalid RPK'}
                  </span>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {inspected.sizeBytes} bytes
                  </span>
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 break-all">
                  pkg: {inspected.manifest?.package ?? '—'} · sha256: {inspected.sha256.slice(0, 24)}…
                </div>
                {inspected.manifest?.permissions && (
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Permissions:{' '}
                    {inspected.manifest.permissions.map((p) => p.name).join(', ') || 'None'}
                  </div>
                )}
                {inspected.valid && (
                  <button
                    type="button"
                    onClick={installInspectedRpkOverBle}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Transfer & Install via BLE GATT
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Installed on Watch ({state.installedRpks.length})
              </h3>
              {state.installedRpks.map((r) => (
                <div
                  key={r.packageId}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {r.name} · v{r.versionName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {r.packageId}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sendGattCommand('RPK_UNINSTALL', RW5_CMD.RPK_UNINSTALL, new TextEncoder().encode(r.packageId));
                      setState((p) => ({
                        ...p,
                        installedRpks: p.installedRpks.filter((x) => x.packageId !== r.packageId),
                      }));
                    }}
                    className="px-2.5 py-1 rounded bg-rose-600/15 text-rose-600 dark:text-rose-300 text-xs font-medium"
                  >
                    Uninstall
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'watchfaces' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {state.watchfaces.map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => {
                    setState((p) => ({ ...p, activeWatchfaceId: wf.id }));
                    setLuaDraft(wf.luaScript);
                    sendGattCommand('WF_SELECT', RW5_CMD.WF_SELECT, new TextEncoder().encode(wf.id));
                  }}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    wf.id === state.activeWatchfaceId
                      ? 'bg-cyan-500/15 border-cyan-500 text-slate-900 dark:text-white'
                      : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Watch className="w-4 h-4 text-cyan-500" />
                    <span className="text-[10px] font-mono text-slate-500">{wf.kind}</span>
                  </div>
                  <div className="mt-1.5 text-xs font-semibold">{wf.name}</div>
                </button>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
              <label
                htmlFor="lua-watchface-editor"
                className="block text-xs font-semibold text-slate-900 dark:text-white"
              >
                Sandboxed Lua Watchface Script
              </label>
              <textarea
                id="lua-watchface-editor"
                rows={3}
                value={luaDraft}
                onChange={(e) => setLuaDraft(e.target.value)}
                className="w-full rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 p-2 font-mono text-xs text-slate-900 dark:text-slate-100"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={applyLuaScript}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium"
                >
                  Validate & Push Lua
                </button>
                <button
                  type="button"
                  onClick={() => setLuaDraft('os.execute("rm -rf /")')}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs"
                >
                  Test Unsafe Call
                </button>
              </div>
              {luaCheckMsg && (
                <div className="text-xs font-mono text-amber-600 dark:text-amber-300">{luaCheckMsg}</div>
              )}
            </div>
          </div>
        )}

        {tab === 'controls' && (
          <div className="space-y-3.5">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-cyan-500" /> Display Brightness
                </span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {state.brightness}%
                </span>
              </div>
              <input
                aria-label="Companion Brightness Control"
                type="range"
                min={10}
                max={100}
                value={state.brightness}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setState((p) => ({ ...p, brightness: val }));
                  sendGattCommand('SET_BRIGHTNESS', RW5_CMD.SET_BRIGHTNESS, new Uint8Array([val]));
                }}
                className="w-full accent-cyan-500"
              />

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = !state.dnd;
                    setState((p) => ({ ...p, dnd: next }));
                    sendGattCommand('SET_DND', RW5_CMD.SET_DND, new Uint8Array([next ? 1 : 0]));
                  }}
                  className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs flex justify-between"
                >
                  <span>Do Not Disturb</span>
                  <span className="font-mono text-cyan-500">{state.dnd ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !state.aod;
                    setState((p) => ({ ...p, aod: next }));
                    sendGattCommand('SET_AOD', RW5_CMD.SET_AOD, new Uint8Array([next ? 1 : 0]));
                  }}
                  className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs flex justify-between"
                >
                  <span>Always-On</span>
                  <span className="font-mono text-cyan-500">{state.aod ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !state.batterySaver;
                    setState((p) => ({ ...p, batterySaver: next }));
                    sendGattCommand('SET_SAVER', RW5_CMD.SET_BATTERY_SAVER, new Uint8Array([next ? 1 : 0]));
                  }}
                  className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs flex justify-between"
                >
                  <span>Battery Saver</span>
                  <span className="font-mono text-cyan-500">{state.batterySaver ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setState((p) => ({ ...p, screen: 'boot' }));
                    sendGattCommand('REBOOT_OS', RW5_CMD.REBOOT, new Uint8Array([0x01]));
                  }}
                  className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-amber-600 dark:text-amber-300 font-medium"
                >
                  Reboot Watch OS
                </button>
              </div>
            </div>

            {/* Push Notification Relay */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Notification Sync Relay
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  aria-label="Notification Title"
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
                <input
                  aria-label="Notification Body"
                  value={notifBody}
                  onChange={(e) => setNotifBody(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const payload = new TextEncoder().encode(`${notifTitle}: ${notifBody}`.slice(0, 120));
                  sendGattCommand('PUSH_NOTIF', RW5_CMD.PUSH_NOTIFICATION, payload);
                  setState((p) => ({
                    ...p,
                    notifications: [
                      {
                        id: String(Date.now()),
                        app: 'RW5 Companion',
                        title: notifTitle,
                        body: notifBody,
                        time: 'Now',
                      },
                      ...p.notifications,
                    ],
                  }));
                }}
                className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" /> Push to Watch
              </button>
            </div>
          </div>
        )}

        {tab === 'firmware' && (
          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-300">
                <ShieldAlert className="w-4 h-4" />
                <span>Hardware Flashing Safety Interlock Engaged</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                Flashing remains disabled until a verified M2462W1 / BES2700iBP update protocol and
                exact flash partition offsets are confirmed from hardware evidence. Protected regions
                (Bootloader, Calibration, Factory, Radio NV, Recovery) are permanently locked.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Image SHA-256 & Target Compatibility Check
              </div>
              <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
                Expected Target: Model M2462W1 · SoC BES2700iBP · Display LTALM057
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    sendGattCommand('FW_VALIDATE', RW5_CMD.FW_VALIDATE, new Uint8Array([0x52, 0x57, 0x35]));
                    setFwCheckedSha('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-medium"
                >
                  Run Pre-Flight Check
                </button>
                <button
                  type="button"
                  disabled
                  className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-400 text-xs font-medium flex items-center gap-1.5 cursor-not-allowed"
                >
                  <Lock className="w-3.5 h-3.5" /> Flash Image (Locked)
                </button>
              </div>
              {fwCheckedSha && (
                <div className="text-[11px] font-mono text-amber-600 dark:text-amber-300 break-all">
                  Preflight returned RW5_ERR_FLASH_LOCKED · SHA256={fwCheckedSha}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Compact Recent Wire Frame Footer */}
      <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
        <span>GATT Service 72570001</span>
        <span className="truncate max-w-[260px]">
          {bleLogs[0] ? `${bleLogs[0].direction} ${bleLogs[0].cmdName} (${bleLogs[0].status})` : 'Idle'}
        </span>
      </div>
    </div>
  );
};

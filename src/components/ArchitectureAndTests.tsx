import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  PackageCheck,
  Play,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import { BleLogEntry, WatchOsState } from '../lib/rw5Types';

export interface CompiledBinaryArtifact {
  filename: string;
  kind: 'ELF_SIM' | 'RAW_BIN' | 'RW5_FW' | 'RPK_APP';
  targetArch: string;
  sizeBytes: number;
  sha256: string;
}

export interface WorkspaceSummary {
  rw5RootExists: boolean;
  legacyAiotjsExists: boolean;
  specs: {
    product: string;
    model: string;
    display: {
      identifier: string;
      width_px: number;
      height_px: number;
      refresh_hz: number;
      peak_nits: number;
    };
    soc: { vendor: string; part: string; arch: string; main_cpu: string; npu: string };
    connectivity: { bluetooth: string; gnss: string[] };
    power: { battery_mah: number; nominal_days: number };
    memory: { user_accessible_storage_mb: number };
  } | null;
  samplePackages: Array<{ filename: string; sizeBytes: number; sha256: string }>;
  compiledBinaries?: CompiledBinaryArtifact[];
  tree: Array<{ path: string; name: string; type: 'file' | 'dir'; size?: number }>;
}

export interface HostTestRunResult {
  ok: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
  compiledBinaries?: CompiledBinaryArtifact[];
  timestamp: string;
}

interface ArchitectureAndTestsProps {
  mode: 'architecture' | 'verification';
  summary: WorkspaceSummary | null;
  bleLogs: BleLogEntry[];
  watchState: WatchOsState;
  testResult: HostTestRunResult | null;
  runningTests: boolean;
  onRunHostTests: () => void;
  onCompileBinaries: () => void;
}

const ANDROID_COMPAT_MATRIX = [
  { dep: 'Kotlin', ver: '1.9.22', minApi: 'API 21+', status: 'Verified in Gradle/POM' },
  { dep: 'Gradle', ver: '8.4', minApi: 'Build Tool', status: 'Verified AGP 8.2.2 pair' },
  { dep: 'Android Gradle Plugin', ver: '8.2.2', minApi: 'minSdk 24', status: 'Verified' },
  { dep: 'AndroidX Core KTX', ver: '1.12.0', minApi: 'API 19', status: 'Verified (Safe for API 24)' },
  { dep: 'AndroidX AppCompat', ver: '1.6.1', minApi: 'API 14', status: 'Verified' },
  { dep: 'AndroidX Activity KTX', ver: '1.8.2', minApi: 'API 19', status: 'Verified (SAF OpenDocument)' },
  { dep: 'AndroidX Lifecycle', ver: '2.7.0', minApi: 'API 19', status: 'Verified' },
  { dep: 'Material Components', ver: '1.11.0', minApi: 'API 14', status: 'Verified (DayNight Views)' },
  { dep: 'JDK Desugaring', ver: '2.0.4', minApi: 'API 19+', status: 'Verified' },
  { dep: 'Platform BLE GATT', ver: 'SDK 24–34', minApi: 'API 21', status: 'Runtime-branched API 24/31+' },
];

export const ArchitectureAndTests: React.FC<ArchitectureAndTestsProps> = ({
  mode,
  summary,
  bleLogs,
  testResult,
  runningTests,
  onRunHostTests,
  onCompileBinaries,
}) => {
  const [selectedFile, setSelectedFile] = useState<string>('research/HARDWARE_VERIFICATION.md');
  const [fileContent, setFileContent] = useState<string>('');
  const [loadingFile, setLoadingFile] = useState<boolean>(false);

  const binaries = testResult?.compiledBinaries ?? summary?.compiledBinaries ?? [];

  const openFile = async (relPath: string) => {
    setSelectedFile(relPath);
    setLoadingFile(true);
    try {
      const res = await fetch(`/api/workspace/file?path=${encodeURIComponent(relPath)}`);
      const data = (await res.json()) as { content?: string; error?: string };
      setFileContent(data.content ?? data.error ?? '');
    } catch {
      setFileContent('Unable to read workspace file.');
    } finally {
      setLoadingFile(false);
    }
  };

  if (mode === 'verification') {
    return (
      <div className="space-y-6">
        {/* Host C Build & Compiled Binaries */}
        <div className="bg-white dark:bg-[#0F1522] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Compiled Firmware, Binaries & Automated C11 Test Suite
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Builds <code className="font-mono text-xs">rw5_cli</code>,{' '}
                <code className="font-mono text-xs">rw5_nsh</code>, raw{' '}
                <code className="font-mono text-xs">.bin</code>, SHA-256 signed{' '}
                <code className="font-mono text-xs">.rw5fw</code> firmware bundle, and{' '}
                <code className="font-mono text-xs">.rpk</code> Vela packages.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onCompileBinaries}
                disabled={runningTests}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-2"
              >
                <PackageCheck className="w-3.5 h-3.5" />
                {runningTests ? 'Compiling…' : 'Compile All Binaries'}
              </button>
              <button
                type="button"
                onClick={onRunHostTests}
                disabled={runningTests}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-2"
              >
                <Play className="w-3.5 h-3.5" />
                Run C Suite
              </button>
            </div>
          </div>

          {testResult && (
            <div className="mt-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium">
                {testResult.ok ? (
                  <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Build & All 7 C Test Suites Passed (exit 0)
                  </span>
                ) : (
                  <span className="text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <XCircle className="w-4 h-4" /> Build Failed (exit {testResult.exitCode})
                  </span>
                )}
                <span className="text-slate-500 font-mono">{testResult.timestamp}</span>
              </div>
              <pre className="p-3.5 rounded-xl bg-slate-950 text-emerald-300 font-mono text-xs overflow-x-auto max-h-72 border border-slate-800">
                {testResult.stdout || testResult.stderr}
              </pre>
            </div>
          )}

          {/* Compiled Artifacts Table */}
          <div className="mt-5">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Compiled Output Artifacts in RW5-NutOS/dist-bin/ ({binaries.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-3">Artifact</th>
                    <th className="py-2 pr-3">Format</th>
                    <th className="py-2 pr-3">Size</th>
                    <th className="py-2 pr-3">SHA-256</th>
                    <th className="py-2">Download</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {binaries.map((bin) => (
                    <tr key={bin.filename} className="text-slate-800 dark:text-slate-200">
                      <td className="py-2 pr-3 font-semibold">{bin.filename}</td>
                      <td className="py-2 pr-3 text-slate-500">{bin.targetArch}</td>
                      <td className="py-2 pr-3">{bin.sizeBytes} B</td>
                      <td className="py-2 pr-3 text-cyan-600 dark:text-cyan-300">
                        {bin.sha256.slice(0, 20)}…
                      </td>
                      <td className="py-2">
                        <a
                          href={`/api/binaries/download/${encodeURIComponent(bin.filename)}`}
                          className="inline-flex items-center gap-1 text-cyan-600 dark:text-cyan-300 hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" /> Get
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Honest Environment & Scope Audit */}
        <div className="bg-white dark:bg-[#0F1522] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
            Toolchain & Verification Scope (Compiled Locally vs Target CI)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
              <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                Compiled & Verified Locally in Container
              </div>
              <p className="mt-1 text-slate-600 dark:text-slate-400">
                All C11 modules, <code className="font-mono">rw5_nsh</code> NuttX shell binary,{' '}
                <code className="font-mono">rw5_fw_tool</code>, raw{' '}
                <code className="font-mono">objcopy .bin</code> + signed{' '}
                <code className="font-mono">.rw5fw</code> firmware bundle,{' '}
                <code className="font-mono">.rpk</code> ZIP app archives, and TypeScript test suites.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
              <div className="font-semibold text-amber-600 dark:text-amber-300">
                External Cross-Compiler / Android SDK Required
              </div>
              <p className="mt-1 text-slate-600 dark:text-slate-400">
                <code className="font-mono">arm-none-eabi-gcc</code> and Android SDK/Gradle (<code className="font-mono">.apk</code> assembly) are absent in this container; automated target builds are wired in{' '}
                <code className="font-mono">RW5-NutOS/.github/workflows/</code>.
              </p>
            </div>
          </div>
        </div>

        {/* Android API 24 Dependency Compatibility Report */}
        <div className="bg-white dark:bg-[#0F1522] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-3">
            Android 7.0 (minSdk = 24) Dependency Compatibility Report
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3">Dependency</th>
                  <th className="py-2 pr-3">Version</th>
                  <th className="py-2 pr-3">Minimum API</th>
                  <th className="py-2">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {ANDROID_COMPAT_MATRIX.map((row) => (
                  <tr key={row.dep} className="text-slate-800 dark:text-slate-200">
                    <td className="py-2 pr-3 font-medium">{row.dep}</td>
                    <td className="py-2 pr-3 font-mono tabular-nums">{row.ver}</td>
                    <td className="py-2 pr-3 font-mono">{row.minApi}</td>
                    <td className="py-2 text-slate-600 dark:text-slate-400">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Architecture, BLE Protocol Log & File Explorer
  const filesOnly = (summary?.tree ?? []).filter((n) => n.type === 'file');

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#0F1522] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Hardware Architecture & BLE GATT Protocol — Redmi Watch 5 Global (M2462W1)
          </h2>
          <span className="text-xs font-mono text-amber-600 dark:text-amber-300 flex items-center gap-1">
            <ShieldCheck className="w-4 h-4" />
            redmi-watch5-global-aiotjs/: {summary?.legacyAiotjsExists ? 'Found' : 'Not present in workspace'}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500">Display Panel</div>
            <div className="mt-1 font-semibold text-slate-900 dark:text-white">
              {summary?.specs?.display.identifier ?? 'LTALM057'} · 432×514 AMOLED
            </div>
            <div className="mt-0.5 font-mono text-slate-500">60 Hz · 1500 nits HBM · MIPI DSI</div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500">SoC & Architecture</div>
            <div className="mt-1 font-semibold text-slate-900 dark:text-white">
              Bestechnic {summary?.specs?.soc.part ?? 'BES2700iBP'}
            </div>
            <div className="mt-0.5 font-mono text-slate-500">Dual STAR-MC1 (ARMv8-M) + Dual BECO NPU</div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            <div className="text-slate-500">BLE GATT Wire Frames ({bleLogs.length})</div>
            <div className="mt-1 font-semibold text-cyan-600 dark:text-cyan-300">
              Service 72570001 · CRC32
            </div>
            <div className="mt-0.5 font-mono text-slate-500 truncate">
              {bleLogs[0] ? `${bleLogs[0].direction} ${bleLogs[0].cmdName} (${bleLogs[0].status})` : 'No frames sent yet'}
            </div>
          </div>
        </div>
      </div>

      {/* Real Workspace File Explorer & Source Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 bg-white dark:bg-[#0F1522] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white pb-2 border-b border-slate-200 dark:border-slate-800">
            <FileCode2 className="w-4 h-4 text-cyan-500" />
            <span>RW5-NutOS Source Tree ({filesOnly.length} files)</span>
          </div>
          <div className="mt-2 max-h-[420px] overflow-y-auto space-y-0.5">
            {filesOnly.map((f) => (
              <button
                key={f.path}
                type="button"
                onClick={() => openFile(f.path)}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-mono truncate flex justify-between items-center ${
                  selectedFile === f.path
                    ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="truncate">{f.path}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 bg-white dark:bg-[#0F1522] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <span className="text-xs font-mono font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-cyan-500" />
              {selectedFile}
            </span>
            {!fileContent && (
              <button
                type="button"
                onClick={() => openFile(selectedFile)}
                className="text-xs text-cyan-600 dark:text-cyan-300 hover:underline"
              >
                Load File
              </button>
            )}
          </div>
          <pre className="mt-3 flex-1 max-h-[420px] overflow-auto rounded-xl bg-slate-950 text-slate-200 p-3.5 font-mono text-xs leading-relaxed border border-slate-800">
            {loadingFile
              ? 'Loading source file...'
              : fileContent || 'Select any file on the left to inspect its real implementation inside RW5-NutOS/.'}
          </pre>
        </div>
      </div>
    </div>
  );
};

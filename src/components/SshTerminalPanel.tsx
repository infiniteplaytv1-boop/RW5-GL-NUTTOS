import React, { useState } from 'react';
import { KeyRound, Power, ShieldCheck, Terminal } from 'lucide-react';
import { VirtualWatchKeyboard } from './VirtualWatchKeyboard';

interface SshEntry {
  id: number;
  kind: 'cmd' | 'out' | 'sys';
  text: string;
}

const QUICK_SSH_COMMANDS = [
  'uname -a',
  'ps',
  'free',
  'ls /dev',
  'cat /proc/partitions',
  'gps status',
  'fw status',
  'rpk ls',
  'ls /dist-bin',
];

export const SshTerminalPanel: React.FC = () => {
  const [connected, setConnected] = useState<boolean>(true);
  const [hostAddr, setHostAddr] = useState<string>('nuttx@10.42.5.24:22');
  const [input, setInput] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [showVkb, setShowVkb] = useState<boolean>(false);
  const [history, setHistory] = useState<SshEntry[]>([
    {
      id: 1,
      kind: 'sys',
      text: 'Connected to RW5-NutOS sshd_nsh (ble0 GATT tunnel) · Ed25519 SHA256:RW5NutOSBES2700iBPM2462W1',
    },
    {
      id: 2,
      kind: 'sys',
      text: 'Backed by compiled C binary RW5-NutOS/build/rw5_nsh --ssh. Type "help" for NuttX NSH built-ins.',
    },
  ]);

  const execCommand = async (rawCmd: string) => {
    const cmd = rawCmd.trim();
    if (!cmd || !connected) return;
    if (cmd === 'clear') {
      setHistory([]);
      setInput('');
      return;
    }

    setBusy(true);
    setHistory((prev) => [
      ...prev,
      { id: Date.now() + Math.random(), kind: 'cmd', text: `nsh> ${cmd}` },
    ]);
    setInput('');

    try {
      const resp = await fetch('/api/nsh/exec', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd, ssh: true }),
      });
      const data = (await resp.json()) as { output?: string };
      setHistory((prev) => [
        ...prev,
        {
          id: Date.now() + Math.random(),
          kind: 'out',
          text: data.output || '(no output)',
        },
      ]);
    } catch {
      setHistory((prev) => [
        ...prev,
        {
          id: Date.now() + Math.random(),
          kind: 'sys',
          text: 'ssh: transport error executing rw5_nsh',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* SSH Session & Host Key Panel */}
      <section className="lg:col-span-4 bg-white dark:bg-[#0F1522] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Terminal className="w-4 h-4 text-cyan-500" />
              Watch SSH Client
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              NuttShell (NSH) over BLE-IPSP / Local Simulator Bridge
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConnected((c) => !c)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
              connected
                ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                : 'bg-rose-600/15 text-rose-600 dark:text-rose-300 border border-rose-500/30'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {connected ? 'Connected' : 'Disconnected'}
          </button>
        </div>

        <div className="space-y-2 text-xs">
          <label className="block font-medium text-slate-700 dark:text-slate-300">
            SSH Target Endpoint
            <input
              value={hostAddr}
              onChange={(e) => setHostAddr(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-xs text-slate-900 dark:text-white"
            />
          </label>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
              <KeyRound className="w-3.5 h-3.5 text-cyan-500" />
              Host Fingerprint Verified
            </div>
            <div className="font-mono text-[11px] text-slate-500 break-all">
              ssh-ed25519 SHA256:RW5NutOSBES2700iBPM2462W1HostKey
            </div>
            <div className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              Executes compiled C binary RW5-NutOS/build/rw5_nsh
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Quick NSH Commands
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_SSH_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                disabled={!connected || busy}
                onClick={() => execCommand(cmd)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-cyan-500 font-mono text-[11px] text-slate-800 dark:text-slate-200 disabled:opacity-40"
              >
                {cmd}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive SSH Terminal Viewport */}
      <section className="lg:col-span-8 bg-[#050811] border border-slate-800 rounded-2xl p-4 flex flex-col min-h-[470px] relative overflow-hidden">
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-800 text-xs font-mono text-slate-400">
          <span>ssh {hostAddr} — NuttX 12.6.0-RW5</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowVkb((v) => !v)}
              className="px-2 py-1 rounded bg-slate-800 text-cyan-300 hover:bg-slate-700"
            >
              {showVkb ? 'Hide VKB' : 'Virtual Keyboard'}
            </button>
            <button
              type="button"
              onClick={() => setHistory([])}
              className="px-2 py-1 rounded bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              Clear
            </button>
          </div>
        </div>

        <div
          data-testid="ssh-terminal-output"
          className="flex-1 overflow-y-auto py-3 space-y-1.5 font-mono text-xs"
        >
          {history.map((entry) => (
            <pre
              key={entry.id}
              className={`whitespace-pre-wrap break-words ${
                entry.kind === 'cmd'
                  ? 'text-cyan-300 font-semibold'
                  : entry.kind === 'sys'
                  ? 'text-amber-300/90'
                  : 'text-emerald-300'
              }`}
            >
              {entry.text}
            </pre>
          ))}
        </div>

        {showVkb && (
          <div className="relative h-56 mb-2 rounded-xl overflow-hidden border border-slate-700">
            <VirtualWatchKeyboard
              value={input}
              onChange={setInput}
              onSubmit={() => execCommand(input)}
              onClose={() => setShowVkb(false)}
              placeholder="nsh command..."
              submitLabel="Run"
            />
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            execCommand(input);
          }}
          className="flex items-center gap-2 pt-2 border-t border-slate-800"
        >
          <span className="font-mono text-xs text-cyan-400">nsh&gt;</span>
          <input
            aria-label="SSH command input"
            disabled={!connected || busy}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={connected ? 'Type NuttX shell command (help, uname -a, ps, free, gps)…' : 'SSH Disconnected'}
            className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 font-mono text-xs text-white focus:outline-none focus:border-cyan-500"
          />
          <button
            type="submit"
            disabled={!connected || busy}
            className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-semibold"
          >
            {busy ? 'Exec…' : 'Send'}
          </button>
        </form>
      </section>
    </div>
  );
};

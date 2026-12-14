import React, { useState } from 'react';
import { Delete, CornerDownLeft, Space } from 'lucide-react';
import { applyVirtualKey } from '../lib/rw5Engine';

interface VirtualWatchKeyboardProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onClose: () => void;
  placeholder?: string;
  submitLabel?: string;
}

const QWERTY_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

const NUM_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['-', '/', ':', ';', '(', ')', '$', '&', '@'],
  ['.', ',', '?', '!', "'", '_', '*'],
];

export const VirtualWatchKeyboard: React.FC<VirtualWatchKeyboardProps> = ({
  value,
  onChange,
  onSubmit,
  onClose,
  placeholder = 'Type on watch…',
  submitLabel = 'OK',
}) => {
  const [shift, setShift] = useState(false);
  const [symbols, setSymbols] = useState(false);

  const rows = symbols ? NUM_ROWS : QWERTY_ROWS;

  const pressKey = (k: string) => {
    const out = !symbols && shift ? k.toUpperCase() : k;
    onChange(applyVirtualKey(value, out));
    if (shift && !symbols) setShift(false);
  };

  return (
    <div
      data-testid="watch-virtual-keyboard"
      className="absolute inset-0 z-30 bg-[#050811] flex flex-col justify-between p-2 select-none"
    >
      {/* Top Preview Input Bar */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px] text-slate-400 px-0.5">
          <span>Watch Keyboard</span>
          <button
            type="button"
            onClick={onClose}
            className="text-cyan-300 hover:underline font-medium"
          >
            Hide
          </button>
        </div>
        <div className="w-full min-h-[28px] px-2 py-1 rounded-lg bg-slate-900 border border-cyan-500/40 font-mono text-[11px] text-white break-all flex items-center justify-between gap-1">
          <span className={value ? 'text-white' : 'text-slate-500'}>
            {value || placeholder}
          </span>
          {value && (
            <button
              type="button"
              aria-label="Clear keyboard input"
              onClick={() => onChange(applyVirtualKey(value, 'CLEAR'))}
              className="text-[9px] text-slate-400 hover:text-rose-300 shrink-0"
            >
              CLR
            </button>
          )}
        </div>
      </div>

      {/* Keys Grid */}
      <div className="space-y-1 my-auto">
        {rows.map((row, rIdx) => (
          <div key={rIdx} className="flex justify-center gap-[2px]">
            {rIdx === 2 && !symbols && (
              <button
                type="button"
                aria-label="Toggle Shift"
                onClick={() => setShift((s) => !s)}
                className={`px-1.5 h-7 rounded text-[10px] font-semibold ${
                  shift ? 'bg-cyan-500 text-slate-950' : 'bg-slate-700 text-slate-200'
                }`}
              >
                Aa
              </button>
            )}
            {row.map((k) => {
              const display = !symbols && shift ? k.toUpperCase() : k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => pressKey(k)}
                  className="flex-1 min-w-[20px] max-w-[24px] h-7 rounded bg-slate-800 hover:bg-slate-700 active:bg-cyan-600 text-[11px] font-mono text-white flex items-center justify-center border border-slate-700/70"
                >
                  {display}
                </button>
              );
            })}
            {rIdx === 2 && (
              <button
                type="button"
                aria-label="Backspace"
                onClick={() => onChange(applyVirtualKey(value, 'BACKSPACE'))}
                className="px-1.5 h-7 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 flex items-center justify-center"
              >
                <Delete className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}

        {/* Bottom Space + Symbols + Submit Row */}
        <div className="flex gap-1 pt-0.5">
          <button
            type="button"
            onClick={() => setSymbols((s) => !s)}
            className="px-2 h-7 rounded bg-slate-700 text-[10px] font-mono text-slate-100"
          >
            {symbols ? 'ABC' : '123'}
          </button>
          <button
            type="button"
            aria-label="Space"
            onClick={() => onChange(applyVirtualKey(value, 'SPACE'))}
            className="flex-1 h-7 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700/70 text-[10px] text-slate-300 flex items-center justify-center gap-1"
          >
            <Space className="w-3 h-3" /> space
          </button>
          <button
            type="button"
            onClick={onSubmit}
            className="px-2.5 h-7 rounded bg-cyan-600 hover:bg-cyan-500 text-[10px] font-semibold text-white flex items-center gap-1"
          >
            <CornerDownLeft className="w-3 h-3" /> {submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

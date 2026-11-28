import React, { useState, useRef, useEffect } from 'react';
import { ScrollText, Play, Trash2, Cpu, Activity } from 'lucide-react';
import { MOCK_TERMINAL_OUTPUT } from '../mockData';

export const TerminalPane: React.FC = () => {
  const [lines, setLines] = useState(MOCK_TERMINAL_OUTPUT);
  const [inputCommand, setInputCommand] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lines]);

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputCommand.trim()) return;

    const cmd = inputCommand.trim();
    setLines((prev) => [
      ...prev,
      { type: 'command', text: `[framora-engine] > ${cmd}` },
    ]);
    setInputCommand('');

    // Simulate realistic video render log responses
    setTimeout(() => {
      if (cmd.includes('render') || cmd.includes('prores') || cmd.includes('export')) {
        setLines((prev) => [
          ...prev,
          { type: 'info', text: '  [pipeline] Encoding 1080x1920 60fps MP4 with NVENC GPU motion blur...' },
          { type: 'success', text: '  ✔ Audio normalized to -14.0 LUFS (-1 dBTP true peak)' },
          { type: 'success', text: '  ✔ Master MP4 rendered in 1.82s (16.4x real-time speed)' },
          { type: 'prompt', text: 'framora-render:~/output/reel-final.mp4 ready for download' },
        ]);
      } else if (cmd.includes('audio') || cmd.includes('bpm')) {
        setLines((prev) => [
          ...prev,
          { type: 'info', text: '  [audio] Detected 128 BPM electronic bed. 64 peak cuts aligned.' },
          { type: 'prompt', text: 'framora-render:~/output ready' },
        ]);
      } else {
        setLines((prev) => [
          ...prev,
          { type: 'info', text: `Render operation completed with exit status 0 (OK)` },
          { type: 'prompt', text: 'framora-render:~/output ready' },
        ]);
      }
    }, 400);
  };

  return (
    <div className="flex flex-col h-full bg-[#141413] text-[#E0DFDB] font-mono text-[12px] select-text">
      {/* Top Render Log bar */}
      <div className="px-3 py-1.5 flex items-center justify-between border-b border-white/10 bg-[#1D1C1B] text-[11px] text-[#9A9893] select-none shrink-0">
        <div className="flex items-center gap-2">
          <Activity size={13} strokeWidth={1.75} className="text-amber-400" />
          <span>FRAMORA Hardware Render Engine (GPU Accelerated)</span>
        </div>

        <button
          onClick={() => setLines([{ type: 'prompt', text: 'framora-render:~/output ready' }])}
          title="Clear render logs"
          className="p-1 rounded hover:bg-white/10 hover:text-white transition-colors"
        >
          <Trash2 size={12} strokeWidth={1.75} />
        </button>
      </div>

      {/* Render log output */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-1.5 leading-relaxed claude-scroll">
        {lines.map((line, idx) => {
          let color = '#ECECEC';
          if (line.type === 'command') color = '#D97757';
          if (line.type === 'success') color = '#4ade80';
          if (line.type === 'info') color = '#9A9893';

          return (
            <div key={idx} className="whitespace-pre-wrap break-all" style={{ color }}>
              {line.text}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Render Command Input Prompt */}
      <form
        onSubmit={handleCommandSubmit}
        className="px-3 py-2 border-t border-white/10 bg-[#191817] flex items-center gap-2 select-none shrink-0"
      >
        <span className="text-[#D97757] font-bold">▸</span>
        <input
          type="text"
          value={inputCommand}
          onChange={(e) => setInputCommand(e.target.value)}
          placeholder="Run render command (e.g. render 4k, align bpm, normalize audio)..."
          className="flex-1 bg-transparent border-none text-[#ECECEC] text-[12px] font-mono focus:outline-none placeholder-[#9A9893]/50"
        />
        <button type="submit" className="text-[#9A9893] hover:text-white transition-colors">
          <Play size={12} strokeWidth={1.75} />
        </button>
      </form>
    </div>
  );
};

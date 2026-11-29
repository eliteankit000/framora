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
    <div className="flex flex-col h-full bg-[var(--cc-code-bg)] text-[var(--cc-text)] font-mono text-[12px] select-text">
      {/* Top Render Log bar */}
      <div className="px-3 py-1.5 flex items-center justify-between border-b border-[var(--cc-border)] bg-[var(--cc-sidebar)] text-[11px] text-[var(--cc-muted)] select-none shrink-0">
        <div className="flex items-center gap-2">
          <Activity size={13} strokeWidth={1.75} className="text-[var(--cc-accent)]" />
          <span>FRAMORA Hardware Render Engine (GPU Accelerated)</span>
        </div>

        <button
          type="button"
          onClick={() => setLines([{ type: 'prompt', text: 'framora-render:~/output ready' }])}
          title="Clear render logs"
          aria-label="Clear render logs"
          className="p-1 rounded hover:bg-[var(--cc-card-hover)] hover:text-[var(--cc-text)] transition-colors"
        >
          <Trash2 size={12} strokeWidth={1.75} />
        </button>
      </div>

      {/* Render log output */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-1.5 leading-relaxed claude-scroll">
        {lines.map((line, idx) => {
          let color = 'var(--cc-text)';
          if (line.type === 'command') color = 'var(--cc-accent)';
          if (line.type === 'success') color = 'var(--cc-success, #4ADE80)';
          if (line.type === 'info') color = 'var(--cc-muted)';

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
        className="px-3 py-2 border-t border-[var(--cc-border)] bg-[var(--cc-sidebar)] flex items-center gap-2 select-none shrink-0"
      >
        <span className="text-[var(--cc-accent)] font-bold" aria-hidden="true">▸</span>
        <input
          type="text"
          value={inputCommand}
          onChange={(e) => setInputCommand(e.target.value)}
          aria-label="Run render command"
          placeholder="Run render command (e.g. render 4k, align bpm, normalize audio)..."
          className="flex-1 bg-transparent border-none text-[var(--cc-text)] text-[12px] font-mono focus:outline-none placeholder-[var(--cc-subtle)]"
        />
        <button type="submit" aria-label="Execute render command" className="text-[var(--cc-muted)] hover:text-[var(--cc-text)] transition-colors">
          <Play size={12} strokeWidth={1.75} />
        </button>
      </form>
    </div>
  );
};

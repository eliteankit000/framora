import React, { useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Smartphone,
  Square as SquareIcon,
  Monitor,
  Sparkles,
} from 'lucide-react';
import { AspectRatio } from '../types';

export const PreviewPane: React.FC = () => {
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [currentTime, setCurrentTime] = useState(4.2);
  const totalDuration = 30.0;

  const getCanvasDimensions = () => {
    switch (aspectRatio) {
      case '9:16':
        return { width: '280px', height: '496px', label: '1080 × 1920 (9:16 Vertical)' };
      case '4:5':
        return { width: '300px', height: '375px', label: '1080 × 1350 (4:5 Portrait)' };
      case '1:1':
        return { width: '380px', height: '380px', label: '1080 × 1080 (1:1 Square)' };
      case '16:9':
        return { width: '480px', height: '270px', label: '1920 × 1080 (16:9 Landscape)' };
      default:
        return { width: '280px', height: '496px', label: '1080 × 1920 (9:16 Vertical)' };
    }
  };

  const dims = getCanvasDimensions();

  return (
    <div className="flex flex-col h-full bg-[var(--cc-page)] select-none text-[13px]">
      {/* Top Video Player Toolbar */}
      <div className="px-3.5 py-2 claude-hairline-b bg-[var(--cc-card)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--cc-sidebar)] border border-[var(--cc-border)]">
            <button
              onClick={() => setAspectRatio('9:16')}
              title="9:16 Reels / Shorts / TikTok"
              className={`p-1.5 rounded transition-colors ${
                aspectRatio === '9:16'
                  ? 'bg-[var(--cc-card)] text-[var(--cc-accent)] font-semibold shadow-xs'
                  : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
              }`}
            >
              <Smartphone size={13} strokeWidth={1.75} />
            </button>
            <button
              onClick={() => setAspectRatio('1:1')}
              title="1:1 Square Feed"
              className={`p-1.5 rounded transition-colors ${
                aspectRatio === '1:1'
                  ? 'bg-[var(--cc-card)] text-[var(--cc-accent)] font-semibold shadow-xs'
                  : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
              }`}
            >
              <SquareIcon size={12} strokeWidth={1.75} />
            </button>
            <button
              onClick={() => setAspectRatio('16:9')}
              title="16:9 Landscape / YouTube"
              className={`p-1.5 rounded transition-colors ${
                aspectRatio === '16:9'
                  ? 'bg-[var(--cc-card)] text-[var(--cc-accent)] font-semibold shadow-xs'
                  : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
              }`}
            >
              <Monitor size={13} strokeWidth={1.75} />
            </button>
          </div>

          <span className="text-[11.5px] font-mono text-[var(--cc-muted)] hidden sm:inline">
            {dims.label}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded text-[10.5px] font-mono bg-emerald-500/10 text-emerald-500 font-semibold border border-emerald-500/20">
            60 FPS • Real-time
          </span>
          <button
            onClick={() => setIsMuted(!isMuted)}
            className="p-1.5 rounded hover:bg-[var(--cc-sidebar)] text-[var(--cc-muted)] hover:text-[var(--cc-text)] transition-colors"
            title={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted ? <VolumeX size={14} strokeWidth={1.75} /> : <Volume2 size={14} strokeWidth={1.75} />}
          </button>
        </div>
      </div>

      {/* Video Viewport Frame with Soft Dark Vignette */}
      <div className="flex-1 flex items-center justify-center p-4 bg-[#141312] overflow-auto claude-scroll">
        <div
          className="relative rounded-2xl overflow-hidden shadow-2xl border border-white/10 bg-[#191817] flex flex-col justify-between transition-all duration-300 video-canvas-vignette"
          style={{ width: dims.width, height: dims.height }}
        >
          {/* Animated Video Canvas Content */}
          <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center select-none overflow-hidden">
            {/* Ambient Background Glow Effect */}
            <div
              className="absolute inset-0 opacity-25 blur-3xl"
              style={{
                background: 'radial-gradient(circle at center, #D97757 0%, transparent 70%)',
              }}
            />

            {/* Kinetic Typography Scene */}
            <div className="relative z-10 space-y-3">
              <span className="text-[10px] tracking-[0.2em] uppercase font-mono font-bold text-amber-200/80 px-2 py-0.5 rounded bg-black/40 border border-white/10">
                Scene 2 • Bass Drop
              </span>

              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tighter text-white uppercase leading-tight drop-shadow-md">
                Silence The <br />
                <span style={{ color: 'var(--cc-accent)' }}>Chaos.</span>
              </h2>

              <p className="text-[12px] text-white/70 max-w-xs font-medium">
                Active Noise Cancellation • 128 BPM Beat Synced
              </p>
            </div>

            {/* Visualizer Audio Waveform Pill */}
            <div className="absolute bottom-4 left-4 right-4 z-10 flex items-center justify-between px-3 py-2 rounded-xl bg-black/50 backdrop-blur-md border border-white/10 text-white/90">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span className="text-[11px] font-mono">audio/neon-beat.wav</span>
              </div>
              <div className="flex items-end gap-1 h-3.5">
                {[8, 14, 6, 12, 16, 9, 13, 5, 11].map((h, i) => (
                  <span
                    key={i}
                    className="w-1 rounded-full bg-[var(--cc-accent)]"
                    style={{
                      height: isPlaying ? `${h}px` : '4px',
                      transition: 'height 0.15s ease',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Video Player Timeline Scrubber Controls */}
      <div className="p-3 claude-hairline-t bg-[var(--cc-card)] flex flex-col gap-2 shrink-0">
        {/* Scrubber bar */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-[var(--cc-muted)] w-10">
            00:04.2
          </span>
          <div className="flex-1 relative h-2 bg-[var(--cc-sidebar)] rounded-full overflow-hidden cursor-pointer">
            <div
              className="h-full rounded-full"
              style={{
                width: `${(currentTime / totalDuration) * 100}%`,
                backgroundColor: 'var(--cc-accent)',
              }}
            />
          </div>
          <span className="text-[11px] font-mono text-[var(--cc-muted)] w-10 text-right">
            00:30.0
          </span>
        </div>

        {/* Play/Pause & Reset */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="p-1.5 rounded-lg bg-[var(--cc-accent)] text-white hover:opacity-90 transition-opacity btn-primary-sheen"
            >
              {isPlaying ? <Pause size={14} strokeWidth={2} /> : <Play size={14} strokeWidth={2} fill="currentColor" />}
            </button>
            <button
              onClick={() => setCurrentTime(0)}
              className="p-1.5 rounded-lg hover:bg-[var(--cc-sidebar)] text-[var(--cc-muted)] hover:text-[var(--cc-text)] transition-colors"
              title="Restart preview"
            >
              <RotateCcw size={13} strokeWidth={1.75} />
            </button>
          </div>

          <div className="text-[11.5px] text-[var(--cc-muted)] flex items-center gap-2">
            <span>Color Grade:</span>
            <span className="text-[var(--cc-text)] font-semibold font-mono">Warm Terracotta</span>
          </div>
        </div>
      </div>
    </div>
  );
};

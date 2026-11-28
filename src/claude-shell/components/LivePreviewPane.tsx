import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Scissors,
  Type,
  Sparkles,
  Zap,
  Music,
  CheckCircle2,
  Loader2,
  Layers,
  SlidersHorizontal,
} from 'lucide-react';
import { TimelineSegment, EditActivityItem } from '../types';

interface LivePreviewPaneProps {
  sourceVideoName?: string;
  isProcessing?: boolean;
}

const INITIAL_SEGMENTS: TimelineSegment[] = [
  { id: 'seg-audio', type: 'audio', label: 'Audio Normalization & Beat Sync', startTime: 0, endTime: 30, color: '#D97757' },
  { id: 'seg-cut-1', type: 'cut', label: 'Silence Trim', startTime: 4, endTime: 6.5, color: '#F59E0B' },
  { id: 'seg-cap-1', type: 'caption', label: 'Hook Kinetic Caption', startTime: 1, endTime: 7.5, color: '#10B981' },
  { id: 'seg-trans-1', type: 'transition', label: 'Whip Pan Transition', startTime: 7.5, endTime: 8.8, color: '#8B5CF6' },
  { id: 'seg-fx-1', type: 'effect', label: 'Dynamic Zoom-in 1.25x', startTime: 11.5, endTime: 14, color: '#3B82F6' },
  { id: 'seg-cap-2', type: 'caption', label: 'Quote Emphasis Caption', startTime: 16, endTime: 24, color: '#10B981' },
  { id: 'seg-trans-2', type: 'transition', label: 'Glitch Flash Cut', startTime: 24, endTime: 25.2, color: '#8B5CF6' },
];

const INITIAL_ACTIVITIES: EditActivityItem[] = [
  { id: 'act-1', timecode: '00:04.0', seconds: 4, action: 'Trimmed silence (00:04 - 00:06.5)', segmentId: 'seg-cut-1', status: 'completed' },
  { id: 'act-2', timecode: '00:01.0', seconds: 1, action: 'Added kinetic hook captions', segmentId: 'seg-cap-1', status: 'completed' },
  { id: 'act-3', timecode: '00:11.5', seconds: 11.5, action: 'Applied dynamic zoom-in on 00:12', segmentId: 'seg-fx-1', status: 'completed' },
  { id: 'act-4', timecode: '00:16.0', seconds: 16, action: 'Synced cuts to voice-over beat transient', segmentId: 'seg-audio', status: 'completed' },
  { id: 'act-5', timecode: '00:24.0', seconds: 24, action: 'Inserted glitch flash transition & sound FX', segmentId: 'seg-trans-2', status: 'processing' },
];

export const LivePreviewPane: React.FC<LivePreviewPaneProps> = ({
  sourceVideoName = 'earbud-macro-render.mp4',
  isProcessing = false,
}) => {
  const [viewMode, setViewMode] = useState<'original' | 'edited' | 'split'>('edited');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(11.5);
  const [duration] = useState(30.0);
  const [isMuted, setIsMuted] = useState(false);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string>('seg-fx-1');
  const [splitPosition, setSplitPosition] = useState(50); // percentage for split screen

  const timelineRef = useRef<HTMLDivElement>(null);

  // Playback timer simulation
  useEffect(() => {
    let interval: any = null;
    if (isPlaying) {
      interval = setInterval(() => {
        setCurrentTime((prev) => {
          if (prev >= duration) {
            setIsPlaying(false);
            return 0;
          }
          return Math.min(prev + 0.1, duration);
        });
      }, 100);
    }
    return () => clearInterval(interval);
  }, [isPlaying, duration]);

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!timelineRef.current) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, clickX / rect.width));
    const newTime = pct * duration;
    setCurrentTime(newTime);
  };

  const handleSeekToActivity = (act: EditActivityItem) => {
    setCurrentTime(act.seconds);
    if (act.segmentId) {
      setSelectedSegmentId(act.segmentId);
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    const ms = Math.floor((secs % 1) * 10);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms}`;
  };

  return (
    <div className="flex flex-col h-full bg-[var(--cc-card)] overflow-hidden text-[var(--cc-text)]">
      {/* Top Bar: Live status & View mode switcher */}
      <div className="px-4 py-2.5 claude-hairline-b flex items-center justify-between bg-[var(--cc-sidebar)] shrink-0">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span className="text-[12px] font-semibold tracking-wide uppercase text-[var(--cc-text)]">
            Live Preview
          </span>
          <span className="text-[11px] font-mono text-[var(--cc-muted)] truncate max-w-[140px]">
            {sourceVideoName}
          </span>
        </div>

        {/* Before / After / Split switcher */}
        <div className="flex items-center p-0.5 rounded-lg border border-[var(--cc-border)] bg-[var(--cc-card)] text-[11px] font-medium">
          <button
            onClick={() => setViewMode('original')}
            className={`px-2 py-0.5 rounded transition-all ${
              viewMode === 'original'
                ? 'bg-[var(--cc-page)] text-[var(--cc-text)] font-semibold shadow-xs'
                : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
            }`}
          >
            Original
          </button>
          <button
            onClick={() => setViewMode('split')}
            className={`px-2 py-0.5 rounded transition-all ${
              viewMode === 'split'
                ? 'bg-[var(--cc-page)] text-[var(--cc-text)] font-semibold shadow-xs'
                : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
            }`}
          >
            Split
          </button>
          <button
            onClick={() => setViewMode('edited')}
            className={`px-2 py-0.5 rounded transition-all ${
              viewMode === 'edited'
                ? 'bg-[var(--cc-accent)] text-white font-semibold shadow-xs'
                : 'text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
            }`}
          >
            Edited
          </button>
        </div>
      </div>

      {/* Main Video Viewport Canvas */}
      <div className="flex-1 flex flex-col items-center justify-center p-3 relative bg-[var(--cc-page)] overflow-hidden">
        <div
          className="relative w-full max-w-[340px] aspect-[9/16] max-h-[52vh] rounded-xl overflow-hidden border border-[var(--cc-border-strong)] shadow-2xl bg-black flex flex-col justify-between"
        >
          {/* Video Mock Canvas Content */}
          <div className="absolute inset-0 select-none">
            {/* Visual background scene */}
            <div
              className={`w-full h-full transition-all duration-300 ${
                viewMode === 'original' ? 'filter grayscale-30 brightness-85' : 'brightness-105'
              }`}
              style={{
                background: 'linear-gradient(145deg, #18181b 0%, #27272a 50%, #09090b 100%)',
              }}
            >
              {/* Product/Scene Center Representation */}
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                <div
                  className={`w-24 h-24 rounded-2xl flex items-center justify-center mb-4 transition-transform duration-500 shadow-xl ${
                    currentTime >= 11.5 && currentTime <= 14 ? 'scale-125' : 'scale-100'
                  }`}
                  style={{
                    background:
                      viewMode === 'original'
                        ? 'linear-gradient(135deg, #3f3f46, #27272a)'
                        : 'linear-gradient(135deg, #D97757, #E8A07F)',
                  }}
                >
                  <Sparkles size={36} className="text-white animate-pulse" />
                </div>

                <div className="text-[11px] font-mono tracking-widest uppercase text-white/50 mb-1">
                  FRAMORA CINEMA ENGINE
                </div>
                <div className="text-[17px] font-bold text-white tracking-tight drop-shadow-md">
                  {viewMode === 'original'
                    ? 'RAW SOURCE FOOTAGE'
                    : currentTime >= 1 && currentTime <= 7.5
                    ? 'SILENCE THE CHAOS'
                    : currentTime >= 16 && currentTime <= 24
                    ? 'STUDIO SOUND EVERYWHERE'
                    : 'EARBUD PRO WIRELESS'}
                </div>

                {/* Subtitle / Caption Layer */}
                {viewMode !== 'original' && (
                  <div className="mt-3 px-3 py-1 rounded-md bg-black/75 border border-white/10 text-[12px] font-medium text-amber-200 shadow-lg animate-fadeIn">
                    {currentTime >= 11.5 && currentTime <= 14
                      ? '⚡ Zoom In · 1.25x Spatial'
                      : 'Audio beat synchronized'}
                  </div>
                )}
              </div>

              {/* Split screen divider line if split mode */}
              {viewMode === 'split' && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white shadow-2xl z-20 pointer-events-none"
                  style={{ left: `${splitPosition}%` }}
                >
                  <div className="absolute top-3 -left-7 px-1.5 py-0.5 rounded text-[9px] font-mono bg-black/80 text-white border border-white/20">
                    RAW
                  </div>
                  <div className="absolute top-3 left-2 px-1.5 py-0.5 rounded text-[9px] font-mono bg-[var(--cc-accent)] text-white font-bold shadow-xs">
                    EDITED
                  </div>
                </div>
              )}
            </div>

            {/* Scanning line indicator while processing */}
            {isProcessing && <div className="timeline-scanner" />}
          </div>

          {/* Top Overlays */}
          <div className="relative z-10 p-3 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent">
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/60 border border-white/10 text-[10px] font-mono text-white/90">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
              <span>LIVE</span>
              <span>•</span>
              <span>1080x1920 60FPS</span>
            </div>
            <div className="text-[11px] font-mono font-semibold text-white/90 drop-shadow">
              {formatTime(currentTime)} / {formatTime(duration)}
            </div>
          </div>

          {/* Bottom Video Controls Bar */}
          <div className="relative z-10 p-3 bg-gradient-to-t from-black/85 via-black/50 to-transparent flex items-center justify-between text-white">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsPlaying(!isPlaying)}
                className="w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors text-white"
              >
                {isPlaying ? <Pause size={13} /> : <Play size={13} className="ml-0.5" />}
              </button>
              <button
                onClick={() => setCurrentTime(0)}
                title="Restart"
                className="p-1.5 rounded-full hover:bg-white/20 text-white/80 transition-colors"
              >
                <RotateCcw size={12} />
              </button>
              <button
                onClick={() => setIsMuted(!isMuted)}
                className="p-1.5 rounded-full hover:bg-white/20 text-white/80 transition-colors"
              >
                {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-white/80">
                -14 LUFS
              </span>
              <button className="p-1 rounded hover:bg-white/20 text-white/80">
                <Maximize2 size={12} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Timeline Strip (Phase 5) */}
      <div className="p-3 bg-[var(--cc-sidebar)] claude-hairline-t claude-hairline-b select-none">
        <div className="flex items-center justify-between mb-1.5 text-[11px]">
          <span className="font-semibold text-[var(--cc-text)] flex items-center gap-1.5">
            <SlidersHorizontal size={12} style={{ color: 'var(--cc-accent)' }} />
            Timeline Multi-Track
          </span>
          <span className="font-mono text-[var(--cc-muted)] text-[10.5px]">
            {formatTime(currentTime)}
          </span>
        </div>

        {/* Timeline Track Container */}
        <div
          ref={timelineRef}
          onClick={handleTimelineClick}
          className="relative h-12 rounded-lg bg-[var(--cc-card)] border border-[var(--cc-border)] p-1 cursor-pointer overflow-hidden shadow-inner"
        >
          {/* Time markers grid */}
          <div className="absolute inset-0 flex justify-between px-2 pointer-events-none opacity-20">
            {[0, 5, 10, 15, 20, 25, 30].map((sec) => (
              <div key={sec} className="h-full border-r border-current flex flex-col justify-end pb-0.5">
                <span className="text-[8px] font-mono">{sec}s</span>
              </div>
            ))}
          </div>

          {/* Segments Render */}
          <div className="relative h-full flex flex-col justify-center gap-1">
            {INITIAL_SEGMENTS.map((seg, idx) => {
              const leftPct = (seg.startTime / duration) * 100;
              const widthPct = ((seg.endTime - seg.startTime) / duration) * 100;
              const isSelected = selectedSegmentId === seg.id;

              return (
                <div
                  key={seg.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedSegmentId(seg.id);
                    setCurrentTime(seg.startTime);
                  }}
                  title={`${seg.label} (${seg.startTime}s - ${seg.endTime}s)`}
                  style={{
                    left: `${leftPct}%`,
                    width: `${widthPct}%`,
                    backgroundColor: seg.color,
                  }}
                  className={`absolute h-4 rounded-sm text-[9px] font-mono text-white flex items-center px-1 overflow-hidden transition-all duration-150 ${
                    isSelected
                      ? 'ring-2 ring-white shadow-md z-10 brightness-110'
                      : 'opacity-85 hover:opacity-100 hover:brightness-105'
                  }`}
                >
                  <span className="truncate">{seg.label}</span>
                </div>
              );
            })}
          </div>

          {/* Animated Scanning Line */}
          {isProcessing && <div className="timeline-scanner" />}

          {/* Current Playhead Pin */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-red-500 shadow-md z-20 pointer-events-none"
            style={{ left: `${(currentTime / duration) * 100}%` }}
          >
            <div className="w-2.5 h-2.5 -ml-1 -top-1 absolute bg-red-500 rounded-full shadow-xs" />
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center flex-wrap gap-3 mt-2 text-[10px] text-[var(--cc-muted)]">
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-[#F59E0B]" />
            <span>Cuts</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-[#10B981]" />
            <span>Captions</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-[#8B5CF6]" />
            <span>Transitions</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-[#3B82F6]" />
            <span>Effects</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-[#D97757]" />
            <span>Audio</span>
          </div>
        </div>
      </div>

      {/* Live Edit Activity Feed (Phase 5) */}
      <div className="flex-1 flex flex-col min-h-[140px] p-3 overflow-hidden bg-[var(--cc-card)]">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold">
            <Layers size={13} style={{ color: 'var(--cc-accent)' }} />
            <span>Live Edit Activity</span>
          </div>
          <div className="text-[10.5px] font-mono text-[var(--cc-muted)]">
            4 / 5 Steps Applied
          </div>
        </div>

        {/* Overall progress bar */}
        <div className="w-full h-1.5 rounded-full bg-[var(--cc-sidebar)] mb-2.5 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: '80%', backgroundColor: 'var(--cc-accent)' }}
          />
        </div>

        {/* Activity Items List */}
        <div className="flex-1 overflow-y-auto claude-scroll space-y-1.5 pr-1">
          {INITIAL_ACTIVITIES.map((act) => {
            const isTargeted = selectedSegmentId === act.segmentId;
            return (
              <div
                key={act.id}
                onClick={() => handleSeekToActivity(act)}
                className={`p-2 rounded-lg border text-[11.5px] flex items-center justify-between cursor-pointer transition-all ${
                  isTargeted
                    ? 'border-[var(--cc-accent)] bg-[var(--cc-accent-subtle)] text-[var(--cc-text)] shadow-xs'
                    : 'border-[var(--cc-border)] hover:bg-[var(--cc-sidebar)] text-[var(--cc-muted)] hover:text-[var(--cc-text)]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {act.status === 'completed' ? (
                    <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                  ) : (
                    <Loader2 size={13} className="text-amber-400 animate-spin shrink-0" />
                  )}
                  <span className="font-mono text-[10px] px-1 py-0.5 rounded bg-[var(--cc-card)] border border-[var(--cc-border)] shrink-0">
                    {act.timecode}
                  </span>
                  <span className="truncate">{act.action}</span>
                </div>
                <span className="text-[10px] text-[var(--cc-muted)] ml-2 shrink-0">Seek</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

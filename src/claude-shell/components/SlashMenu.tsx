import React, { useEffect, useRef } from 'react';
import {
  Sparkles,
  Clapperboard,
  Film,
  Type,
  Music,
  Paintbrush,
  SplitSquareHorizontal,
  FolderOpen,
} from 'lucide-react';

export interface SlashCommandItem {
  id: string;
  name: string;
  description: string;
  icon: React.ReactNode;
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: 'storyboard',
    name: '/storyboard',
    description: 'Structure shot-by-shot scenes and transition pacing before rendering',
    icon: <Clapperboard size={14} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />,
  },
  {
    id: 'render',
    name: '/render',
    description: 'Render high-resolution 60fps MP4 with GPU motion blur and audio mastering',
    icon: <Film size={14} strokeWidth={1.75} className="text-emerald-400" />,
  },
  {
    id: 'captions',
    name: '/captions',
    description: 'Generate kinetic word-by-word highlighted captions synced to audio',
    icon: <Type size={14} strokeWidth={1.75} className="text-cyan-400" />,
  },
  {
    id: 'changes',
    name: '/changes',
    description: 'Compare before and after scene attributes and transitions',
    icon: <SplitSquareHorizontal size={14} strokeWidth={1.75} className="text-purple-400" />,
  },
  {
    id: 'audio',
    name: '/audio',
    description: 'Detect audio BPM, transient peaks, and calculate cut timing',
    icon: <Music size={14} strokeWidth={1.75} className="text-amber-400" />,
  },
  {
    id: 'brand',
    name: '/brand',
    description: 'Open Brand Kit palette, logo watermark, and typography presets',
    icon: <Paintbrush size={14} strokeWidth={1.75} className="text-[var(--cc-muted)]" />,
  },
];

export const MENTION_FILES = [
  { id: 'f1', name: 'audio/neon-beat-128bpm.wav', path: 'audio/neon-beat-128bpm.wav', type: 'audio' },
  { id: 'f2', name: 'footage/earbud-macro-render.mp4', path: 'footage/earbud-macro-render.mp4', type: 'video' },
  { id: 'f3', name: 'footage/urban-runner-night.mp4', path: 'footage/urban-runner-night.mp4', type: 'video' },
  { id: 'f4', name: 'brand/framora-logo-mark.svg', path: 'brand/framora-logo-mark.svg', type: 'image' },
  { id: 'f5', name: 'brand/typography-preset.json', path: 'brand/typography-preset.json', type: 'font' },
];

interface SlashMenuProps {
  mode: 'slash' | 'mention';
  query: string;
  selectedIndex: number;
  onSelect: (item: any) => void;
  onClose: () => void;
}

export const SlashMenu: React.FC<SlashMenuProps> = ({
  mode,
  query,
  selectedIndex,
  onSelect,
}) => {
  const listRef = useRef<HTMLDivElement>(null);

  const items =
    mode === 'slash'
      ? SLASH_COMMANDS.filter((cmd) =>
          cmd.name.toLowerCase().includes(query.toLowerCase()) ||
          cmd.description.toLowerCase().includes(query.toLowerCase())
        )
      : MENTION_FILES.filter((file) =>
          file.name.toLowerCase().includes(query.toLowerCase()) ||
          file.path.toLowerCase().includes(query.toLowerCase())
        );

  useEffect(() => {
    const activeEl = listRef.current?.children[selectedIndex] as HTMLElement;
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  if (items.length === 0) return null;

  return (
    <div
      ref={listRef}
      className="absolute bottom-full left-0 right-0 mb-2 max-h-56 overflow-y-auto rounded-xl p-1.5 shadow-2xl z-50 text-[13px] claude-scroll animate-fadeIn"
      style={{
        backgroundColor: 'var(--cc-card)',
        border: '1px solid var(--cc-border-strong)',
      }}
    >
      <div className="px-2.5 py-1 text-[10px] uppercase font-mono tracking-wider text-[var(--cc-muted)]">
        {mode === 'slash' ? 'Video Commands' : 'Mention media asset'}
      </div>

      {items.map((item: any, idx) => {
        const isSelected = idx === selectedIndex;
        return (
          <div
            key={item.id}
            onClick={() => onSelect(item)}
            className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
              isSelected
                ? 'bg-[var(--cc-sidebar)] text-[var(--cc-text)]'
                : 'hover:bg-[var(--cc-sidebar)] text-[var(--cc-text)]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {mode === 'slash' ? (
                item.icon
              ) : (
                <FolderOpen size={14} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />
              )}
              <div className="min-w-0">
                <span className="font-mono text-[12.5px] font-semibold">
                  {item.name}
                </span>
                {item.description && (
                  <span className="text-[11.5px] text-[var(--cc-muted)] ml-2 truncate hidden sm:inline">
                    {item.description}
                  </span>
                )}
              </div>
            </div>

            <kbd className="text-[10px] font-mono text-[var(--cc-muted)] opacity-60">
              ↵
            </kbd>
          </div>
        );
      })}
    </div>
  );
};

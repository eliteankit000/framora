import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Plus,
  Sun,
  Settings,
  SplitSquareHorizontal,
  ScrollText,
  Clapperboard,
  Download,
  Film,
} from 'lucide-react';
import { Session } from '../types';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  sessions: Session[];
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onToggleTheme: () => void;
  onOpenSettings: (tab?: string) => void;
  onOpenDiff: () => void;
  onOpenTerminal: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  sessions,
  onSelectSession,
  onNewSession,
  onToggleTheme,
  onOpenSettings,
  onOpenDiff,
  onOpenTerminal,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery('');
      setSelectedIndex(0);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const actions = [
    {
      id: 'act-new',
      label: 'New Video Project',
      category: 'Actions',
      icon: <Plus size={14} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />,
      run: onNewSession,
    },
    {
      id: 'act-diff',
      label: 'Compare Scene Changes (Before / After)',
      category: 'Actions',
      icon: <SplitSquareHorizontal size={14} strokeWidth={1.75} className="text-purple-400" />,
      run: onOpenDiff,
    },
    {
      id: 'act-terminal',
      label: 'Open Render Engine Log',
      category: 'Actions',
      icon: <ScrollText size={14} strokeWidth={1.75} className="text-emerald-400" />,
      run: onOpenTerminal,
    },
    {
      id: 'act-theme',
      label: 'Toggle Dark / Light Theme',
      category: 'Actions',
      icon: <Sun size={14} strokeWidth={1.75} className="text-amber-400" />,
      run: onToggleTheme,
    },
    {
      id: 'act-settings',
      label: 'Open Brand Kit & Settings',
      category: 'Actions',
      icon: <Settings size={14} strokeWidth={1.75} className="text-[var(--cc-muted)]" />,
      run: () => onOpenSettings('brand_kit'),
    },
  ];

  const matchedSessions = sessions.filter(
    (s) =>
      s.title.toLowerCase().includes(query.toLowerCase()) ||
      s.repo.toLowerCase().includes(query.toLowerCase())
  );

  const matchedActions = actions.filter((a) =>
    a.label.toLowerCase().includes(query.toLowerCase())
  );

  interface PaletteItem {
    id: string;
    label: string;
    category: string;
    icon: React.ReactNode;
    type: string;
    repo?: string;
    run: () => void;
  }

  const allItems: PaletteItem[] = [
    ...matchedActions.map((a) => ({ ...a, type: 'action' })),
    ...matchedSessions.map((s) => ({
      id: s.id,
      label: s.title,
      category: 'Videos',
      icon: <Film size={14} strokeWidth={1.75} style={{ color: 'var(--cc-accent)' }} />,
      type: 'session',
      repo: s.repo,
      run: () => onSelectSession(s.id),
    })),
  ];

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % (allItems.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + allItems.length) % (allItems.length || 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const item = allItems[selectedIndex];
      if (item) {
        item.run();
        onClose();
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center pt-24 px-4 bg-black/60 backdrop-blur-xs animate-fadeIn select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl overflow-hidden shadow-2xl border border-[var(--cc-border-strong)] flex flex-col"
        style={{ backgroundColor: 'var(--cc-card)' }}
      >
        {/* Search Input Bar */}
        <div className="px-4 py-3.5 flex items-center gap-3 claude-hairline-b bg-[var(--cc-sidebar)]">
          <Search size={16} strokeWidth={1.75} className="text-[var(--cc-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a command or search video projects..."
            className="w-full bg-transparent border-none focus:outline-none text-[14px] text-[var(--cc-text)] placeholder-[var(--cc-muted)]"
          />
          <kbd className="px-1.5 py-0.5 rounded text-[11px] font-mono bg-[var(--cc-page)] border border-[var(--cc-border)] text-[var(--cc-muted)]">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="max-h-80 overflow-y-auto p-2 claude-scroll">
          {allItems.length === 0 ? (
            <div className="py-8 text-center text-[13px] text-[var(--cc-muted)]">
              No matching commands or videos found
            </div>
          ) : (
            allItems.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[var(--cc-sidebar)] text-[var(--cc-text)]'
                      : 'hover:bg-[var(--cc-sidebar)]/50 text-[var(--cc-muted)]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="shrink-0">{item.icon}</span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium truncate text-[var(--cc-text)]">
                        {item.label}
                      </div>
                      {item.repo && (
                        <div className="text-[11px] text-[var(--cc-muted)] truncate">
                          {item.repo}
                        </div>
                      )}
                    </div>
                  </div>

                  <span className="text-[10.5px] uppercase font-mono tracking-wider px-2 py-0.5 rounded bg-[var(--cc-page)] border border-[var(--cc-border)] text-[var(--cc-muted)]">
                    {item.category}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
